// Service worker: clicking the toolbar icon toggles timeline masking.
// The icon itself shows the state: a green dot (ON) or gray dot (OFF)
// is drawn on its bottom-right corner.

const DEFAULT_ENABLED = true;

const BASE_ICON_PATH = 'icons/AnonX-128.png';

const COLOR_ON = '#22c55e';   // green
const COLOR_OFF = '#9ca3af';  // gray

let baseBitmapPromise = null;

function loadBaseBitmap() {
  if (!baseBitmapPromise) {
    baseBitmapPromise = fetch(chrome.runtime.getURL(BASE_ICON_PATH))
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error('no icon'))))
      .then((blob) => createImageBitmap(blob))
      .catch(() => null);
  }
  return baseBitmapPromise;
}

async function drawIcon(size, enabled) {
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');

  const base = await loadBaseBitmap();
  if (base) ctx.drawImage(base, 0, 0, size, size);

  // State dot at the bottom-right corner (white ring keeps it readable)
  const dotR = size * 0.27;
  const cx = size - dotR - size * 0.02;
  const cy = size - dotR - size * 0.02;
  ctx.beginPath();
  ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
  ctx.fillStyle = enabled ? COLOR_ON : COLOR_OFF;
  ctx.fill();
  ctx.lineWidth = Math.max(1, size * 0.08);
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  return ctx.getImageData(0, 0, size, size);
}

async function updateIcon(enabled) {
  const sizes = [16, 32, 48, 128];
  const imageData = {};
  for (const size of sizes) {
    imageData[size] = await drawIcon(size, enabled);
  }
  chrome.action.setIcon({ imageData });
  chrome.action.setTitle({
    title: enabled
      ? 'AnonX: timeline masking ON (click to turn off)'
      : 'AnonX: timeline masking OFF (click to turn on)'
  });
}

function refreshIcon() {
  chrome.storage.local.get({ maskTimeline: DEFAULT_ENABLED }, (items) => {
    updateIcon(items.maskTimeline);
  });
}

// Toggle on icon click
chrome.action.onClicked.addListener(() => {
  chrome.storage.local.get({ maskTimeline: DEFAULT_ENABLED }, (items) => {
    chrome.storage.local.set({ maskTimeline: !items.maskTimeline });
  });
});

// Keep the icon in sync with the stored value
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.maskTimeline) {
    updateIcon(changes.maskTimeline.newValue);
  }
});

chrome.runtime.onInstalled.addListener(refreshIcon);
chrome.runtime.onStartup.addListener(refreshIcon);
refreshIcon();
