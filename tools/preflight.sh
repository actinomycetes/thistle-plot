#!/usr/bin/env bash
# Preflight for anyone (human or AI agent) picking up Thistle Plot: checks the toolchain, the version mentions,
# the generated Help, then runs the quick tests. Usage: bash tools/preflight.sh [--full]
#   --full  also runs the full suite (npm test, a few minutes)
set -euo pipefail
cd "$(dirname "$0")/.."
step() { printf '\n== %s\n' "$*"; }

step "Toolchain"
node --version
python3 --version
python3 -c 'import markdown' 2>/dev/null || { echo "Missing: pip install markdown"; exit 1; }
[ -d node_modules/playwright ] || { echo "Missing: npm install && npx playwright install chromium"; exit 1; }

step "Version mentions agree (release checklist step 1)"
node tools/check_versions.mjs

step "In-app Help matches docs/*.md (never edit between the <!--HELP:..--> markers)"
python3 tools/build_help.py --check

step "Git state"
git status --short --branch | head -20
git fetch -q origin main 2>/dev/null && git log --oneline -1 origin/main || echo "(could not fetch origin/main)"

if [ "${1:-}" = "--full" ]; then
  step "Full test suite"
  npm test
else
  step "Quick tests (pass --full for the whole suite)"
  npm run test:quick
fi
printf '\nPreflight passed.\n'
