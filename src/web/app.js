/**
 * KaaroCatalogue - Main Application
 * A beautiful catalog visualization app with client-side routing
 */

import {
  generateCatalogSchema,
  updatePageSchema,
  updatePageMeta
} from './utils/schema-generator.js';

import { renderPoetDetail as renderPoetView, renderPoemDetail } from './renderers/poetry-renderer.js';
import { renderComedianDetail, renderVideoDetail } from './renderers/comedy-renderer.js';
import { renderShabdkoshCard, renderShabdkoshDetail } from './renderers/shabdkosh-renderer.js';
import { renderPostcardCard, renderPostcardDetail } from './renderers/postcard-renderer.js';
import { favoritesManager } from './utils/favorites-manager.js';

// ============================================
// Catalog Registry Metadata
// ============================================
const CATALOG_META = {
  comedy: {
    icon: '🎤',
    shortTitle: 'Comedy Index',
    searchPlaceholder: 'Search comedians...',
    secondaryStat: (c) => ({ value: c?.videos?.length || 0, label: 'Videos' }),
    primaryLabel: 'Comedians',
  },
  poets: {
    icon: '📜',
    shortTitle: 'Indian Poets Index',
    searchPlaceholder: 'Search poets...',
    secondaryStat: (c) => ({ value: c?.works?.length || 0, label: 'Works' }),
    primaryLabel: 'Poets',
  },
  postcards: {
    icon: '📮',
    shortTitle: 'Postcards',
    searchPlaceholder: 'Search places, regions, series, or notes...',
    secondaryStat: (c) => ({
      value: new Set((c?.entities || []).map(e => e.series).filter(Boolean)).size,
      label: 'Series'
    }),
    primaryLabel: 'Postcards',
  },
  shabdkosh: {
    icon: 'अ',
    shortTitle: 'शब्दकोष',
    searchPlaceholder: 'Search words (हिन्दी, transliteration, roots, meaning)...',
    secondaryStat: (c) => ({
      value: new Set((c?.entities || []).map(e => e.origin || e.inLanguage).filter(Boolean)).size,
      label: 'Origins'
    }),
    primaryLabel: 'Words',
  }
};

// ============================================
// Data Store
// ============================================
const store = {
  catalogs: {},
  currentCatalog: null,
  searchQuery: '',
  activeFilters: [],
};

// ============================================
// Data Loading
// ============================================
async function loadCatalog(type) {
  if (store.catalogs[type]) {
    return store.catalogs[type];
  }

  try {
    const response = await fetch(`./data/catalogs/${type}-index.json`);
    if (!response.ok) throw new Error(`Failed to load ${type} catalog`);
    const data = await response.json();
    store.catalogs[type] = data;
    return data;
  } catch (error) {
    console.error(`Error loading catalog:`, error);
    return null;
  }
}

async function loadAllCatalogs() {
  await Promise.all([
    loadCatalog('comedy'),
    loadCatalog('poets'),
    loadCatalog('postcards'),
    loadCatalog('shabdkosh'),
  ]);
}

// ============================================
// Routing
// ============================================
const routes = {
  '/': renderInsightPage,
  '/explore': renderExplorePage,
  '/explore/comedy': () => renderExplorePage('comedy'),
  '/explore/poets': () => renderExplorePage('poets'),
  '/explore/postcards': () => renderExplorePage('postcards'),
  '/explore/shabdkosh': () => renderExplorePage('shabdkosh'),
  '/favorites': renderFavoritesPage,
};

function getRoute() {
  const hash = window.location.hash.slice(1) || '/';
  return hash;
}

// ============================================
// Per-catalog theme
// ============================================
const THEME_LABELS = {
  overview: 'Archive',
  poetry: 'Poetry',
  comedy: 'Comedy',
  postcards: 'Postcards',
  shabdkosh: 'शब्दकोष',
};

function themeForRoute(route) {
  if (route.startsWith('/explore/poets') || route.startsWith('/work/')) return 'poetry';
  if (route.startsWith('/explore/comedy') || route.startsWith('/video/')) return 'comedy';
  if (route.startsWith('/explore/postcards') || route.startsWith('/postcard/')) return 'postcards';
  if (route.startsWith('/explore/shabdkosh') || route.startsWith('/word/')) return 'shabdkosh';
  if (route.startsWith('/poet/')) {
    // /poet/:id renders both poets and comedians
    const id = route.split('/')[2] || '';
    return id.startsWith('comedian') ? 'comedy' : 'poetry';
  }
  return 'overview';
}

