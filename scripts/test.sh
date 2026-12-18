#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
TMPDIR=$(mktemp -d)
export TMPDIR
trap 'rm -rf "$TMPDIR"' EXIT
node scripts/offline-data.cjs --check
for test in tests/*.cjs; do
  node "$test"
done
python3 tests/artifacts.py
