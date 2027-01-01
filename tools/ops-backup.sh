#!/usr/bin/env bash
# PostgreSQL 17 + private immutable JPEGs, supervised backup and recovery.
# A dump is not considered verified until it restores into a separate DB.
# Do not use this tool on untrusted dumps or writable shared directories.
set -Eeuo pipefail
export LC_ALL=C
umask 077
vault=${BACKUP_ROOT:-/vault}
photos=${FILES_DIR:-/original}
recovery=${RECOVERY_ROOT:-/recovered}
live=${PGDATABASE:?Set PGDATABASE}
[[ "$live" =~ ^[a-zA-Z0-9_]+$ ]] || exit 64
job=${1:-backup}
tempdb=
id=
log_attempt=0
fail(){ printf 'ERROR: %s\n' "$*" >&2; exit 1; }
sql(){ local db=$1; shift; psql -w -X -qAt --set ON_ERROR_STOP=1 -d "$db" "$@"; }
finish(){
 local rc=$?
 set +e
 if [[ "$tempdb" =~ ^tm_drill_[a-f0-9]{20}$ && "$tempdb" != "$live" ]]; then
  # Only the random database successfully created by this invocation.
  dropdb -w --maintenance-db="$live" "$tempdb" || printf 'Manual cleanup required: %s\n' "$tempdb" >&2
 fi
 if ((rc!=0 && log_attempt==1)) && [[ "$id" =~ ^tm-[0-9TZ-]+-[a-f0-9]{20}$ ]]; then
  sql "$live" -c "INSERT INTO ops_backup_log(archive,outcome) VALUES('$id','failed')" >/dev/null 2>&1 || true
 fi
 exit "$rc"
}
trap finish EXIT
nonce(){ od -An -N10 -tx1 /dev/urandom | tr -d ' \n'; }
start_drill(){
 local trial="tm_drill_$(nonce)"
 [[ "$trial" != "$live" ]] || fail 'Unsafe database name'
 createdb -w --maintenance-db="$live" -T template0 "$trial"
 tempdb="$trial"
}
load(){
 local dest=$1 src=$2
 [[ "$dest" != "$live" ]] || fail 'Cannot restore over the running database'
 pg_restore -w --exit-on-error --single-transaction --no-owner --no-acl -d "$dest" "$src/database.dump"
 [[ "$(sql "$dest" -c 'SELECT mode FROM installation_mode WHERE singleton')" == private ]] || fail 'Not a private classroom'
 [[ "$(sql "$dest" -c 'SELECT (SELECT count(*) FROM sessions)+(SELECT count(*) FROM account_keys)')" == 0 ]] || fail 'Active login records in backup'
 # Invalidate previously copied outstanding invitations before a recovered
 # installation can start. Accepted memberships are intentionally preserved.
 sql "$dest" -c 'UPDATE invitations SET revoked_at=clock_timestamp() WHERE accepted_at IS NULL AND revoked_at IS NULL' >/dev/null
}
inventory(){
 sql "$1" -F $'\t' -c "SELECT photo_id::text,photo_size FROM attempts WHERE photo_id IS NOT NULL ORDER BY photo_id"
}
counts(){
 sql "$1" -F $'\t' -c "SELECT (SELECT count(*) FROM accounts),(SELECT count(*) FROM works),(SELECT count(*) FROM attempts),(SELECT count(*) FROM course_runs),(SELECT count(*) FROM course_photos),(SELECT coalesce(sum(octet_length(picture)),0) FROM course_photos)"
}
photo_file(){
 local source=$1 ident=$2 bytes=$3
 [[ "$ident" =~ ^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$ && "$bytes" =~ ^[1-9][0-9]*$ ]] || fail 'Invalid photo metadata'
 local name="$source/$ident.jpg"
 [[ -f "$name" && ! -L "$name" && "$(stat -c '%s' "$name")" == "$bytes" ]] || fail 'A referenced JPEG is missing or incomplete'
}
validate(){
 local src=$1 proof=$2
 [[ "$proof" =~ ^[a-f0-9]{64}$ ]] || fail 'Use the SHA-256 printed on creation'
 [[ -d "$src" && ! -L "$src" && -d "$src/photos" ]] || fail 'Archive not found'
 [[ -z "$(find "$src" -type l -print -quit)" ]] || fail 'Links in a backup are not allowed'
 (
  cd "$src"
  [[ "$(sha256sum SHA256SUMS | cut -d' ' -f1)" == "$proof" ]] || fail 'Manifest does not match the saved receipt'
  if grep -Eqv '^[a-f0-9]{64}  (database\.dump|photos/[0-9a-f-]{36}\.jpg|photos\.tsv|counts\.tsv)$' SHA256SUMS; then fail 'Unexpected file in manifest'; fi
  for x in database.dump photos.tsv counts.tsv; do grep -Fqx "$(sha256sum "$x")" SHA256SUMS || fail "No valid checksum for $x"; done
  sha256sum --strict -c SHA256SUMS --quiet
 )
}
check_contents(){
 local dest=$1 src=$2
 # Compare restored metadata with the original export, not a possibly
 # changed live database. Skip all unreferenced files.
 [[ "$(counts "$dest")" == "$(cat "$src/counts.tsv")" ]] || fail 'Record count mismatch'
 [[ "$(inventory "$dest")" == "$(cat "$src/photos.tsv")" ]] || fail 'Photo inventory mismatch'
 while IFS=$'\t' read -r ident bytes; do
  photo_file "$src/photos" "$ident" "$bytes"
  grep -Fqx "$(cd "$src" && sha256sum "photos/$ident.jpg")" "$src/SHA256SUMS" || fail 'Missing photo checksum'
 done < "$src/photos.tsv"
}
case "$job" in
 daily)
  # Run once immediately and again 24 hours after each completed cycle.
  while :; do
   bash "$0" backup || printf 'Backup failed; check operator log\n' >&2
   sleep 86400
  done
  ;;
 backup)
  [[ "$(sql "$live" -c 'SELECT mode FROM installation_mode WHERE singleton')" == private ]] || fail 'Start a private classroom first'
  id="tm-$(date -u +%Y%m%dT%H%M%SZ)-$(nonce)"
  log_attempt=1
  mkdir -p "$vault"
  src="$vault/.partial-$id"
  mkdir "$src" "$src/photos"
  pg_dump -w --format=custom --no-owner --no-privileges \
   --exclude-table-data=public.sessions --exclude-table-data=public.account_keys \
   --file="$src/database.dump" "$live"
  start_drill
  load "$tempdb" "$src"
  inventory "$tempdb" > "$src/photos.tsv"
  counts "$tempdb" > "$src/counts.tsv"
  # Files are immutable and synced before their attempt commits. Copy only
  # what this exact database snapshot references; never a concurrent draft.
  while IFS=$'\t' read -r ident bytes; do
   photo_file "$photos" "$ident" "$bytes"
   cp -- "$photos/$ident.jpg" "$src/photos/$ident.jpg"
  done < "$src/photos.tsv"
  (
   cd "$src"
   sha256sum database.dump counts.tsv photos.tsv > SHA256SUMS
   find photos -type f -name '*.jpg' -print0 | sort -z | xargs -0 -r sha256sum >> SHA256SUMS
  )
  proof=$(sha256sum "$src/SHA256SUMS" | cut -d' ' -f1)
  validate "$src" "$proof"
  check_contents "$tempdb" "$src"
  [[ ! -e "$vault/$id" ]] || fail 'Duplicate backup name'
  mv -T -- "$src" "$vault/$id"
  n=$(wc -l < "$vault/$id/photos.tsv" | tr -d ' ')
  total=$(du -sb "$vault/$id" | cut -f1)
  sql "$live" -c "INSERT INTO ops_backup_log(archive,outcome,photo_count,bytes) VALUES('$id','verified',$n,$total)" >/dev/null
  log_attempt=0
  printf 'VERIFIED %s %s\n' "$id" "$proof"
  ;;
 verify|restore-new)
  id=${2:?Supply archive id}
  proof=${3:?Supply trusted SHA-256}
  [[ "$id" =~ ^tm-[0-9]{8}T[0-9]{6}Z-[a-f0-9]{20}$ ]] || fail 'Invalid archive id'
  src="$vault/$id"
  validate "$src" "$proof"
  if [[ "$job" == verify ]]; then
   start_drill
   load "$tempdb" "$src"
   check_contents "$tempdb" "$src"
   printf 'VERIFIED %s %s\n' "$id" "$proof"
  else
   destination=${4:?Supply a new database name, starting with tm_recovered_}
   [[ "$destination" =~ ^tm_recovered_[a-z0-9_]{1,35}$ && "$destination" != "$live" ]] || fail 'Choose a new tm_recovered_ database'
   new="$recovery/$destination"
   [[ ! -e "$new" && ! -L "$new" ]] || fail 'Recovery directory exists'
   mkdir -p "$recovery"
   createdb -w --maintenance-db="$live" -T template0 "$destination"
   load "$destination" "$src"
   check_contents "$destination" "$src"
   mkdir "$new" "$new/photos"
   while IFS=$'\t' read -r ident bytes; do
    cp -- "$src/photos/$ident.jpg" "$new/photos/$ident.jpg"
    photo_file "$new/photos" "$ident" "$bytes"
    cmp -s "$src/photos/$ident.jpg" "$new/photos/$ident.jpg" || fail 'Recovery copy mismatch'
   done < "$src/photos.tsv"
   printf 'RESTORED %s %s/photos (isolated; no cutover)\n' "$destination" "$new"
  fi
  ;;
 *) fail 'Use backup | daily | verify ID SHA256 | restore-new ID SHA256 tm_recovered_NAME';;
esac

