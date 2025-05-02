// content.js - This script runs on the YouTube history page

console.log("YouTube History Tracker: Content script loaded.");

// --- Configuration ---
// CSS selectors based on actual YouTube history page structure
const CSS_SELECTOR_FOR_VIDEO_ITEM_CONTAINER = "#dismissible.style-scope.ytd-video-renderer"; // The main container for each video entry
const CSS_SELECTOR_FOR_VIDEO_LINK = "a#video-title"; // The link element within the container
const CSS_SELECTOR_FOR_CHANNEL_NAME = "ytd-channel-name #text a"; // Channel name
const CSS_SELECTOR_FOR_DESCRIPTION = "#description-text"; // Video description if available
// Note: YouTube often uses complex, generated class names. Selectors might need to be updated if YouTube changes its structure.

// Configuration settings
const N_VIDEOS_TO_LOG = 200; // How many videos to log each time the script runs
const LOCAL_API_ENDPOINT = "http://127.0.0.1:5000/api/youtube/history"; // URL to your local API
const ENABLE_LOCAL_API = true; // Set to false to disable sending data to local API

function scrapeHistory() {
    console.log("YouTube History Tracker: Scraping history...");
    const videosFound = [];
    // Find all elements that likely represent a video entry
    const videoElements = document.querySelectorAll(CSS_SELECTOR_FOR_VIDEO_ITEM_CONTAINER);

    console.log(`Found ${videoElements.length} potential video containers.`);

    if (videoElements.length === 0) {
        console.log("No video containers found. Check CSS Selectors or if you are logged in.");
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
            } else {
                 // This might happen for non-video items or if the selector is wrong
                 // console.warn("Could not find video link element within container:", element);
            }
        } catch (e) {
            console.error("Error processing a video element:", e, element);
        }
    });

    if (videosFound.length > 0) {
        console.log(`\n--- Most Recent ${videosFound.length} Videos Found ---`);
        videosFound.forEach((video, i) => {
            console.log(`${i + 1}. Title: ${video.title}`);
            console.log(`   URL: ${video.url}`);
            console.log(`   Channel: ${video.channel}`);
            if (video.description) {
                console.log(`   Description: ${video.description.substring(0, 100)}${video.description.length > 100 ? '...' : ''}`);
            }
        });
        console.log("--------------------------------------");
        
        // Store in chrome.storage for later use in the popup
        storeWatchHistory(videosFound);
        
        // Optionally send to local API
        if (ENABLE_LOCAL_API) {
            // Get previously sent videos to avoid sending duplicates to API
            chrome.storage.local.get(['lastSentVideoUrls'], function(result) {
                const lastSentUrls = result.lastSentVideoUrls || [];
                
                // Check if there are new videos we haven't sent yet
                const newVideos = videosFound.filter(video => !lastSentUrls.includes(video.url));
                
                if (newVideos.length > 0) {
                    console.log(`Found ${newVideos.length} new videos to send to API`);
                    sendToLocalAPI(newVideos);
                } else {
                    console.log('No new videos to send to API');
                }
            });
        }
    } else {
        console.log("No valid video titles/URLs extracted. Check selectors.");
    }
}

// Send watch history to local API
function sendToLocalAPI(videos) {
    // Get unique videos while preserving order
    const uniqueVideos = [];
    const seenUrls = new Set();
    
    // Process videos in their original order
    videos.forEach(video => {
        // Only add videos we haven't seen yet
        if (!seenUrls.has(video.url)) {
            uniqueVideos.push(video);
            seenUrls.add(video.url);
        }
    });
    
    // Only send the most recent 25 unique videos to avoid overwhelming the API
    const videosToSend = uniqueVideos.slice(0, 25);
    
    // Track the video URLs we're sending in this batch
    const sentVideoUrls = videosToSend.map(v => v.url);
    console.log(`Sending ${videosToSend.length} unique videos to API. First video: "${videosToSend[0]?.title}"`);
    
    fetch(LOCAL_API_ENDPOINT, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            videos: videosToSend,
            timestamp: new Date().toISOString(),
            source: 'youtube-history-tracker-extension'
        })
    })
    .then(response => {
        if (!response.ok) {
            throw new Error(`HTTP error! Status: ${response.status}`);
        }
        return response.json();
    })
    .then(data => {
        console.log('Successfully sent watch history to local API:', data);
        
        // Store the last successfully sent batch to avoid resending duplicates
        chrome.storage.local.set({ lastSentVideoUrls: sentVideoUrls }, function() {
            console.log('Updated last sent video URLs');
        });
        
        // Notify the background script
        chrome.runtime.sendMessage({
            action: "apiSuccess",
            data: {
                count: videosToSend.length,
                apiResponse: data
            }
        });
    })
    .catch(error => {
        console.error('Error sending watch history to local API:', error);
        
        // Notify the background script about the error
        chrome.runtime.sendMessage({
            action: "apiError",
            error: error.message
        });
    });
}

// Store watch history in chrome storage
function storeWatchHistory(videos) {
    // Get existing history first
    chrome.storage.local.get(['watchedHistory'], function(result) {
        let existingHistory = result.watchedHistory || [];
        
        // Add new videos, avoiding duplicates by checking URLs
        const newHistory = [...existingHistory];
        
        videos.forEach(video => {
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
        
        // Limit history size if needed (e.g., keep last 100 videos)
        const MAX_HISTORY_SIZE = 100;
        const limitedHistory = newHistory.slice(0, MAX_HISTORY_SIZE);
        
        // Store back to chrome.storage
        chrome.storage.local.set({
            watchedHistory: limitedHistory
        }, function() {
            console.log(`Stored ${limitedHistory.length} videos in watch history.`);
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
        console.log("YouTube History Tracker: Page changed, checking for new content...");
        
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
            console.log("New content detected, re-scraping...");
            lastProcessedVideoUrls = currentVideoUrls;
            scrapeHistory();
        } else {
            console.log("No new content detected, skipping scrape.");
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
        console.log("YouTube History Tracker: Periodic refresh scrape...");
        lastPeriodicScrapeTime = now;
        scrapeHistory();
    } else {
        console.log("Skipping periodic scrape - too soon since last scrape");
    }
}, 60000); // Check every minute 