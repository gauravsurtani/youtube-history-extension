# YouTube History Tracker

A Chrome extension that scrapes your YouTube history page and keeps track of the videos you've watched. The extension can also send your watch history to a local API for integration with chatbots or other applications.

## Features

- Automatically logs videos from your YouTube history page
- Stores up to 100 most recent videos you've visited
- Displays video titles, channels, and timestamps in a clean popup UI
- Works whenever you visit your YouTube history page
- Sends watch history to a local API (optional)
- Smart deduplication system to avoid sending duplicate videos while preserving order
- Intelligent content change detection to minimize unnecessary API calls
- Periodic refresh every minute to catch new videos

## Installation

### Loading the Unpacked Extension (Developer Mode)

1. Download or clone this repository to your local machine
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" using the toggle in the top-right corner
4. Click "Load unpacked" and select the extension directory
5. The extension should now appear in your extensions list and browser toolbar

### Generating Icons

The extension requires icon files to work properly. You can:

1. Use the included `generate_icons.html` file to create placeholder icons:
   - Open the file in your browser
   - Click the "Generate Icons" button
   - Click the download buttons for each size
   - Save the icons to the `images` folder with the correct filenames (`icon16.png`, `icon48.png`, and `icon128.png`)

2. Or create your own icons and place them in the `images` folder with the same filenames

## How to Use

1. After installing the extension, simply visit your YouTube history page:
   - https://www.youtube.com/feed/history
   - Or use the "Open YouTube History Page" option by right-clicking the extension icon

2. The extension will automatically scan for videos on the page
   - It logs up to 200 videos each time it runs
   - It will continue to scan as you scroll down the page
   - It detects when new content is available

3. Click the extension icon in your browser toolbar to see your tracked videos

## Connecting to a Local API

The extension can send your YouTube watch history to a local API for integration with chatbots or other applications.

### Setting Up the Local API Server

1. Install Node.js if you haven't already (https://nodejs.org/)
2. Navigate to the project folder
3. Install required dependencies: 
   ```
   npm install express cors body-parser
   ```
4. Run the example API server:
   ```
   node api-server-example.js
   ```
5. The server will start on http://localhost:3000 by default

### API Endpoints

The API server provides these endpoints:

- `POST /api/youtube-history` - Original endpoint to receive watch history data
- `POST /api/youtube/history` - New endpoint to receive watch history data (with slash)
- `GET /api/youtube-history` - Returns all stored videos (original format)
- `GET /api/youtube/history` - Returns all stored videos (new format)

The extension is currently configured to use: `http://127.0.0.1:5000/api/youtube/history`

### Data Handling

The extension includes several features to ensure efficient data handling:

1. **Deduplication** - Filters out duplicate videos while preserving the original order
2. **Batch tracking** - Tracks which videos were already sent to the API to avoid resending
3. **Change detection** - Only sends data when new videos are detected
4. **Throttling** - Ensures periodic checks happen at reasonable intervals

### Modifying the API Integration

You can customize the API integration in the following ways:

1. Change the API endpoint in `content.js`:
   ```javascript
   const LOCAL_API_ENDPOINT = "http://127.0.0.1:5000/api/youtube/history";
   ```

2. Disable API integration by setting:
   ```javascript
   const ENABLE_LOCAL_API = false;
   ```

3. Modify the `sendToChatbot` function in `api-server-example.js` to integrate with your chatbot system

## Configuration

You can modify the following settings in `content.js`:

- `N_VIDEOS_TO_LOG`: Number of videos to log each time the script runs (default: 200)
- `MAX_HISTORY_SIZE`: Maximum number of videos to store in history (default: 100)
- `LOCAL_API_ENDPOINT`: URL of your local API (default: "http://127.0.0.1:5000/api/youtube/history")
- `ENABLE_LOCAL_API`: Enable/disable API integration (default: true)

## Troubleshooting

If the extension isn't working properly:

1. Make sure you're logged into YouTube and have watch history enabled
2. Visit your YouTube history page (https://www.youtube.com/feed/history)
3. Check the browser console for any error messages:
   - Right-click on the page and select "Inspect"
   - Go to the "Console" tab

For API connection issues:
1. Make sure your local API server is running
2. Check that the `LOCAL_API_ENDPOINT` in `content.js` matches your API server address (currently set to http://127.0.0.1:5000/api/youtube/history)
3. Verify the host permissions in manifest.json include your API server address
4. Look for error notifications from the extension

## Privacy Note

This extension runs on your local machine and processes your YouTube history in your browser. When the local API feature is enabled, watch history data is sent to a server running on your local machine. The example API does not transmit this data to external servers.

## License

This project is released under the MIT License. 