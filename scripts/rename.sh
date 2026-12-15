#!/bin/bash
#
# Start a new project from this one: copy this repo to a new folder and rename everything in the copy.
# This repo is never changed. Works with the bash 3.2 and BSD sed that ship with macOS (and with GNU sed).
#
#   scripts/rename.sh --name acme --display Acme --package-segment acme --db acme_db \
#     --api-port 8082 --ui-port 5176 --dest ../../acme/acmeAPI
#
# The same script is in the API and the UI repo; run each copy with the same values. The copy of this script in the
# new project is updated to the new values, so the new project can be copied again the same way.

set -eu

# The values of THIS project. The copy of this script in a new project gets the new values here.
OLD_NAME=crm0088
OLD_DISPLAY="CRM0088"
OLD_PASCAL=Crm0088
OLD_PACKAGE=crm0088
OLD_DB=crm0088_db
OLD_API_PORT=8081
OLD_UI_PORT=5174

usage() {
  cat <<USAGE
Usage: scripts/rename.sh --name <id> --display <name> --package-segment <segment> --db <database>
                         --api-port <port> --ui-port <port> --dest <folder>

  --name             lowercase id, letters and digits, starting with a letter (artifact <id>-api, <ID>_ env vars,
                     @<id>.test demo emails, storage keys)
  --display          the app name people see: letters, digits, spaces, dots and dashes
  --package-segment  Java package com.<segment> (lowercase letters, digits, underscores)
  --db               MongoDB database name (letters, digits, underscores, dashes)
  --api-port         the API's HTTP port
  --ui-port          the UI's dev server port (also the API's CORS origin)
  --dest             new folder; it must not exist or must be empty
USAGE
}

fail() {
  echo "rename.sh: $*" >&2
  exit 1
}

NAME=""; DISPLAY_NAME=""; PACKAGE=""; DB=""; API_PORT=""; UI_PORT=""; DEST=""
while [ $# -gt 0 ]; do
  case "$1" in
    --name) NAME="${2:-}"; shift 2 ;;
    --display) DISPLAY_NAME="${2:-}"; shift 2 ;;
    --package-segment) PACKAGE="${2:-}"; shift 2 ;;
    --db) DB="${2:-}"; shift 2 ;;
    --api-port) API_PORT="${2:-}"; shift 2 ;;
    --ui-port) UI_PORT="${2:-}"; shift 2 ;;
    --dest) DEST="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; fail "unknown option: $1" ;;
  esac
done

[ -n "$NAME" ] && [ -n "$DISPLAY_NAME" ] && [ -n "$PACKAGE" ] && [ -n "$DB" ] && [ -n "$API_PORT" ] && [ -n "$UI_PORT" ] && [ -n "$DEST" ] \
  || { usage >&2; fail "all options are required"; }

echo "$NAME" | grep -Eq '^[a-z][a-z0-9]*$' || fail "--name must be lowercase letters and digits, starting with a letter"
echo "$DISPLAY_NAME" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9 .-]*$' || fail "--display may only use letters, digits, spaces, dots and dashes"
echo "$PACKAGE" | grep -Eq '^[a-z][a-z0-9_]*$' || fail "--package-segment must be lowercase letters, digits and underscores"
echo "$DB" | grep -Eq '^[A-Za-z0-9_-]+$' || fail "--db may only use letters, digits, underscores and dashes"
echo "$API_PORT" | grep -Eq '^[0-9]{2,5}$' || fail "--api-port must be a number"
echo "$UI_PORT" | grep -Eq '^[0-9]{2,5}$' || fail "--ui-port must be a number"
[ "$API_PORT" != "$UI_PORT" ] || fail "--api-port and --ui-port must differ"
[ "$NAME" != "$OLD_NAME" ] || fail "--name must differ from this project's name ($OLD_NAME)"

UPPER=$(echo "$NAME" | tr '[:lower:]' '[:upper:]')
PASCAL="$(echo "$NAME" | cut -c1 | tr '[:lower:]' '[:upper:]')$(echo "$NAME" | cut -c2-)"
OLD_UPPER=$(echo "$OLD_NAME" | tr '[:lower:]' '[:upper:]')

SRC=$(cd "$(dirname "$0")/.." && pwd)
if [ -f "$SRC/pom.xml" ]; then KIND=api; elif [ -f "$SRC/package.json" ]; then KIND=ui; else fail "$SRC is neither the API (pom.xml) nor the UI (package.json)"; fi

# The destination: new or empty, and not inside this repo.
if [ -e "$DEST" ]; then
  [ -d "$DEST" ] || fail "$DEST exists and is not a folder"
  [ -z "$(ls -A "$DEST")" ] || fail "$DEST is not empty; nothing was copied"
