import {
  generateDefinedTermSchema,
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

export function renderShabdkoshCard(word) {
  const roots = word.etymology?.roots || [];
  const rootFormula = roots.map(r => escapeHtml(r.term)).join(' + ');
  const tags = (word.keywords || []).slice(0, 3);
  const filterTokens = [...(word.genre || []), ...(word.keywords || []), word.origin || ''].filter(Boolean);

  return `
    <article class="entity-card shabdkosh-card"
      data-id="${escapeHtml(word.entityId)}"
      data-genres="${escapeHtml(filterTokens.join(','))}"
      onclick="window.location.hash='/word/${escapeHtml(word.entityId)}'"
      style="cursor: pointer;">
      <div class="shabdkosh-card-top">
        <div>
          <h3 class="shabdkosh-headword">${escapeHtml(word.name)}</h3>
          <p class="shabdkosh-translit">
            <span>${escapeHtml(word.transliteration)}</span>
            ${word.iast ? `<span class="shabdkosh-iast">/${escapeHtml(word.iast)}/</span>` : ''}
          </p>
        </div>
        <span class="tag tag-accent shabdkosh-origin-badge">${escapeHtml(word.origin || word.inLanguage)}</span>
      </div>

      ${rootFormula ? `
        <div class="shabdkosh-root-strip">
          <span class="shabdkosh-root-pill">${rootFormula}</span>
          ${word.etymology?.literal ? `<span class="shabdkosh-literal">“${escapeHtml(word.etymology.literal)}”</span>` : ''}
        </div>
      ` : ''}

      <p class="shabdkosh-meaning">${escapeHtml(word.description)}</p>

      <div class="entity-tags" style="margin-top: auto;">
        ${tags.map(t => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}
      </div>
    </article>
  `;
}

export function renderShabdkoshDetail(mainContent, word) {
  updatePageMeta({
    title: `${word.name} (${word.transliteration}) — शब्दकोष`,
    description: word.description
  });

  updatePageSchema(generateDefinedTermSchema(word));

  const isFavorite = favoritesManager.isFavorite(word.entityId);
  const roots = word.etymology?.roots || [];

  mainContent.innerHTML = `
    <div class="bloomberg-detail shabdkosh-detail animate-fade-in">
      <div class="terminal-header">
        <div class="terminal-breadcrumb">
          <a href="#/" class="terminal-link">HOME</a>
          <span class="terminal-separator">/</span>
          <a href="#/explore/shabdkosh" class="terminal-link">शब्दकोष</a>
          <span class="terminal-separator">/</span>
          <span class="terminal-current">${escapeHtml(word.name)}</span>
        </div>
        <div class="terminal-actions">
          <button class="btn-bookmark ${isFavorite ? 'active' : ''}" id="btn-bookmark"
            title="${isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}">
            ${isFavorite ? '♥ Saved' : '♡ Save'}
          </button>
        </div>
      </div>

      <div class="terminal-grid">
        <aside class="terminal-sidebar">
          <div class="terminal-card">
            <div class="terminal-card-header">
              <span>HEADWORD</span>
              <span class="terminal-card-meta">${escapeHtml(word.inLanguage || '')}</span>
            </div>
            <div class="shabdkosh-profile">
              <div class="shabdkosh-headword-xl">${escapeHtml(word.name)}</div>
              <div class="shabdkosh-translit-lg">${escapeHtml(word.transliteration)}</div>
              ${word.iast ? `<div class="shabdkosh-iast-lg">${escapeHtml(word.iast)}</div>` : ''}
              <div class="shabdkosh-badges">
                ${word.origin ? `<span class="tag tag-accent">${escapeHtml(word.origin)}</span>` : ''}
                ${word.partOfSpeech ? `<span class="tag">${escapeHtml(word.partOfSpeech)}</span>` : ''}
              </div>
            </div>
          </div>

          ${roots.length > 0 ? `
            <div class="terminal-card">
              <div class="terminal-card-header">
                <span>ROOT BREAKDOWN</span>
                <span class="terminal-card-meta">ETYMOLOGY</span>
              </div>
              <div class="shabdkosh-etymology-box">
                <div class="shabdkosh-roots-list">
                  ${roots.map((r, i) => `
                    ${i > 0 ? '<span class="shabdkosh-root-plus">+</span>' : ''}
                    <div class="shabdkosh-root-chip">
                      <span class="shabdkosh-root-term">${escapeHtml(r.term)}</span>
                      ${r.iast ? `<span class="shabdkosh-root-iast">${escapeHtml(r.iast)}</span>` : ''}
                      <span class="shabdkosh-root-meaning">${escapeHtml(r.meaning)}</span>
                    </div>
                  `).join('')}
                </div>
                ${word.etymology?.literal ? `
                  <div class="shabdkosh-literal-row">
                    <span class="shabdkosh-literal-label">LITERAL</span>
                    <span class="shabdkosh-literal-val">“${escapeHtml(word.etymology.literal)}”</span>
                  </div>
                ` : ''}
              </div>
            </div>
          ` : ''}

          ${(word.keywords?.length || 0) > 0 ? `
            <div class="terminal-card">
              <div class="terminal-card-header">THEMES</div>
              <div style="padding: 1rem; display: flex; flex-wrap: wrap; gap: 0.5rem;">
                ${word.keywords.map(k => `<span class="tag">#${escapeHtml(k)}</span>`).join('')}
              </div>
            </div>
          ` : ''}
        </aside>

        <section class="terminal-main">
          <div class="terminal-card">
            <div class="terminal-card-header">
              <span>PLAIN MEANING</span>
              <span class="terminal-card-meta">DEFINED TERM</span>
            </div>
            <div class="shabdkosh-section-body">
              <p class="shabdkosh-definition-lead">${escapeHtml(word.description)}</p>
            </div>
          </div>

          ${word.nuance ? `
            <div class="terminal-card">
              <div class="terminal-card-header">NUANCE &amp; RESONANCE</div>
              <div class="shabdkosh-section-body">
                <p class="shabdkosh-body-text">${escapeHtml(word.nuance)}</p>
              </div>
            </div>
          ` : ''}

          ${word.example ? `
            <div class="terminal-card">
              <div class="terminal-card-header">IN A SENTENCE</div>
              <div class="shabdkosh-section-body shabdkosh-example-box">
                <p class="shabdkosh-example-dev">${escapeHtml(word.example.devanagari)}</p>
                ${word.example.transliteration ? `<p class="shabdkosh-example-tr">${escapeHtml(word.example.transliteration)}</p>` : ''}
                ${word.example.translation ? `<p class="shabdkosh-example-en">“${escapeHtml(word.example.translation)}”</p>` : ''}
              </div>
            </div>
          ` : ''}

          ${word.encounterNote ? `
            <div class="terminal-card shabdkosh-encounter-card">
              <div class="terminal-card-header">
                <span>FIELD NOTE / ENCOUNTER</span>
                ${word.dateAdded ? `<span class="terminal-card-meta">${escapeHtml(word.dateAdded)}</span>` : ''}
              </div>
              <div class="shabdkosh-section-body">
                <p class="shabdkosh-encounter-text">${escapeHtml(word.encounterNote)}</p>
              </div>
            </div>
          ` : ''}
        </section>
      </div>
    </div>
  `;

  const bookmarkBtn = document.getElementById('btn-bookmark');
  if (bookmarkBtn) {
    bookmarkBtn.addEventListener('click', () => {
      const added = favoritesManager.toggle({
        id: word.entityId,
        name: `${word.name} (${word.transliteration})`,
        type: 'word',
        author: word.origin || word.inLanguage
      });
      bookmarkBtn.classList.toggle('active', added);
      bookmarkBtn.textContent = added ? '♥ Saved' : '♡ Save';
      bookmarkBtn.title = added ? 'Remove from Favorites' : 'Add to Favorites';
    });
  }
}
