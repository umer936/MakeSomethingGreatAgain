const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');

async function openEditor(page) {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeEnabled();
}

async function snapshot(page) {
  return page.locator('canvas').evaluate((canvas) => canvas.toDataURL());
}

async function redImage(page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 16, 16);
    return canvas.toDataURL().split(',')[1];
  });
  return Buffer.from(data, 'base64');
}

test('loads without external services or JavaScript errors and fits the viewport', async ({ page }) => {
  const errors = [];
  const external = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url());
  });
  await openEditor(page);
  await expect(page.getByRole('status')).toContainText('Background ready');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('edits live, treats markup as text, fits long words, and handles blank input', async ({ page }) => {
  await openEditor(page);
  const original = await snapshot(page);
  await page.getByLabel('Make what great again?').fill('<b>Weekends</b>');
  await expect(page.locator('canvas')).toHaveAttribute('aria-label', 'Make <b>Weekends</b> Great Again!');
  expect(await snapshot(page)).not.toBe(original);
  await page.getByLabel('Make what great again?').fill('W'.repeat(80));
  await expect(page.locator('canvas')).toHaveAttribute('aria-label', `Make ${'W'.repeat(80)} Great Again!`);
  await page.getByLabel('Make what great again?').fill('   ');
  expect(await snapshot(page)).toBe(original);
});

test('preserves the original typography, frame artwork, and full-width layout', async ({ page }) => {
  await openEditor(page);
  expect(await page.evaluate(() => document.fonts.check('400 40px Montserrat'))).toBe(true);
  expect(await page.evaluate(() => document.fonts.check('400 90px "Old Standard TT"'))).toBe(true);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(page.locator('canvas')).toHaveCSS('border-radius', '0px');
  const width = await page.locator('canvas').evaluate((canvas) => canvas.getBoundingClientRect().width);
  expect(width).toBe(await page.evaluate(() => document.documentElement.clientWidth));
  const mobile = width < 768;
  await page.locator('canvas').evaluate((canvas) => {
    const context = canvas.getContext('2d');
    window.originalDraws = [];
    const fillText = context.fillText.bind(context);
    const drawImage = context.drawImage.bind(context);
    context.fillText = (text, ...args) => {
      window.originalDraws.push({ text, font: context.font, spacing: context.letterSpacing });
      fillText(text, ...args);
    };
    context.drawImage = (image, ...args) => {
      if (image.src.endsWith('/message-frame.svg')) window.originalDraws.push({ frame: args });
      drawImage(image, ...args);
    };
  });
  await page.getByLabel('Make what great again?').fill('Mars');
  const draws = await page.evaluate(() => window.originalDraws);
  if (mobile) {
    const frame = draws.find((draw) => draw.frame).frame;
    expect(frame[0]).toBeCloseTo(width * 0.04);
    expect(frame[2]).toBeCloseTo(width * 0.92);
    const height = await page.locator('canvas').evaluate((canvas) => canvas.getBoundingClientRect().height);
    expect(Math.abs(frame[3] - (height - 26))).toBeLessThan(0.5);
  } else {
    expect(draws).toContainEqual({ frame: [20, 346, 531, 284] });
    await expect(page.locator('canvas')).toHaveCSS('height', '680px');
  }
  expect(draws).toContainEqual({ text: 'MAKE', font: `${mobile ? 20 : 40}px Montserrat`, spacing: `${mobile ? 4 : 8}px` });
  expect(draws).toContainEqual({ text: 'GREAT AGAIN!', font: `${mobile ? 20 : 40}px Montserrat`, spacing: `${mobile ? 4 : 8}px` });
  const subject = draws.find((draw) => draw.text === 'MARS');
  expect(subject.font).toContain(`${mobile ? 50 : 90}px`);
  expect(subject.font).toContain('Old Standard TT');
  expect(subject.spacing).toBe('0px');
});

