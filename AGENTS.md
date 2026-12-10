# AGENTS.md: start here (any AI coding agent)

Thistle Plot (TP) is a single-file statistics and plotting web app (`index.html`) for bench scientists. This file is the
tool-neutral entry point; the same rules apply whichever agent you are (Claude Code, Codex, Cursor, Copilot, …).

Read, in this order:
1. **`HANDOFF.md`**: current state, how work is done here, where things are, open items. About 10 minutes.
2. **`CLAUDE.md`**: the canonical project guide (rules, architecture map, release checklist, hard-won pitfalls).
   Its name is historical: it binds every agent, not only Claude. If `HANDOFF.md` and `CLAUDE.md` ever disagree,
   `CLAUDE.md` wins and you should fix `HANDOFF.md`.

Before your first change, run the preflight (toolchain, version mentions, Help build, quick tests):

```bash
npm install && npx playwright install chromium && pip install markdown   # once
bash tools/preflight.sh          # add --full for the whole suite
```

Non-negotiables (details in `CLAUDE.md`):
- One self-contained `index.html`, plain JavaScript, no build step, no new runtime network fetches beyond the three cdnjs libraries.
- Statistics are cross-checked against SciPy/statsmodels before they are pretty; never call TP "validated".
- Bug fix: write the failing test first, then fix. New feature: new test. `npm test` must pass.
- Every user-visible change follows the release checklist (version bump in all places, `docs/help_hist.md` row,
  Help rebuilt from `docs/*.md`). `node tools/check_versions.mjs` checks the version mentions.
- Do not name commercial software; do not port GPL code; plain words for bench scientists.
- Ask the maintainer before pushing to `main`, tagging, deleting branches or opening pull requests.
