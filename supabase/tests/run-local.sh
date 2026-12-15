#!/usr/bin/env bash
# Builds the database on a plain local Postgres and runs every test file. Usage, from anywhere:
#   bash supabase/tests/run-local.sh
# Needs createdb, dropdb and psql for a user that may create databases (set PGUSER, PGHOST and so on as usual).
# It makes three databases and drops them again: skwyd_live (snapshot, seed and migrations), skwyd_base (with the second
# company from multi-company-tests.sql) and skwyd_t (a fresh copy for each rolled-back test file).
# Ends with "all passed" or lists the files with a FAIL or ERROR line, and exits 1.
set -u
cd "$(dirname "$0")"
PSQL="psql -X -q -A -t -v ON_ERROR_STOP=1"
die(){ echo "$1"; exit 1; }
fresh(){ dropdb --if-exists "$1" >/dev/null 2>&1; createdb ${2:+-T "$2"} "$1" || die "can't create database $1"; }

fresh skwyd_live
$PSQL -d skwyd_live < supabase-stubs.sql >/dev/null 2>&1 || die "supabase-stubs.sql failed"
$PSQL -d skwyd_live < extension-stubs.sql >/dev/null || die "extension-stubs.sql failed"
$PSQL -d skwyd_live < ../schema-live-2026-12-12.sql >/dev/null || die "the schema snapshot failed"
$PSQL -d skwyd_live < seed.sql >/dev/null || die "seed.sql failed"
grep -v '^#' migrations.txt | while read -r f; do
  [ -n "$f" ] || continue
  # the extensions are stand-ins here (extension-stubs.sql), so their create lines are left out
  sed -E '/create extension if not exists (pg_net|pg_cron)/d' "../$f" | $PSQL -d skwyd_live >/dev/null 2>/tmp/skwyd-mig-$$.txt \
    || { echo "migration $f failed: $(grep -m1 ERROR /tmp/skwyd-mig-$$.txt)"; rm -f /tmp/skwyd-mig-$$.txt; exit 1; }
done || exit 1
rm -f /tmp/skwyd-mig-$$.txt

bad=()
check(){  # name, output: every "ok" line counted; a FAIL or ERROR line fails the file
  local n=$1 out=$2 errs
  errs=$(echo "$out" | grep -E 'FAIL|ERROR' | { [ "$n" = staff-lock ] && grep -v 'ERROR:  permission denied for table' || cat; })
  printf '%-22s %3s ok\n' "$n" "$(echo "$out" | grep -c 'ok')"
  [ -z "$errs" ] || { echo "$errs" | head -5 | cut -c1-240 | sed 's/^/    /'; bad+=("$n"); }
}

# rolled-back files: each on a fresh copy of the database with the second company
fresh skwyd_base skwyd_live
out=$(psql -X -A -t -d skwyd_base < multi-company-tests.sql 2>&1); check multi-company "$out"
chain=" multi-company staff-pins staff-private device-codes staff-lock function-guards inventory-lock payroll-private public-menu skwyd-names skwyd-names-drop "
for t in *-tests.sql; do n=${t%-tests.sql}
  case "$chain" in *" $n "*) continue;; esac
  fresh skwyd_t skwyd_base
  check "$n" "$(psql -X -A -t -d skwyd_t < "$t" 2>&1)"
done

# files that keep their changes, in the order the README gives (each needs the ones before it)
for n in $chain; do [ "$n" = multi-company ] && continue
  check "$n" "$(psql -X -A -t -d skwyd_base < "$n-tests.sql" 2>&1)"
done

# the POS apps' column lists against what registers may read (scripts/pos-columns.mjs), when node is here
if command -v node >/dev/null; then check pos-columns "$(node ../../scripts/pos-columns.mjs | psql -X -A -t -d skwyd_live 2>&1)"; fi

dropdb --if-exists skwyd_t; dropdb --if-exists skwyd_base; dropdb --if-exists skwyd_live
[ ${#bad[@]} -eq 0 ] && echo "all passed" || { echo "failed: ${bad[*]}"; exit 1; }
