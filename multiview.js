const DEFAULT_CHANNELS = Array.from({ length: 6 }, (_, i) => ({
  label: `CH 0${i + 1}`,
  videoId: '',
  name: '',
}));

let channels = [...DEFAULT_CHANNELS];
let soloIndex = -1;     // which cell has audio (-1 = all muted)
let allMuted = true;
let layout = '3x2';     // '3x2' or '2x3'
let contextTarget = -1;

// ── URL builders ─────────────────────────────────────────────────────────────

/**
 * Build a tv.youtube.com URL for the given video/channel ID.
 * We load the real YouTube TV page (not the embed API) so DRM works.
 * The declarativeNetRequest rule in rules.json strips X-Frame-Options
 * so these pages can be iframed inside our extension.
 */
function tvUrl(id) {
  return `https://tv.youtube.com/watch/${id}`;
}

function parseVideoId(input) {
  input = (input || '').trim();
  if (!input) return '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input;
  if (/^UC[a-zA-Z0-9_-]{22}$/.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.hostname === 'youtu.be') return url.pathname.slice(1).split('?')[0];
    if (url.hostname.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v) return v;
      const liveMatch = url.pathname.match(/\/live\/([a-zA-Z0-9_-]{11})/);
      if (liveMatch) return liveMatch[1];
      const watchMatch = url.pathname.match(/\/watch\/([a-zA-Z0-9_-]{11})(?:[^a-zA-Z0-9_-]|$)/);
      if (watchMatch) return watchMatch[1];
      const channelMatch = url.pathname.match(/\/channel\/(UC[a-zA-Z0-9_-]{22})/);
      if (channelMatch) return channelMatch[1];
      const embedMatch = url.pathname.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
      if (embedMatch) return embedMatch[1];
    }
  } catch (_) {}
  return input;
}

// ── Audio control via postMessage → content.js ────────────────────────────────

function sendMuteToFrame(iframe, muted) {
  try {
    iframe.contentWindow.postMessage(
      { source: 'mv-multiview', type: 'set-mute', muted },
      'https://tv.youtube.com'
    );
  } catch (_) {}
}

function applyAudioState() {
  document.querySelectorAll('.cell').forEach((cell, i) => {
    const iframe = cell.querySelector('iframe');
    if (!iframe) return;
    const shouldMute = allMuted || i !== soloIndex;
    sendMuteToFrame(iframe, shouldMute);
  });
  updateAudioLabel();
}

// ── Clock ─────────────────────────────────────────────────────────────────────

function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  document.getElementById('clock').textContent = `${h}:${m}:${s}`;
}
setInterval(updateClock, 1000);
updateClock();

// ── VU meter ──────────────────────────────────────────────────────────────────

function animateVU() {
  document.querySelectorAll('.cell-vu').forEach((vu, i) => {
    vu.querySelectorAll('.cell-vu-bar').forEach(b => {
      const active = i === soloIndex && !allMuted;
      b.style.height = active ? (Math.floor(Math.random() * 10) + 2) + 'px' : '2px';
    });
  });
}
setInterval(animateVU, 120);

// ── Render ────────────────────────────────────────────────────────────────────