function applyTheme(route) {
  const theme = themeForRoute(route);
  document.documentElement.dataset.catalog = theme;
  const app = document.getElementById('app');
  if (app) app.dataset.catalog = theme;
  const indicator = document.getElementById('nav-catalog-indicator');
  if (indicator) indicator.textContent = THEME_LABELS[theme];
}

function updateActiveNav(route) {
  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.remove('active');
    const linkRoute = link.getAttribute('data-route');
    if (linkRoute === 'insight' && route === '/') {
      link.classList.add('active');
    } else if (linkRoute === 'explore' && (route.startsWith('/explore') || route.startsWith('/poet/') || route.startsWith('/work/') || route.startsWith('/video/') || route.startsWith('/word/') || route.startsWith('/postcard/'))) {
      link.classList.add('active');
    } else if (linkRoute === 'favorites' && route === '/favorites') {
      link.classList.add('active');
    }
  });
}

async function router() {
  const route = getRoute();
  applyTheme(route);
  updateActiveNav(route);

  let handler = routes[route];

  if (!handler) {
    if (route.startsWith('/poet/')) {
      const entityId = route.split('/')[2];
      handler = () => renderEntityDetail(entityId);
    } else if (route.startsWith('/work/')) {
      const workId = route.split('/')[2];
      handler = () => renderWorkDetail(workId);
    } else if (route.startsWith('/video/')) {
      const videoId = route.split('/')[2];
      handler = () => renderWorkDetail(videoId);
    } else if (route.startsWith('/word/')) {
      const wordId = route.split('/')[2];
      handler = () => renderWordDetail(wordId);
    } else if (route.startsWith('/postcard/')) {
      const postcardId = route.split('/')[2];
      handler = () => renderPostcardRoute(postcardId);
    } else if (route.startsWith('/explore/')) {
      const catalogType = route.split('/')[2];
      handler = () => renderExplorePage(catalogType);
    } else {
      handler = () => render404();
    }
  }

  await handler();
}

