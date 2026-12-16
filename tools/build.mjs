/**
 * build.mjs — inline every source file into one self-contained HTML file.
 *
 * Output works from file:// with no server, no network and no build step on the
 * user's machine: open dist/rubiks-cube.html, or copy it to a phone.
 * Also copies PWA assets (manifest.json, sw.js) to dist/ for hosted deployments.
 */
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const src = join(root, 'src');
const pub = join(root, 'public');

const read = (p) => readFile(join(src, p), 'utf8');

const [template, styles, engine, data, render2d, render3d, app] = await Promise.all([
  read('index.html'),
  read('styles.css'),
  read('js/engine.js'),
  read('data/algs.js'),
  read('js/render2d.js'),
  read('js/render3d.js'),
  read('js/app.js')
]);

// A literal "</script>" inside inlined JS would close the tag early. None of the
// sources contain one, but assert it rather than trusting a silent breakage.
for (const [name, body] of Object.entries({ engine, data, render2d, render3d, app })) {
  if (/<\/script/i.test(body)) throw new Error(`${name} contains a literal </script> and cannot be inlined`);
}

// Use function replacements so "$&" and friends in the sources stay literal.
function put(html, marker, body) {
  if (!html.includes(marker)) throw new Error(`template is missing ${marker}`);
  return html.replace(marker, () => body.trimEnd() + '\n');
}

let html = template;
html = put(html, '/*__STYLES__*/', styles);
html = put(html, '/*__ENGINE__*/', engine);
html = put(html, '/*__DATA__*/', data);
html = put(html, '/*__RENDER2D__*/', render2d);
html = put(html, '/*__RENDER3D__*/', render3d);
html = put(html, '/*__APP__*/', app);

const banner =
`<!--
  Cube Algorithms — offline 3x3x3 reference.
  Single self-contained file. No external requests of any kind.
  Built ${new Date().toISOString().slice(0, 10)} from src/ via tools/build.mjs.
-->
`;

html = html.replace('<!doctype html>', '<!doctype html>\n' + banner);

const outDir = join(root, 'dist');
await mkdir(outDir, { recursive: true });
const out = join(outDir, 'rubiks-cube.html');
await writeFile(out, html, 'utf8');
// Same build under index.html so a static host (Netlify, GitHub Pages) serves the
// app at "/" instead of a listing or 404.
await writeFile(join(outDir, 'index.html'), html, 'utf8');

// Copy PWA assets for hosted deployments (Netlify, Vercel, GitHub Pages)
await copyFile(join(pub, 'manifest.json'), join(outDir, 'manifest.json'));
await copyFile(join(pub, 'sw.js'), join(outDir, 'sw.js'));

const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`wrote ${out}`);
console.log(`copied manifest.json, sw.js to ${outDir}`);
console.log(`${kb} KB, single file, zero external references`);

// Sanity: the output must not fetch anything except our own PWA assets.
const remote = [...html.matchAll(/(?:src|href)\s*=\s*["'](?!data:|#|javascript:|\.\/manifest\.json|\.\/sw\.js)([^"']+)["']/gi)]
  .map((m) => m[1]);
if (remote.length) {
  console.error('external reference(s) found:', remote);
  process.exit(1);
}
