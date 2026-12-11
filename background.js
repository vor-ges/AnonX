// Service worker: clicking the toolbar icon toggles timeline masking.
// The icon itself shows the state: a green dot (ON) or gray dot (OFF)
// is drawn on its bottom-right corner.

const DEFAULT_ENABLED = true;

// Optional: path to your own base icon inside the extension folder.
// If the file is missing, a simple default icon is drawn instead.
const BASE_ICON_PATH = 'icons/icon128.png';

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
  if (base) {
    ctx.drawImage(base, 0, 0, size, size);
  } else {
    // Default icon: dark rounded square with a white "X"
    const r = size * 0.22;
    ctx.fillStyle = '#14171a';
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(size, 0, size, size, r);
    ctx.arcTo(size, size, 0, size, r);
    ctx.arcTo(0, size, 0, 0, r);
    ctx.arcTo(0, 0, size, 0, r);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(size * 0.62)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('X', size / 2, size / 2 + size * 0.03);
  }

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
  chrome.action.setBadgeText({ text: '' });
  chrome.action.setTitle({
    title: enabled
      ? 'X Name/ID Hider: timeline masking ON (click to turn off)'
      : 'X Name/ID Hider: timeline masking OFF (click to turn on)'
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
