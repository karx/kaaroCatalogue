/**
 * postcard-export.js — pure, deterministic postcard SVG generators.
 *
 * No DOM access: every function takes a postcard entity and returns SVG markup,
 * so it runs in the browser and under node --test alike.
 *
 * Coordinate system: 1 SVG unit = 0.1 mm.
 *   6×4 in  → 152.4 × 101.6 mm → viewBox 0 0 1524 1016 → 1800 × 1200 px @300 DPI
 *   A6      → 148 × 105 mm     → viewBox 0 0 1480 1050 → 1748 × 1240 px @300 DPI
 */

export const PRINT_DPI = 300;

export const POSTCARD_SIZES = {
  '6x4': {
    id: '6x4',
    label: '6×4 in (152×102 mm)',
    short: '6 × 4 IN · 152 × 102 MM',
    widthMm: 152.4,
    heightMm: 101.6,
    cssWidth: '6in',
    cssHeight: '4in',
    pxWidth: 1800,
    pxHeight: 1200,
    unitsW: 1524,
    unitsH: 1016
  },
  a6: {
    id: 'a6',
    label: 'A6 (148×105 mm)',
    short: 'A6 · 148 × 105 MM',
    widthMm: 148,
    heightMm: 105,
    cssWidth: '148mm',
    cssHeight: '105mm',
    pxWidth: 1748,
    pxHeight: 1240,
    unitsW: 1480,
    unitsH: 1050
  }
};

export const DEFAULT_SIZE = '6x4';
export const CONTENT_MODES = ['bespoke', 'template'];

export const BESPOKE_BADGE = 'BESPOKE · KAARO';
export const BESPOKE_IMPRINT = 'BESPOKE EDITION · AVAILABLE FROM KAARO';

const MONO = "'JetBrains Mono', 'Courier New', monospace";
const SERIF = "'Fraunces', Georgia, 'Times New Roman', serif";
const LINEN = '#fbf8f1';
const INK = '#1f1c18';
const INK_MUTED = '#61594d';
const COBALT = '#1d4ed8';
const CRIMSON = '#b42318';

export function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getSize(sizeId = DEFAULT_SIZE) {
  return POSTCARD_SIZES[sizeId] || POSTCARD_SIZES[DEFAULT_SIZE];
}

export function isBespoke(postcard) {
  return postcard?.bespokeBy === 'kaaro' || postcard?.edition === 'bespoke-kaaro';
}

export function paletteOf(postcard) {
  const p = Array.isArray(postcard?.palette) && postcard.palette.length >= 4
    ? postcard.palette
    : ['#101828', '#ff6b35', '#f9ca24', '#23395d'];
  return { bg: p[0], accent: p[1], gold: p[2], mid: p[3] };
}