// ============================================
// Page Renderers
// ============================================
async function renderInsightPage() {
  await loadAllCatalogs();

  const comedy = store.catalogs.comedy;
  const poets = store.catalogs.poets;
  const postcards = store.catalogs.postcards;
  const shabdkosh = store.catalogs.shabdkosh;

  const totalEntities =
    (comedy?.entities?.length || 0) +
    (poets?.entities?.length || 0) +
    (postcards?.entities?.length || 0) +
    (shabdkosh?.entities?.length || 0);

  const totalIndexedItems =
    totalEntities +
    (poets?.works?.length || 0) +
    (comedy?.videos?.length || 0);

  const postcardSeriesCount = new Set((postcards?.entities || []).map(e => e.series).filter(Boolean)).size;
  const shabdkoshOriginCount = new Set((shabdkosh?.entities || []).map(e => e.origin || e.inLanguage).filter(Boolean)).size;

  updatePageMeta({
    title: 'Home',
    description: 'Explore curated catalogs of Indian poetry, comedy, postcards, and शब्दकोष'
  });

  updatePageSchema({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "KaaroCatalogue",
    "description": "An ecosystem for building, maintaining, and visualizing cultural catalogs"
  });

  const mainContent = document.getElementById('main-content');
  mainContent.innerHTML = `
    <section class="hero animate-fade-in">
      <h1 class="hero-title">
        Discover <span class="text-gradient">Curated</span> Catalogs
      </h1>
      <p class="hero-subtitle">
        Explore cultural collections of poets, stand-up comedians, illustrated postcards, and evocative Hindi/Urdu/Sanskrit words —
        built with schema.org standards for the semantic web.
      </p>
    </section>

    <section class="catalog-grid stagger-children">
      <article class="catalog-card" data-catalog="comedy" onclick="window.location.hash = '/explore/comedy'">
        <div class="catalog-icon">🎤</div>
        <h2 class="catalog-title">Comedy Index</h2>
        <p class="catalog-description">
          Global stand-up comedians from YouTube and verified aggregators
        </p>
        <div class="catalog-stats">
          <div class="catalog-stat">
            <div class="catalog-stat-value">${comedy?.entities?.length || 0}</div>
            <div class="catalog-stat-label">Comedians</div>
          </div>
          <div class="catalog-stat">
            <div class="catalog-stat-value">${comedy?.videos?.length || 0}</div>
            <div class="catalog-stat-label">Videos</div>
          </div>
        </div>
      </article>

      <article class="catalog-card" data-catalog="poets" onclick="window.location.hash = '/explore/poets'">
        <div class="catalog-icon">📜</div>
        <h2 class="catalog-title">Indian Poets Index</h2>
        <p class="catalog-description">
          Kavis across millennia—from Sangam to Modern era, in 15+ languages
        </p>
        <div class="catalog-stats">
          <div class="catalog-stat">
            <div class="catalog-stat-value">${poets?.entities?.length || 0}</div>
            <div class="catalog-stat-label">Poets</div>
          </div>
          <div class="catalog-stat">
            <div class="catalog-stat-value">${poets?.works?.length || 0}</div>
            <div class="catalog-stat-label">Works</div>
          </div>
        </div>
      </article>

      <article class="catalog-card" data-catalog="postcards" onclick="window.location.hash = '/explore/postcards'">
        <div class="catalog-icon">📮</div>
        <h2 class="catalog-title">Postcards</h2>
        <p class="catalog-description">
          Illustrated travel &amp; heritage postcards with front scenes, postmarks, and handwritten notes
        </p>
        <div class="catalog-stats">
          <div class="catalog-stat">
            <div class="catalog-stat-value">${postcards?.entities?.length || 0}</div>
            <div class="catalog-stat-label">Postcards</div>
          </div>
          <div class="catalog-stat">
            <div class="catalog-stat-value">${postcardSeriesCount}</div>
            <div class="catalog-stat-label">Series</div>
          </div>
        </div>
      </article>

      <article class="catalog-card" data-catalog="shabdkosh" onclick="window.location.hash = '/explore/shabdkosh'">
        <div class="catalog-icon shabdkosh-glyph-icon">अ</div>
        <h2 class="catalog-title">शब्दकोष <span class="catalog-title-sub">Shabdkosh</span></h2>
        <p class="catalog-description">
          A living wordbook of evocative Hindi, Urdu, and Sanskrit words — roots, nuance, and field notes
        </p>
        <div class="catalog-stats">
          <div class="catalog-stat">
            <div class="catalog-stat-value">${shabdkosh?.entities?.length || 0}</div>
            <div class="catalog-stat-label">Words</div>
          </div>
          <div class="catalog-stat">
            <div class="catalog-stat-value">${shabdkoshOriginCount}</div>
            <div class="catalog-stat-label">Origins</div>
          </div>
        </div>
      </article>
    </section>

    <section class="stats-section" style="margin-top: var(--space-3xl);">
      <h3 style="text-align: center; margin-bottom: var(--space-xl); color: var(--color-text-secondary);">
        Catalog Insights
      </h3>
      <div class="grid grid-4 stagger-children">
        <div class="stat-card">
          <div class="stat-value">${totalEntities}</div>
          <div class="stat-label">Total Entities</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">4</div>
          <div class="stat-label">Catalogs</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${getUniqueLanguages()}</div>
          <div class="stat-label">Languages</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${totalIndexedItems.toLocaleString()}</div>
          <div class="stat-label">Indexed Records</div>
        </div>
      </div>
    </section>
  `;
}

