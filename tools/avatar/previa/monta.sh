#!/bin/sh
# Monta o pacote da prévia. Uso: MODULOS=<pasta com node_modules>/x.js sh monta.sh <saida.zip>
set -e; A=$(cd "$(dirname "$0")" && pwd); R=$(cd "$A/../../.." && pwd); S=$(realpath -m "$1"); T=$(mktemp -d); D=$T/nh-avatar-previa; mkdir -p "$D/site" "$D/previa" "$D/servidor"
cd "$R"; tar cf - --exclude=assets/tutoriais --exclude=assets/honor --exclude=assets/modos --exclude='assets/*.mp4' --exclude=models/showroom *.html *.js *.css *.webmanifest favicon.ico CREDITS.md admin affiliate.css assets avatar club icons licenses loja models | tar xf - -C "$D/site"
rm -f "$D/site/config.js"; cp "$A/servidor.mjs" "$A/previa.html" tools/loja/previa/nuvem.mjs "$D/previa/"; cp "$A/package.json" "$A/ABRIR-NO-WINDOWS.bat" tools/avatar/LEIA-ME.md "$D/"; cp tools/avatar/servidor/fila.mjs tools/avatar/servidor/provedores.mjs tools/avatar/servidor/montar.mjs "$D/servidor/"; cp -r tools/avatar/modelos "$D/modelos"
node "$A/banco.mjs" "$D/previa/banco.tar.gz"; rm -f "$S"; cd "$T"; zip -qr "$S" nh-avatar-previa; rm -rf "$T"; ls -la "$S"