fi
mkdir -p "$DEST"
DEST=$(cd "$DEST" && pwd)
case "$DEST/" in "$SRC"/*) rmdir "$DEST" 2>/dev/null || true; fail "--dest must be outside $SRC" ;; esac

echo "Copying $SRC"
echo "     to $DEST"
rsync -a \
  --exclude '.git' --exclude 'target' --exclude 'node_modules' --exclude 'dist' --exclude 'dist-ssr' \
  --exclude 'build' --exclude '.idea' --exclude '.vscode' --exclude 'test-results' --exclude 'playwright-report' \
  --exclude '.env' --exclude '.env.local' --exclude '*.local' --exclude '.DS_Store' --exclude '*.iml' \
  "$SRC/" "$DEST/"

# sed replacement text: escape \ & and the | delimiter.
esc() { printf '%s' "$1" | sed -e 's/[\\&|]/\\&/g'; }
# Replaces a port only where it is a whole number (not part of a longer number). The middle rule runs twice so
# two matches next to each other are both replaced.
replace_port() {
  sed -i.rename-bak \
    -e "s/^$1\$/$2/" \
    -e "s/^$1\([^0-9]\)/$2\1/" \
    -e "s/\([^0-9]\)$1\$/\1$2/" \
    -e "s/\([^0-9]\)$1\([^0-9]\)/\1$2\2/g" \
    -e "s/\([^0-9]\)$1\([^0-9]\)/\1$2\2/g" \
    "$3"
  rm -f "$3.rename-bak"
}

D_DISPLAY=$(esc "$DISPLAY_NAME")

# Rewrites one text file in place (sed -i.bak works with both BSD and GNU sed).
# Order matters: an all-caps display name can equal the upper-case id, so <UPPER>_ (env vars) is
# replaced first, then the display name, then any other upper-case id, then the Pascal prefix (class names).
rewrite() {
  f="$1"
  sed -i.rename-bak \
    -e "s|com\\.$OLD_PACKAGE\\([^a-z0-9_]\\)|com.$PACKAGE\\1|g" \
    -e "s|com/$OLD_PACKAGE/|com/$PACKAGE/|g" \
    -e "s|com/$OLD_PACKAGE\$|com/$PACKAGE|g" \
    -e "s|$OLD_DB|$DB|g" \
    -e "s|${OLD_PASCAL}Application|${PASCAL}Application|g" \
    -e "s|${OLD_UPPER}_|${UPPER}_|g" \
    -e "s|$OLD_DISPLAY|$D_DISPLAY|g" \
    -e "s|$OLD_UPPER|$UPPER|g" \
    -e "s|$OLD_PASCAL|$PASCAL|g" \
    -e "s|$OLD_NAME|$NAME|g" \
    "$f"
  rm -f "$f.rename-bak"
  case "$f" in
    */package-lock.json) ;; # integrity hashes: never touch numbers here
    *)
      replace_port "$OLD_API_PORT" "$API_PORT" "$f"
      replace_port "$OLD_UI_PORT" "$UI_PORT" "$f"
      ;;
  esac
}

echo "Rewriting text files"
SELF="$DEST/scripts/rename.sh"
grep -rIl '' "$DEST" | while IFS= read -r f; do
  [ "$f" = "$SELF" ] && continue
  rewrite "$f"
done

# This script's own copy: only its OLD_* values change, so the new project can be copied again.
if [ -f "$SELF" ]; then
  sed -i.rename-bak \
    -e "s|^OLD_NAME=.*|OLD_NAME=$NAME|" \
    -e "s|^OLD_DISPLAY=.*|OLD_DISPLAY=\"$D_DISPLAY\"|" \
    -e "s|^OLD_PASCAL=.*|OLD_PASCAL=$PASCAL|" \
    -e "s|^OLD_PACKAGE=.*|OLD_PACKAGE=$PACKAGE|" \
    -e "s|^OLD_DB=.*|OLD_DB=$DB|" \
    -e "s|^OLD_API_PORT=.*|OLD_API_PORT=$API_PORT|" \
    -e "s|^OLD_UI_PORT=.*|OLD_UI_PORT=$UI_PORT|" \
    "$SELF"
  rm -f "$SELF.rename-bak"
  chmod +x "$SELF"
fi

echo "Renaming files and folders"
# Java package folders first (com/<old package> becomes com/<new package>).
for root in "$DEST/src/main/java/com" "$DEST/src/test/java/com"; do
  if [ -d "$root/$OLD_PACKAGE" ] && [ "$OLD_PACKAGE" != "$PACKAGE" ]; then
    mv "$root/$OLD_PACKAGE" "$root/$PACKAGE"
  fi
done
# Then any file or folder whose name has the old name in it, deepest first.
find "$DEST" -depth \( -name "*$OLD_NAME*" -o -name "*$OLD_PASCAL*" -o -name "*$OLD_UPPER*" \) | while IFS= read -r p; do
  dir=$(dirname "$p")
  base=$(basename "$p")
  new=$(printf '%s' "$base" | sed -e "s|${OLD_PASCAL}Application|${PASCAL}Application|g" -e "s|$OLD_UPPER|$UPPER|g" -e "s|$OLD_PASCAL|$PASCAL|g" -e "s|$OLD_NAME|$NAME|g")
  [ "$new" = "$base" ] || mv "$p" "$dir/$new"
done

# Nothing of the old name may be left.
LEFT=$(grep -rIil "$OLD_NAME" "$DEST" | grep -v "^$SELF\$" || true)
if [ -n "$LEFT" ]; then
  echo "These files still mention $OLD_NAME:" >&2
  echo "$LEFT" >&2
  fail "rename incomplete"
fi

echo
echo "Done: $DEST ($KIND)"
if [ "$KIND" = api ]; then
  echo "Next: cd \"$DEST\" && mvn test && git init"
else
  echo "Next: cd \"$DEST\" && npm install && npm test && git init"
fi