async function renderExplorePage(catalogType = null) {
  await loadAllCatalogs();

  const mainContent = document.getElementById('main-content');

  if (!catalogType) {
    updatePageMeta({
      title: 'Explore',
      description: 'Choose a catalog to explore'
    });

    mainContent.innerHTML = `
      <div class="animate-fade-in">
        <h1 style="margin-bottom: var(--space-xl);">Choose a Catalog</h1>
        <div class="catalog-grid">
          <div class="catalog-card" data-catalog="comedy" onclick="window.location.hash = '/explore/comedy'">
            <div class="catalog-icon">🎤</div>
            <h2 class="catalog-title">Comedy Index</h2>
            <p class="catalog-description">Stand-up comedians worldwide</p>
          </div>
          <div class="catalog-card" data-catalog="poets" onclick="window.location.hash = '/explore/poets'">
            <div class="catalog-icon">📜</div>
            <h2 class="catalog-title">Indian Poets</h2>
            <p class="catalog-description">Kavis across the ages</p>
          </div>
          <div class="catalog-card" data-catalog="postcards" onclick="window.location.hash = '/explore/postcards'">
            <div class="catalog-icon">📮</div>
            <h2 class="catalog-title">Postcards</h2>
            <p class="catalog-description">Front scenes, postmarks, and notes from across India</p>
          </div>
          <div class="catalog-card" data-catalog="shabdkosh" onclick="window.location.hash = '/explore/shabdkosh'">
            <div class="catalog-icon shabdkosh-glyph-icon">अ</div>
            <h2 class="catalog-title">शब्दकोष</h2>
            <p class="catalog-description">Evocative Hindi, Urdu &amp; Sanskrit words with roots</p>
          </div>
        </div>
      </div>
    `;
    return;
  }

  const catalog = store.catalogs[catalogType];
  if (!catalog) {
    render404();
    return;
  }

  store.currentCatalog = catalogType;
  store.searchQuery = '';
  store.activeFilters = [];

  updatePageMeta({
    title: catalog.name,
    description: catalog.description
  });

  updatePageSchema(generateCatalogSchema(catalog));

  const meta = CATALOG_META[catalogType] || { icon: '📚', searchPlaceholder: 'Search...' };
  const entities = catalog.entities || [];
  const allFilters = getFiltersForCatalog(catalogType);

  mainContent.innerHTML = `
    <div class="animate-fade-in">
      <div style="display: flex; align-items: center; gap: var(--space-md); margin-bottom: var(--space-lg); flex-wrap: wrap;">
        <a href="#/" class="btn btn-secondary" style="padding: var(--space-xs) var(--space-md);">← Back</a>
        <h1>${meta.icon} ${catalog.name}</h1>
      </div>

      <p style="color: var(--color-text-secondary); margin-bottom: var(--space-xl);">
        ${catalog.description}
      </p>

      <div class="search-container">
        <input
          type="text"
          class="search-input"
          placeholder="${meta.searchPlaceholder}"
          id="search-input"
        >
      </div>

      <div class="filter-pills" style="margin-bottom: var(--space-xl);" id="filter-pills">
        <button class="filter-pill active" data-filter="all">All</button>
        ${allFilters.map(filter => `
          <button class="filter-pill" data-filter="${filter}">${filter}</button>
        `).join('')}
      </div>

      <div class="grid grid-auto stagger-children" id="entities-grid">
        ${renderEntityCards(entities, catalogType)}
      </div>
    </div>
  `;

  attachSearchListeners(catalogType);
}

function getFavoriteRoute(item) {
  if (item.type === 'video') return `/video/${item.id}`;
  if (item.type === 'word') return `/word/${item.id}`;
  if (item.type === 'postcard') return `/postcard/${item.id}`;
  return `/work/${item.id}`;
}

function getFavoriteIcon(type) {
  if (type === 'video') return '🎤';
  if (type === 'word') return 'अ';
  if (type === 'postcard') return '📮';
  return '📜';
}

function renderFavoritesPage() {
  updatePageMeta({
    title: 'Favorites',
    description: 'Your saved poems, videos, postcards, and words'
  });

  const mainContent = document.getElementById('main-content');
  const favorites = favoritesManager.getAll();

  mainContent.innerHTML = `
    <div class="animate-fade-in">
      <h1 style="margin-bottom: var(--space-xl);">Your Favorites</h1>

      ${favorites.length > 0 ? `
        <div class="favorites-grid">
          ${favorites.map(item => `
            <div class="work-card" onclick="window.location.hash='${getFavoriteRoute(item)}'">
              <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                <h3>${item.name}</h3>
                <span style="font-size: 1.2rem;">${getFavoriteIcon(item.type)}</span>
              </div>
              <p class="work-author">${item.author || ''}</p>
              <p class="work-genre" style="text-transform: capitalize;">${item.type}</p>
            </div>
          `).join('')}
        </div>
      ` : `
        <div class="no-content">
          <p>You haven't added any favorites yet.</p>
          <div style="display: flex; gap: var(--space-md); justify-content: center; flex-wrap: wrap;">
            <a href="#/explore/poets" class="btn btn-secondary">Explore Poets</a>
            <a href="#/explore/comedy" class="btn btn-secondary">Explore Comedy</a>
            <a href="#/explore/postcards" class="btn btn-secondary">Explore Postcards</a>
            <a href="#/explore/shabdkosh" class="btn btn-secondary">Explore शब्दकोष</a>
          </div>
        </div>
      `}
    </div>
  `;
}

