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
    contexts: ["action"] // "action" is the context for extension icon
  });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "openYouTubeHistory") {
    chrome.tabs.create({ url: "https://www.youtube.com/feed/history" });
  }
});

// Track API connection status
let apiStatus = {
  lastAttempt: null,
  lastSuccess: null,
  errorCount: 0,
  connected: false
};

// Store API status in chrome.storage for popup access
function updateApiStatus() {
  chrome.storage.local.set({ apiStatus }, function() {
    console.log("API status updated:", apiStatus);
  });
}

// Listen for messages from content script
chrome.runtime.onMessage.addListener(
  function(request, sender, sendResponse) {
    console.log("Message received in background:", request);
    
    if (request.action === "logHistory") {
      // Process history data sent from content script
      console.log("History data received from content script:", request.data);
      // The storage is now handled directly in content.js
      sendResponse({status: "received"});
    }
    else if (request.action === "apiSuccess") {
      // Update API status on successful connection
      apiStatus.lastAttempt = new Date().toISOString();
      apiStatus.lastSuccess = new Date().toISOString();
      apiStatus.connected = true;
      apiStatus.errorCount = 0;
      apiStatus.lastResponse = request.data.apiResponse;
      
      // Show success notification occasionally
      if (Math.random() < 0.1) { // 10% chance to show notification to avoid spamming
        chrome.notifications.create({
          type: 'basic',
          iconUrl: 'images/icon128.png',
          title: 'YouTube History Connected to API',
          message: `Successfully sent ${request.data.count} videos to local API.`,
          priority: 1
        });
      }
      
      updateApiStatus();
      sendResponse({status: "received"});
    }
    else if (request.action === "apiError") {
      // Update API status on error
      apiStatus.lastAttempt = new Date().toISOString();
      apiStatus.connected = false;
      apiStatus.errorCount++;
      apiStatus.lastError = request.error;
      
      // Show error notification on first few errors
      if (apiStatus.errorCount <= 3) {
        chrome.notifications.create({
          type: 'basic',
          iconUrl: 'images/icon128.png',
          title: 'YouTube History API Error',
          message: `Error connecting to local API: ${request.error}. Make sure your local API server is running.`,
          priority: 2
        });
      }
      
      updateApiStatus();
      sendResponse({status: "received"});
    }
    
    // Return true to indicate async response
    return true;
  }
);

// Badge update function to show count of videos tracked
function updateBadge() {
  chrome.storage.local.get(['watchedHistory'], function(result) {
    if (result.watchedHistory) {
      const count = result.watchedHistory.length;
      // Only show badge if we have tracked videos
      if (count > 0) {
        chrome.action.setBadgeText({ text: count.toString() });
        chrome.action.setBadgeBackgroundColor({ color: '#cc0000' }); // YouTube red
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

// Example: Listen for messages from content script (if needed later)
/*
chrome.runtime.onMessage.addListener(
  function(request, sender, sendResponse) {
    console.log("Message received in background:", request);
    if (request.action === "logHistory") {
      // Process history data sent from content script
      console.log("History data from content script:", request.data);
      // Example: Store it using chrome.storage.local.set(...)
    }
    // To send an asynchronous response:
    // return true;
  }
);
*/ 