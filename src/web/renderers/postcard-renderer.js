import {
  generatePostcardSchema,
  updatePageMeta,
  updatePageSchema
} from '../utils/schema-generator.js';
import { favoritesManager } from '../utils/favorites-manager.js';
import {
  POSTCARD_SIZES,
  DEFAULT_SIZE,
  BESPOKE_BADGE,
  getSize,
  isBespoke,
  renderFrontSvg,
  renderBackSvg,
  renderSheetSvg,
  renderPrintDocument,
  sheetPixelSize,
  exportFilename
} from '../postcard-export.js';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Thumbnail / artwork SVG (bespoke front at the default 6×4 size). */
export function renderPostcardSvg(postcard) {
  return renderFrontSvg(postcard, { size: DEFAULT_SIZE, mode: 'bespoke' });
}

function bespokeBadge(postcard, extraClass = '') {
  if (!isBespoke(postcard)) return '';
  return '<span class="postcard-bespoke-badge ' + extraClass + '" title="Bespoke edition · Available from kaaro">' + BESPOKE_BADGE + '</span>';
}

export function renderPostcardCard(postcard) {
  const filterTokens = [
    ...(postcard.genre || []),
    ...(postcard.keywords || []),
    postcard.series || '',
    postcard.location?.region || ''
  ].filter(Boolean);
  const id = escapeHtml(postcard.entityId);

  return '<article class="entity-card postcard-grid-card" data-id="' + id + '"'
    + ' data-genres="' + escapeHtml(filterTokens.join(',')) + '"'
    + ' onclick="window.location.hash=\'/postcard/' + id + '\'" style="cursor: pointer;">'
    + '<div class="postcard-thumb-wrap">'
    + renderPostcardSvg(postcard)
    + bespokeBadge(postcard, 'postcard-bespoke-badge-thumb')
    + '<span class="postcard-stamp-chip">' + escapeHtml(postcard.back?.postmarkDate || postcard.dateCreated || '') + '</span>'
    + '</div>'
    + '<div class="postcard-card-body">'
    + '<div class="postcard-card-meta-row"><span class="postcard-loc-label">📍 ' + escapeHtml(postcard.location?.name || '') + ', ' + escapeHtml(postcard.location?.region || '') + '</span></div>'
    + '<h3 class="entity-name" style="margin-bottom: 0.35rem;">' + escapeHtml(postcard.name) + '</h3>'
    + '<p class="postcard-card-excerpt">“' + escapeHtml(postcard.back?.inscription || '') + '”</p>'
    + '<div class="entity-tags" style="margin-top: auto; padding-top: 0.75rem;">'
    + (isBespoke(postcard) ? '<span class="tag postcard-bespoke-tag">Bespoke edition · Available from kaaro</span>' : '')
    + (postcard.series ? '<span class="tag tag-accent">' + escapeHtml(postcard.series) + '</span>' : '')
    + (postcard.keywords || []).slice(0, 2).map(k => '<span class="tag">#' + escapeHtml(k) + '</span>').join('')
    + '</div></div></article>';
}

// ---------- client-side export helpers ----------

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Rasterise an SVG string to a PNG blob at exact pixel dimensions. */
export function svgToPngBlob(svg, width, height) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(blob => {
          URL.revokeObjectURL(url);
          blob ? resolve(blob) : reject(new Error('PNG encoding failed'));
        }, 'image/png');
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('SVG could not be rasterised')); };
    img.src = url;
  });
}

function printDocument(html) {
  let frame = document.getElementById('postcard-print-frame');
  if (frame) frame.remove();
  frame = document.createElement('iframe');
  frame.id = 'postcard-print-frame';
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('tabindex', '-1');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();
  const run = () => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch (err) {
      console.error('Print failed', err);
    }
  };
  const fonts = doc.fonts?.ready || Promise.resolve();
  fonts.then(() => setTimeout(run, 120));
}

