// background.js - Service worker (runs in the background)

// Handle extension installation or update
chrome.runtime.onInstalled.addListener(() => {
  console.log("YouTube History Tracker Extension Installed/Updated.");

  // Initialize storage if needed
  chrome.storage.local.get(['watchedHistory'], function(result) {
    if (!result.watchedHistory) {
      chrome.storage.local.set({ watchedHistory: [] });
      console.log("Initialized empty watch history storage.");
    }
  });

  // Clean up orphaned storage keys from previous versions
  chrome.storage.local.remove(['lastSentVideoUrls', 'apiStatus']);

  // Clear any stale scrape warnings
  chrome.storage.local.set({ scrapeWarning: false });

  // Show an instructions notification when the extension is first installed
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'images/icon128.png',
    title: 'YouTube History Tracker',
    message: 'Visit your YouTube history page to start tracking watched videos!',
    priority: 2
  });
});

// Add a context menu option to open YouTube history page
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "openYouTubeHistory",
    title: "Open YouTube History Page",
    contexts: ["action"]
  });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "openYouTubeHistory") {
    chrome.tabs.create({ url: "https://www.youtube.com/feed/history" });
  }
});

// Listen for messages from content script
chrome.runtime.onMessage.addListener(
  function(request, sender, sendResponse) {
    if (request.action === "logHistory") {
      console.log("History data received from content script:", request.data);
      sendResponse({status: "received"});
    }
    else if (request.action === "selectorsBroken") {
      // YouTube DOM selectors aren't finding any videos — warn the user
      chrome.action.setBadgeText({ text: "!" });
      chrome.action.setBadgeBackgroundColor({ color: '#FF9800' }); // Orange warning
      chrome.storage.local.set({ scrapeWarning: true });

      chrome.notifications.create('selectorWarning', {
        type: 'basic',
        iconUrl: 'images/icon128.png',
        title: 'YouTube History Tracker',
        message: 'Scraping may be broken. YouTube may have changed its page structure. No videos were found.',
        priority: 2
      });
      sendResponse({status: "received"});
    }
    else if (request.action === "selectorsRecovered") {
      // Selectors are working again — clear the warning
      chrome.storage.local.set({ scrapeWarning: false });
      updateBadge(); // Restore normal badge
      sendResponse({status: "received"});
    }
    else if (request.action === "storageError") {
      // Storage write failed (likely quota exceeded)
      chrome.action.setBadgeText({ text: "!" });
      chrome.action.setBadgeBackgroundColor({ color: '#F44336' }); // Red error
      chrome.storage.local.set({ scrapeWarning: true, scrapeWarningMessage: 'Storage error: ' + request.error });

      chrome.notifications.create('storageError', {
        type: 'basic',
        iconUrl: 'images/icon128.png',
        title: 'YouTube History Tracker',
        message: 'Storage error: ' + request.error + '. Try clearing some history.',
        priority: 2
      });
      sendResponse({status: "received"});
    }
    return true;
  }
);

// Badge update function to show count of videos tracked
function updateBadge() {
  chrome.storage.local.get(['watchedHistory'], function(result) {
    if (result.watchedHistory) {
      const count = result.watchedHistory.length;
      if (count > 0) {
        chrome.action.setBadgeText({ text: count.toString() });
        chrome.action.setBadgeBackgroundColor({ color: '#cc0000' });
      } else {
        chrome.action.setBadgeText({ text: '' });
      }
    }
  });
}

// Update badge when storage changes
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.watchedHistory) {
    updateBadge();
  }
});

// Initial badge update
updateBadge();