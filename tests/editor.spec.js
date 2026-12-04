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

test('downloads an actual 1200 by 800 PNG with a safe filename', async ({ page }) => {
  await openEditor(page);
  await page.getByLabel('Make what great again?').fill('Weekends / again!');
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('make-weekends-again-great-again.png');
  const data = await readFile(await download.path());
  expect([...data.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(data.readUInt32BE(16)).toBe(1200);
  expect(data.readUInt32BE(20)).toBe(800);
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
  await expect(page.getByLabel('Make what great again?')).toHaveValue('Something');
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
