#!/bin/sh
# Učitelj pre-commit check (spec 7.4). Runs before every commit.
# It stops the commit if the staged changes contain:
#   1. anything that looks like an API key or GitHub token, or
#   2. any word listed in the git-ignored .private-terms file.
# It also fails if .private-terms is missing or has no words in it,
# and if a file that must stay private has been staged.
# To run it by hand from the repo folder:  sh scripts/check.sh

cd "$(git rev-parse --show-toplevel)" || exit 1
fail=0

# --- 0. .private-terms must exist and hold at least one word ---
if [ ! -f .private-terms ]; then
  echo "CHECK FAILED: .private-terms is missing. Create it and list the words that must never be committed."
  exit 1
fi
patterns=$(mktemp)
grep -v '^[[:space:]]*#' .private-terms | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' | grep -v '^$' > "$patterns"
if [ ! -s "$patterns" ]; then
  rm -f "$patterns"
  echo "CHECK FAILED: .private-terms has no words in it yet. Open it and add at least your name."
  exit 1
fi

# --- 1. files that must never be committed ---
for f in $(git diff --cached --name-only --diff-filter=AM); do
  case "$f" in
    pdf-style-guide.md|local.config.json|.private-terms|*.odt)
      echo "CHECK FAILED: $f is private and must not be committed."
      fail=1 ;;
  esac
done

# --- 2. key-like text (a key prefix followed by a long run of key characters) ---
# The prefixes are split in two so this file does not trip its own check.
KEYS='(sk''-ant-|github''_pat_|gh''p_)[A-Za-z0-9_-]{16,}'
if git diff --cached -U0 | grep '^+' | grep -nE "$KEYS" >/dev/null; then
  echo "CHECK FAILED: something that looks like an API key or token is staged:"
  git diff --cached --name-only | while read -r f; do
    git diff --cached -U0 -- "$f" | grep '^+' | grep -qE "$KEYS" && echo "   in $f"
  done
  fail=1
fi

# --- 3. private words (ignores upper/lower case) ---
found=$(mktemp)
git diff --cached --name-only | while read -r f; do
  if echo "$f" | grep -qiF -f "$patterns"; then
    echo "   file name: $f" >> "$found"
  fi
  git diff --cached -U0 -- "$f" | grep '^+' | grep -iF -f "$patterns" | while read -r line; do
    echo "   in $f: $line" >> "$found"
  done
done
if [ -s "$found" ]; then
  echo "CHECK FAILED: a word from .private-terms is staged:"
  cat "$found"
  fail=1
fi
rm -f "$patterns" "$found"

if [ "$fail" -ne 0 ]; then
  echo ""
  echo "Nothing was committed. Fix the lines above, then commit again."
  exit 1
fi
echo "Check passed: no keys, tokens or private words in the staged changes."
exit 0
