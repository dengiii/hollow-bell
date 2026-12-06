// Bundles the game into one self-contained index.html (works from file://, GitHub Pages, any static host).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const dev = process.argv.includes('--dev');
const out = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  write: false,
  minify: !dev,
  format: 'iife',
  target: ['es2020'],
  legalComments: 'none',
  logLevel: 'warning',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('src/styles.css', 'utf8').replace(dev ? /$^/ : /\/\*[\s\S]*?\*\//g, '').replace(dev ? /$^/ : /\s*\n\s*/g, ' ');
const html = readFileSync('src/index.html', 'utf8').replace('<!--STYLE-->', () => css).replace('<!--SCRIPT-->', () => js);
writeFileSync('index.html', html);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/hollow-bell.html', html);
writeFileSync('.nojekyll', '');
console.log(`index.html  ${(html.length / 1024).toFixed(0)} KB`);