test('can hide and restore the toolbar, including by double-clicking the preview', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'Hide toolbar' }).click();
  await expect(page.locator('#editor-controls')).toBeHidden();
  await page.getByRole('button', { name: 'Show toolbar' }).click();
  await expect(page.locator('#editor-controls')).toBeVisible();
  await page.getByRole('button', { name: 'Hide toolbar' }).click();
  await page.locator('canvas').dblclick();
  await expect(page.getByLabel('Make what great again?')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Hide toolbar' })).toHaveAttribute('aria-expanded', 'true');
});

test('downloads a 1200-pixel-wide PNG matching the preview proportions with a safe filename', async ({ page }) => {
  await openEditor(page);
  await page.getByLabel('Make what great again?').fill('Weekends / again!');
  const height = await page.locator('canvas').evaluate((canvas) => Math.round(1200 * parseFloat(canvas.style.height) / canvas.getBoundingClientRect().width));
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('make-weekends-again-great-again.png');
  const data = await readFile(await download.path());
  expect([...data.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(data.readUInt32BE(16)).toBe(1200);
  expect(data.readUInt32BE(20)).toBe(height);
});

test('the vector frame has sharp scaled borders, transparent interior, and white stars', async ({ page }) => {
  await openEditor(page);
  const response = await page.request.get('assets/message-frame.svg');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('image/svg+xml');
  const source = await response.text();
  expect(source).not.toContain('<image');
  expect(source).not.toContain('base64');
  const samples = await page.evaluate(async () => {
    const image = new Image();
    image.src = 'assets/message-frame.svg';
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 531 * 3;
    canvas.height = 284 * 3;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixel = (x, y) => [...context.getImageData(x, y, 1, 1).data];
    return {
      outer: pixel(1, 420), gap: pixel(4, 420), inner: pixel(16, 420),
      interior: pixel(300, 300), star: pixel(694, 24), bottomStar: pixel(694, 831)
    };
  });
  expect(samples.outer.slice(0, 3)).toEqual([255, 255, 255]);
  expect(samples.outer[3]).toBeGreaterThanOrEqual(88);
  expect(samples.outer[3]).toBeLessThanOrEqual(90);
  expect(samples.inner).toEqual(samples.outer);
  expect(samples.gap[3]).toBe(0);
  expect(samples.interior[3]).toBe(0);
  expect(samples.star).toEqual([255, 255, 255, 255]);
  expect(samples.bottomStar).toEqual([255, 255, 255, 255]);
});

test('renders the preview at high DPI while PNG exports stay 1200 pixels wide', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  try {
    const page = await context.newPage();
    await openEditor(page);
    const dimensions = await page.locator('canvas').evaluate((canvas) => ({
      width: canvas.width, height: canvas.height,
      cssWidth: canvas.getBoundingClientRect().width, cssHeight: parseFloat(canvas.style.height),
      ratio: devicePixelRatio
    }));
    expect(dimensions.ratio).toBe(2);
    expect(dimensions.width).toBe(Math.round(dimensions.cssWidth * dimensions.ratio));
    expect(dimensions.height).toBe(Math.round(dimensions.cssHeight * dimensions.width / dimensions.cssWidth));
    const event = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PNG' }).click();
    const data = await readFile(await (await event).path());
    expect(data.readUInt32BE(16)).toBe(1200);
    expect(data.readUInt32BE(20)).toBe(Math.round(1200 * dimensions.cssHeight / dimensions.cssWidth));
  } finally {
    await context.close();
  }
});

test('accepts a local image without uploading it and resets all controls', async ({ page }) => {
  await openEditor(page);
  const original = await snapshot(page);
  const network = [];
  page.on('request', (request) => network.push(request.url()));
  await page.getByLabel('Make what great again?').fill('Local files');
  await page.getByLabel('Choose a background image', { exact: true }).setInputFiles({
    name: 'red.png', mimeType: 'image/png', buffer: await redImage(page)
  });
  await expect(page.getByRole('status')).toContainText('Background ready');
  expect(await page.locator('canvas').evaluate((canvas) => [...canvas.getContext('2d').getImageData(0, 0, 1, 1).data])).toEqual([255, 0, 0, 255]);
  expect(network.filter((url) => !url.startsWith('blob:'))).toEqual([]);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Background ready');
  await expect(page.getByLabel('Make what great again?')).toHaveValue('edit text');
  await expect(page.getByLabel('Or use an image URL')).toHaveValue('');
  expect(await page.locator('#upload').evaluate((input) => input.files.length)).toBe(0);
  expect(await snapshot(page)).toBe(original);
});

test('rejects unsupported, oversized, and corrupt files without losing the preview', async ({ page }) => {
  await openEditor(page);
  const original = await snapshot(page);
  const upload = page.getByLabel('Choose a background image', { exact: true });
  await upload.setInputFiles({ name: 'test.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
  await expect(page.getByRole('status')).toContainText('no larger than 15 MB');
  await upload.setInputFiles({ name: 'large.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(15 * 1024 * 1024 + 1) });
  await expect(page.getByRole('status')).toContainText('no larger than 15 MB');
  await upload.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await expect(page.getByRole('status')).toContainText('Could not load');
  expect(await snapshot(page)).toBe(original);
  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeEnabled();
});

test('loads a CORS-enabled URL and preserves the preview when a URL fails', async ({ page }) => {
  await openEditor(page);
  const before = await snapshot(page);
  await page.getByLabel('Or use an image URL').fill('http://127.0.0.1:4174/allowed.svg');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Background ready');
  const original = await snapshot(page);
  expect(original).not.toBe(before);
  await page.getByLabel('Or use an image URL').fill('http://127.0.0.1:4174/blocked.svg');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Could not load');
  expect(await snapshot(page)).toBe(original);
  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeEnabled();
});

test('rejects non-HTTP image URLs', async ({ page }) => {
  await openEditor(page);
  await page.getByLabel('Or use an image URL').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('public HTTP(S)');
});

test('a late image request cannot overwrite reset', async ({ page }) => {
  await openEditor(page);
  const original = await snapshot(page);
  const red = await redImage(page);
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  await page.route('https://images.example.test/slow.jpg', async (route) => {
    await pending;
    await route.fulfill({ body: red, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  const request = page.waitForRequest('https://images.example.test/slow.jpg');
  await page.getByLabel('Or use an image URL').fill('https://images.example.test/slow.jpg');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await request;
  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeDisabled();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Background ready');
  const response = page.waitForResponse('https://images.example.test/slow.jpg');
  release();
  await response;
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
  expect(await snapshot(page)).toBe(original);
  await expect(page.getByRole('status')).toContainText('Background ready');
});

test('still allows export when the default photo is unavailable', async ({ page }) => {
  await page.route('**/assets/default-background.jpg', (route) => route.abort());
  await openEditor(page);
  await expect(page.getByRole('status')).toContainText('default photo could not load');
  expect(await snapshot(page)).toMatch(/^data:image\/png/);
});

test('a stalled image times out and releases the download button', async ({ page }) => {
  await openEditor(page);
  await page.clock.install();
  await page.route('https://images.example.test/stalled.jpg', () => {});
  await page.getByLabel('Or use an image URL').fill('https://images.example.test/stalled.jpg');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeDisabled();
  await page.clock.fastForward(15001);
  await expect(page.getByRole('status')).toContainText('Could not load');
  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeEnabled();
});

test('keeps the legacy path working beneath the Pages project prefix', async ({ page }) => {
  await page.goto('makeamericagreatagain/');
  await expect(page).toHaveURL(/\/MakeSomethingGreatAgain\/$/);
  await expect(page.getByRole('button', { name: 'Download PNG' })).toBeEnabled();
});
