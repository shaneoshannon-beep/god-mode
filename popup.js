const DEFAULT_CHANNELS = [
  { label: 'CH 01', videoId: '', name: '' },
  { label: 'CH 02', videoId: '', name: '' },
  { label: 'CH 03', videoId: '', name: '' },
  { label: 'CH 04', videoId: '', name: '' },
  { label: 'CH 05', videoId: '', name: '' },
  { label: 'CH 06', videoId: '', name: '' },
];

function tvIcon() {
  return `<svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z"/>
  </svg>`;
}

function renderGrid(channels) {
  const preview = document.getElementById('gridPreview');
  preview.innerHTML = '';
  channels.forEach((ch, i) => {
    const cell = document.createElement('div');
    cell.className = 'cell' + (ch.videoId ? ' has-channel' : '');
    cell.innerHTML = `
      <div class="cell-num">${ch.label}</div>
      <div class="cell-icon">${tvIcon()}</div>
      <div class="cell-bar"></div>
    `;
    preview.appendChild(cell);
  });
}

function updateCount(channels) {
  const set = channels.filter(c => c.videoId).length;
  document.getElementById('channelCount').textContent = `${set} / 6 SET`;
}

chrome.storage.sync.get(['channels'], (result) => {
  const channels = result.channels || DEFAULT_CHANNELS;
  renderGrid(channels);
  updateCount(channels);
});

document.getElementById('btnLaunch').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('multiview.html') });
  window.close();
});

document.getElementById('btnConfig').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('config.html') });
  window.close();
});
