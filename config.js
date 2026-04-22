const PRESETS = [
  { name: 'NASA Live', id: '21X5lGlDOfg' },
  { name: 'Earth from ISS', id: 'P5iomeJdVuI' },
  { name: 'lofi hip hop', id: 'jfKfPfyJRdk' },
  { name: 'Sky News', id: '9Auq9mYxFEE' },
  { name: 'Bloomberg TV', id: 'dp8PhLsUcFE' },
  { name: 'DW News', id: 'mfnb8cr5bBo' },
  { name: 'Al Jazeera', id: 'B1cMDFtcYhQ' },
  { name: 'Euronews', id: 'RBumgq5yVrA' },
  { name: 'ABC News', id: 'w_Ma8oQLmSM' },
  { name: 'Relaxing Nature', id: 'PkLM4LKRR3o' },
  { name: 'Tokyo Streets', id: 'cAKgePa9Yds' },
  { name: 'Chillhop Music', id: '7NOSDKb0HlU' },
];

const DEFAULT_CHANNELS = Array.from({ length: 6 }, (_, i) => ({
  label: `CH 0${i + 1}`,
  videoId: '',
  name: '',
}));

let channels = [...DEFAULT_CHANNELS];

function isValidId(id) {
  // 11-char video ID or 24-char channel ID (UC...)
  return /^[a-zA-Z0-9_-]{11}$/.test(id) || /^UC[a-zA-Z0-9_-]{22}$/.test(id);
}

function parseVideoId(input) {
  input = (input || '').trim();
  if (!input) return '';
  // bare video ID or channel ID
  if (isValidId(input)) return input;
  try {
    const url = new URL(input);
    if (url.hostname === 'youtu.be') return url.pathname.slice(1).split('?')[0];
    if (url.hostname.includes('youtube.com')) {
      // Standard ?v= param
      const v = url.searchParams.get('v');
      if (v) return v;
      // /live/VIDEO_ID
      const liveMatch = url.pathname.match(/\/live\/([a-zA-Z0-9_-]{11})/);
      if (liveMatch) return liveMatch[1];
      // tv.youtube.com/watch/VIDEO_ID or /watch/VIDEO_ID (11-char)
      const watchMatch = url.pathname.match(/\/watch\/([a-zA-Z0-9_-]{11})(?:[^a-zA-Z0-9_-]|$)/);
      if (watchMatch) return watchMatch[1];
      // /channel/CHANNEL_ID (UC...)
      const channelMatch = url.pathname.match(/\/channel\/(UC[a-zA-Z0-9_-]{22})/);
      if (channelMatch) return channelMatch[1];
      // /embed/VIDEO_ID
      const embedMatch = url.pathname.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
      if (embedMatch) return embedMatch[1];
    }
  } catch (_) {}
  return input;
}

function thumbUrl(videoId) {
  return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
}

