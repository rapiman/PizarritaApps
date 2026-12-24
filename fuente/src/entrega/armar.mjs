// ARMAR LA ENTREGA EN TROZOS (2026-12-21; JP: «la idea era hacer que todo fuera más liviano»; «el
// editor con el play de afuera pueden ser js separados»). Lo usan `npm run entrega` (Pizarrita) y
// `armar.sh` de la fuente en PizarritaApps: la misma receta en los dos lados, así salen idénticos.
//
//   node src/entrega/armar.mjs <destino> [metafile.json]
//
// Deja en <destino>:
//   pz-app.js     el cargador: lo único que la página pone (`<script src="pz-app.js">`); baja la etiqueta
//   m/            la etiqueta (etiqueta-<hash>.js) y sus trozos: cada programa, Mediabunny, lamejs, el
//                 hilo de Edit Pro… cada uno se baja recién cuando hace falta
// Antes arma el hilo que arma el audio (src/entrega/obrero.generado.txt, va como texto en el trozo de
// Edit Pro). Con metafile, escribe qué archivos fuente usó (lo pide bin/armar_entrega.py).
import { build } from 'esbuild';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const destino = resolve(process.argv[2] || '../assets/entrega');
const metafile = process.argv[3];
const comun = { bundle: true, minify: true, resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'], logLevel: 'warning', metafile: true };

const obrero = await build({ ...comun, entryPoints: ['src/entrega/obrero.ts'], format: 'iife', outfile: 'src/entrega/obrero.generado.txt' });

const trozos = join(destino, 'm');
rmSync(trozos, { recursive: true, force: true });
mkdirSync(trozos, { recursive: true });
const etiqueta = await build({
  ...comun,
  entryPoints: ['src/entrega/etiqueta.tsx'],
  format: 'esm',
  splitting: true,
  outdir: trozos,
  entryNames: '[name]-[hash]',
  chunkNames: '[name]-[hash]',
  loader: { '.txt': 'text' },
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
});

const entrada = readdirSync(trozos).find((n) => /^etiqueta-[A-Z0-9]+\.js$/.test(n));
if (!entrada) throw new Error('armar: no salió la etiqueta');
// EL CARGADOR: un script común (no un módulo), para que la página lo ponga como siempre. Baja la
// etiqueta desde su misma carpeta; la etiqueta baja lo demás. Si no se puede (otro sitio que no da permiso,
// CORS), lo dice en el lugar de la etiqueta: si no, quedaba un hueco sin explicación.
writeFileSync(
  join(destino, 'pz-app.js'),
  '/* pz-app (Pizarrita, AGPL-3.0): baja la etiqueta y, cuando hacen falta, sus trozos (m/). */\n' +
    `(function(){var s=document.currentScript,b=s&&s.src?s.src:location.href;import(new URL("m/${entrada}",b).href).catch(function(e){console.error("pz-app:",e);document.querySelectorAll("pz-app").forEach(function(x){if(!x.childNodes.length)x.textContent="pz-app: no se pudo cargar el programa / the program could not be loaded"})})})();\n`,
);

if (metafile) {
  const inputs = { ...obrero.metafile.inputs, ...etiqueta.metafile.inputs };
  writeFileSync(metafile, JSON.stringify({ inputs }));
}
