/**
 * Content script — injected into all tv.youtube.com frames.
 * 1. Hides YouTube TV navigation chrome
 * 2. Forces video to fill the viewport
 * 3. Enforces mute state (YouTube TV resets it on ad breaks)
 */

// ── Nav chrome removal ────────────────────────────────────────────────────────

const HIDE_CSS = `
  html, body {
    overflow: hidden !important;
    background: #000 !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  ytv-masthead, ytv-guide, ytv-pivot-bar,
  [role="navigation"], [role="banner"] {
    display: none !important;
    width: 0 !important;
    height: 0 !important;
    overflow: hidden !important;
  }
`;

function injectStyles() {
  let el = document.getElementById('mv-hide-css');
  if (!el) {
    el = document.createElement('style');
    el.id = 'mv-hide-css';
    (document.head || document.documentElement).appendChild(el);
  }
  el.textContent = HIDE_CSS;
}
injectStyles();

// ── Force video to fill viewport ──────────────────────────────────────────────
// Walk up from <video> and force every ancestor to position:fixed 100vw×100vh.
// Uses a guard flag to prevent the style changes from re-triggering observers.

let _positioning = false;

function forceVideoFullscreen() {
  if (_positioning) return;
  const video = document.querySelector('video');
  if (!video) return;

  _positioning = true;

  const fillStyle = 'position:fixed!important;top:0!important;left:0!important;' +
    'width:100vw!important;height:100vh!important;max-width:100vw!important;' +
    'max-height:100vh!important;margin:0!important;padding:0!important;' +
    'overflow:hidden!important;background:#000!important;transform:none!important;z-index:1!important;';

  let el = video.parentElement;
  while (el && el !== document.documentElement) {
    el.setAttribute('style', (el.getAttribute('style') || '') + fillStyle);
    el = el.parentElement;
  }

  video.setAttribute('style',
    'position:absolute!important;top:0!important;left:0!important;' +
    'width:100%!important;height:100%!important;object-fit:contain!important;' +
    'z-index:2!important;margin:0!important;padding:0!important;transform:none!important;'
  );

  _positioning = false;
}

// Run at staggered intervals after load — no MutationObserver (avoids feedback loop)
function scheduleFullscreen() {
  injectStyles();
  forceVideoFullscreen();
  [800, 2000, 4000, 8000].forEach(ms => setTimeout(() => {
    injectStyles();
    forceVideoFullscreen();
  }, ms));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', scheduleFullscreen);
} else {
  scheduleFullscreen();
}

// ── Audio control ─────────────────────────────────────────────────────────────

let _muted = true;

function applyMute(muted) {
  _muted = muted;
  document.querySelectorAll('video').forEach(v => {
    v.muted = muted;
    if (!muted) { v.volume = 1; v.play().catch(() => {}); }
  });
}

// Enforce mute state on an interval — YouTube TV resets video.muted on ad breaks.
// 1s interval is sufficient and much lighter than 300ms across 6 iframes.
setInterval(() => {
  if (!_muted) return;
  document.querySelectorAll('video').forEach(v => {
    if (!v.muted) { v.muted = true; v.volume = 0; }
  });
}, 1000);

// Start muted and watch for dynamically added <video> elements
function muteOnLoad() {
  applyMute(true);
  // Lightweight observer — only watches direct children being added, not full subtree
  new MutationObserver((mutations) => {
    const hasNewVideo = mutations.some(m =>
      [...m.addedNodes].some(n => n.nodeName === 'VIDEO' ||
        (n.querySelectorAll && n.querySelectorAll('video').length > 0))
    );
    if (hasNewVideo) applyMute(_muted);
  }).observe(document.body || document.documentElement, { childList: true, subtree: true });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', muteOnLoad);
} else {
  muteOnLoad();
}

// postMessage from multiview.js
window.addEventListener('message', (e) => {
  if (!e.data || e.data.source !== 'mv-multiview') return;
  if (e.data.type === 'set-mute') applyMute(e.data.muted);
});

try {
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'set-mute') applyMute(msg.muted);
  });
} catch (_) {}
