// popup.js - Script for the extension popup UI
document.addEventListener('DOMContentLoaded', function() {
  const historyList = document.getElementById('historyList');
  const emptyHistory = document.getElementById('emptyHistory');
  const loading = document.getElementById('loading');
  const downloadCsvBtn = document.getElementById('downloadCsv');
  const clearHistoryBtn = document.getElementById('clearHistory');
  const searchInput = document.getElementById('searchInput');
  const loadMoreBtn = document.getElementById('loadMore');
  const clearConfirm = document.getElementById('clearConfirm');
  const confirmClearBtn = document.getElementById('confirmClear');
  const cancelClearBtn = document.getElementById('cancelClear');
  const videoCount = document.getElementById('videoCount');

  const PAGE_SIZE = 20;
  let allHistory = [];
  let filteredHistory = [];
  let displayedCount = 0;

  // Format a date in a human-readable format
  function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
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
    if (!video || !video.title) return null;

    const listItem = document.createElement('li');
    listItem.className = 'history-item';

    // Create and append title as a link
    const titleLink = document.createElement('a');
    titleLink.className = 'video-title';
    titleLink.textContent = video.title;
    titleLink.href = video.url;
    titleLink.target = '_blank';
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

  // Render the history list with pagination
  function renderHistory() {
    historyList.innerHTML = '';
    displayedCount = 0;

    if (filteredHistory.length === 0) {
      emptyHistory.style.display = 'block';
      emptyHistory.textContent = searchInput.value.trim()
        ? 'No videos match your search.'
        : 'No watch history found yet. Visit your YouTube history page to start tracking!';
      loadMoreBtn.style.display = 'none';
    } else {
      emptyHistory.style.display = 'none';
      loadMoreItems();
    }

    updateVideoCount();
  }

  // Load the next page of items
  function loadMoreItems() {
    const end = Math.min(displayedCount + PAGE_SIZE, filteredHistory.length);

    for (let i = displayedCount; i < end; i++) {
      const item = createVideoListItem(filteredHistory[i]);
      if (item) historyList.appendChild(item);
    }

    displayedCount = end;
    loadMoreBtn.style.display = (displayedCount < filteredHistory.length) ? 'block' : 'none';
    updateVideoCount();
  }

  // Update the video count display
  function updateVideoCount() {
    if (allHistory.length === 0) {
      videoCount.textContent = 'No videos';
    } else if (searchInput.value.trim()) {
      videoCount.textContent = filteredHistory.length + ' of ' + allHistory.length + ' videos';
    } else {
      videoCount.textContent = allHistory.length + ' videos';
    }
  }

  // Apply search filter
  function applySearch() {
    const query = searchInput.value.trim().toLowerCase();

    if (!query) {
      filteredHistory = allHistory;
    } else {
      filteredHistory = allHistory.filter(function(video) {
        return (video.title && video.title.toLowerCase().includes(query)) ||
               (video.channel && video.channel.toLowerCase().includes(query));
      });
    }

    renderHistory();
  }

  // RFC 4180 compliant CSV escaping
  function escapeCSV(value) {
    if (value === null || value === undefined) return '';
    var str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  // Export watch history as CSV
  function exportToCSV() {
    chrome.storage.local.get(['watchedHistory'], function(result) {
      var history = result.watchedHistory || [];
      if (history.length === 0) return;

      var headers = ['Title', 'URL', 'Channel', 'Channel URL', 'Description', 'Date Scraped'];
      var rows = history.map(function(video) {
        return [
          escapeCSV(video.title),
          escapeCSV(video.url),
          escapeCSV(video.channel),
          escapeCSV(video.channel_url),
          escapeCSV(video.description),
          escapeCSV(video.scraped_at)
        ].join(',');
      });

      var csvContent = [headers.join(',')].concat(rows).join('\r\n');

      var now = new Date();
      var dateStr = now.toISOString().split('T')[0];
      var filename = 'youtube-history-' + dateStr + '.csv';

      var blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();

      setTimeout(function() {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 100);
    });
  }

  // --- Event Listeners ---

  downloadCsvBtn.addEventListener('click', exportToCSV);

  searchInput.addEventListener('input', function() {
    clearTimeout(searchInput._debounceTimer);
    searchInput._debounceTimer = setTimeout(applySearch, 300);
  });

  loadMoreBtn.addEventListener('click', loadMoreItems);

  clearHistoryBtn.addEventListener('click', function() {
    clearConfirm.style.display = 'flex';
  });

  cancelClearBtn.addEventListener('click', function() {
    clearConfirm.style.display = 'none';
  });

  confirmClearBtn.addEventListener('click', function() {
    chrome.storage.local.set({ watchedHistory: [] }, function() {
      allHistory = [];
      filteredHistory = [];
      searchInput.value = '';
      clearConfirm.style.display = 'none';
      renderHistory();
      downloadCsvBtn.disabled = true;
    });
  });

  // --- Load Data ---

  const scrapeWarning = document.getElementById('scrapeWarning');
  const scrapeWarningText = document.getElementById('scrapeWarningText');

  chrome.storage.local.get(['watchedHistory', 'scrapeWarning', 'scrapeWarningMessage'], function(result) {
    loading.style.display = 'none';

    // Show scrape warning banner if selectors are broken or storage errored
    if (result.scrapeWarning) {
      scrapeWarning.style.display = 'flex';
      if (result.scrapeWarningMessage) {
        scrapeWarningText.textContent = result.scrapeWarningMessage;
      }
    }

    allHistory = result.watchedHistory || [];
    filteredHistory = allHistory;

    renderHistory();

    if (allHistory.length === 0) {
      downloadCsvBtn.disabled = true;
    }
  });
});