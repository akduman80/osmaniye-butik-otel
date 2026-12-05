#!/bin/bash
set -euo pipefail
mode=${1:---check}
mode=${mode//$'\r'/}
case "$mode" in --check|--apply) ;; *) echo 'Use --check or --apply' >&2; exit 2;; esac
root=$(cd "$(dirname "$0")/.." && pwd -P)
expected=/home/eb1a9ets8ygm/repositories/osmaniye-butik-otel
target=/home/eb1a9ets8ygm/public_html
[[ "$root" == "$expected" && -d "$target" && ! -L "$target" ]] || { echo 'Unexpected deployment directory' >&2; exit 1; }
cd "$root"
[[ -z "$(git status --porcelain)" ]] || { echo 'Repository has pending changes; stopped' >&2; exit 1; }
commit=$(git rev-parse HEAD)
files=(
  'IMG-20261204-WA0014.jpg'
  'IMG-20261204-WA0015.jpg'
  'IMG-20261204-WA0018.jpg'
  'IMG-20261204-WA0021.jpg'
  'IMG_20261204_135109.jpg'
  'Osmaniye Butik Otel ve Dugun Salonu - Tanitim (sesli) (1).mp4'
  'hotel-exterior-480.jpg'
  'hotel-exterior-720.jpg'
  'hotel-theme.css'
  'hotel-content.js'
  'admin/media.php'
  'admin/panel.css'
  'admin/panel.js'
  'admin/index.php'
  'index.html'
)
changed=()
for file in "${files[@]}"; do
  [[ -f "$file" && ! -L "$file" && ! -L "$target/$file" ]] || { echo "Unsafe or missing file: $file" >&2; exit 1; }
  git ls-files --error-unmatch -- "$file" >/dev/null
  if [[ ! -e "$target/$file" ]] || ! cmp -s -- "$file" "$target/$file"; then
    changed+=("$file")
    printf 'CHANGE: %s\n' "$file"
  fi
done
printf 'COMMIT: %s\nFILES: %s\n' "$commit" "${#changed[@]}"
[[ "$mode" == --apply ]] || { echo 'CHECK_OK: public_html unchanged'; exit 0; }
[[ ${#changed[@]} -gt 0 ]] || { echo 'DEPLOY_OK: already current'; exit 0; }
backup=/home/eb1a9ets8ygm/hotel-deploy-backups/$(date -u +%Y%m%dT%H%M%SZ)-${commit:0:12}-$$
umask 077
mkdir -p -- "$backup"
for file in "${changed[@]}"; do
  if [[ -f "$target/$file" ]]; then
    mkdir -p -- "$backup/$(dirname "$file")"
    cp -p -- "$target/$file" "$backup/$file"
  fi
done
printf '%s\n' "$commit" > "$backup/commit.txt"
printf '%s\n' "${changed[@]}" > "$backup/files.txt"
for file in "${changed[@]}"; do
  mkdir -p -- "$target/$(dirname "$file")"
  chmod 755 -- "$target/$(dirname "$file")"
  temporary=$(mktemp "$target/.hotel-deploy.XXXXXXXX")
  if ! cp -- "$file" "$temporary" || ! chmod 644 "$temporary" || ! mv -f -- "$temporary" "$target/$file"; then
    echo "Deployment stopped; backup: $backup" >&2
    exit 1
  fi
done
for file in "${files[@]}"; do cmp -s -- "$file" "$target/$file"; done
printf 'DEPLOY_OK\nCOMMIT: %s\nBACKUP: %s\n' "$commit" "$backup"
sha256sum "$target/index.html"
