#!/usr/bin/env bash
# Recria o banco de teste local, aplica migrations e roda os testes SQL.
set -euo pipefail
PGHOST=${PGHOST:-/tmp/pg}; PGPORT=${PGPORT:-54322}
P="psql -h $PGHOST -p $PGPORT -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists volta_test" -c "create database volta_test" >/dev/null
$P -d volta_test -f supabase/tests/00_supabase_shim.sql >/dev/null 2>&1
for f in supabase/migrations/*.sql; do $P -d volta_test -f "$f" >/dev/null 2>/tmp/mig.err || { cat /tmp/mig.err; exit 1; }; done
for t in supabase/tests/*.test.sql; do echo "▶ $t"; $P -d volta_test -f "$t" 2>&1 | sed -n 's/.*NOTICE:  //p;/FALHOU\|ERROR/p'; done
