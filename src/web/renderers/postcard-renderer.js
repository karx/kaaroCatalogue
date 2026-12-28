import {
  generatePostcardSchema,
  updatePageMeta,
  updatePageSchema
} from '../utils/schema-generator.js';
import { favoritesManager } from '../utils/favorites-manager.js';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderPostcardSvg(postcard) {
  const [bg, accent, gold, mid] = postcard.palette || ['#101828', '#ff6b35', '#f9ca24', '#23395d'];
  const motif = postcard.motif || 'mountain-dusk';
  const postmark = escapeHtml(postcard.location?.postmark || 'INDIA POST');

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

  return `
    <svg class="postcard-svg" viewBox="0 0 600 400" role="img" aria-label="${escapeHtml(postcard.name)}">
      <rect width="600" height="400" fill="${bg}"/>
      <g opacity="0.14">
        ${[80, 160, 240, 320].map(y => `<line x1="0" y1="${y}" x2="600" y2="${y}" stroke="#ffffff" stroke-width="0.5"/>`).join('')}
        ${[120, 240, 360, 480].map(x => `<line x1="${x}" y1="0" x2="${x}" y2="400" stroke="#ffffff" stroke-width="0.5"/>`).join('')}
      </g>
      ${scene}
      <rect x="14" y="14" width="572" height="372" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="1.5"/>
      <text x="30" y="42" fill="#ffffff" fill-opacity="0.72" font-family="Courier New, monospace" font-size="12" letter-spacing="2">${postmark}</text>
      <text x="570" y="376" text-anchor="end" fill="${gold}" fill-opacity="0.88" font-family="Courier New, monospace" font-size="11" letter-spacing="1.5">${escapeHtml(postcard.series || 'POSTCARD').toUpperCase()}</text>
    </svg>
  `;
}

