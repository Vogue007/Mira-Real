#!/bin/sh
# Banco descartável com as migrações do site, em modo de teste. Uso: sh banco.sh [porta] [pasta] [sem-loja]
set -eu; A=$(cd "$(dirname "$0")" && pwd); R=$(cd "$A/../../.." && pwd); PORTA=${1:-5488}; D=${2:-/tmp/nhlojapg}; B=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
[ -f "$D/postmaster.pid" ] && su postgres -c "$B/pg_ctl -D $D -m immediate stop" >/dev/null || true
rm -rf "$D"; install -d -o postgres "$D"; su postgres -c "$B/initdb -D $D -A trust >/dev/null && $B/pg_ctl -D $D -o '-p $PORTA -k /tmp' -l $D/log -w start >/dev/null"
Q="psql -h /tmp -p $PORTA -U postgres -v ON_ERROR_STOP=1 -q"; $Q -f "$A/base.sql"
for f in "$R"/supabase/migrations/*.sql; do case "$f" in *nh_store*) [ "${3:-}" = sem-loja ] && continue;; esac; sed -E 's/create extension if not exists pg_(cron|net);//' "$f" | $Q -f - >/dev/null 2>"$D/erro" || { echo "falhou: $f"; cat "$D/erro"; exit 1; }; done
$Q -f "$A/teste.sql"; echo pronto
