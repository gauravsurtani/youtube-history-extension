// popup.js - Script for the extension popup UI
document.addEventListener('DOMContentLoaded', function() {
  const historyList = document.getElementById('historyList');
  const emptyHistory = document.getElementById('emptyHistory');
  const loading = document.getElementById('loading');
  const apiStatus = document.getElementById('apiStatus');
  const apiConnected = document.getElementById('apiConnected');
  const apiDisconnected = document.getElementById('apiDisconnected');
  
  // Format a date in a human-readable format
  function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
      // Today, show time
      return `Today at ${date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return `${diffDays} days ago`;
    } else {
      return date.toLocaleDateString();
    }
  }
  
  // Create a list item for each video in the history
  function createVideoListItem(video) {
    const listItem = document.createElement('li');
    listItem.className = 'history-item';
    
    // Create and append title as a link
    const titleLink = document.createElement('a');
    titleLink.className = 'video-title';
    titleLink.textContent = video.title;
    titleLink.href = video.url;
    titleLink.target = '_blank'; // Open in new tab
    listItem.appendChild(titleLink);
    
    // Create and append channel name if available
    if (video.channel && video.channel !== 'Unknown Channel') {
      const channelName = document.createElement('div');
      channelName.className = 'channel-name';
      
      if (video.channel_url) {
        const channelLink = document.createElement('a');
        channelLink.textContent = video.channel;
        channelLink.href = video.channel_url;
        channelLink.target = '_blank';
        channelLink.style.color = 'inherit';
        channelLink.style.textDecoration = 'none';
        channelName.appendChild(channelLink);
      } else {
        channelName.textContent = video.channel;
      }
      
      listItem.appendChild(channelName);
    }
    
    // Create and append timestamp
    const timestamp = document.createElement('div');
    timestamp.className = 'timestamp';
    timestamp.textContent = `Seen: ${formatDate(video.scraped_at)}`;
    listItem.appendChild(timestamp);
    
    return listItem;
  }
  
  // Show API connection status
  function updateApiStatusUI(status) {
    if (!status) {
      apiStatus.classList.add('hidden');
      return;
    }
    
    apiStatus.classList.remove('hidden');
    
    if (status.connected) {
      apiConnected.classList.remove('hidden');
      apiDisconnected.classList.add('hidden');
      
      // Update last success time if available
      if (status.lastSuccess) {
        const lastSuccessSpan = apiConnected.querySelector('span');
        lastSuccessSpan.textContent = `Connected to local API (Last sync: ${formatDate(status.lastSuccess)})`;
      }
    } else {
      apiConnected.classList.add('hidden');
      apiDisconnected.classList.remove('hidden');
      
      // Update error message if available
      if (status.lastError) {
        const errorSpan = apiDisconnected.querySelector('span');
        errorSpan.textContent = `Disconnected from local API: ${status.lastError}`;
      }
    }
  }
  
  // Load both watch history and API status
  chrome.storage.local.get(['watchedHistory', 'apiStatus'], function(result) {
    // Hide loading indicator
    loading.style.display = 'none';
    
    // Update API status display
    updateApiStatusUI(result.apiStatus);
    
    // Display watch history if available
    if (result.watchedHistory && result.watchedHistory.length > 0) {
      // Display the history
      result.watchedHistory.forEach(video => {
        const item = createVideoListItem(video);
        historyList.appendChild(item);
      });
    } else {
      // Show empty state message
      emptyHistory.style.display = 'block';
    }
  });
  
  // Add an event listener for the open API connection settings button, if you add one
}); 