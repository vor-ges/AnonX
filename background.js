// Service worker: clicking the toolbar icon toggles timeline masking.
// The current state is shown by the dot on the page (see content.js),
// so no badge text is displayed on the icon.

const DEFAULT_ENABLED = true;

function updateBadge(enabled) {
  chrome.action.setBadgeText({ text: '' }); // clear any badge text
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
