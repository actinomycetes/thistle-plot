# Thistle Plot: developer hand-off

For an AI coding agent (or a person) taking over TP development. Written 10 Dec 2026 at **v0.22.3**.
`CLAUDE.md` is the canonical rulebook and architecture map; this file covers what it does not: current state, ways of
working, task recipes, lessons from recent reviews, and open items. Keep it short and current: update the "State" and
"Open items" sections when you finish a piece of work.

## 1. State

- **Live:** v0.22.3 (beta), served by GitHub Pages from `main` at <https://actinomycetes.github.io/thistle-plot/>,
  also embedded in Confluence (iFrame) and in Thistle Notebook. Each version is a GitHub pre-release with `index.html`
  attached as `thistle-plot.html`.
- **Size:** `index.html` is about 460 KB, one file, plain JavaScript; Chart.js 4.4.1, jStat 1.9.6 and PapaParse 5.4.1 from cdnjs.
- **Tests:** 22 test files (Playwright and Node), 133 tests, all passing on `main`; CI also runs the SciPy/statsmodels
  cross-check (`tools/validate`).
- **Beta:** stays 0.x until the maintainer has tested on a real iPad and decides otherwise. Real iPad and Mac Safari
  hardware has not been tested by an agent; WebKit emulation (`TP_DEVICE=ipad`) has.
- **Recent work (v0.22.x, data table):**
  - block copy/paste through a hidden selected textarea (Safari needs selected text for copy/cut);
  - Shift+arrow selection;
  - pane dividers that always let go;
  - resizable columns;
  - −Grp/−Row delete the selected group/row.
  
  Review PR #9 found three data-loss bugs in it, all fixed with regression tests (section 6).
- **Prepared for v0.22.4:** dataset-specific undo and redo, undoable changes to group and replicate counts, strict
  spreadsheet paste, result and figure tabs scoped to the active dataset, and restored row-name widths in project files.
- **Sister apps (separate repos, same maintainer):** Thistle Flow (flow cytometry, `.tflow`), Thistle Notebook
  (embeds TP, compares TP result texts), and a wiki. Contracts with them are listed in section 5.

## 2. First hour

```bash
npm install && npx playwright install chromium && pip install markdown
bash tools/preflight.sh            # toolchain, version mentions, Help build, quick tests
npm test                           # full suite, about 3–4 minutes
TP_BROWSER=firefox node --test tests/grid.test.js   # any test file in another engine (install it first)
TP_DEVICE=ipad node --test tests/grid.test.js       # WebKit emulating iPad Safari
npm run validate                   # statistics vs SciPy/statsmodels (sets up a Python venv once)
```
Open `index.html` directly in a browser to use the app. Press F1 for the user manuals (built from `docs/*.md`).

## 3. How work is done here

1. **Read before you write.** Find the function in `CLAUDE.md`'s architecture map, then `grep -n` it in `index.html`.
   The file is large: read the surrounding 50–100 lines, not the whole file.
2. **Failing test first** for every bug, reproduced with real input where the bug is about input (`page.mouse`,
   `page.keyboard`, real Ctrl/Cmd+C/V). Confirm the test fails on the old code, then fix.
3. **Fix the cause, then look for siblings.** Most review findings here were the same mistake in a second place
   (section 6).
4. **Run** the affected test files in Chromium, Firefox and WebKit, then `npm test`. For anything statistical, also run
   `npm run validate` and add a reference case (`tools/validate/`, `tests/stats.test.js`, `tests/audit.test.js`).
5. **Release** (every user-visible change), per `CLAUDE.md`:
   - bump the version in all places; `node tools/check_versions.mjs` must pass;
   - add a `docs/help_hist.md` row;
   - edit the Help only in `docs/*.md`, then run `python3 tools/build_help.py`;
   - commit as `vX.Y.Z: summary`.
   
   Fixes bump PATCH, features bump MINOR. Test-only or docs-only commits need no bump.
6. **Push and publish:**
   - The maintainer decides whether you push to `main` directly or open a PR; ask if you have not been told.
   - After CI passes on `main`, `.github/workflows/release.yml` tags the commit and publishes the pre-release. Never tag by hand.
   - Some agent environments cannot push tags, delete branches or write some GitHub API paths. Report that rather than working around it.
7. **Report honestly:** say what was tested where (engine, emulation, real hardware) and what was not.
8. **Update `CLAUDE.md`** when you add an architectural fact a future agent needs (one or two lines, with the version).

## 4. Recipes (where to change things)