export function renderPostcardDetail(mainContent, postcard) {
  updatePageMeta({
    title: postcard.name + ' — Postcards',
    description: postcard.subtitle || postcard.front?.scene || postcard.name
  });
  updatePageSchema(generatePostcardSchema(postcard));

  const isFavorite = favoritesManager.isFavorite(postcard.entityId);
  const state = { view: 'split', mode: 'bespoke', size: DEFAULT_SIZE, format: 'png' };
  const bespoke = isBespoke(postcard);

  const sizeButtons = Object.values(POSTCARD_SIZES).map(s =>
    '<button type="button" class="postcard-toggle-btn' + (s.id === state.size ? ' active' : '') + '" data-size="' + s.id + '" aria-pressed="' + (s.id === state.size) + '">' + escapeHtml(s.label) + '</button>'
  ).join('');

  mainContent.innerHTML = '<div class="bloomberg-detail postcard-detail animate-fade-in">'
    + '<div class="terminal-header">'
    + '<div class="terminal-breadcrumb">'
    + '<a href="#/" class="terminal-link">HOME</a><span class="terminal-separator">/</span>'
    + '<a href="#/explore/postcards" class="terminal-link">POSTCARDS</a><span class="terminal-separator">/</span>'
    + '<span class="terminal-current">' + escapeHtml(postcard.name.toUpperCase()) + '</span>'
    + '</div>'
    + '<div class="terminal-actions">'
    + '<div class="postcard-view-toggle" id="postcard-view-toggle" role="group" aria-label="Postcard view mode">'
    + '<button type="button" class="postcard-toggle-btn active" data-mode="split" aria-pressed="true">SPLIT</button>'
    + '<button type="button" class="postcard-toggle-btn" data-mode="front" aria-pressed="false">FRONT</button>'
    + '<button type="button" class="postcard-toggle-btn" data-mode="back" aria-pressed="false">BACK</button>'
    + '</div>'
    + '<button class="btn-bookmark ' + (isFavorite ? 'active' : '') + '" id="btn-bookmark" title="' + (isFavorite ? 'Remove from Favorites' : 'Add to Favorites') + '">'
    + (isFavorite ? '♥ Saved' : '♡ Save') + '</button>'
    + '</div></div>'

    + '<div class="postcard-edition-strip">'
    + (bespoke ? bespokeBadge(postcard) + '<span class="postcard-edition-text">Bespoke edition · Available from kaaro</span>' : '')
    + '<span class="postcard-edition-size" id="postcard-edition-size"></span>'
    + '</div>'

    + '<div class="postcard-stage mode-split" id="postcard-stage">'
    + '<div class="terminal-card postcard-face postcard-face-front">'
    + '<div class="terminal-card-header"><span id="postcard-front-label">FRONT // VISUAL SCENE</span>'
    + '<span class="terminal-card-meta">' + escapeHtml(postcard.front?.medium || 'POSTCARD') + '</span></div>'
    + '<div class="postcard-artwork-frame"><div class="postcard-face-canvas" id="postcard-front-canvas"></div></div>'
    + '<div class="postcard-front-caption">'
    + '<h1 class="postcard-title">' + escapeHtml(postcard.name) + '</h1>'
    + (postcard.subtitle ? '<p class="postcard-subtitle">' + escapeHtml(postcard.subtitle) + '</p>' : '')
    + '<p class="postcard-scene-desc" id="postcard-front-desc">' + escapeHtml(postcard.front?.scene || '') + '</p>'
    + '</div></div>'

    + '<div class="terminal-card postcard-face postcard-face-back">'
    + '<div class="terminal-card-header"><span id="postcard-back-label">BACK // POSTMARK &amp; NOTE</span>'
    + '<span class="terminal-card-meta">' + escapeHtml(postcard.location?.postmark || '') + '</span></div>'
    + '<div class="postcard-artwork-frame postcard-back-frame"><div class="postcard-face-canvas" id="postcard-back-canvas"></div></div>'
    + '<div class="postcard-front-caption postcard-back-caption" id="postcard-back-caption"></div>'
    + '</div></div>'

    + '<section class="terminal-card postcard-print-panel" id="postcard-print-panel" aria-labelledby="postcard-print-title">'
    + '<div class="terminal-card-header"><span id="postcard-print-title">PRINT &amp; DOWNLOAD</span>'
    + '<span class="terminal-card-meta">FRONT + BACK · 300 DPI</span></div>'
    + '<div class="postcard-print-body">'
    + '<div class="postcard-print-options">'
    + '<div class="postcard-print-option"><span class="postcard-meta-key" id="lbl-content">CONTENT</span>'
    + '<div class="postcard-view-toggle" id="postcard-content-toggle" role="group" aria-labelledby="lbl-content">'
    + '<button type="button" class="postcard-toggle-btn active" data-content="bespoke" aria-pressed="true">BESPOKE POSTCARD</button>'
    + '<button type="button" class="postcard-toggle-btn" data-content="template" aria-pressed="false">COLOURED EMPTY TEMPLATE</button>'
    + '</div></div>'
    + '<div class="postcard-print-option"><span class="postcard-meta-key" id="lbl-size">PRINT SIZE</span>'
    + '<div class="postcard-view-toggle" id="postcard-size-toggle" role="group" aria-labelledby="lbl-size">' + sizeButtons + '</div></div>'
    + '<div class="postcard-print-option"><span class="postcard-meta-key" id="lbl-format">DOWNLOAD FORMAT</span>'
    + '<div class="postcard-view-toggle" id="postcard-format-toggle" role="group" aria-labelledby="lbl-format">'
    + '<button type="button" class="postcard-toggle-btn active" data-format="png" aria-pressed="true">PNG · 300 DPI</button>'
    + '<button type="button" class="postcard-toggle-btn" data-format="svg" aria-pressed="false">SVG · VECTOR</button>'
    + '</div></div>'
    + '</div>'
    + '<p class="postcard-print-summary" id="postcard-print-summary" aria-live="polite"></p>'
    + '<div class="postcard-print-actions">'
    + '<button type="button" class="btn btn-primary postcard-action-btn" id="btn-print-postcard">🖨 Print Front &amp; Back</button>'
    + '<button type="button" class="btn btn-secondary postcard-action-btn" id="btn-dl-front">↓ Download Front</button>'
    + '<button type="button" class="btn btn-secondary postcard-action-btn" id="btn-dl-back">↓ Download Back</button>'
    + '<button type="button" class="btn btn-secondary postcard-action-btn" id="btn-dl-sheet">↓ Download Front + Back Sheet</button>'
    + '</div>'
    + '<p class="postcard-print-note">Printing opens a two-page layout — page 1 front, page 2 back — at the exact chosen size with hairline crop marks. Choose “Actual size” / 100% scale in the print dialog. The coloured empty template keeps this postcard’s palette and frame, with a blank front and a writable back.</p>'
    + '<p class="postcard-print-status" id="postcard-print-status" role="status" aria-live="polite"></p>'
    + '</div></section>'

    + '<div class="terminal-card" style="margin-top: 1.5rem;">'
    + '<div class="terminal-card-header"><span>POSTCARD METADATA</span>'
    + '<span class="terminal-card-meta">' + escapeHtml(postcard.entityId) + '</span></div>'
    + '<div class="postcard-meta-grid">'
    + '<div class="postcard-meta-cell"><span class="postcard-meta-key">SERIES</span><span class="postcard-meta-val">' + escapeHtml(postcard.series || '—') + '</span></div>'
    + '<div class="postcard-meta-cell"><span class="postcard-meta-key">REGION</span><span class="postcard-meta-val">' + escapeHtml(postcard.location?.region || '—') + '</span></div>'
    + '<div class="postcard-meta-cell"><span class="postcard-meta-key">ERA</span><span class="postcard-meta-val">' + escapeHtml(postcard.era || '—') + '</span></div>'
    + '<div class="postcard-meta-cell"><span class="postcard-meta-key">DATE</span><span class="postcard-meta-val">' + escapeHtml(postcard.dateCreated || '—') + '</span></div>'
    + '<div class="postcard-meta-cell"><span class="postcard-meta-key">EDITION</span><span class="postcard-meta-val">' + (bespoke ? 'Bespoke · kaaro' : '—') + '</span></div>'
    + '<div class="postcard-meta-cell"><span class="postcard-meta-key">FORMAT</span><span class="postcard-meta-val" id="postcard-meta-format"></span></div>'
    + '<div class="postcard-meta-cell"><span class="postcard-meta-key">RATIO</span><span class="postcard-meta-val" id="postcard-meta-ratio"></span></div>'
    + '<div class="postcard-meta-cell"><span class="postcard-meta-key">PRINT FILE</span><span class="postcard-meta-val" id="postcard-meta-px"></span></div>'
    + '</div>'
    + ((postcard.keywords?.length || 0) > 0
      ? '<div style="padding: 0 1.25rem 1.25rem; display: flex; flex-wrap: wrap; gap: 0.5rem;">' + postcard.keywords.map(k => '<span class="tag">#' + escapeHtml(k) + '</span>').join('') + '</div>'
      : '')
    + '</div></div>';

  const $ = (id) => document.getElementById(id);
  const status = (msg) => { const el = $('postcard-print-status'); if (el) el.textContent = msg; };

  function setPressed(group, attr, value) {
    group.querySelectorAll('.postcard-toggle-btn').forEach(b => {
      const on = b.getAttribute(attr) === value;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function refresh() {
    const size = getSize(state.size);
    const opts = { size: state.size, mode: state.mode };
    const frontCanvas = $('postcard-front-canvas');
    const backCanvas = $('postcard-back-canvas');
    frontCanvas.innerHTML = renderFrontSvg(postcard, opts);
    backCanvas.innerHTML = renderBackSvg(postcard, opts);
    for (const c of [frontCanvas, backCanvas]) {
      c.style.aspectRatio = size.unitsW + ' / ' + size.unitsH;
      c.dataset.size = size.id;
    }
    const template = state.mode === 'template';
    $('postcard-front-label').textContent = template ? 'FRONT // COLOURED EMPTY TEMPLATE' : 'FRONT // VISUAL SCENE';
    $('postcard-back-label').textContent = template ? 'BACK // BLANK WRITABLE TEMPLATE' : 'BACK // POSTMARK & NOTE';
    $('postcard-front-desc').textContent = template
      ? 'A blank front in this postcard’s signature palette and archival frame — ready for your own sketch, photo or note.'
      : (postcard.front?.scene || '');
    $('postcard-back-caption').innerHTML = template
      ? '<p class="postcard-scene-desc">A colour-matched empty back: divider, perforated stamp box, airmail rule and blank address lines, ready to write on.</p>'
      : '<p class="postcard-scene-desc">' + (bespoke ? '<strong class="postcard-imprint-inline">Bespoke edition · Available from kaaro</strong> · ' : '') + escapeHtml(size.short) + '</p>'
        + (postcard.back?.inscription ? '<p class="postcard-scene-desc postcard-back-quote">“' + escapeHtml(postcard.back.inscription) + '”</p>' : '');
    $('postcard-edition-size').textContent = size.short + ' · ' + (size.id === 'a6' ? 'ISO A6' : 'STANDARD 3:2');
    $('postcard-meta-format').textContent = size.id === 'a6' ? 'ISO A6 · ' + size.widthMm + ' × ' + size.heightMm + ' mm' : '6 × 4 in · 152 × 102 mm';
    $('postcard-meta-ratio').textContent = size.id === 'a6' ? '148 : 105 (≈1.41 : 1)' : '3 : 2';
    $('postcard-meta-px').textContent = size.pxWidth + ' × ' + size.pxHeight + ' px @ 300 DPI';
    const sheet = sheetPixelSize(size.id);
    $('postcard-print-summary').textContent = (template ? 'Coloured empty template' : 'Bespoke postcard')
      + ' · ' + size.label + ' · front & back ' + size.pxWidth + ' × ' + size.pxHeight + ' px · sheet ' + sheet.width + ' × ' + sheet.height + ' px @ 300 DPI';
  }

  $('postcard-view-toggle').addEventListener('click', (e) => {
    const btn = e.target.closest('.postcard-toggle-btn');
    if (!btn) return;
    state.view = btn.getAttribute('data-mode');
    setPressed($('postcard-view-toggle'), 'data-mode', state.view);
    const stage = $('postcard-stage');
    stage.classList.remove('mode-split', 'mode-front', 'mode-back');
    stage.classList.add('mode-' + state.view);
  });

  $('postcard-content-toggle').addEventListener('click', (e) => {
    const btn = e.target.closest('.postcard-toggle-btn');
    if (!btn) return;
    state.mode = btn.getAttribute('data-content');
    setPressed($('postcard-content-toggle'), 'data-content', state.mode);
    refresh();
  });

  $('postcard-size-toggle').addEventListener('click', (e) => {
    const btn = e.target.closest('.postcard-toggle-btn');
    if (!btn) return;
    state.size = btn.getAttribute('data-size');
    setPressed($('postcard-size-toggle'), 'data-size', state.size);
    refresh();
  });

  $('postcard-format-toggle').addEventListener('click', (e) => {
    const btn = e.target.closest('.postcard-toggle-btn');
    if (!btn) return;
    state.format = btn.getAttribute('data-format');
    setPressed($('postcard-format-toggle'), 'data-format', state.format);
  });

  $('btn-print-postcard').addEventListener('click', () => {
    printDocument(renderPrintDocument(postcard, { size: state.size, mode: state.mode }));
    status('Print layout prepared: page 1 front, page 2 back at ' + getSize(state.size).label + '.');
  });

  async function download(side) {
    const opts = { size: state.size, mode: state.mode };
    const size = getSize(state.size);
    const svg = side === 'front' ? renderFrontSvg(postcard, { ...opts, forExport: true })
      : side === 'back' ? renderBackSvg(postcard, { ...opts, forExport: true })
      : renderSheetSvg(postcard, { ...opts, forExport: true });
    const name = exportFilename(postcard, side === 'sheet' ? 'front-back-sheet' : side, opts, state.format);
    try {
      if (state.format === 'svg') {
        triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), name);
      } else {
        const px = side === 'sheet' ? sheetPixelSize(size.id) : { width: size.pxWidth, height: size.pxHeight };
        const blob = await svgToPngBlob(svg, px.width, px.height);
        triggerDownload(blob, name);
      }
      status('Downloaded ' + name);
    } catch (err) {
      console.error(err);
      status('Download failed: ' + err.message);
    }
  }

  $('btn-dl-front').addEventListener('click', () => download('front'));
  $('btn-dl-back').addEventListener('click', () => download('back'));
  $('btn-dl-sheet').addEventListener('click', () => download('sheet'));

  const bookmarkBtn = $('btn-bookmark');
  bookmarkBtn.addEventListener('click', () => {
    const added = favoritesManager.toggle({
      id: postcard.entityId,
      name: postcard.name,
      type: 'postcard',
      author: (postcard.location?.name || '') + ', ' + (postcard.location?.region || '')
    });
    bookmarkBtn.classList.toggle('active', added);
    bookmarkBtn.textContent = added ? '♥ Saved' : '♡ Save';
    bookmarkBtn.title = added ? 'Remove from Favorites' : 'Add to Favorites';
  });

  refresh();
}
