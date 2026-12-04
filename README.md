# Make Something Great Again

A 2015 parody of Trump’s “Make America Great Again” campaign slogan, inspired by the **Straight Outta Compton** meme generator.

**[Open the generator](https://makesomethinggreatagain.com/)**

The idea: choose a background and replace “America” with something else. Put a Mars rover in the background and write **MAKE MARS GREAT AGAIN**, for example.

Originally made in October 2015 for makesomethinggreatagain.com. Now maintained as a standalone static site, with its original project commits preserved from [umer936.com](https://github.com/umer936/umer936.com). That site only lists the project; the generator is hosted separately on GitHub Pages.

## Use it

1. Type your words into **Make what great again?** The preview updates immediately; long text wraps and scales to fit.
2. Keep the original background, choose an image from your device, or load an image URL.
3. Select **Download PNG** to save a **1200-pixel-wide** image with the preview’s proportions. Only the design is exported, not the editor controls.
4. **Reset** restores the original text and background.

The original Montserrat / Old Standard TT typography, uppercase text, frame design, and black full-width layout are retained. The double border and five-star rows are recreated as SVG paths, so the frame stays sharp instead of stretching a low-resolution bitmap. The preview renders at your screen’s pixel density; PNG downloads remain 1200 pixels wide. The toolbar can be hidden and shown again; double-clicking the preview focuses the text field. The editor works with keyboard, mouse, and touch. On mobile, the browser may offer to open or save the downloaded PNG. The old `/makeamericagreatagain/` URL redirects to the same editor.

### Images and privacy

- Local images stay in your browser; the app does not upload them to a server.
- Supported uploads: PNG, JPEG, WebP, and GIF, up to 15 MB. Export is always a still PNG; GIFs use a still frame.
- As in the original, backgrounds fill the image width without stretching. The desktop hero is 680 CSS pixels tall and clips image overflow; smaller screens follow the photo’s aspect ratio and use the original mobile text sizes.
- Remote image hosts must permit **CORS** (cross-origin image access). HTTPS pages also require HTTPS image URLs. If a link fails, download the image yourself and select it as a local file instead.
- An invalid image leaves the previous background intact. If the bundled default image is unavailable, the generator still works with a black background.
- No ads, analytics, external font requests, signup, or runtime JavaScript dependencies. The original photo and font families, plus the recreated vector frame, are bundled locally. Loading a remote URL contacts that image’s host; hosting providers may also keep normal access logs.
- There is no backend, public gallery, social-network integration, or leaderboard. Download your PNG and share it wherever you like.

Use images you have permission to use. The bundled photo is the existing project asset, previously loaded from `https://i.imgur.com/AbKxFxp.jpg`; bundling it does not change its ownership or grant additional rights. The SVG frame recreates the geometry of the original `https://i.imgur.com/EKeTEzD.png` asset. Montserrat and Old Standard TT are distributed under the SIL Open Font License; their licenses are included in `assets/fonts/`.

## Run locally

No build, PHP, npm install, or API keys are needed to serve the app. Use any static HTTP server from the repository root, for example:

```sh
python -m http.server 8000
```

Open <http://localhost:8000/>. Prefer a local HTTP server over opening an HTML file directly, because browsers impose different restrictions on `file://` image and canvas access.

Alternatively, with Node.js 24:

```sh
npm start
```

This dependency-free preview server serves the app at <http://127.0.0.1:4173/MakeSomethingGreatAgain/> to exercise the same subdirectory paths used on GitHub Pages. It is a local development server, not a production server.

## Development and tests

The deployed app uses native canvas rather than screenshots of the page, so the preview and exported image share one renderer.

| File | Purpose |
| --- | --- |
| `index.html` | Accessible editor controls and preview |
| `assets/styles.css` | Responsive desktop/mobile layout |
| `assets/app.js` | Canvas rendering, image loading, validation, and PNG download |
| `assets/default-background.jpg` | Original background, served locally |
| `assets/message-frame.svg` | Scalable recreation of the original 531 × 284 frame design |
| `assets/fonts/` | Original font families and their licenses |
| `makeamericagreatagain/index.html` | Legacy URL redirect |
| `tests/` | Local preview server and browser regression tests |

Node.js and npm are needed only for development tooling, not deployment:

```sh
npm ci
npx playwright install chromium firefox webkit
npm test
```

On Linux, use `npx playwright install --with-deps chromium firefox webkit` to install browser system dependencies too. `npm run test:ui` opens the interactive runner.

Tests cover original fonts and vector frame geometry, high-DPI rendering, toolbar hiding/showing, live editing, PNG signatures and dimensions, local files, invalid/oversized files, remote-image CORS, loading timeouts, reset/request races, missing-default fallback, mobile overflow, and the legacy URL under a Pages-style project subpath. The suite runs on Chromium, Firefox, WebKit, and a mobile-sized Chromium viewport. GitHub Actions runs it on pushes to `main` and pull requests.

## Deploy with GitHub Pages

This repository is served directly: **Settings → Pages → Deploy from a branch → `main` → `/ (root)`**. Keep `.nojekyll` in the root. No build command or deployment dependencies are required.

Live domain: <https://makesomethinggreatagain.com/>. The project address, <https://umer936.github.io/MakeSomethingGreatAgain/>, redirects to the configured custom domain.

All app asset and redirect paths are relative, so the same files work beneath the project path or at a custom domain’s root.