function renderEntityCards(entities, catalogType) {
  if (catalogType === 'shabdkosh') {
    return entities.map(renderShabdkoshCard).join('');
  }
  if (catalogType === 'postcards') {
    return entities.map(renderPostcardCard).join('');
  }

  const isComedy = catalogType === 'comedy';

  return entities.map(entity => {
    const initials = entity.name.split(' ').map(n => n[0]).join('').slice(0, 2);
    const subtitle = isComedy
      ? entity.homeLocation?.name || ''
      : `${entity.knowsLanguage || ''} • ${entity.birthDate || ''}`;
    const genres = (entity.genre || entity.keywords || []).slice(0, 3);

    return `
      <article class="entity-card" data-id="${entity.entityId}" data-genres="${(entity.genre || entity.keywords || []).join(',')}" onclick="window.location.hash='/poet/${entity.entityId}'" style="cursor:pointer;">
        <div class="entity-card-header">
          <div class="entity-avatar">${initials}</div>
          <div class="entity-info">
            <h3 class="entity-name">${entity.name}</h3>
            <p class="entity-subtitle">${subtitle}</p>
          </div>
          ${entity.verified ? '<span class="tag tag-accent">✓ Verified</span>' : ''}
        </div>
        <div class="entity-tags">
          ${genres.map(g => `<span class="tag">${g}</span>`).join('')}
        </div>
        <div class="entity-meta">
          <span>${entity.award?.length ? `🏆 ${entity.award.length} award(s)` : ''}</span>
          <span>${entity.sameAs?.length ? `🔗 ${entity.sameAs.length} link(s)` : ''}</span>
        </div>
      </article>
    `;
  }).join('');
}

function render404() {
  const mainContent = document.getElementById('main-content');
  mainContent.innerHTML = `
    <div class="animate-fade-in" style="text-align: center; padding: var(--space-3xl);">
      <h1 style="font-size: 4rem; margin-bottom: var(--space-md);">404</h1>
      <p style="color: var(--color-text-secondary); margin-bottom: var(--space-xl);">Page not found</p>
      <a href="#/" class="btn btn-primary">Go Home</a>
    </div>
  `;
}

// ============================================
// Entity Detail Routes
// ============================================
async function renderEntityDetail(entityId) {
  await loadAllCatalogs();
  const mainContent = document.getElementById('main-content');

  const poets = store.catalogs.poets;
  let entity = poets?.entities?.find(e => e.entityId === entityId);

  if (entity) {
    const works = poets?.works?.filter(w => {
      const authorRef = w.author?.['@id'];
      return authorRef === entityId ||
        authorRef === entityId.replace('poet-', 'poet-00') ||
        entityId.includes(authorRef?.replace('poet-', ''));
    }) || [];

    renderPoetView(mainContent, entity, works);
    return;
  }

  const comedy = store.catalogs.comedy;
  entity = comedy?.entities?.find(e => e.entityId === entityId);

  if (entity) {
    const videos = comedy?.videos?.filter(v => v.actor?.['@id'] === entityId) || [];
    renderComedianDetail(mainContent, entity, videos);
    return;
  }

  render404();
}

async function renderWordDetail(wordId) {
  await loadCatalog('shabdkosh');
  const mainContent = document.getElementById('main-content');
  const word = store.catalogs.shabdkosh?.entities?.find(e => e.entityId === wordId);
  if (word) {
    renderShabdkoshDetail(mainContent, word);
    return;
  }
  render404();
}

async function renderPostcardRoute(postcardId) {
  await loadCatalog('postcards');
  const mainContent = document.getElementById('main-content');
  const postcard = store.catalogs.postcards?.entities?.find(e => e.entityId === postcardId);
  if (postcard) {
    renderPostcardDetail(mainContent, postcard);
    return;
  }
  render404();
}

