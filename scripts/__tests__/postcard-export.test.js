/**
 * Unit tests for src/web/postcard-export.js
 * Run: node --test scripts/__tests__/postcard-export.test.js
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  POSTCARD_SIZES,
  BESPOKE_IMPRINT,
  isBespoke,
  renderFrontSvg,
  renderBackSvg,
  renderSheetSvg,
  renderPrintDocument,
  sheetPixelSize,
  exportFilename,
  wrapText,
  templateStock,
  contrastRatio,
  escapeXml
} from '../../src/web/postcard-export.js';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../../src/data/entities/postcards');
const postcards = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(dir, f), 'utf8')));
const bir = postcards.find(p => p.entityId === 'postcard-bir-kangra-valley');

function viewBox(svg) {
  const m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  return { w: Number(m[1]), h: Number(m[2]) };
}
function dims(svg) {
  const m = svg.match(/<svg[^>]*\swidth="(\d+)" height="(\d+)"/);
  return m ? { w: Number(m[1]), h: Number(m[2]) } : null;
}
function wellFormed(svg) {
  // Tag balance check that tolerates self-closing tags.
  const stack = [];
  const re = /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g;
  let m;
  while ((m = re.exec(svg))) {
    const [, close, name, , self] = m;
    if (self) continue;
    if (close) {
      if (stack.pop() !== name) return false;
    } else stack.push(name);
  }
  return stack.length === 0 && !/&(?!(amp|lt|gt|quot|apos|#\d+);)/.test(svg);
}
const textOf = svg => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join(' ');

describe('postcard sizes', () => {
  it('defines standard 6x4 at 3:2 and 1800x1200 @300 DPI', () => {
    const s = POSTCARD_SIZES['6x4'];
    assert.equal(s.pxWidth, 1800);
    assert.equal(s.pxHeight, 1200);
    assert.equal(s.unitsW / s.unitsH, 1.5);
    assert.ok(Math.abs(s.widthMm / s.heightMm - 1.5) < 1e-9);
  });
  it('defines ISO A6 at 1748x1240 @300 DPI', () => {
    const s = POSTCARD_SIZES.a6;
    assert.equal(s.pxWidth, 1748);
    assert.equal(s.pxHeight, 1240);
    assert.ok(Math.abs(s.unitsW / s.unitsH - 148 / 105) < 1e-9);
  });
});

describe('bespoke marking', () => {
  it('every generated postcard entity is marked as a bespoke kaaro edition', () => {
    assert.ok(postcards.length >= 7);
    for (const p of postcards) {
      assert.equal(p.edition, 'bespoke-kaaro', p.entityId);
      assert.equal(p.bespokeBy, 'kaaro', p.entityId);
      assert.equal(p.front.aspect, '3:2', p.entityId);
      assert.ok(isBespoke(p));
    }
  });
  it('prints the kaaro imprint and size on every bespoke back', () => {
    for (const p of postcards) {
      for (const size of ['6x4', 'a6']) {
        const back = renderBackSvg(p, { size, mode: 'bespoke' });
        assert.ok(back.includes(BESPOKE_IMPRINT), p.entityId + ' ' + size);
        assert.ok(back.includes(POSTCARD_SIZES[size].short), p.entityId + ' ' + size);
      }
    }
  });
});

describe('front and back dimensions', () => {
  for (const size of ['6x4', 'a6']) {
    for (const mode of ['bespoke', 'template']) {
      it(size + ' ' + mode + ': front and back share identical viewBox and export pixels', () => {
        const s = POSTCARD_SIZES[size];
        for (const p of postcards) {
          const f = renderFrontSvg(p, { size, mode, forExport: true });
          const b = renderBackSvg(p, { size, mode, forExport: true });
          assert.deepEqual(viewBox(f), { w: s.unitsW, h: s.unitsH });
          assert.deepEqual(viewBox(b), { w: s.unitsW, h: s.unitsH });
          assert.deepEqual(dims(f), { w: s.pxWidth, h: s.pxHeight });
          assert.deepEqual(dims(b), { w: s.pxWidth, h: s.pxHeight });
        }
      });
    }
  }
  it('A6 front scales the 3:2 artwork uniformly (no distortion)', () => {
    const f = renderFrontSvg(bir, { size: 'a6' });
    const m = f.match(/scale\(([\d.]+)\)/);
    assert.ok(m);
    assert.ok(Math.abs(Number(m[1]) - 1480 / 600) < 1e-4);
    assert.equal((f.match(/scale\(/g) || []).length, 1);
  });
  it('on-screen SVGs carry no fixed pixel width so CSS controls the ratio', () => {
    assert.equal(dims(renderFrontSvg(bir)), null);
  });
});

describe('coloured empty template', () => {
  const innerOf = svg => svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
  it('template front keeps the full coloured artwork, identical to the bespoke front', () => {
    for (const p of postcards) {
      for (const size of ['6x4', 'a6']) {
        const t = renderFrontSvg(p, { size, mode: 'template' });
        const b = renderFrontSvg(p, { size, mode: 'bespoke' });
        assert.equal(innerOf(t), innerOf(b), p.entityId + ' ' + size);
        assert.ok(t.includes('<g transform="translate('), p.entityId + ' artwork placement');
        const txt = textOf(t);
        if (p.location.postmark) assert.ok(txt.includes(p.location.postmark), p.entityId + ' postmark');
        assert.ok(txt.includes(escapeXml(String(p.series || 'POSTCARD').toUpperCase())), p.entityId + ' series');
      }
    }
  });
  it('template sheet and print document carry the full front artwork plus the writable back', () => {
    for (const p of postcards) {
      for (const size of ['6x4', 'a6']) {
        const art = innerOf(renderFrontSvg(p, { size, mode: 'bespoke' }));
        const sheet = renderSheetSvg(p, { size, mode: 'template', forExport: true });
        assert.ok(sheet.includes(art.trim()), p.entityId + ' ' + size + ' sheet front artwork');
        const back = innerOf(renderBackSvg(p, { size, mode: 'template' }));
        assert.ok(sheet.includes(back.trim()), p.entityId + ' ' + size + ' sheet writable back');
        const doc = renderPrintDocument(p, { size, mode: 'template' });
        assert.ok(doc.includes(art.trim()), p.entityId + ' ' + size + ' print front artwork');
        assert.ok(doc.includes(back.trim()), p.entityId + ' ' + size + ' print writable back');
        if (p.back.inscription) assert.ok(!textOf(back).includes(p.back.inscription));
      }
    }
  });
  it('writable back has no inscription, salutation, signoff or address text', () => {
    for (const p of postcards) {
      const b = renderBackSvg(p, { mode: 'template' });
      const txt = textOf(b);
      for (const s of [p.back.inscription, p.back.salutation, p.back.signoff, p.location.name, p.location.coordinates]) {
        if (s) assert.ok(!txt.includes(s), p.entityId + ' leaked: ' + s);
      }
      assert.ok(!b.includes(BESPOKE_IMPRINT));
      assert.ok(b.includes('kaaro-colophon'));
      assert.ok((b.match(/class="write-line"/g) || []).length >= 6);
    }
  });
  it('template stock is tinted by the postcard palette and keeps text readable', () => {
    const papers = new Set();
    for (const p of postcards) {
      const t = templateStock(p);
      papers.add(t.paper);
      assert.ok(contrastRatio(t.ink, t.paper) >= 4.5, p.entityId);
      assert.ok(contrastRatio(t.stampInk, t.paper) >= 3, p.entityId);
    }
    assert.ok(papers.size > 1, 'palettes should produce distinct stocks');
  });
});

describe('SVG validity and determinism', () => {
  it('front, back and sheet are well-formed for all modes and sizes', () => {
    for (const p of postcards) {
      for (const size of ['6x4', 'a6']) {
        for (const mode of ['bespoke', 'template']) {
          for (const fn of [renderFrontSvg, renderBackSvg, renderSheetSvg]) {
            const svg = fn(p, { size, mode, forExport: true });
            assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), fn.name);
            assert.ok(svg.trim().endsWith('</svg>'), fn.name);
            assert.ok(wellFormed(svg), fn.name + ' ' + p.entityId + ' ' + size + ' ' + mode);
          }
        }
      }
    }
  });
  it('sheet labels FRONT and BACK and carries crop marks and a cut guide', () => {
    const sheet = renderSheetSvg(bir, { forExport: true });
    assert.ok(sheet.includes('>FRONT<'));
    assert.ok(sheet.includes('>BACK<'));
    assert.equal((sheet.match(/class="crop-marks"/g) || []).length, 2);
    assert.ok(sheet.includes('class="cut-guide"'));
    const sp = sheetPixelSize('6x4'); assert.deepEqual(dims(sheet), { w: sp.width, h: sp.height });
  });
  it('is deterministic', () => {
    assert.equal(renderBackSvg(bir, { mode: 'template', size: 'a6' }), renderBackSvg(bir, { mode: 'template', size: 'a6' }));
    assert.equal(renderSheetSvg(bir), renderSheetSvg(bir));
  });
  it('escapes XML special characters', () => {
    const odd = { ...bir, name: 'A & B <c>', back: { ...bir.back, inscription: 'Tom & "Jerry" <3' } };
    assert.ok(wellFormed(renderBackSvg(odd)));
    assert.ok(wellFormed(renderFrontSvg(odd)));
  });
});

describe('print document', () => {
  it('has two pages at exact physical size with crop marks', () => {
    const doc = renderPrintDocument(bir, { size: '6x4' });
    assert.ok(doc.includes('@page { size: 6in 4in; margin: 0; }'));
    assert.equal((doc.match(/class="sheet"/g) || []).length, 2);
    assert.ok(doc.indexOf('data-side="front"') < doc.indexOf('data-side="back"'));
    assert.equal((doc.match(/class="crop-marks"/g) || []).length, 2);
    const a6 = renderPrintDocument(bir, { size: 'a6', mode: 'template' });
    assert.ok(a6.includes('@page { size: 148mm 105mm; margin: 0; }'));
    assert.ok(a6.includes('mode-template'));
  });
  it('names export files by mode, side and size', () => {
    assert.equal(exportFilename(bir, 'back', { size: 'a6', mode: 'template' }, 'svg'), 'postcard-bir-kangra-valley-coloured-template-back-a6.svg');
    assert.equal(exportFilename(bir, 'front', {}, 'png'), 'postcard-bir-kangra-valley-bespoke-front-6x4.png');
  });
});

describe('wrapText', () => {
  it('wraps on word boundaries', () => {
    assert.deepEqual(wrapText('one two three four', 8), ['one two', 'three', 'four']);
  });
});
