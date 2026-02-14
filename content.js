// content.js - This script runs on the YouTube history page

const DEBUG = false;
function debugLog(...args) {
  if (DEBUG) console.log(...args);
}

debugLog("YouTube History Tracker: Content script loaded.");

// --- Configuration ---
// CSS selectors based on actual YouTube history page structure
const CSS_SELECTOR_FOR_VIDEO_ITEM_CONTAINER = "#dismissible.style-scope.ytd-video-renderer"; // The main container for each video entry
const CSS_SELECTOR_FOR_VIDEO_LINK = "a#video-title"; // The link element within the container
const CSS_SELECTOR_FOR_CHANNEL_NAME = "ytd-channel-name #text a"; // Channel name
const CSS_SELECTOR_FOR_DESCRIPTION = "#description-text"; // Video description if available
// Note: YouTube often uses complex, generated class names. Selectors might need to be updated if YouTube changes its structure.

// Configuration settings
const N_VIDEOS_TO_LOG = 200; // How many videos to log each time the script runs

function scrapeHistory() {
    debugLog("YouTube History Tracker: Scraping history...");
    const videosFound = [];
    // Find all elements that likely represent a video entry
    const videoElements = document.querySelectorAll(CSS_SELECTOR_FOR_VIDEO_ITEM_CONTAINER);

    debugLog(`Found ${videoElements.length} potential video containers.`);

    if (videoElements.length === 0) {
        debugLog("No video containers found. Check CSS Selectors or if you are logged in.");
        return;
    }

    videoElements.forEach((element, index) => {
        if (index >= N_VIDEOS_TO_LOG) return; // Only process the top N

        try {
            // Find the link element within the container
            const linkElement = element.querySelector(CSS_SELECTOR_FOR_VIDEO_LINK);
            const channelElement = element.querySelector(CSS_SELECTOR_FOR_CHANNEL_NAME);
            const descriptionElement = element.querySelector(CSS_SELECTOR_FOR_DESCRIPTION);

            if (linkElement) {
                const video_url = linkElement.href; // Get the URL from the href attribute
                // Get the title, either from the 'title' attribute or inner text
                const video_title = linkElement.getAttribute('title') || linkElement.textContent.trim();
                // Get channel info if available
                const channel_name = channelElement ? channelElement.textContent.trim() : "Unknown Channel";
                const channel_url = channelElement ? channelElement.href : "";
                // Get description if available
                const description = descriptionElement ? descriptionElement.textContent.trim() : "";

                // Create a timestamp for when this video was found
                const timestamp = new Date().toISOString();

                if (video_url && video_title) {
                    videosFound.push({
                        title: video_title,
                        url: video_url,
                        channel: channel_name,
                        channel_url: channel_url,
                        description: description,
                        scraped_at: timestamp
                    });
                } else {
                     console.warn("Found link element but couldn't extract URL or Title:", linkElement);
                }
            }
        } catch (e) {
            console.error("Error processing a video element:", e, element);
        }
    });

    if (videosFound.length > 0) {
        debugLog(`\n--- Most Recent ${videosFound.length} Videos Found ---`);

        // Store in chrome.storage for later use in the popup
        storeWatchHistory(videosFound);
    } else {
        debugLog("No valid video titles/URLs extracted. Check selectors.");
    }
}

// Store watch history in chrome storage
function storeWatchHistory(videos) {
    // Get existing history first
    chrome.storage.local.get(['watchedHistory'], function(result) {
        let existingHistory = result.watchedHistory || [];

        // Add new videos, avoiding duplicates by checking URLs
        const newHistory = [...existingHistory];

        videos.forEach(video => {
            // Validate required fields
            if (!video.url || !video.title || typeof video.url !== 'string') return;

            // Sanitize: trim strings
            video.title = String(video.title).trim();
            video.url = String(video.url).trim();
            video.channel = video.channel ? String(video.channel).trim() : 'Unknown Channel';

            // Check if video already exists in history
            const existingIndex = newHistory.findIndex(v => v.url === video.url);

            if (existingIndex >= 0) {
                // Update the existing entry with new timestamp
                newHistory[existingIndex].scraped_at = video.scraped_at;
            } else {
                // Add new video to history
                newHistory.push(video);
            }
        });

        // Sort by most recently scraped
        newHistory.sort((a, b) => new Date(b.scraped_at) - new Date(a.scraped_at));

        // Limit history size
        const MAX_HISTORY_SIZE = 5000;
        const limitedHistory = newHistory.slice(0, MAX_HISTORY_SIZE);

        // Store back to chrome.storage
        chrome.storage.local.set({
            watchedHistory: limitedHistory
        }, function() {
            debugLog(`Stored ${limitedHistory.length} videos in watch history.`);
        });
    });
}

// Function to check if the current videos are different from the last processed batch
function hasNewContent(currentVideos, previouslyProcessedUrls) {
    if (!previouslyProcessedUrls || previouslyProcessedUrls.length === 0) {
        return true; // First run or no previously processed videos
    }

    // Check if there are any videos not in the previously processed list
    return currentVideos.some(video => !previouslyProcessedUrls.includes(video));
}

// --- Run Scraping ---
// Run initially when the script loads
scrapeHistory();

// --- Handle Infinite Scroll ---
// YouTube uses infinite scroll. Let's implement a MutationObserver to detect new videos
const targetNode = document.querySelector('ytd-app') || document.body;
const config = { childList: true, subtree: true };

let debounceTimer;
let lastProcessedVideoUrls = []; // Track last processed video URLs

const callback = function(mutationsList, observer) {
    // Use a debounce mechanism to avoid running scrape too often during rapid changes
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
        debugLog("YouTube History Tracker: Page changed, checking for new content...");

        // Quick check for video elements
        const videoElements = document.querySelectorAll(CSS_SELECTOR_FOR_VIDEO_ITEM_CONTAINER);
        const currentVideoUrls = Array.from(videoElements)
            .slice(0, N_VIDEOS_TO_LOG)
            .map(element => {
                const linkElement = element.querySelector(CSS_SELECTOR_FOR_VIDEO_LINK);
                return linkElement ? linkElement.href : null;
            })
            .filter(url => url !== null);

        // Only run full scrape if we have new content
        if (hasNewContent(currentVideoUrls, lastProcessedVideoUrls)) {
            debugLog("New content detected, re-scraping...");
            lastProcessedVideoUrls = currentVideoUrls;
            scrapeHistory();
        } else {
            debugLog("No new content detected, skipping scrape.");
        }
    }, 1000); // Wait 1 second after the last change
};

const observer = new MutationObserver(callback);
observer.observe(targetNode, config);

// Remember to disconnect the observer if the script is unloaded
window.addEventListener('unload', () => observer.disconnect());

// Periodically re-run scrapeHistory to catch any changes
let lastPeriodicScrapeTime = Date.now();
setInterval(() => {
    const now = Date.now();
    // Only scrape if it's been at least 60 seconds since the last scrape
    if (now - lastPeriodicScrapeTime >= 60000) {
        debugLog("YouTube History Tracker: Periodic refresh scrape...");
        lastPeriodicScrapeTime = now;
        scrapeHistory();
    }
}, 60000); // Check every minute