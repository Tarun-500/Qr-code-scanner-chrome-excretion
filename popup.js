// Global state
let mediaData = {
    images: [],
    videos: []
};

let selectedItems = {
    images: [],
    videos: []
};

let currentQRCanvas = null;

// Wait for DOM to load
document.addEventListener('DOMContentLoaded', () => {
    console.log('Popup loaded');
    
    // Wait a bit to ensure QRCode library is loaded
    setTimeout(() => {
        initializeQRCode();
        setupEventListeners();
    }, 100);
});

// Initialize QR Code
async function initializeQRCode() {
    try {
        console.log('Initializing QR code');
        console.log('QRCode available:', typeof QRCode !== 'undefined');

        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tabs || tabs.length === 0) {
            showError('Unable to get current tab');
            return;
        }

        const currentURL = tabs[0].url;
        console.log('Current URL:', currentURL);

        // Display URL
        document.getElementById('urlDisplay').textContent = currentURL;

        // Generate QR Code
        const qrcodeContainer = document.getElementById('qrcode');
        qrcodeContainer.innerHTML = ''; // Clear previous QR
        
        try {
            if (typeof QRCode === 'undefined') {
                showError('QRCode library not loaded. Please reload the extension.');
                return;
            }

            // Create QR code using local library
            const qrCode = new QRCode(qrcodeContainer, {
                text: currentURL,
                width: 200,
                height: 200,
                colorDark: '#000000',
                colorLight: '#ffffff'
            });

            // Store reference to canvas for download
            if (qrCode && qrCode.canvas) {
                currentQRCanvas = qrCode.canvas;
                console.log('QR code generated successfully');
                console.log('Canvas size:', currentQRCanvas.width, 'x', currentQRCanvas.height);
            } else {
                console.error('QRCode object created but no canvas found');
                showError('Failed to generate QR code canvas');
            }

        } catch (error) {
            console.error('Error creating QR code:', error);
            showError('Failed to generate QR code: ' + error.message);
        }

    } catch (error) {
        console.error('Error in initializeQRCode:', error);
        showError('Error: ' + error.message);
    }
}

// Setup Event Listeners (NO INLINE HANDLERS - CSP COMPLIANT)
function setupEventListeners() {
    const downloadQRBtn = document.getElementById('downloadQR');
    const detectMediaBtn = document.getElementById('detectMedia');
    const downloadAllBtn = document.getElementById('downloadAll');
    const tabButtons = document.querySelectorAll('.tab-btn');

    // Download QR button
    if (downloadQRBtn) {
        downloadQRBtn.addEventListener('click', downloadQRCode);
    }

    // Detect media button
    if (detectMediaBtn) {
        detectMediaBtn.addEventListener('click', detectMedia);
    }

    // Download all button
    if (downloadAllBtn) {
        downloadAllBtn.addEventListener('click', downloadSelectedMedia);
    }

    // Tab buttons
    tabButtons.forEach(btn => {
        btn.addEventListener('click', switchTab);
    });

    console.log('Event listeners attached');
}

