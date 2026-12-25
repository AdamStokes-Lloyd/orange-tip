import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// Relative asset paths, so the built site works in a subfolder
// (example.com/games/orange-tip/) and as plain static files.
export default defineConfig({
  base: './',
  plugins: [wholePage()],
  // three.js is one library, so the warning about a large file is not useful here.
  build: {
    chunkSizeWarningLimit: 900,
  },
});

/**
 * Puts the styles, the list of models and a code for every file into index.html.
 * An upload replaces every file at once, and a page that arrives without its
 * styles shows the game with no buttons, so they must travel together.
 */
function wholePage(): Plugin {
  return {
    name: 'whole-page',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') return this.error('There is no index.html to complete');
      let html = String(page.source);
      for (const [name, file] of Object.entries(bundle)) {
        if (file.type !== 'asset' || !name.endsWith('.css')) continue;
        const link = new RegExp(`<link[^>]*href="\\./${name}"[^>]*>`);
        if (!link.test(html)) return this.error(`index.html does not ask for ${name}`);
        html = html.replace(link, () => `<style>${file.source}</style>`);
        delete bundle[name];
      }
      const files: Record<string, string> = {};
      for (const folder of ['models', 'sounds/birds']) {
        for (const name of readdirSync(`public/${folder}`)) {
          if (!/\.(glb|jpg|png|mp3)$/.test(name)) continue;
          const bytes = readFileSync(`public/${folder}/${name}`);
          files[`${folder}/${name}`] = createHash('sha256').update(bytes).digest('hex').slice(0, 10);
        }
      }
      const models = JSON.parse(readFileSync('public/models/manifest.json', 'utf8'));
      const data = `window.gameFiles=${JSON.stringify(files)};window.gameModels=${JSON.stringify(models)}`;
      page.source = html.replace('</head>', () => `  <script>${data.replaceAll('<', '\\u003c')}</script>\n  </head>`);
    },
  };
}
