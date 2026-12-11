// Service worker: clicking the toolbar icon toggles timeline masking,
// and the icon badge shows the current state (ON / OFF).

const DEFAULT_ENABLED = true;

function updateBadge(enabled) {
  chrome.action.setBadgeText({ text: enabled ? 'ON' : 'OFF' });
  chrome.action.setBadgeBackgroundColor({ color: enabled ? '#2e7d32' : '#757575' });
  chrome.action.setTitle({
    title: enabled
      ? 'X Name/ID Hider: timeline masking ON (click to turn off)'
      : 'X Name/ID Hider: timeline masking OFF (click to turn on)'
  });
}

function refreshBadge() {
  chrome.storage.local.get({ maskTimeline: DEFAULT_ENABLED }, (items) => {
    updateBadge(items.maskTimeline);
  });
}

// Toggle on icon click
chrome.action.onClicked.addListener(() => {
  chrome.storage.local.get({ maskTimeline: DEFAULT_ENABLED }, (items) => {
    chrome.storage.local.set({ maskTimeline: !items.maskTimeline });
  });
});

// Keep the badge in sync with the stored value
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.maskTimeline) {
    updateBadge(changes.maskTimeline.newValue);
  }
});

chrome.runtime.onInstalled.addListener(refreshBadge);
chrome.runtime.onStartup.addListener(refreshBadge);
refreshBadge();
