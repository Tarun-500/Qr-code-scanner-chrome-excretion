// Background service worker for Chrome Extension Manifest V3

// Handle any background tasks if needed
chrome.runtime.onInstalled.addListener(() => {
    console.log('QR Code & Media Downloader extension installed!');
});

// Optional: Handle download completion
chrome.downloads.onChanged.addListener((delta) => {
    if (delta.state && delta.state.current === 'complete') {
        console.log('Download completed:', delta.id);
    }
});