function buildCell(ch, index) {
  const cell = document.createElement('div');
  cell.className = 'cell' + (index === soloIndex ? ' solo' : '');
  cell.dataset.index = index;

  const hasVideo = !!ch.videoId;

  cell.innerHTML = `
    ${['tl','tr','bl','br'].map(p => `<div class="cell-corner ${p}"></div>`).join('')}

    ${hasVideo ? `<iframe
      src="${tvUrl(ch.videoId)}"
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      allowfullscreen
      title="${ch.name || ch.label}"
    ></iframe>` : `
    <div class="cell-empty">
      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z"/></svg>
      <span class="cell-empty-label">No signal</span>
    </div>`}

    <div class="cell-overlay">
      <div class="cell-top">
        <span class="cell-label">${ch.label}</span>
        <div class="cell-indicators">
          ${hasVideo ? `<div class="cell-dot live"></div>` : '<div class="cell-dot"></div>'}
          ${index === soloIndex && !allMuted ? `<div class="cell-dot audio"></div>` : ''}
        </div>
      </div>
      <div class="cell-bottom">
        <span class="cell-name">${ch.name || (hasVideo ? 'LIVE' : 'UNASSIGNED')}</span>
        <div class="cell-vu">
          ${[6,10,8,12,7].map(h => `<div class="cell-vu-bar" style="height:2px"></div>`).join('')}
        </div>
      </div>
    </div>

    <div class="cell-click-hint">
      <div class="cell-click-hint-inner">${hasVideo ? 'CLICK — SOLO AUDIO' : 'NO SIGNAL'}</div>
    </div>
  `;

  cell.addEventListener('click', (e) => {
    if (e.button !== 0) return;
    if (!hasVideo) return;
    soloIndex = soloIndex === index ? -1 : index;
    allMuted = soloIndex < 0;
    updateSoloVisuals();
    applyAudioState();
    updateStatusbar();
  });

  cell.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, index);
  });

  return cell;
}

/** Update solo highlight without destroying/reloading iframes. */
function updateSoloVisuals() {
  document.querySelectorAll('.cell').forEach((cell, i) => {
    cell.classList.toggle('solo', i === soloIndex);
    const dot = cell.querySelector('.cell-indicators .cell-dot:last-child');
    // rebuild indicators cheaply
    const indEl = cell.querySelector('.cell-indicators');
    if (!indEl) return;
    const hasVideo = !!channels[i]?.videoId;
    indEl.innerHTML = `
      ${hasVideo ? `<div class="cell-dot live"></div>` : '<div class="cell-dot"></div>'}
      ${i === soloIndex && !allMuted ? `<div class="cell-dot audio"></div>` : ''}
    `;
  });
}

function render() {
  const container = document.getElementById('gridContainer');
  container.innerHTML = '';
  container.className = 'grid-container' + (layout === '2x3' ? ' layout-2x3' : '');

  const hasAny = channels.some(c => c.videoId);
  document.getElementById('emptyState').style.display = hasAny ? 'none' : 'flex';

  channels.forEach((ch, i) => container.appendChild(buildCell(ch, i)));

  // Send mute state to all frames shortly after render
  // (iframes need time to load the content script)
  setTimeout(applyAudioState, 3000);
  updateStatusbar();
  updateAudioLabel();
}

// ── Statusbar ─────────────────────────────────────────────────────────────────

function updateStatusbar() {
  const segs = document.getElementById('statusSegments');
  segs.innerHTML = '';
  channels.forEach((ch, i) => {
    if (!ch.videoId) return;
    const seg = document.createElement('div');
    seg.className = 'seg live-seg' + (i === soloIndex ? ' solo-seg' : '');
    seg.textContent = ch.label;
    seg.title = ch.name || ch.label;
    seg.addEventListener('click', () => {
      soloIndex = soloIndex === i ? -1 : i;
      allMuted = soloIndex < 0;
      updateSoloVisuals();
      applyAudioState();
      updateStatusbar();
    });
    segs.appendChild(seg);
  });
  document.getElementById('activeLabel').textContent =
    soloIndex >= 0 ? (channels[soloIndex]?.label || '—') : '—';
}

function updateAudioLabel() {
  const el = document.getElementById('audioLabel');
  if (allMuted || soloIndex < 0) {
    el.textContent = 'MUTED';
    el.style.color = 'var(--text-dim)';
  } else {
    el.textContent = channels[soloIndex]?.label || '—';
    el.style.color = 'var(--amber)';
  }
}

// ── Toolbar controls ──────────────────────────────────────────────────────────

document.getElementById('btnMuteAll').addEventListener('click', function () {
  allMuted = !allMuted;
  if (allMuted) soloIndex = -1;
  this.classList.toggle('active', allMuted);
  updateSoloVisuals();
  applyAudioState();
  updateStatusbar();
});