// ---------- colour helpers ----------
function hexToRgb(hex) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(rgb) {
  return '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}
function luminance(hex) {
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrastRatio(a, b) {
  const L1 = luminance(a), L2 = luminance(b);
  return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
}
function bestInk(bg, a, b) {
  return contrastRatio(a, bg) >= contrastRatio(b, bg) ? a : b;
}

/** Light, writable, palette-tinted stock for the coloured empty template. */
export function templateStock(postcard) {
  const { bg, accent, mid } = paletteOf(postcard);
  const paper = mix(bg, '#fbf7ee', 0.88);
  return {
    paper,
    frame: mix(mid, bg, 0.25),
    rule: mix(accent, bg, 0.15),
    ruleSoft: mix(accent, paper, 0.55),
    ink: bestInk(paper, mix(bg, '#000000', 0.2), INK),
    stampInk: bestInk(paper, mix(accent, '#000000', 0.3), mix(mid, '#000000', 0.3))
  };
}

// ---------- text helpers ----------
export function wrapText(text, maxChars) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

function svgOpen(size, cls, label, forExport) {
  const dims = forExport ? ' width="' + size.pxWidth + '" height="' + size.pxHeight + '"' : '';
  return '<svg xmlns="http://www.w3.org/2000/svg" class="' + cls + '" viewBox="0 0 ' + size.unitsW + ' ' + size.unitsH + '"' + dims + ' preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + escapeXml(label) + '">';
}

function inwardCropMarks(w, h, len = 30, inset = 6) {
  const L = [];
  for (const [cx, cy, dx, dy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) {
    L.push('<line x1="' + (cx + dx * inset) + '" y1="' + (cy + dy * (inset + 4)) + '" x2="' + (cx + dx * (inset + len)) + '" y2="' + (cy + dy * (inset + 4)) + '"/>');
    L.push('<line x1="' + (cx + dx * (inset + 4)) + '" y1="' + (cy + dy * inset) + '" x2="' + (cx + dx * (inset + 4)) + '" y2="' + (cy + dy * (inset + len)) + '"/>');
  }
  return '<g class="crop-marks" fill="none">' + L.join('') + '</g>';
}

function cropMarks(x, y, w, h, len = 40, gap = 12, color = '#1f1c18') {
  const L = [];
  const corners = [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]];
  for (const [cx, cy, dx, dy] of corners) {
    L.push('<line x1="' + (cx + dx * gap) + '" y1="' + cy + '" x2="' + (cx + dx * (gap + len)) + '" y2="' + cy + '" stroke="' + color + '" stroke-width="2"/>');
    L.push('<line x1="' + cx + '" y1="' + (cy + dy * gap) + '" x2="' + cx + '" y2="' + (cy + dy * (gap + len)) + '" stroke="' + color + '" stroke-width="2"/>');
  }
  return '<g class="crop-marks">' + L.join('') + '</g>';
}

// ---------- motif scenes (drawn in a 600 × 400 space) ----------
export function renderMotifScene(postcard) {
  const { bg, accent, gold, mid } = paletteOf(postcard);
  const motif = postcard.motif || 'mountain-dusk';
  let scene = '';
  switch (motif) {
    case 'mountain-dusk':
      scene = `
        <circle cx="430" cy="112" r="46" fill="${gold}" opacity="0.9"/>
        <circle cx="430" cy="112" r="70" fill="${accent}" opacity="0.2"/>
        <path d="M0 290 L110 175 L205 235 L330 130 L455 215 L540 165 L600 220 L600 400 L0 400 Z" fill="${mid}"/>
        <path d="M0 330 L145 230 L265 285 L395 210 L515 275 L600 245 L600 400 L0 400 Z" fill="${bg}" opacity="0.92"/>
        <path d="M120 110 Q145 96 170 110" stroke="${accent}" stroke-width="3" fill="none"/>
        <path d="M145 110 L145 124" stroke="${gold}" stroke-width="1.5"/>
        <path d="M220 88 Q238 78 256 88" stroke="${gold}" stroke-width="2.5" fill="none"/>
        <line x1="25" y1="350" x2="210" y2="335" stroke="${accent}" stroke-width="1.5" stroke-dasharray="6 5" opacity="0.8"/>
      `;
      break;
    case 'archway-dawn':
      scene = `
        <circle cx="300" cy="155" r="54" fill="${gold}" opacity="0.85"/>
        <rect x="85" y="130" width="22" height="190" fill="${mid}"/>
        <rect x="493" y="130" width="22" height="190" fill="${mid}"/>
        <polygon points="85,130 96,105 107,130" fill="${accent}"/>
        <polygon points="493,130 504,105 515,130" fill="${accent}"/>
        <path d="M165 320 L165 185 Q300 95 435 185 L435 320 Z" fill="${bg}" stroke="${accent}" stroke-width="3"/>
        <path d="M205 320 L205 210 Q300 145 395 210 L395 320 Z" fill="${mid}" opacity="0.65"/>
        <rect x="0" y="320" width="600" height="80" fill="${bg}"/>
        <line x1="0" y1="320" x2="600" y2="320" stroke="${accent}" stroke-width="2"/>
      `;
      break;
    case 'river-ghats':
      scene = `
        <circle cx="465" cy="98" r="34" fill="${gold}" opacity="0.9"/>
        <rect x="0" y="255" width="600" height="145" fill="${mid}" opacity="0.65"/>
        <path d="M0 170 L180 170 L180 200 L260 200 L260 230 L340 230 L340 260 L0 260 Z" fill="${bg}" stroke="${accent}" stroke-width="2"/>
        <rect x="45" y="105" width="65" height="65" fill="${mid}" stroke="${gold}" stroke-width="1.5"/>
        <polygon points="40,105 77.5,72 115,105" fill="${accent}"/>
        <line x1="120" y1="285" x2="290" y2="285" stroke="${gold}" stroke-width="2" opacity="0.8"/>
        <line x1="170" y1="312" x2="430" y2="312" stroke="${accent}" stroke-width="2" opacity="0.7"/>
        <line x1="230" y1="340" x2="510" y2="340" stroke="${gold}" stroke-width="1.5" opacity="0.6"/>
        <circle cx="210" cy="272" r="4" fill="${gold}"/>
        <circle cx="320" cy="296" r="3.5" fill="${gold}"/>
        <circle cx="410" cy="280" r="4" fill="${accent}"/>
      `;
      break;
    case 'jharokha-grid':
      scene = `
        <rect x="40" y="45" width="520" height="310" fill="${mid}" opacity="0.35" stroke="${accent}" stroke-width="2"/>
        ${[0, 1, 2, 3, 4].map(col => [0, 1, 2].map(row => {
          const x = 72 + col * 96;
          const y = 72 + row * 92;
          return `<path d="M${x} ${y+64} L${x} ${y+26} Q${x+34} ${y-4} ${x+68} ${y+26} L${x+68} ${y+64} Z" fill="${bg}" stroke="${row % 2 === 0 ? gold : accent}" stroke-width="2"/>
            <line x1="${x+34}" y1="${y+12}" x2="${x+34}" y2="${y+64}" stroke="${accent}" stroke-width="1" opacity="0.5"/>
            <line x1="${x}" y1="${y+42}" x2="${x+68}" y2="${y+42}" stroke="${gold}" stroke-width="1" opacity="0.5"/>`;
        }).join('')).join('')}
      `;
      break;
    case 'root-bridge':
      scene = `
        <rect x="0" y="295" width="600" height="105" fill="${mid}" opacity="0.65"/>
        <path d="M0 130 C160 270, 440 270, 600 130" stroke="${accent}" stroke-width="7" fill="none"/>
        <path d="M0 175 C175 295, 425 295, 600 175" stroke="${gold}" stroke-width="5" fill="none" opacity="0.9"/>
        <path d="M0 215 C180 310, 420 310, 600 215" stroke="${accent}" stroke-width="3" fill="none" opacity="0.7"/>
        ${[110, 175, 240, 300, 360, 425, 490].map(x => `<line x1="${x}" y1="185" x2="${x}" y2="270" stroke="${gold}" stroke-width="1.5" opacity="0.55"/>`).join('')}
        <line x1="90" y1="335" x2="270" y2="335" stroke="${accent}" stroke-width="2" opacity="0.5"/>
        <line x1="310" y1="360" x2="500" y2="360" stroke="${gold}" stroke-width="1.5" opacity="0.5"/>
      `;
      break;
    case 'granite-boulders':
      scene = `
        <circle cx="135" cy="105" r="42" fill="${gold}" opacity="0.88"/>
        <ellipse cx="165" cy="295" rx="120" ry="72" fill="${mid}"/>
        <ellipse cx="385" cy="285" rx="145" ry="86" fill="${mid}" opacity="0.85"/>
        <ellipse cx="315" cy="195" rx="76" ry="52" fill="${accent}" opacity="0.82"/>
        <ellipse cx="475" cy="225" rx="64" ry="44" fill="${bg}" stroke="${gold}" stroke-width="2"/>
        <rect x="0" y="330" width="600" height="70" fill="${bg}"/>
        <line x1="0" y1="330" x2="600" y2="330" stroke="${accent}" stroke-width="2"/>
      `;
      break;
    case 'coastal-nets':
    default:
      scene = `
        <circle cx="455" cy="118" r="40" fill="${gold}" opacity="0.88"/>
        <rect x="0" y="278" width="600" height="122" fill="${mid}" opacity="0.65"/>
        <line x1="95" y1="310" x2="265" y2="115" stroke="${accent}" stroke-width="4"/>
        <line x1="150" y1="310" x2="265" y2="115" stroke="${gold}" stroke-width="2.5"/>
        <line x1="265" y1="115" x2="365" y2="255" stroke="${accent}" stroke-width="2"/>
        <path d="M210 215 Q295 290 385 240" stroke="${gold}" stroke-width="2" fill="none" stroke-dasharray="5 4"/>
        <line x1="40" y1="318" x2="540" y2="318" stroke="${accent}" stroke-width="1.5" opacity="0.6"/>
        <line x1="120" y1="348" x2="470" y2="348" stroke="${gold}" stroke-width="1.5" opacity="0.45"/>
      `;
      break;
  }


  return scene;
}

function artworkBody(postcard) {
  const { bg, gold } = paletteOf(postcard);
  const postmark = escapeXml(postcard.location?.postmark || 'INDIA POST');
  const hLines = [80, 160, 240, 320].map(y => '<line x1="0" y1="' + y + '" x2="600" y2="' + y + '" stroke="#ffffff" stroke-width="0.5"/>').join('');
  const vLines = [120, 240, 360, 480].map(x => '<line x1="' + x + '" y1="0" x2="' + x + '" y2="400" stroke="#ffffff" stroke-width="0.5"/>').join('');
  return '<rect width="600" height="400" fill="' + bg + '"/>'
    + '<g opacity="0.14">' + hLines + vLines + '</g>'
    + renderMotifScene(postcard)
    + '<rect x="14" y="14" width="572" height="372" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="1.5"/>'
    + '<text x="30" y="42" fill="#ffffff" fill-opacity="0.72" font-family="Courier New, monospace" font-size="12" letter-spacing="2">' + postmark + '</text>'
    + '<text x="570" y="376" text-anchor="end" fill="' + gold + '" fill-opacity="0.88" font-family="Courier New, monospace" font-size="11" letter-spacing="1.5">' + escapeXml(String(postcard.series || 'POSTCARD').toUpperCase()) + '</text>';
}

/**
 * Place 3:2 artwork inside the card. For 6×4 it fills exactly; for A6 (slightly
 * taller) the artwork is scaled uniformly to the card width and centred, with
 * the postcard's own background colour filling the bands — never distorted.
 */
function placeArtwork(inner, size, bg) {
  const s = size.unitsW / 600;
  const drawnH = 400 * s;
  const dy = (size.unitsH - drawnH) / 2;
  return '<rect width="' + size.unitsW + '" height="' + size.unitsH + '" fill="' + bg + '"/>'
    + '<g transform="translate(0 ' + dy.toFixed(3) + ') scale(' + s.toFixed(5) + ')">' + inner + '</g>';
}

function templateFrontBody(postcard, size) {
  const t = templateStock(postcard);
  const { accent, gold, mid } = paletteOf(postcard);
  const W = size.unitsW, H = size.unitsH;
  let stripes = '';
  for (let i = 0, x = 0; x < W; i++, x += 48) {
    stripes += '<rect x="' + x + '" y="0" width="24" height="26" fill="' + (i % 2 ? gold : accent) + '"/>';
    stripes += '<rect x="' + x + '" y="' + (H - 26) + '" width="24" height="26" fill="' + (i % 2 ? accent : gold) + '"/>';
  }
  const cx = W / 2, cy = H / 2;
  return '<rect width="' + W + '" height="' + H + '" fill="' + t.paper + '"/>'
    + '<rect x="0" y="0" width="' + W + '" height="26" fill="' + mid + '"/>'
    + '<rect x="0" y="' + (H - 26) + '" width="' + W + '" height="26" fill="' + mid + '"/>'
    + '<g>' + stripes + '</g>'
    + '<rect x="56" y="70" width="' + (W - 112) + '" height="' + (H - 140) + '" fill="none" stroke="' + t.frame + '" stroke-width="4"/>'
    + '<rect x="72" y="86" width="' + (W - 144) + '" height="' + (H - 172) + '" fill="none" stroke="' + t.rule + '" stroke-width="1.6" stroke-dasharray="10 8" opacity="0.8"/>'
    + '<g stroke="' + t.ruleSoft + '" stroke-width="2">'
    + '<line x1="' + (cx - 26) + '" y1="' + cy + '" x2="' + (cx + 26) + '" y2="' + cy + '"/>'
    + '<line x1="' + cx + '" y1="' + (cy - 26) + '" x2="' + cx + '" y2="' + (cy + 26) + '"/>'
    + '</g>';
}

/**
 * Front face SVG.
 * opts: { size?: '6x4'|'a6', mode?: 'bespoke'|'template', forExport?: boolean }
 */
export function renderFrontSvg(postcard, opts = {}) {
  const size = getSize(opts.size);
  const mode = opts.mode === 'template' ? 'template' : 'bespoke';
  const { bg } = paletteOf(postcard);
  const label = mode === 'template'
    ? postcard.name + ' — coloured empty template, front, ' + size.label
    : postcard.name + ' — front, ' + size.label;
  const open = svgOpen(size, 'postcard-svg postcard-face-svg postcard-front-svg mode-' + mode, label, !!opts.forExport);
  const body = mode === 'template'
    ? templateFrontBody(postcard, size)
    : placeArtwork(artworkBody(postcard), size, bg);
  return open + body + '\n</svg>';
}

function airmailRule(x, y, w, h, c1, c2) {
  const seg = h * 1.6;
  let parts = '';
  for (let i = 0, px = x; px < x + w; i++, px += seg) {
    parts += '<rect x="' + px.toFixed(1) + '" y="' + y + '" width="' + Math.min(seg, x + w - px).toFixed(1) + '" height="' + h + '" fill="' + (i % 2 ? c2 : c1) + '"/>';
  }
  return '<g class="airmail-rule">' + parts + '</g>';
}

function stampBox(x, y, w, h, stroke, fill, text, textColor) {
  const lines = String(text || '').split('•').map(s => s.trim()).filter(Boolean);
  const fs = Math.min(24, w / 5.2);
  const startY = y + h / 2 - ((lines.length - 1) * fs * 1.25) / 2 + fs * 0.35;
  let out = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>';
  out += lines.map((l, i) => '<text x="' + (x + w / 2) + '" y="' + (startY + i * fs * 1.25) + '" text-anchor="middle" font-family="' + MONO + '" font-size="' + fs + '" fill="' + textColor + '" letter-spacing="1">' + escapeXml(l) + '</text>').join('');
  return out;
}

function postmarkLines(text) {
  const t = String(text || '').trim();
  if (t.length <= 11) return [t];
  const parts = t.split(/\s+/);
  if (parts.length === 1) return [t];
  // balance into two lines
  let best = 1, diff = Infinity;
  for (let i = 1; i < parts.length; i++) {
    const d = Math.abs(parts.slice(0, i).join(' ').length - parts.slice(i).join(' ').length);
    if (d < diff) { diff = d; best = i; }
  }
  return [parts.slice(0, best).join(' '), parts.slice(best).join(' ')];
}

function postmarkRing(cx, cy, r, stroke, top, bottom) {
  const wx = cx - r - 56;
  return '<g transform="rotate(-10 ' + cx + ' ' + cy + ')">'
    + '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + stroke + '" stroke-width="2.5" stroke-dasharray="7 5"/>'
    + '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r - 9) + '" fill="none" stroke="' + stroke + '" stroke-width="1.2" opacity="0.7"/>'
    + postmarkLines(top).map((l, i, arr) => '<text x="' + cx + '" y="' + (cy - 8 + (i - (arr.length - 1) / 2) * 15 - 4) + '" text-anchor="middle" font-family="' + MONO + '" font-size="12.5" fill="' + stroke + '">' + escapeXml(l) + '</text>').join('')
    + '<text x="' + cx + '" y="' + (cy + 30) + '" text-anchor="middle" font-family="' + MONO + '" font-size="13" fill="' + stroke + '">' + escapeXml(bottom) + '</text>'
    + '<path d="M' + wx + ' ' + (cy - 14) + ' q 25 -10 50 0 M' + wx + ' ' + cy + ' q 25 -10 50 0 M' + wx + ' ' + (cy + 14) + ' q 25 -10 50 0" stroke="' + stroke + '" stroke-width="2" fill="none" opacity="0.75"/>'
    + '</g>';
}

function line(x1, y1, x2, y2, stroke, opacity, extra = '') {
  return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + stroke + '" stroke-opacity="' + opacity + '" stroke-width="1.6"' + extra + '/>';
}

/**
 * Back face SVG (postal side).
 * opts: { size?: '6x4'|'a6', mode?: 'bespoke'|'template', forExport?: boolean }
 */
export function renderBackSvg(postcard, opts = {}) {
  const size = getSize(opts.size);
  const mode = opts.mode === 'template' ? 'template' : 'bespoke';
  const W = size.unitsW, H = size.unitsH;
  const bespoke = isBespoke(postcard);
  const label = mode === 'template'
    ? postcard.name + ' — coloured empty template, back, ' + size.label
    : postcard.name + ' — back, ' + size.label;
  const open = svgOpen(size, 'postcard-svg postcard-face-svg postcard-back-svg mode-' + mode, label, !!opts.forExport);

  const dividerX = Math.round(W * 0.52);
  const footerY = H - 78;
  let body = '';

  if (mode === 'bespoke') {
    const b = postcard.back || {};
    const loc = postcard.location || {};
    body += '<rect width="' + W + '" height="' + H + '" fill="' + LINEN + '"/>';
    body += airmailRule(0, 0, W, 16, CRIMSON, COBALT);
    body += '<rect x="22" y="38" width="' + (W - 44) + '" height="' + (H - 60) + '" fill="none" stroke="' + INK + '" stroke-opacity="0.18" stroke-width="1.5"/>';
    body += '<text x="64" y="92" font-family="' + MONO + '" font-size="20" letter-spacing="4" fill="' + COBALT + '">POST CARD</text>';

    let y = 176;
    if (b.salutation) {
      body += '<text x="64" y="' + y + '" font-family="' + MONO + '" font-size="24" fill="' + CRIMSON + '">' + escapeXml(b.salutation) + '</text>';
      y += 60;
    }
    const maxChars = Math.floor((dividerX - 64 - 40) / 14.6);
    for (const l of wrapText(b.inscription || '', maxChars)) {
      body += '<text x="64" y="' + y + '" font-family="' + SERIF + '" font-style="italic" font-size="31" fill="' + INK + '">' + escapeXml(l) + '</text>';
      y += 46;
    }
    if (b.signoff) {
      body += '<text x="64" y="' + Math.min(y + 22, footerY - 26) + '" font-family="' + MONO + '" font-size="23" fill="' + INK_MUTED + '">' + escapeXml(b.signoff) + '</text>';
    }

    body += '<line x1="' + dividerX + '" y1="120" x2="' + dividerX + '" y2="' + (footerY - 22) + '" stroke="' + INK + '" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="10 8"/>';

    const rx = dividerX + 44;
    const stampW = 128, stampH = 150;
    const stampX = W - 64 - stampW, stampY = 70;
    body += stampBox(stampX, stampY, stampW, stampH, COBALT, '#eef1fb', b.stampLabel || 'INDIA • 15₹', COBALT);
    body += postmarkRing(stampX - 96, stampY + stampH / 2 + 6, 62, CRIMSON, loc.postmark || 'INDIA', b.postmarkDate || postcard.dateCreated || '');

    const addr = [
      loc.name || '',
      [loc.region, loc.country || 'India'].filter(Boolean).join(', '),
      loc.coordinates || ''
    ];
    let ay = Math.max(stampY + stampH + 130, Math.round(H * 0.5));
    for (const a of addr) {
      body += line(rx, ay + 12, W - 64, ay + 12, INK, 0.45);
      if (a) body += '<text x="' + (rx + 8) + '" y="' + ay + '" font-family="' + MONO + '" font-size="24" fill="' + INK + '">' + escapeXml(a) + '</text>';
      ay += 74;
    }

    body += line(64, footerY, W - 64, footerY, INK, 0.25);
    if (bespoke) {
      body += '<text class="kaaro-imprint" x="64" y="' + (footerY + 44) + '" font-family="' + MONO + '" font-size="20" letter-spacing="2.5" fill="' + CRIMSON + '">' + BESPOKE_IMPRINT + '</text>';
    }
    body += '<text class="size-imprint" x="' + (W - 64) + '" y="' + (footerY + 44) + '" text-anchor="end" font-family="' + MONO + '" font-size="20" letter-spacing="2" fill="' + INK_MUTED + '">' + size.short + '</text>';
  } else {
    const t = templateStock(postcard);
    body += '<rect width="' + W + '" height="' + H + '" fill="' + t.paper + '"/>';
    body += airmailRule(0, 0, W, 16, t.rule, t.frame);
    body += '<rect x="22" y="38" width="' + (W - 44) + '" height="' + (H - 60) + '" fill="none" stroke="' + t.frame + '" stroke-opacity="0.55" stroke-width="1.5"/>';
    body += '<text x="64" y="92" font-family="' + MONO + '" font-size="20" letter-spacing="4" fill="' + t.stampInk + '" opacity="0.85">POST CARD</text>';

    const left = 64, right = dividerX - 44;
    for (let y = 200; y < footerY - 30; y += 78) {
      body += '<line class="write-line" x1="' + left + '" y1="' + y + '" x2="' + right + '" y2="' + y + '" stroke="' + t.rule + '" stroke-opacity="0.55" stroke-width="1.6"/>';
    }

    body += '<line x1="' + dividerX + '" y1="120" x2="' + dividerX + '" y2="' + (footerY - 22) + '" stroke="' + t.frame + '" stroke-opacity="0.6" stroke-width="2" stroke-dasharray="10 8"/>';

    const stampW = 128, stampH = 150;
    const stampX = W - 64 - stampW, stampY = 70;
    body += stampBox(stampX, stampY, stampW, stampH, t.stampInk, 'none', '', t.stampInk);

    const rx = dividerX + 44;
    let ay = Math.max(stampY + stampH + 130, Math.round(H * 0.5));
    for (let i = 0; i < 3; i++) {
      body += '<line class="write-line" x1="' + rx + '" y1="' + (ay + 12) + '" x2="' + (W - 64) + '" y2="' + (ay + 12) + '" stroke="' + t.rule + '" stroke-opacity="0.6" stroke-width="1.6"/>';
      ay += 74;
    }

    body += line(64, footerY, W - 64, footerY, t.frame, 0.35);
    body += '<text class="kaaro-colophon" x="64" y="' + (footerY + 44) + '" font-family="' + MONO + '" font-size="19" letter-spacing="3" fill="' + t.ink + '" opacity="0.62">KAARO · COLOURED TEMPLATE</text>';
    body += '<text class="size-imprint" x="' + (W - 64) + '" y="' + (footerY + 44) + '" text-anchor="end" font-family="' + MONO + '" font-size="20" letter-spacing="2" fill="' + t.ink + '" opacity="0.72">' + size.short + '</text>';
  }

  return open + '\n' + body + '\n</svg>';
}

function innerOf(svg) {
  return svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
}

const SHEET = { margin: 90, gap: 120, labelH: 70 };

export function sheetPixelSize(sizeId = DEFAULT_SIZE) {
  const size = getSize(sizeId);
  const W = SHEET.margin * 2 + size.unitsW * 2 + SHEET.gap;
  const H = SHEET.margin * 2 + SHEET.labelH + size.unitsH;
  return { width: Math.round(W / 10 / 25.4 * PRINT_DPI), height: Math.round(H / 10 / 25.4 * PRINT_DPI) };
}

/**
 * Two-up printable sheet: FRONT and BACK side by side with crop marks and a
 * dashed cut guide between them. Units are 0.1 mm, like the faces.
 */
export function renderSheetSvg(postcard, opts = {}) {
  const size = getSize(opts.size);
  const mode = opts.mode === 'template' ? 'template' : 'bespoke';
  const cw = size.unitsW, ch = size.unitsH;
  const { margin, gap, labelH } = SHEET;
  const W = margin * 2 + cw * 2 + gap;
  const H = margin * 2 + labelH + ch;
  const px = sheetPixelSize(size.id);
  const front = innerOf(renderFrontSvg(postcard, { size: size.id, mode }));
  const back = innerOf(renderBackSvg(postcard, { size: size.id, mode }));
  const y0 = margin + labelH;
  const x1 = margin, x2 = margin + cw + gap;
  const kind = mode === 'template' ? 'Coloured empty template' : 'Bespoke postcard';
  const dims = opts.forExport ? ' width="' + px.width + '" height="' + px.height + '"' : '';
  const cutX = x1 + cw + gap / 2;
  return '<svg xmlns="http://www.w3.org/2000/svg" class="postcard-sheet-svg" viewBox="0 0 ' + W + ' ' + H + '"' + dims + ' role="img" aria-label="' + escapeXml(postcard.name + ' — ' + kind + ', front and back sheet, ' + size.label) + '">'
    + '<rect width="' + W + '" height="' + H + '" fill="#ffffff"/>'
    + '<text x="' + x1 + '" y="' + (margin + 34) + '" font-family="' + MONO + '" font-size="34" letter-spacing="4" fill="' + INK + '">FRONT</text>'
    + '<text x="' + x2 + '" y="' + (margin + 34) + '" font-family="' + MONO + '" font-size="34" letter-spacing="4" fill="' + INK + '">BACK</text>'
    + '<text x="' + (W - margin) + '" y="' + (margin + 34) + '" text-anchor="end" font-family="' + MONO + '" font-size="26" letter-spacing="2" fill="' + INK_MUTED + '">' + escapeXml(kind.toUpperCase()) + ' · ' + size.short + '</text>'
    + '<svg x="' + x1 + '" y="' + y0 + '" width="' + cw + '" height="' + ch + '" viewBox="0 0 ' + cw + ' ' + ch + '">' + front + '</svg>'
    + '<rect x="' + x1 + '" y="' + y0 + '" width="' + cw + '" height="' + ch + '" fill="none" stroke="#1f1c18" stroke-opacity="0.35" stroke-width="1.5"/>'
    + '<svg x="' + x2 + '" y="' + y0 + '" width="' + cw + '" height="' + ch + '" viewBox="0 0 ' + cw + ' ' + ch + '">' + back + '</svg>'
    + '<rect x="' + x2 + '" y="' + y0 + '" width="' + cw + '" height="' + ch + '" fill="none" stroke="#1f1c18" stroke-opacity="0.35" stroke-width="1.5"/>'
    + cropMarks(x1, y0, cw, ch)
    + cropMarks(x2, y0, cw, ch)
    + '<g class="cut-guide"><line x1="' + cutX + '" y1="' + (y0 - 30) + '" x2="' + cutX + '" y2="' + (y0 + ch + 30) + '" stroke="#b42318" stroke-width="2" stroke-dasharray="14 10"/>'
    + '<text x="' + cutX + '" y="' + (y0 + ch + 66) + '" text-anchor="middle" font-family="' + MONO + '" font-size="22" letter-spacing="3" fill="#b42318">CUT</text></g>'
    + '</svg>';
}

/**
 * Print document: page 1 front, page 2 back, each at the exact physical size
 * with hairline crop marks just inside the trim edge.
 */
export function renderPrintDocument(postcard, opts = {}) {
  const size = getSize(opts.size);
  const mode = opts.mode === 'template' ? 'template' : 'bespoke';
  const front = renderFrontSvg(postcard, { size: size.id, mode });
  const back = renderBackSvg(postcard, { size: size.id, mode });
  const marks = '<svg class="print-crop" viewBox="0 0 ' + size.unitsW + ' ' + size.unitsH + '" aria-hidden="true">' + inwardCropMarks(size.unitsW, size.unitsH) + '</svg>';
  const kind = mode === 'template' ? 'coloured empty template' : 'bespoke postcard';
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>' + escapeXml(postcard.name + ' — ' + kind + ' — ' + size.label) + '</title>\n'
    + '<style>\n'
    + '  @page { size: ' + size.cssWidth + ' ' + size.cssHeight + '; margin: 0; }\n'
    + '  html, body { margin: 0; padding: 0; background: #fff; }\n'
    + '  .sheet { position: relative; width: ' + size.cssWidth + '; height: ' + size.cssHeight + '; overflow: hidden; page-break-after: always; break-after: page; }\n'
    + '  .sheet:last-child { page-break-after: auto; break-after: auto; }\n'
    + '  .sheet > svg.postcard-face-svg { display: block; width: 100%; height: 100%; }\n'
    + '  .print-crop { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }\n'
    + '  .crop-marks line { stroke: #1f1c18; stroke-opacity: 0.55; stroke-width: 1.5; }\n'
    + '</style></head>\n<body>\n'
    + '  <section class="sheet" data-side="front">' + front + marks + '</section>\n'
    + '  <section class="sheet" data-side="back">' + back + marks + '</section>\n'
    + '</body></html>';
}

export function exportFilename(postcard, side, opts = {}, ext = 'png') {
  const size = getSize(opts.size);
  const mode = opts.mode === 'template' ? 'template' : 'bespoke';
  const kind = mode === 'template' ? 'coloured-template' : 'bespoke';
  return (postcard.entityId || 'postcard') + '-' + kind + '-' + side + '-' + size.id + '.' + ext;
}
