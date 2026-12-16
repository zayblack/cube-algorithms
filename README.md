# Cube Algorithms

Offline 3×3×3 Rubik's cube algorithm reference: beginner method, 41 F2L, 57 OLL and 21 PLL cases, a practice timer and a quiz. Every algorithm is checked by the built-in simulator.

The build produces one self-contained HTML file (no network requests) plus a web app manifest and service worker, so the hosted copy installs to a phone and works offline after the first visit. Opening `dist/rubiks-cube.html` straight from disk also works; the service worker is simply inert on `file://`.

## Layout

```
src/            page template, styles, cube engine, algorithm data, 2D/3D renderers, app logic
public/         PWA manifest and service worker (copied to dist/ by the build)
tools/          engine tests, algorithm verifier, build script
dist/           build output (generated, not committed)
.github/        GitHub Pages deployment workflow
```

## Local commands

```sh
node tools/test-engine.mjs   # engine sanity tests (36)
node tools/verify.mjs        # verify all 128 algorithms
node tools/build.mjs         # writes dist/rubiks-cube.html, dist/index.html + PWA files
```

## Deploying to GitHub Pages

1. Create a repository on GitHub (e.g. `cube-algorithms`) and push this folder to `main`.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions** (the workflow usually enables this on its own).
3. The `Deploy to GitHub Pages` workflow runs the tests, builds `dist/` and publishes it. Watch progress under the **Actions** tab.
4. The app goes live at `https://<your-username>.github.io/<repo>/`.

The workflow runs on every push to `main`; use **Run workflow** to redeploy manually. All paths in the app are relative, so it works from a project subpath as well as a custom domain.

When you change the app and redeploy, bump `CACHE_NAME` in `public/sw.js` so returning visitors' cached copy is replaced.