document.getElementById('btnLayout').addEventListener('click', function () {
  layout = layout === '3x2' ? '2x3' : '3x2';
  this.classList.toggle('active', layout === '2x3');
  render();
});

// ── Context menu ──────────────────────────────────────────────────────────────

const cellMenu = document.getElementById('cellMenu');

function showContextMenu(x, y, index) {
  contextTarget = index;
  const ch = channels[index];
  document.getElementById('cellMenuTitle').textContent =
    ch.label + (ch.name ? ` — ${ch.name}` : '');
  const left = Math.min(x, window.innerWidth - 168);
  const top  = Math.min(y, window.innerHeight - 168);
  cellMenu.style.left = left + 'px';
  cellMenu.style.top  = top  + 'px';
  cellMenu.classList.add('visible');
}

function hideContextMenu() {
  cellMenu.classList.remove('visible');
  contextTarget = -1;
}

document.getElementById('menuSolo').addEventListener('click', () => {
  if (contextTarget < 0) return;
  soloIndex = soloIndex === contextTarget ? -1 : contextTarget;
  allMuted = soloIndex < 0;
  hideContextMenu();
  updateSoloVisuals();
  applyAudioState();
  updateStatusbar();
});

document.getElementById('menuFullscreen').addEventListener('click', () => {
  if (contextTarget < 0) return;
  const cell = document.querySelector(`.cell[data-index="${contextTarget}"]`);
  cell?.requestFullscreen?.();
  hideContextMenu();
});

document.getElementById('menuReload').addEventListener('click', () => {
  if (contextTarget < 0) return;
  const iframe = document.querySelector(`.cell[data-index="${contextTarget}"] iframe`);
  if (iframe) iframe.src = tvUrl(channels[contextTarget].videoId);
  hideContextMenu();
});

document.getElementById('menuClear').addEventListener('click', () => {
  if (contextTarget < 0) return;
  channels[contextTarget].videoId = '';
  channels[contextTarget].name = '';
  if (soloIndex === contextTarget) { soloIndex = -1; allMuted = true; }
  saveAndRender();
  hideContextMenu();
});

document.getElementById('menuClose').addEventListener('click', hideContextMenu);
document.addEventListener('click', (e) => { if (!cellMenu.contains(e.target)) hideContextMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideContextMenu(); });

// ── Keyboard shortcuts ────────────────────────────────────────────────────────

document.addEventListener('keydown', (e) => {
  const num = parseInt(e.key);
  if (num >= 1 && num <= 6) {
    const idx = num - 1;
    if (!channels[idx]?.videoId) return;
    soloIndex = soloIndex === idx ? -1 : idx;
    allMuted = soloIndex < 0;
    updateSoloVisuals();
    applyAudioState();
    updateStatusbar();
    return;
  }
  if (e.key === 'm' || e.key === 'M') {
    allMuted = !allMuted;
    if (allMuted) soloIndex = -1;
    document.getElementById('btnMuteAll').classList.toggle('active', allMuted);
    updateSoloVisuals();
    applyAudioState();
    updateStatusbar();
  }
  if (e.key === 'l' || e.key === 'L') {
    layout = layout === '3x2' ? '2x3' : '3x2';
    document.getElementById('btnLayout').classList.toggle('active', layout === '2x3');
    render();
  }
});

// ── Storage ───────────────────────────────────────────────────────────────────

function saveAndRender() {
  try { chrome.storage.sync.set({ channels }); } catch (_) {
    localStorage.setItem('mv_channels', JSON.stringify(channels));
  }
  render();
}

function loadChannels() {
  try {
    chrome.storage.sync.get(['channels'], (result) => {
      if (result.channels?.length === 6) channels = result.channels;
      render();
    });
  } catch (_) {
    try {
      const saved = localStorage.getItem('mv_channels');
      if (saved) channels = JSON.parse(saved);
    } catch (__) {}
    render();
  }
}

try {
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.channels) { channels = changes.channels.newValue; render(); }
  });
} catch (_) {}

loadChannels();
