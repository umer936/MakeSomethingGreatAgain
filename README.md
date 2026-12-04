# Make Something Great Again

A 2015 parody of Trump’s “Make America Great Again” campaign slogan, inspired by the **Straight Outta Compton** meme generator.

**[Open the generator](https://makesomethinggreatagain.com/)**

The idea: choose a background and replace “America” with something else. Put a Mars rover in the background and write **MAKE MARS GREAT AGAIN**, for example.

Originally made in October 2015 for makesomethinggreatagain.com. Now maintained as a standalone static site, with its original project commits preserved from [umer936.com](https://github.com/umer936/umer936.com). That site only lists the project; the generator is hosted separately on GitHub Pages.

## Use it

1. Type your words into **Make what great again?** The preview updates immediately; long text wraps and scales to fit.
2. Keep the original background, choose an image from your device, or load an image URL.
3. Select **Download PNG** to save a **1200 × 800** image. Only the design is exported, not the editor controls.
4. **Reset** restores the original text and background.

The editor works with keyboard, mouse, and touch. On mobile, the browser may offer to open or save the downloaded PNG. The old `/makeamericagreatagain/` URL redirects to the same editor.

### Images and privacy

- Local images stay in your browser; the app does not upload them to a server.
- Supported uploads: PNG, JPEG, WebP, and GIF, up to 15 MB. Export is always a still PNG; GIFs use a still frame.
- Backgrounds are center-cropped to fill the output without stretching.
- Remote image hosts must permit **CORS** (cross-origin image access). HTTPS pages also require HTTPS image URLs. If a link fails, download the image yourself and select it as a local file instead.
- An invalid image leaves the previous background intact. If the bundled default image is unavailable, the generator still works with a gradient background.
- No ads, analytics, external fonts, signup, or runtime JavaScript dependencies. The default photo is bundled locally. Loading a remote URL contacts that image’s host; hosting providers may also keep normal access logs.
- There is no backend, public gallery, social-network integration, or leaderboard. Download your PNG and share it wherever you like.

Use images you have permission to use. The bundled photo is the existing project background, previously loaded from `https://i.imgur.com/AbKxFxp.jpg`; bundling it does not change its ownership or grant additional rights.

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
| `makeamericagreatagain/index.html` | Legacy URL redirect |
| `tests/` | Local preview server and browser regression tests |

Node.js and npm are needed only for development tooling, not deployment:

```sh
npm ci
npx playwright install chromium firefox webkit
npm test
```

On Linux, use `npx playwright install --with-deps chromium firefox webkit` to install browser system dependencies too. `npm run test:ui` opens the interactive runner.

Tests cover live editing, PNG signatures and dimensions, local files, invalid/oversized files, remote-image CORS, loading timeouts, reset/request races, missing-default fallback, mobile overflow, and the legacy URL under a Pages-style project subpath. The suite runs on Chromium, Firefox, WebKit, and a mobile-sized Chromium viewport. GitHub Actions runs it on pushes to `main` and pull requests.

## Deploy with GitHub Pages

This repository is served directly: **Settings → Pages → Deploy from a branch → `main` → `/ (root)`**. Keep `.nojekyll` in the root. No build command or deployment dependencies are required.

Live domain: <https://makesomethinggreatagain.com/>. The project address, <https://umer936.github.io/MakeSomethingGreatAgain/>, redirects to the configured custom domain.

All app asset and redirect paths are relative, so the same files work beneath the project path or at a custom domain’s root.

### Custom domain

The root `CNAME` file configures `makesomethinggreatagain.com`. Keep it when updating or deploying the site. To configure or change the domain:

1. Verify ownership in your GitHub account’s **Settings → Pages** using GitHub’s TXT-record instructions.
2. In this repository’s **Settings → Pages → Custom domain**, enter your domain and save. For this branch-based deployment, GitHub adds a `CNAME` file; pull that commit before making further changes locally.
3. Configure your DNS provider using [GitHub’s custom-domain documentation](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site). For a subdomain, its DNS `CNAME` target is `umer936.github.io` (not a URL or repository path). For an apex domain, use GitHub’s documented A/AAAA or supported ALIAS/ANAME records.
4. Wait for DNS verification and certificate provisioning, then enable **Enforce HTTPS**.

Only `CNAME` selects the deployment domain; the browser code does not hard-code a host. If you remove the custom domain through Pages settings, the default project address can serve the site directly again.

### Cloudflare setup for makesomethinggreatagain.com

The GitHub side already has `makesomethinggreatagain.com` selected as the custom domain. Owning the domain through Cloudflare is fine; GitHub Pages hosts the files and Cloudflare manages the DNS. There is no need to transfer the domain or change nameservers.

In **Cloudflare → makesomethinggreatagain.com → DNS → Records**, use these records (TTL: Auto):

| Type | Name | Content / target | Proxy status |
| --- | --- | --- | --- |
| A | `@` | `185.199.108.153` | DNS only (gray cloud) |
| A | `@` | `185.199.109.153` | DNS only (gray cloud) |
| A | `@` | `185.199.110.153` | DNS only (gray cloud) |
| A | `@` | `185.199.111.153` | DNS only (gray cloud) |
| CNAME | `www` | `umer936.github.io` | DNS only (gray cloud) |

- Replace old **web-hosting** A/AAAA/CNAME records for `@` and `www` that conflict with these. Do not leave an old AAAA record routing IPv6 visitors to the previous host. Keep email (MX), verification (TXT), and unrelated subdomain records intact.
- The `www` target is just `umer936.github.io`, without `https://` or `/MakeSomethingGreatAgain/`. GitHub redirects `www` to the configured apex domain.
- Keep the records **DNS only** while GitHub checks DNS and provisions its certificate. They can stay DNS only permanently; Cloudflare still manages the domain and DNS.
- In [the repository’s Pages settings](https://github.com/umer936/MakeSomethingGreatAgain/settings/pages), wait for a successful DNS check and certificate, then turn on **Enforce HTTPS**. Visitors using `http://makesomethinggreatagain.com/` will then redirect to HTTPS.
- If Cloudflare has redirect rules sending this hostname to the old host or back to HTTP, remove or update those specific rules.

Before switching records, verifying the domain in your GitHub account’s **Settings → Pages** with GitHub’s TXT record is recommended. DNS and certificate changes can take time to propagate. If the previous site still appears afterward, check DNS and any old hosting/proxy cache rather than changing the app code.