export function renderPostcardCard(postcard) {
  const filterTokens = [
    ...(postcard.genre || []),
    ...(postcard.keywords || []),
    postcard.series || '',
    postcard.location?.region || ''
  ].filter(Boolean);

  return `
    <article class="entity-card postcard-grid-card"
      data-id="${escapeHtml(postcard.entityId)}"
      data-genres="${escapeHtml(filterTokens.join(','))}"
      onclick="window.location.hash='/postcard/${escapeHtml(postcard.entityId)}'"
      style="cursor: pointer;">
      <div class="postcard-thumb-wrap">
        ${renderPostcardSvg(postcard)}
        <span class="postcard-stamp-chip">${escapeHtml(postcard.back?.postmarkDate || postcard.dateCreated || '')}</span>
      </div>
      <div class="postcard-card-body">
        <div class="postcard-card-meta-row">
          <span class="postcard-loc-label">📍 ${escapeHtml(postcard.location?.name || '')}, ${escapeHtml(postcard.location?.region || '')}</span>
        </div>
        <h3 class="entity-name" style="margin-bottom: 0.35rem;">${escapeHtml(postcard.name)}</h3>
        <p class="postcard-card-excerpt">“${escapeHtml(postcard.back?.inscription || '')}”</p>
        <div class="entity-tags" style="margin-top: auto; padding-top: 0.75rem;">
          ${postcard.series ? `<span class="tag tag-accent">${escapeHtml(postcard.series)}</span>` : ''}
          ${(postcard.keywords || []).slice(0, 2).map(k => `<span class="tag">#${escapeHtml(k)}</span>`).join('')}
        </div>
      </div>
    </article>
  `;
}

export function renderPostcardDetail(mainContent, postcard) {
  updatePageMeta({
    title: `${postcard.name} — Postcards`,
    description: postcard.subtitle || postcard.front?.scene || postcard.name
  });

  updatePageSchema(generatePostcardSchema(postcard));

  const isFavorite = favoritesManager.isFavorite(postcard.entityId);

  mainContent.innerHTML = `
    <div class="bloomberg-detail postcard-detail animate-fade-in">
      <div class="terminal-header">
        <div class="terminal-breadcrumb">
          <a href="#/" class="terminal-link">HOME</a>
          <span class="terminal-separator">/</span>
          <a href="#/explore/postcards" class="terminal-link">POSTCARDS</a>
          <span class="terminal-separator">/</span>
          <span class="terminal-current">${escapeHtml(postcard.name.toUpperCase())}</span>
        </div>
        <div class="terminal-actions">
          <div class="postcard-view-toggle" id="postcard-view-toggle" role="group" aria-label="Postcard view mode">
            <button class="postcard-toggle-btn active" data-mode="split">SPLIT</button>
            <button class="postcard-toggle-btn" data-mode="front">FRONT</button>
            <button class="postcard-toggle-btn" data-mode="back">BACK</button>
          </div>
          <button class="btn-bookmark ${isFavorite ? 'active' : ''}" id="btn-bookmark"
            title="${isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}">
            ${isFavorite ? '♥ Saved' : '♡ Save'}
          </button>
        </div>
      </div>

      <div class="postcard-stage mode-split" id="postcard-stage">
        <div class="terminal-card postcard-face postcard-face-front">
          <div class="terminal-card-header">
            <span>FRONT // VISUAL SCENE</span>
            <span class="terminal-card-meta">${escapeHtml(postcard.front?.medium || 'POSTCARD')}</span>
          </div>
          <div class="postcard-artwork-frame">
            ${renderPostcardSvg(postcard)}
          </div>
          <div class="postcard-front-caption">
            <h1 class="postcard-title">${escapeHtml(postcard.name)}</h1>
            ${postcard.subtitle ? `<p class="postcard-subtitle">${escapeHtml(postcard.subtitle)}</p>` : ''}
            <p class="postcard-scene-desc">${escapeHtml(postcard.front?.scene || '')}</p>
          </div>
        </div>

        <div class="terminal-card postcard-face postcard-face-back">
          <div class="terminal-card-header">
            <span>BACK // POSTMARK &amp; NOTE</span>
            <span class="terminal-card-meta">${escapeHtml(postcard.location?.postmark || '')}</span>
          </div>
          <div class="postcard-back-sheet">
            <div class="postcard-back-left">
              ${postcard.back?.salutation ? `<p class="postcard-salutation">${escapeHtml(postcard.back.salutation)}</p>` : ''}
              <p class="postcard-inscription">${escapeHtml(postcard.back?.inscription || '')}</p>
              ${postcard.back?.signoff ? `<p class="postcard-signoff">${escapeHtml(postcard.back.signoff)}</p>` : ''}
            </div>
            <div class="postcard-back-divider"></div>
            <div class="postcard-back-right">
              <div class="postcard-stamp-row">
                <div class="postcard-postmark-ring">
                  <span>${escapeHtml(postcard.location?.postmark || 'INDIA')}</span>
                  <small>${escapeHtml(postcard.back?.postmarkDate || postcard.dateCreated || '')}</small>
                </div>
                <div class="postcard-stamp-box">
                  <span>${escapeHtml(postcard.back?.stampLabel || 'INDIA • 15₹')}</span>
                </div>
              </div>
              <div class="postcard-address-lines">
                <div class="postcard-addr-line">${escapeHtml(postcard.location?.name || '')}</div>
                <div class="postcard-addr-line">${escapeHtml(postcard.location?.region || '')}, ${escapeHtml(postcard.location?.country || 'India')}</div>
                ${postcard.location?.coordinates ? `<div class="postcard-addr-line postcard-coords">${escapeHtml(postcard.location.coordinates)}</div>` : ''}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="terminal-card" style="margin-top: 1.5rem;">
        <div class="terminal-card-header">
          <span>POSTCARD METADATA</span>
          <span class="terminal-card-meta">${escapeHtml(postcard.entityId)}</span>
        </div>
        <div class="postcard-meta-grid">
          <div class="postcard-meta-cell">
            <span class="postcard-meta-key">SERIES</span>
            <span class="postcard-meta-val">${escapeHtml(postcard.series || '—')}</span>
          </div>
          <div class="postcard-meta-cell">
            <span class="postcard-meta-key">REGION</span>
            <span class="postcard-meta-val">${escapeHtml(postcard.location?.region || '—')}</span>
          </div>
          <div class="postcard-meta-cell">
            <span class="postcard-meta-key">ERA</span>
            <span class="postcard-meta-val">${escapeHtml(postcard.era || '—')}</span>
          </div>
          <div class="postcard-meta-cell">
            <span class="postcard-meta-key">DATE</span>
            <span class="postcard-meta-val">${escapeHtml(postcard.dateCreated || '—')}</span>
          </div>
        </div>
        ${(postcard.keywords?.length || 0) > 0 ? `
          <div style="padding: 0 1.25rem 1.25rem; display: flex; flex-wrap: wrap; gap: 0.5rem;">
            ${postcard.keywords.map(k => `<span class="tag">#${escapeHtml(k)}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;

  const toggleGroup = document.getElementById('postcard-view-toggle');
  const stage = document.getElementById('postcard-stage');
  if (toggleGroup && stage) {
    toggleGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.postcard-toggle-btn');
      if (!btn) return;
      const mode = btn.getAttribute('data-mode');
      toggleGroup.querySelectorAll('.postcard-toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      stage.classList.remove('mode-split', 'mode-front', 'mode-back');
      stage.classList.add(`mode-${mode}`);
    });
  }

  const bookmarkBtn = document.getElementById('btn-bookmark');
  if (bookmarkBtn) {
    bookmarkBtn.addEventListener('click', () => {
      const added = favoritesManager.toggle({
        id: postcard.entityId,
        name: postcard.name,
        type: 'postcard',
        author: `${postcard.location?.name || ''}, ${postcard.location?.region || ''}`
      });
      bookmarkBtn.classList.toggle('active', added);
      bookmarkBtn.textContent = added ? '♥ Saved' : '♡ Save';
      bookmarkBtn.title = added ? 'Remove from Favorites' : 'Add to Favorites';
    });
  }
}