async function renderWorkDetail(workId) {
  await loadAllCatalogs();
  const mainContent = document.getElementById('main-content');

  const poets = store.catalogs.poets;
  const work = poets?.works?.find(w => w.workId === workId);

  if (work) {
    const authorId = work.author?.['@id'];
    const poet = poets?.entities?.find(e => e.entityId === authorId) ||
      poets?.entities?.find(e => e.entityId.includes(authorId?.replace('poet-00', '')));

    renderPoemDetail(mainContent, work, poet);
    return;
  }

  const comedy = store.catalogs.comedy;
  const video = comedy?.videos?.find(v => v.videoId === workId);

  if (video) {
    const actorId = video.actor?.['@id'];
    const comedian = comedy?.entities?.find(e => e.entityId === actorId);

    renderVideoDetail(mainContent, video, comedian);
    return;
  }

  render404();
}

// ============================================
// Event Handlers
// ============================================
function attachSearchListeners(catalogType) {
  const searchInput = document.getElementById('search-input');
  const filterPills = document.getElementById('filter-pills');

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      store.searchQuery = e.target.value.toLowerCase().trim();
      filterEntities(catalogType);
    });
  }

  if (filterPills) {
    filterPills.addEventListener('click', (e) => {
      if (e.target.classList.contains('filter-pill')) {
        document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
        e.target.classList.add('active');

        const filter = e.target.getAttribute('data-filter');
        store.activeFilters = filter === 'all' ? [] : [filter];
        filterEntities(catalogType);
      }
    });
  }
}

function matchesSearch(entity, query, catalogType) {
  const haystack = [
    entity.name,
    entity.transliteration,
    entity.iast,
    entity.origin,
    entity.description,
    entity.etymology?.literal,
    ...(entity.etymology?.roots || []).flatMap(r => [r.term, r.iast, r.meaning]),
    entity.subtitle,
    entity.series,
    entity.location?.name,
    entity.location?.region,
    entity.back?.inscription,
    ...(entity.keywords || []),
    ...(entity.genre || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(query);
}

function filterEntities(catalogType) {
  const catalog = store.catalogs[catalogType];
  const entitiesGrid = document.getElementById('entities-grid');

  if (!catalog || !entitiesGrid) return;

  let filtered = catalog.entities || [];

  if (store.searchQuery) {
    filtered = filtered.filter(entity => matchesSearch(entity, store.searchQuery, catalogType));
  }

  if (store.activeFilters.length > 0) {
    filtered = filtered.filter(entity => {
      const entityTokens = [
        ...(entity.genre || []),
        ...(entity.keywords || []),
        entity.origin,
        entity.series,
        entity.location?.region,
      ].filter(Boolean);

      return store.activeFilters.some(f =>
        entityTokens.some(g => g.toLowerCase() === f.toLowerCase())
      );
    });
  }

  entitiesGrid.innerHTML = filtered.length > 0
    ? renderEntityCards(filtered, catalogType)
    : '<p style="color: var(--color-text-muted); text-align: center; grid-column: 1/-1;">No results found</p>';
}

// ============================================
// Helpers
// ============================================
function getUniqueLanguages() {
  const languages = new Set();
  Object.values(store.catalogs).forEach(catalog => {
    catalog?.entities?.forEach(e => {
      if (e.knowsLanguage) languages.add(e.knowsLanguage);
      if (e.inLanguage) languages.add(e.inLanguage);
    });
  });
  return languages.size;
}

function getFiltersForCatalog(catalogType) {
  const catalog = store.catalogs[catalogType];
  if (!catalog) return [];

  const filters = new Set();
  if (catalogType === 'shabdkosh') {
    catalog.entities?.forEach(e => {
      if (e.origin) filters.add(e.origin);
    });
    catalog.entities?.forEach(e => {
      (e.keywords || []).slice(0, 2).forEach(k => filters.add(k));
    });
  } else if (catalogType === 'postcards') {
    catalog.entities?.forEach(e => {
      if (e.series) filters.add(e.series);
    });
    catalog.entities?.forEach(e => {
      if (e.location?.region) filters.add(e.location.region);
    });
  } else {
    catalog.entities?.forEach(e => {
      (e.genre || e.keywords || []).forEach(g => filters.add(g));
    });
  }
  return Array.from(filters).slice(0, 8);
}

// ============================================
// Initialize
// ============================================
window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', router);
