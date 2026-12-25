import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { cp, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
// @ts-expect-error: a plain .mjs module shared with the production server
import { createCensus } from './server/census.mjs';

// The dev server answers Census's /_e with the same code as production (it counts nothing locally).
function censusRoute(): Plugin {
  const census = createCensus({ site: 'fundus' });
  const middleware = async (req: any, res: any, next: (error?: unknown) => void) => {
    try {
      if (await census(req, res)) return;
      next();
    } catch (error) {
      next(error);
    }
  };
  return {
    name: 'fundus-census',
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}

// pdf.js reads a PDF's standard fonts, character maps and colour profiles as files, and decodes some
// images in WebAssembly. They're served from our own origin under /pdfjs/ (the CSP allows nothing
// else): straight from node_modules in dev, copied into dist/ by the build.
const PDFJS = path.resolve('node_modules/pdfjs-dist');
const PDFJS_DIRS = ['standard_fonts', 'cmaps', 'iccs', 'wasm'];
/** What "Everything offline" keeps: the fonts, colour profiles and decoders (the character maps,
 *  170 files for CJK text, load as a PDF needs them). */
async function pdfjsIndex(): Promise<string> {
  const files: string[] = [];
  for (const dir of ['standard_fonts', 'iccs', 'wasm']) {
    for (const name of await readdir(path.join(PDFJS, dir))) if (!name.startsWith('LICENSE')) files.push(`/pdfjs/${dir}/${name}`);
  }
  return JSON.stringify(files);
}
function pdfjsFiles(): Plugin {
  // The build's own folder: dist/, or a test port's (tests/e2e/run.mjs --prod).
  let outDir = path.resolve('dist');
  return {
    name: 'fundus-pdfjs-files',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (!url.pathname.startsWith('/pdfjs/')) return next();
        if (url.pathname === '/pdfjs/index.json') {
          res.setHeader('content-type', 'application/json');
          return res.end(await pdfjsIndex());
        }
        const rel = path.normalize(decodeURIComponent(url.pathname.slice('/pdfjs/'.length)));
        const file = path.join(PDFJS, rel);
        if (!file.startsWith(PDFJS + path.sep) || !PDFJS_DIRS.includes(rel.split(path.sep)[0])) return next();
        try {
          if (!(await stat(file)).isFile()) return next();
          res.setHeader('content-type', file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
          res.end(await readFile(file));
        } catch {
          next();
        }
      });
    },
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      for (const dir of PDFJS_DIRS) await cp(path.join(PDFJS, dir), path.join(outDir, 'pdfjs', dir), { recursive: true });
      await writeFile(path.join(outDir, 'pdfjs/index.json'), await pdfjsIndex());
    },
  };
}

// The models and runtimes under /models/ (shared/models.mjs), gathered into models/ by
// `npm run models`; served from there in dev as the production server does (without brotli).
const MODELS = path.resolve('models');
function modelFiles(): Plugin {
  const middleware = async (req: any, res: any, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith('/models/')) return next();
    const file = path.join(MODELS, path.normalize(decodeURIComponent(url.pathname.slice('/models/'.length))));
    try {
      if (!file.startsWith(MODELS + path.sep) || !(await stat(file)).isFile()) throw new Error('none');
      res.setHeader('content-type', file.endsWith('.wasm') ? 'application/wasm' : /\.m?js$/.test(file) ? 'text/javascript' : 'application/octet-stream');
      res.setHeader('cache-control', 'no-cache');
      // A middleware's own answer doesn't get `server.headers`: without COEP, ONNX Runtime's thread
      // workers and tesseract's worker are refused.
      for (const [k, v] of Object.entries(ISOLATED)) res.setHeader(k, v);
      res.end(await readFile(file));
    } catch {
      res.statusCode = 404;
      res.end('Not found (run npm run models)');
    }
  };
  return {
    name: 'fundus-model-files',
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}

// Cross-origin isolation, as in production (server/server.mjs): ONNX Runtime's threads need it.
const ISOLATED = { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' };

// Vite answers a revalidation with a bare 304 that leaves out `server.headers`, and WebKit then
// refuses a cached worker under COEP ("Worker load was blocked by Cross-Origin-Embedder-Policy").
// Dropping the conditional headers makes every dev answer a full 200 with them. The production
// server never sends 304 (round 4, 2026-11-26).
function noRevalidation(): Plugin {
  return {
    name: 'fundus-no-revalidation',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        delete req.headers['if-none-match'];
        delete req.headers['if-modified-since'];
        next();
      });
    },
  };
}

// public/boot.js runs before the first paint: the theme, the palette, the motion setting and the
// splash. As a <script src> it put a whole network round trip in front of the first pixel, and the
// service worker fetches it network-first with `cache: 'no-store'`, so the installed app paid it on
// every launch — iOS, which swaps its launch image for the web view around the end of parsing, filled
// that wait with a blank white web view. The build writes the script into the page instead; the
// production server adds its sha256 to script-src (server/server.mjs), so the CSP still needs no
// 'unsafe-inline'. The file stays in public/, which keeps shells cached by an older worker working.
function inlineBoot(): Plugin {
  return {
    name: 'fundus-inline-boot',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      async handler(html) {
        const tag = '<script src="/boot.js"></script>';
        if (!html.includes(tag)) throw new Error('index.html no longer loads /boot.js the same way');
        const code = await readFile(path.resolve('public/boot.js'), 'utf8');
        // A closing tag inside the code would end the element early; nothing in boot.js needs one.
        if (/<\/script/i.test(code)) throw new Error('boot.js holds a </script and cannot be inlined');
        return html.replace(tag, `<script>\n${code.trimEnd()}\n    </script>`);
      },
    },
  };
}

// The home's wall is a chunk of its own, asked for before the service worker is there to see it: the page
// names its files, and the worker keeps what the page names (public/sw.js), so the wall opens offline.
function keepWall(): Plugin {
  return {
    name: 'fundus-keep-wall',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        const wall = Object.values(bundle ?? {}).find((f) => f.type === 'chunk' && f.facadeModuleId?.endsWith('/Drawers.svelte'));
        if (wall?.type !== 'chunk') throw new Error('The wall is no longer a chunk of its own');
        const files = [wall.fileName, ...wall.imports, ...(wall.viteMetadata?.importedCss ?? [])];
        return files.map((file) => ({ tag: 'meta', attrs: { name: 'keep', content: `/${file}` }, injectTo: 'head' as const }));
      },
    },
  };
}

export default defineConfig({
  plugins: [noRevalidation(), svelte(), censusRoute(), pdfjsFiles(), modelFiles(), inlineBoot(), keepWall()],
  resolve: {
    // ONNX Runtime's build that loads its WebAssembly glue from /models/ (the default bundle embeds
    // it and would start its threads from our own chunk).
    alias: { 'onnxruntime-web/wasm': path.resolve('node_modules/onnxruntime-web/dist/ort.wasm.min.mjs') },
  },
  // 7400 is the NAS port; locally the app runs beside it.
  server: { port: 7410, strictPort: true, headers: ISOLATED },
  preview: { port: 7411, strictPort: true, headers: ISOLATED },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    cssTarget: ['chrome123', 'safari17.5', 'firefox120'],
    // The CSP allows fonts from 'self' only, not data: (learnings/toolchain.md).
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 4000,
  },
});
