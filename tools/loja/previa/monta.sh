#!/bin/sh
# Monta o pacote da prévia. Uso: MODULOS=<pasta com node_modules>/x.js sh monta.sh <saida.zip>
set -e; A=$(cd "$(dirname "$0")" && pwd); R=$(cd "$A/../../.." && pwd); S=$(realpath -m "$1"); T=$(mktemp -d); D=$T/nh-store-previa; mkdir -p "$D/site"
cd "$R"; tar cf - --exclude=assets/tutoriais --exclude=assets/honor --exclude=assets/modos --exclude='assets/*.mp4' --exclude=models/showroom *.html *.js *.css *.webmanifest favicon.ico CREDITS.md admin affiliate.css assets club icons licenses loja models | tar xf - -C "$D/site"
rm -f "$D/site/config.js"; cd "$A"; cp servidor.mjs nuvem.mjs previa.html package.json LEIA-ME.md ABRIR-NO-WINDOWS.bat "$D/"; node banco.mjs "$D/banco.tar.gz"; rm -f "$S"; cd "$T"; zip -qr "$S" nh-store-previa; rm -rf "$T"; ls -la "$S"
