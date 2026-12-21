#!/bin/sh
# Arma dist/ desde esta fuente: `npm install` y después `sh armar.sh` (o `npm run armar`).
# src/entrega/armar.mjs arma el hilo que arma el audio, la etiqueta en trozos (dist/m/) y el cargador
# (dist/pz-app.js).
set -e
mkdir -p ../dist
node src/entrega/armar.mjs ../dist
cp pz-app.css ../dist/pz-app.css
