#!/usr/bin/env bash
# Prueba las migraciones en un PostgreSQL temporal que se elimina al terminar.
set -euo pipefail
cd "$(dirname "$0")/.."
bin=$(pg_config --bindir 2>/dev/null || ls -d /usr/lib/postgresql/*/bin | tail -1)
[ -x "$bin/initdb" ] || bin=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
dir=$(mktemp -d)
as=(); if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; as=(runuser -u postgres --); fi
trap '"${as[@]}" "$bin/pg_ctl" -D "$dir/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
"${as[@]}" "$bin/initdb" -D "$dir/db" -A trust -U postgres --locale=C.UTF-8 >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$dir/db" -o "-k $dir -c listen_addresses=''" -l "$dir/log" -w start >/dev/null
for f in tests/entorno.sql migrations/*.sql familia/viajes.sql tests/seguridad.sql tests/amigos.sql; do
  "${as[@]}" "$bin/psql" -h "$dir" -U postgres -v ON_ERROR_STOP=1 -qtA < "$f"
done