| Task | Where (grep these names in `index.html`) | Also |
|---|---|---|
| Add a statistical test | `ANALYSIS_TYPES` (menu), `HINTS` (plain-words hint), `renderAnalysisOpts` (options, `OPT_HINTS` via `data-hint`), a branch in `runAnalysis()` calling `addStatTab`, `runOptionsSummary` (options listed in the result), `EXAMPLE_FOR_TEST` / `EXAMPLE_GEN` (example data), `AUTO_PLOT_CHOICES` (offered figures) | Reference numbers from SciPy/statsmodels in `tools/validate/`; regression in `tests/stats.test.js`; Help in `docs/help_full.md`; theme audit covers the new hint |
| Add a plot type | `PLOT_TYPES`, `renderPlotOpts`, a `plotXxx` function dispatched from `runPlot()`, built with `chartTab` (Chart.js) or `canvasTab` (canvas); `EXAMPLE_FOR_PLOT` | Publication export: `_pubifyConfig` / `PUB_THEME`, a draw function's `_pubW`; look at the PNGs in `test-output/`; option IDs must stay stable for `captureOptState` |
| Significance marks on a figure | `lastStatPairs` set in the test's branch; brackets via `_bracketLevels` / `_drawBrackets` | Only linked figures may show marks; `tests/links.test.js` |
| Data table behaviour | `renderGrid`, `gridSel`, `_selBounds`, `_resetGridSel`, `_armGridClipboard` (`#grid-clip`), `_extendSel`, `_gridTarget`, `gDelGroup` / `gDelRow`, the document `paste` / `copy` / `keydown` listeners | `tests/grid.test.js`, `tests/clipboard.test.js`; run in Firefox and WebKit too |
| Project files | `saveProject` / `loadProject` (`.tplot` JSON, `app`/`format` fields), `identifyProjectFile` | Old `.thistle` / `.pprism` must still load; `tests/projectfile.test.js` |
| Kept session | `sessionSnapshot` / `keepSession` / `restoreSession` / `_addKeptSession` (IndexedDB) | State must be plain data on tab objects; `tests/keep.test.js` |
| Help text | `docs/help_quick.md`, `docs/help_full.md`, `docs/help_hist.md` → `python3 tools/build_help.py` | CI fails if the generated Help is stale |
| Colours and contrast | CSS variables (`--ac`, `--act`, `--ok`, `--wa`, `--er`, `--hint-*`), `COLORS` (Okabe–Ito) | `tests/theme.test.js` checks WCAG AA in both themes |

## 5. Contracts with other apps (do not break silently)

- **Thistle Flow → TP table hand-over:**
  - Flow opens TP at `#from=thistle-flow`; TP replies `{type:'thistle-ready'}`.
  - TP accepts only `{type:'thistle-table', version:1, csv}` from `window.opener`, on its own origin or `THISTLE_ORIGINS`.
  - TP imports the table (`importFlowTable` → `importRows(..., {sampleColumn:true})`) and replies `{type:'thistle-table-received', rows, columns}`.
  - Tested by `tests/flowtable.test.js` with `tests/fixtures/fake-flow.html`.
- **Thistle Notebook:** embeds TP (same site, so the kept session is off there) and compares TP result texts after
  stripping the run stamp `· Run <timestamp>` written by `runOptionsSummary`. Changing that stamp's wording or format
  needs a heads-up to the Notebook maintainer.
- **File types:** TP writes `.tplot` with `app` and `format`. Another Thistle app's file gives a plain "open it in …"
  message (`THISTLE_APPS`).
- **Suite look:** same thistle icon and header layout as Thistle Flow (details and Safari/Orion icon rules in `CLAUDE.md`).

## 6. Lessons from recent reviews (data table, PR #9)

The grid addresses a cell by its absolute column `g * nReps + r`. Three review findings came from forgetting that:

1. **Bounds:** take min/max of the *flattened* corners, never of group and replicate separately. A 2×2 Shift+arrow
   selection across a group boundary became 12 cells. Use `_selBounds()` only.
2. **Stale selection:** the selection belongs to one table of one shape. Reset it (`_resetGridSel`) when another dataset is
   shown, the table is replaced, or `nReps` / the group count changes. Otherwise −Grp deleted Treatment A instead of
   Control after Reps/group went from 3 to 1.
3. **Focus left behind:** clearing the selection while focus stayed in the hidden copy box made the next Ctrl+V paste into
   cell (0,0). Now `_resetGridSel` blurs the box, the box ignores input with no selection, and Undo/Redo keep the
   selection when the shape is unchanged (`restoreHistory` in v0.22.4).

General points:
- Write the review's exact keyboard and mouse steps as a test, and compare the **whole table**, not only the cells
  you expect to change.
- A test can pass for the wrong reason. The first dataset-switch test loaded an example after switching, and loading
  also resets the selection. Check that a regression test fails when you remove the fix (a quick "mutant" check).
- Flaky only in the full file usually means state leaking between tests, or a focus/timer race, not "flakiness".
  Log the events in the page (`focusin`, `change`) to find it.
- Firefox keeps mouse events on the text box where a drag began and ignores synthetic `clipboardData`. Safari fires
  copy/cut only when text is selected. Test real input in all three engines.

## 7. Open items

- **Hardware check:** real iPad and Mac Safari are not yet tested for the v0.22 data table (copy/paste through the
  hidden textarea, column grips, dividers). The maintainer intends to test before leaving beta.
- **Known gaps** (from `CLAUDE.md`):
  - Dunnett only for a single control; no Cox regression; two-way ANOVA needs a balanced design.
  - SVG export is an embedded raster; Publication style is greyscale only.
  - Project files store only the active dataset, and plots only as snapshots.
  - Fisher and chi-square have no plot.
  - Not formally validated.
- **Housekeeping:** old remote branches remain (`claude/…`, `codex/…`, `fix/…`, `review/v0.21.0-base`). Do not
  delete them without the maintainer's say-so.
- **Thistle Notebook:** two credential findings from its merged PR #35 were still unaddressed on 10 Dec 2026. That work
  belongs in the Notebook repository, not here.

## 8. Do / don't

- **Do** keep wording plain for bench scientists (British spelling is fine).
- **Do** list the options used in every result.
- **Do** make colours pass in both themes.
- **Don't**:
  - split `index.html` or add a bundler;
  - use `localStorage` for data;
  - fetch anything else at runtime;
  - name commercial software;
  - port GPL code;
  - let a hand-drawn plot show a test's significance marks;
  - hand-edit the generated Help.
- **Don't** call a result validated. Say "cross-checked against SciPy/statsmodels".
