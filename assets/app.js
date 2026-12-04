(() => {
  'use strict';

  const canvas = document.getElementById('preview');
  const context = canvas.getContext('2d');
  const message = document.getElementById('message');
  const upload = document.getElementById('upload');
  const imageUrl = document.getElementById('image-url');
  const download = document.getElementById('download');
  const status = document.getElementById('status');
  const maxFileSize = 15 * 1024 * 1024;
  let background = null;
  let requestId = 0;
  let loading = false;
  let exporting = false;

  function notify(text, error = false) {
    status.textContent = text;
    status.dataset.error = String(error);
  }

  if (!context) {
    notify('This browser does not support canvas. Try a current browser.', true);
    return;
  }

  function updateDownload() {
    download.disabled = loading || exporting;
  }

  function getText() {
    return message.value.replace(/\s+/gu, ' ').trim() || 'Something';
  }

  // Wrap words where possible, but also handle long words without clipping.
  function wrapText(text, maxWidth) {
    const lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      const candidate = line ? `${line} ${word}` : word;
      if (context.measureText(candidate).width <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const character of Array.from(word)) {
        if (line && context.measureText(line + character).width > maxWidth) {
          lines.push(line);
          line = '';
        }
        line += character;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function render() {
    const { width, height } = canvas;
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#1e365a');
    gradient.addColorStop(1, '#8a273b');
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    if (background) {
      // Center-crop to fill a consistent output size without stretching.
      const scale = Math.max(width / background.naturalWidth, height / background.naturalHeight);
      const imageWidth = background.naturalWidth * scale;
      const imageHeight = background.naturalHeight * scale;
      context.drawImage(background, (width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight);
    }

    context.fillStyle = 'rgba(0, 0, 0, 0.72)';
    context.fillRect(32, 440, 600, 328);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 3;
    context.strokeRect(44, 452, 576, 304);
    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = 'bold 38px Arial, sans-serif';
    context.fillText('MAKE', 332, 490);
    context.fillText('GREAT AGAIN!', 332, 714);

    const text = getText();
    let lines;
    let fontSize = 88;
    do {
      context.font = `${fontSize}px Georgia, serif`;
      lines = wrapText(text, 528);
      if (lines.length * fontSize * 1.12 <= 156) break;
      fontSize -= 2;
    } while (fontSize > 12);
    const lineHeight = fontSize * 1.12;
    lines.forEach((line, index) => {
      context.fillText(line, 332, 598 + (index - (lines.length - 1) / 2) * lineHeight, 528);
    });
    canvas.setAttribute('aria-label', `Make ${text} Great Again!`);
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.referrerPolicy = 'no-referrer';
      const timer = setTimeout(() => finish(new Error('Image loading timed out.')), 15000);
      function finish(error) {
        clearTimeout(timer);
        image.onload = null;
        image.onerror = null;
        if (error) reject(error);
        else resolve(image);
      }
      image.onload = () => finish();
      image.onerror = () => finish(new Error('Image could not be loaded.'));
      image.src = source;
    });
  }

  async function setBackground(source, { local = false, initial = false } = {}) {
    const currentRequest = ++requestId;
    loading = true;
    updateDownload();
    notify('Loading background…');
    try {
      const image = await loadImage(source);
      // Test exportability before touching the preview, keeping it untainted.
      const probe = document.createElement('canvas');
      probe.width = probe.height = 1;
      probe.getContext('2d').drawImage(image, 0, 0, 1, 1);
      probe.toDataURL();
      if (currentRequest !== requestId) return;
      background = image;
      render();
      notify('Background ready. Your image is ready to download.');
    } catch {
      if (currentRequest !== requestId) return;
      notify(initial
        ? 'The default photo could not load. You can still download this design or choose your own image.'
        : 'Could not load that image. Your previous background is unchanged. For URLs, the host must allow cross-origin access; try choosing a local file instead.', true);
    } finally {
      if (local) URL.revokeObjectURL(source);
      if (currentRequest === requestId) {
        loading = false;
        updateDownload();
      }
    }
  }

  message.addEventListener('input', render);

  upload.addEventListener('change', () => {
    const file = upload.files[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > maxFileSize) {
      notify('Choose a PNG, JPG, WebP, or GIF image no larger than 15 MB.', true);
      upload.value = '';
      return;
    }
    imageUrl.value = '';
    void setBackground(URL.createObjectURL(file), { local: true });
  });

  document.getElementById('background-form').addEventListener('submit', (event) => {
    event.preventDefault();
    let url;
    try {
      url = new URL(imageUrl.value.trim());
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Unsupported URL');
      if (location.protocol === 'https:' && url.protocol !== 'https:') throw new Error('Mixed content');
    } catch {
      notify('Enter a public HTTP(S) image URL. On HTTPS sites, the image URL must also use HTTPS.', true);
      return;
    }
    upload.value = '';
    void setBackground(url.href);
  });

  document.getElementById('reset').addEventListener('click', () => {
    message.value = 'Something';
    upload.value = '';
    imageUrl.value = '';
    background = null;
    render();
    void setBackground('assets/default-background.jpg', { initial: true });
  });

  download.addEventListener('click', () => {
    exporting = true;
    updateDownload();
    const filename = `make-${getText().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'something'}-great-again.png`;
    try {
      canvas.toBlob((blob) => {
        exporting = false;
        updateDownload();
        if (!blob) {
          notify('Could not create a PNG. Try a different background or browser.', true);
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        notify('PNG ready. Check your downloads; on mobile, your browser may offer to open or save it.');
      }, 'image/png');
    } catch {
      exporting = false;
      updateDownload();
      notify('Could not export this image. Try choosing a local background file.', true);
    }
  });

  render();
  void setBackground('assets/default-background.jpg', { initial: true });
})();