function renderCard(ch, index) {
  const card = document.createElement('div');
  card.className = 'channel-card' + (ch.videoId ? ' has-channel' : '');
  card.dataset.index = index;

  card.innerHTML = `
    <div class="card-header">
      <span class="card-label">${ch.label}</span>
      <span class="card-status ${ch.videoId ? 'live' : ''}">${ch.videoId ? 'CONFIGURED' : 'EMPTY'}</span>
    </div>
    <div class="field">
      <label>YouTube URL or Video ID</label>
      <input
        type="text"
        class="url-input ${ch.videoId ? 'valid' : ''}"
        placeholder="youtube.com/watch?v=..., tv.youtube.com/watch/UC..., or ID"
        value="${ch.videoId || ''}"
        data-index="${index}"
      >
      <div class="field-hint">YouTube, YouTube TV (tv.youtube.com), or bare video/channel ID.</div>
    </div>
    <div class="field">
      <label>Display Name (optional)</label>
      <input
        type="text"
        class="name-input"
        placeholder="e.g. CNN, Sky News, NASA..."
        value="${ch.name || ''}"
        data-index="${index}"
      >
    </div>
    <div class="preview-thumb ${ch.videoId ? 'visible' : ''}" data-index="${index}">
      ${ch.videoId ? `<img src="${thumbUrl(ch.videoId)}" alt="thumbnail" onerror="this.style.display='none'">` : ''}
      <span class="preview-thumb-label">${ch.videoId || ''}</span>
    </div>
  `;

  const urlInput = card.querySelector('.url-input');
  const nameInput = card.querySelector('.name-input');
  const thumb = card.querySelector('.preview-thumb');
  const statusEl = card.querySelector('.card-status');

  urlInput.addEventListener('input', () => {
    const raw = urlInput.value;
    const vid = parseVideoId(raw);
    channels[index].videoId = vid;

    if (!raw) {
      urlInput.className = 'url-input';
      thumb.classList.remove('visible');
      thumb.innerHTML = '';
      statusEl.className = 'card-status';
      statusEl.textContent = 'EMPTY';
      card.classList.remove('has-channel');
    } else if (isValidId(vid)) {
      urlInput.className = 'url-input valid';
      const isChannel = /^UC/.test(vid);
      thumb.classList.add('visible');
      thumb.innerHTML = isChannel
        ? `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--amber-dim);font-size:9px;letter-spacing:2px;">CHANNEL LIVE STREAM</div>
           <span class="preview-thumb-label">${vid}</span>`
        : `<img src="${thumbUrl(vid)}" alt="thumbnail" onerror="this.style.display='none'">
           <span class="preview-thumb-label">${vid}</span>`;
      statusEl.className = 'card-status live';
      statusEl.textContent = 'CONFIGURED';
      card.classList.add('has-channel');
    } else {
      urlInput.className = 'url-input invalid';
      thumb.classList.remove('visible');
      statusEl.className = 'card-status';
      statusEl.textContent = 'INVALID';
      card.classList.remove('has-channel');
    }
  });

  nameInput.addEventListener('input', () => {
    channels[index].name = nameInput.value;
  });

  return card;
}

function renderCards() {
  const grid = document.getElementById('channelsGrid');
  grid.innerHTML = '';
  channels.forEach((ch, i) => grid.appendChild(renderCard(ch, i)));
}

function renderPresets() {
  const grid = document.getElementById('presetsGrid');
  PRESETS.forEach(p => {
    const item = document.createElement('div');
    item.className = 'preset-item';
    item.title = `Add "${p.name}" to first empty slot`;
    item.innerHTML = `
      <div class="preset-icon">
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
      </div>
      <div class="preset-info">
        <div class="preset-name">${p.name}</div>
        <div class="preset-id">${p.id}</div>
      </div>
    `;
    item.addEventListener('click', () => {
      const empty = channels.findIndex(c => !c.videoId);
      if (empty === -1) {
        showToast('All slots full — clear one first');
        return;
      }
      channels[empty].videoId = p.id;
      channels[empty].name = p.name;
      renderCards();
      showToast(`"${p.name}" → ${channels[empty].label}`);
    });
    grid.appendChild(item);
  });
}

function save() {
  try {
    chrome.storage.sync.set({ channels }, () => {
      showToast('Channels Saved');
    });
  } catch (_) {
    localStorage.setItem('mv_channels', JSON.stringify(channels));
    showToast('Channels Saved (local)');
  }
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('visible');
  setTimeout(() => t.classList.remove('visible'), 2200);
}

document.getElementById('btnSave').addEventListener('click', save);

document.getElementById('btnClearAll').addEventListener('click', () => {
  channels = [...DEFAULT_CHANNELS];
  renderCards();
  showToast('All Slots Cleared');
});

// Load
try {
  chrome.storage.sync.get(['channels'], (result) => {
    if (result.channels?.length === 6) channels = result.channels;
    renderCards();
    renderPresets();
  });
} catch (_) {
  try {
    const saved = localStorage.getItem('mv_channels');
    if (saved) channels = JSON.parse(saved);
  } catch (__) {}
  renderCards();
  renderPresets();
}
