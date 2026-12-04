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
  let frame = null;
  let artworkReady = false;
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
    download.disabled = !artworkReady || loading || exporting;
  }

  function getText() {
    return message.value.replace(/\s+/gu, ' ').trim() || 'edit text';
  }

  // Wrap words where possible, but also handle long words without clipping.
  function wrapText(text, maxWidth, context) {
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

  function getHeight(width) {
    const responsive = width <= 1024;
    const imageHeight = background ? background.naturalHeight * width / background.naturalWidth : width * 680 / 1200;
    return responsive ? imageHeight : 680;
  }

  function drawComposition(context, target, width, height) {
    const mobile = width < 768;
    const imageHeight = background ? background.naturalHeight * width / background.naturalWidth : width * 680 / 1200;
    const scale = target.width / width;
    const outputHeight = Math.max(1, Math.round(height * scale));
    if (target.height !== outputHeight) target.height = outputHeight;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.fillStyle = '#000000';
    context.fillRect(0, 0, width, target.height / scale);
    if (background) {
      // The original hero fills the width, with overflow clipped at the bottom.
      context.drawImage(background, 0, 0, width, imageHeight);
    }

    // Original desktop and mobile .hero_message rules, in CSS pixels.
    const frameWidth = mobile ? width * 0.92 : 531;
    const frameHeight = mobile ? Math.max(1, height - 26) : 284;
    const left = mobile ? width * 0.04 : 20;
    const top = mobile ? height * 0.96 - frameHeight : height - 50 - 284;
    const center = left + frameWidth / 2;
    if (frame) context.drawImage(frame, left, top, frameWidth, frameHeight);
    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';

    // Match CSS line-height positioning rather than centering font ink bounds.
    function drawLine(text, lineTop, font, lineHeight, spacing = 0) {
      context.font = font;
      context.letterSpacing = `${spacing}px`;
      const metrics = context.measureText(text);
      const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent;
      const descent = metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent;
      const baseline = lineTop + (lineHeight - ascent - descent) / 2 + ascent;
      context.fillText(text, center, baseline);
    }

    const outerSize = mobile ? 20 : 40;
    const outerLineHeight = mobile ? 45 : 50;
    drawLine('MAKE', top + (mobile ? 20 : 40), `400 ${outerSize}px Montserrat`, outerLineHeight, outerSize * 0.2);
    drawLine('GREAT AGAIN!', top + (mobile ? 110 : 190), `400 ${outerSize}px Montserrat`, outerLineHeight, outerSize * 0.2);

    const text = getText();
    const displayText = text.toUpperCase();
    context.letterSpacing = '0px';
    let lines;
    let fontSize = mobile ? 50 : 90;
    do {
      context.font = `400 ${fontSize}px "Old Standard TT"`;
      lines = wrapText(displayText, frameWidth - 20, context);
      if (lines.length === 1 || lines.length * fontSize * 1.12 <= (mobile ? 70 : 110)) break;
      fontSize -= 2;
    } while (fontSize > 12);
    const lineHeight = lines.length === 1 ? outerLineHeight : fontSize * 1.12;
    lines.forEach((line, index) => {
      drawLine(line, top + (mobile ? 87.5 : 140) + (index - lines.length / 2) * lineHeight, `400 ${fontSize}px "Old Standard TT"`, lineHeight);
    });
  }

  function render() {
    const width = canvas.getBoundingClientRect().width;
    if (!width) return;
    const height = getHeight(width);
    const pixelWidth = Math.max(1, Math.round(width * (window.devicePixelRatio || 1)));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    canvas.style.height = `${height}px`;
    drawComposition(context, canvas, width, height);
    canvas.setAttribute('aria-label', `Make ${getText()} Great Again!`);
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
  window.addEventListener('resize', render);
  canvas.addEventListener('dblclick', () => {
    document.getElementById('editor-controls').hidden = false;
    document.getElementById('toggle-controls').setAttribute('aria-expanded', 'true');
    document.getElementById('toggle-controls').textContent = 'Hide toolbar';
    message.focus();
    message.select();
  });

  document.getElementById('toggle-controls').addEventListener('click', (event) => {
    const controls = document.getElementById('editor-controls');
    controls.hidden = !controls.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!controls.hidden));
    event.currentTarget.textContent = controls.hidden ? 'Show toolbar' : 'Hide toolbar';
  });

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
    message.value = 'edit text';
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
      const output = document.createElement('canvas');
      output.width = 1200;
      const outputContext = output.getContext('2d');
      if (!outputContext) throw new Error('Canvas export unavailable');
      const width = canvas.getBoundingClientRect().width;
      drawComposition(outputContext, output, width, getHeight(width));
      output.toBlob((blob) => {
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

  // Wait for the original fonts and frame before enabling export.
  void Promise.allSettled([
    document.fonts.load('400 40px Montserrat'),
    document.fonts.load('400 90px "Old Standard TT"'),
    loadImage('assets/message-frame.svg').then((image) => { frame = image; })
  ]).then((results) => {
    artworkReady = true;
    render();
    updateDownload();
    if (results.some((result) => result.status === 'rejected')) {
      notify('Some original artwork or fonts could not load. Reload the page to restore the original appearance.', true);
    }
  });
})();