// Download QR Code
function downloadQRCode() {
    console.log('Download QR clicked');
    console.log('Current QR Canvas:', currentQRCanvas);

    if (!currentQRCanvas) {
        const canvas = document.querySelector('#qrcode canvas');
        if (canvas) {
            currentQRCanvas = canvas;
        } else {
            showError('QR code not generated yet');
            return;
        }
    }

    try {
        currentQRCanvas.toBlob(blob => {
            if (!blob) {
                showError('Failed to create QR code image');
                return;
            }

            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `qrcode-${Date.now()}.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            setTimeout(() => {
                URL.revokeObjectURL(url);
            }, 100);
            
            showSuccess('QR code downloaded!');
        });
    } catch (error) {
        console.error('Error downloading QR code:', error);
        showError('Failed to download QR code: ' + error.message);
    }
}

// Detect Media - MANIFEST V3 COMPLIANT
async function detectMedia() {
    const detectBtn = document.getElementById('detectMedia');
    detectBtn.disabled = true;

    const spinner = document.getElementById('loadingSpinner');
    spinner.classList.remove('hidden');

    try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tabs || tabs.length === 0) {
            throw new Error('No active tab found');
        }

        const tabId = tabs[0].id;
        console.log('Detecting media on tab:', tabId);

        // Use chrome.scripting.executeScript for Manifest V3
        const results = await chrome.scripting.executeScript({
            target: { tabId: tabId },
            function: detectMediaOnPage
        });

        console.log('Detection results:', results);

        if (!results || results.length === 0) {
            showError('Could not detect media on this page');
            spinner.classList.add('hidden');
            detectBtn.disabled = false;
            return;
        }

        const detectedMedia = results[0].result;

        if (!detectedMedia) {
            showError('Could not detect media on this page');
            spinner.classList.add('hidden');
            detectBtn.disabled = false;
            return;
        }

        if (detectedMedia.images.length === 0 && detectedMedia.videos.length === 0) {
            showError('No images or videos found on this page');
            spinner.classList.add('hidden');
            detectBtn.disabled = false;
            return;
        }

        // Store media data
        mediaData = detectedMedia;
        selectedItems = {
            images: detectedMedia.images.map((_, i) => i),
            videos: detectedMedia.videos.map((_, i) => i)
        };

        // Update UI
        document.getElementById('emptyState').style.display = 'none';
        document.getElementById('mediaList').classList.remove('hidden');

        // Update counts
        document.getElementById('imageCount').textContent = detectedMedia.images.length;
        document.getElementById('videoCount').textContent = detectedMedia.videos.length;

        // Render media items
        renderMediaItems('images');
        renderMediaItems('videos');

        document.getElementById('downloadAll').disabled = false;
        showSuccess(`Found ${detectedMedia.images.length} images and ${detectedMedia.videos.length} videos`);

    } catch (error) {
        console.error('Error detecting media:', error);
        showError('Failed to detect media: ' + error.message);
    } finally {
        spinner.classList.add('hidden');
        detectBtn.disabled = false;
    }
}

// Content script function to detect media
function detectMediaOnPage() {
    const images = [];
    const videos = [];
    const seen = new Set();

    try {
        // Get all images
        document.querySelectorAll('img').forEach(img => {
            if (img.src && img.src.startsWith('http')) {
                if (!seen.has(img.src)) {
                    try {
                        const url = new URL(img.src);
                        const filename = url.pathname.split('/').pop() || 'image.jpg';
                        images.push({
                            url: img.src,
                            filename: filename || `image-${images.length + 1}.jpg`
                        });
                        seen.add(img.src);
                    } catch (e) {
                        console.log('Invalid image URL:', img.src);
                    }
                }
            }
        });

        // Get all videos
        document.querySelectorAll('video').forEach(video => {
            // Check video src attribute
            if (video.src && video.src.startsWith('http') && !seen.has(video.src)) {
                try {
                    const url = new URL(video.src);
                    const filename = url.pathname.split('/').pop() || 'video.mp4';
                    videos.push({
                        url: video.src,
                        filename: filename
                    });
                    seen.add(video.src);
                } catch (e) {
                    console.log('Invalid video URL:', video.src);
                }
            }

            // Check source elements inside video
            video.querySelectorAll('source').forEach(source => {
                if (source.src && source.src.startsWith('http') && !seen.has(source.src)) {
                    try {
                        const url = new URL(source.src);
                        const filename = url.pathname.split('/').pop() || 'video.mp4';
                        videos.push({
                            url: source.src,
                            filename: filename
                        });
                        seen.add(source.src);
                    } catch (e) {
                        console.log('Invalid video source URL:', source.src);
                    }
                }
            });
        });

        return {
            images: images,
            videos: videos
        };
    } catch (error) {
        console.error('Error in detectMediaOnPage:', error);
        return {
            images: images,
            videos: videos
        };
    }
}

// Render Media Items
function renderMediaItems(type) {
    const items = mediaData[type];
    const container = document.getElementById(`${type}List`);
    container.innerHTML = '';

    items.forEach((item, index) => {
        const isImage = type === 'images';
        const isSelected = selectedItems[type].includes(index);

        const div = document.createElement('div');
        div.className = 'media-item';

        let thumbnailHTML = '';
        if (isImage) {
            thumbnailHTML = `<img src="${sanitizeUrl(item.url)}" alt="${sanitizeText(item.filename)}" class="media-thumbnail" style="width: 40px; height: 40px; border-radius: 4px; object-fit: cover; background: #e0e0e0;">`;
        } else {
            thumbnailHTML = '<div style="width: 40px; height: 40px; background: #f0f0f0; display: flex; align-items: center; justify-content: center; color: #999; font-size: 18px; font-weight: bold; border-radius: 4px;">🎥</div>';
        }

        div.innerHTML = `
            <input type="checkbox" class="media-checkbox" data-type="${type}" data-index="${index}" ${isSelected ? 'checked' : ''}>
            ${thumbnailHTML}
            <div class="media-info">
                <div class="media-name" title="${sanitizeText(item.filename)}">${sanitizeText(item.filename)}</div>
                <div class="media-size">${getFilenameExtension(item.filename)}</div>
            </div>
            <button class="media-download-btn" data-url="${sanitizeUrl(item.url)}" data-filename="${sanitizeText(item.filename)}" style="width: 32px; height: 32px; border: none; background: #667eea; color: white; border-radius: 4px; cursor: pointer; font-size: 14px; display: flex; align-items: center; justify-content: center;">⬇️</button>
        `;

        // Checkbox listener
        const checkbox = div.querySelector('.media-checkbox');
        checkbox.addEventListener('change', (e) => {
            const idx = parseInt(e.target.dataset.index);
            if (e.target.checked) {
                if (!selectedItems[type].includes(idx)) {
                    selectedItems[type].push(idx);
                }
            } else {
                selectedItems[type] = selectedItems[type].filter(i => i !== idx);
            }
        });

        // Individual download listener
        const downloadBtn = div.querySelector('.media-download-btn');
        downloadBtn.addEventListener('click', async (e) => {
            const url = e.target.dataset.url;
            const filename = e.target.dataset.filename;
            await downloadSingleMedia(url, filename);
        });

        container.appendChild(div);
    });
}

// Download Single Media
async function downloadSingleMedia(url, filename) {
    try {
        await chrome.downloads.download({
            url: url,
            filename: `media/${filename}`,
            saveAs: false
        });
        showSuccess(`Downloading: ${filename}`);
    } catch (error) {
        console.error('Download error:', error);
        showError(`Failed to download: ${filename}`);
    }
}

// Download Selected Media
async function downloadSelectedMedia() {
    const downloadBtn = document.getElementById('downloadAll');
    downloadBtn.disabled = true;

    const allSelected = [
        ...selectedItems.images.map(i => mediaData.images[i]),
        ...selectedItems.videos.map(i => mediaData.videos[i])
    ];

    if (allSelected.length === 0) {
        showError('Please select at least one item to download');
        downloadBtn.disabled = false;
        return;
    }

    let successCount = 0;
    let failCount = 0;

    for (const item of allSelected) {
        try {
            await chrome.downloads.download({
                url: item.url,
                filename: `media/${item.filename}`,
                saveAs: false
            });
            successCount++;
            
            // Small delay between downloads
            await new Promise(resolve => setTimeout(resolve, 100));
        } catch (error) {
            console.error('Download error:', error);
            failCount++;
        }
    }

    if (failCount === 0) {
        showSuccess(`Successfully queued ${successCount} files for download!`);
    } else {
        showSuccess(`Queued ${successCount} files (${failCount} failed)`);
    }

    downloadBtn.disabled = false;
}

// Tab Switching
function switchTab(e) {
    const tabName = e.target.dataset.tab;
    if (!tabName) return;
    
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    e.target.classList.add('active');

    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    
    const tabElement = document.getElementById(`${tabName}Tab`);
    if (tabElement) {
        tabElement.classList.add('active');
    }
}

// Utility Functions
function showError(message) {
    const errorDiv = document.getElementById('errorMessage');
    if (!errorDiv) return;
    
    errorDiv.textContent = '❌ ' + message;
    errorDiv.classList.remove('hidden');
    
    setTimeout(() => {
        errorDiv.classList.add('hidden');
    }, 4000);
}

function showSuccess(message) {
    const successDiv = document.getElementById('successMessage');
    if (!successDiv) return;
    
    successDiv.textContent = '✅ ' + message;
    successDiv.classList.remove('hidden');
    
    setTimeout(() => {
        successDiv.classList.add('hidden');
    }, 4000);
}

function getFilenameExtension(filename) {
    const ext = filename.split('.').pop().toUpperCase();
    return ext || 'FILE';
}

// Security: Sanitize URLs and text
function sanitizeUrl(url) {
    try {
        const urlObj = new URL(url);
        return urlObj.toString();
    } catch (e) {
        return '';
    }
}

function sanitizeText(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

console.log('popup.js loaded');