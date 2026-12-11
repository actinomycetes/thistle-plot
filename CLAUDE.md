# Thistle Plot (TP): project guide for Claude Code

TP is a **beta** (0.x) statistics and plotting web app for bench scientists
(UoE TT ncRNA lab). It is a **single self-contained `index.html`** (about 300 KB), plain JavaScript,
no framework, no build step. Libraries come from cdnjs: Chart.js 4.4.1, jStat 1.9.6, PapaParse 5.4.1.
It is served by GitHub Pages straight from `index.html` and embedded on a Confluence wiki through an iFrame macro.
Data never leaves the browser.

## Ground rules
- Keep it ONE file with no build step for users. Do not introduce a bundler or split `index.html` unless the maintainer asks.
- No `localStorage`/`sessionStorage` for data (projects are saved as `.tplot` JSON files; `.thistle` and `.pprism` still load).
- **Kept session (v0.14.0, as in Thistle Notebook and Thistle Flow v0.19.0):** all datasets, stat tabs and plot tabs (as
  pictures plus `ptype`/`optState`, so ↻ Update redraws them) are copied to IndexedDB (`thistle-plot-session`, key
  `session`; `sessionSnapshot` / `keepSession` / `restoreSession`) about 1.2 s after any input/click and on `pagehide`,
  and reopen on load with a notice offering **Start fresh** (`startFresh` clears it and reloads). Off when embedded by a
  same-site page (Thistle Notebook) and with `?nosession`; on inside Confluence (another site). New tab or dataset state
  must be plain data on the tab objects (fields starting with `_` and functions are not kept). `tests/keep.test.js`.
  If work was started before the IndexedDB read finished (`_startedBeforeRestore`), `_addKeptSession` appends the kept
  tables after it (tab ids renamed, links and `ds` indices remapped) instead of replacing it (v0.20.1, as TF v0.23.2);
  `window.TP_RESTORE_DELAY` (ms) slows the read for tests.
  The maintainer may revert this if it confuses users.
- Statistics must be correct before they are pretty. When adding or changing a test, validate it against SciPy or
  statsmodels (generate reference numbers with Python), then add a regression test in `tests/stats.test.js`.
- TP is cross-checked against SciPy/statsmodels (`npm run validate`) but not formally validated: do not call it validated;
  the Help says important results must be spot-checked.
- Explain tests and options in the UI in plain words (blue hint box, `data-hint`, `CORR_HINT`); results must list the
  options used (`runOptionsSummary`). Keep wording consistent across similar tests.
- User-facing tone: bench scientists, not statisticians. British spelling is fine.

## Commands
```bash
npm install && npx playwright install chromium   # once
pip install markdown                              # for the Help build
npm test              # full suite (~2 min): smoke, stats, links, large data, export
npm run test:quick    # smoke + links only
python3 tools/build_help.py          # rebuild the in-app Help from docs/*.md
python3 tools/build_help.py --check  # CI check that Help is up to date
node tools/check_versions.mjs        # all version mentions agree (also in tests/release.test.js)
bash tools/preflight.sh [--full]     # hand-off preflight: toolchain, versions, Help, quick tests (see HANDOFF.md)
npm run validate      # cross-check the statistics against SciPy/statsmodels (tools/validate)
```
Open `index.html` directly in a browser to try it. Tests load the CDN libraries from `node_modules`, so they run offline.

## Release checklist (every change that users will see)
1. Bump the version everywhere: `<title>`, the header badge `#app-version`, `const APP_VERSION`
   (a smoke test checks these agree), `package.json`, and the `(vX.Y.Z)` mentions in `docs/help_quick.md` and `docs/help_full.md`
   ("Known limitations of vX.Y.Z" too).
2. Add a row at the top of `docs/help_hist.md` (version, date, `Thistle Plot`, what changed).
3. Edit manual text only in `docs/*.md`, then run `python3 tools/build_help.py`. Never edit the HTML between the
   `<!--HELP:..-->` markers by hand (it is regenerated).
4. `npm test` must pass. New feature means new test.
5. Commit with a message like `v0.11.1: <summary>` and push to `main`. Do not tag by hand: after CI passes on `main`,
   `.github/workflows/release.yml` tags the last commit carrying the version and publishes a GitHub pre-release with
   `index.html` attached as `thistle-plot.html` and notes from the `docs/help_hist.md` row (`tools/release-notes.mjs`,
   checked by `tests/release.test.js`). The workflow token can only tag commits whose `.github/workflows/` files match
   `main`, so change workflows before (not after) bumping a version you still want released; versions before v0.13.4
   were tagged by hand. (If the release step is refused: Settings → Actions → General → Workflow permissions → Read and write.)
Versioning: 0.MINOR.PATCH while in beta. Fixes bump PATCH, new features bump MINOR. 1.0.0 comes after the maintainer has
tested on iPad and decides to leave beta; after that, MAJOR only for changes that break saved projects or remove features.

## Architecture map (search for these names in index.html)
- **State:** `G = {nReps, groups:[{name, reps, data[row][rep]}], rowNames, nRows}` is the active data table; `datasets[]` holds
  several tables (`activeDS`, `addDataset`, `applyG`, `clearData`, `loadExample`, `loadExampleFor('stat'|'plot')`).
  Large tables use a virtualised grid (`VIRT_MIN=300`); paste grows the table.
  Data grid (v0.22.0, `tests/grid.test.js`): a multi-cell selection is mirrored as TSV into the hidden, fully selected
  textarea `#grid-clip` (`_armGridClipboard`), because Safari fires copy/cut only when text is selected; it also takes
  Delete, arrows, Shift+arrows (`_extendSel`) and typing. Pane dividers and column grips use `_dragDivider` (pointer
  capture; ends on `buttons===0`, pointerup/cancel, lostpointercapture, blur) so they never stay stuck to the cursor.
  Column widths are CSS variables `--cw{g}` / `--rnw` on `#dtbl` (`startColResize`, `autoFitCol`; saved as group `w` and
  `rowNameW`). −Grp/−Row delete what `_gridTarget` returns (selection, else last clicked cell/header, else the last one).
  Selection bounds come only from `_selBounds()` (each corner flattened to g*nReps+r BEFORE min/max; v0.22.1), and
  `_resetGridSel()` runs whenever another table is shown, G is replaced or its shape changes (`restoreDataset`, `applyG`,
  imports, `onRepsChange`, shrinking `onGrpsChange`, `initData`; v0.22.2) and blurs the proxy. Undo/redo keep the
  selection when the shape is unchanged and re-arm the proxy (v0.22.3). The proxy has `tabIndex=-1`, counts as the
  last used grid element only while a block is selected, and ignores paste, Delete and typing without one.
  Undo/redo history belongs to the dataset object (`undoHistory`, v0.22.4) and stays in memory for the current session.
  Switching datasets or closing an earlier dataset preserves the history of the remaining tables. Reps/group and Groups
  save a snapshot before changing the table.
- **Menus:** `ANALYSIS_TYPES` (statistical tests, `#asel`) and `PLOT_TYPES` (`#psel`); option panels are built by
  `renderAnalysisOpts` / `renderPlotOpts`; test descriptions in `HINTS`, option explanations in `OPT_HINTS` (referenced by `data-hint`); example datasets in
  `EXAMPLE_FOR_TEST`, `EXAMPLE_FOR_PLOT`, `EXAMPLE_GEN` (seeded with `_mulberry32`).
- **Tests run in `runAnalysis()`**, one big if/else chain on `atype`; each branch builds HTML, calls `addStatTab(title, html)`
  and sets `lastStatPairs` / `lastStatRowPairs` / `lastStatGeneSet` for significance marks. Tab-level data lives in `statTabs[]`
  (`sigPairs`, `rowPairs`, `geneSet`, `optState`, `linkedPlotId`) and `plotTabs[]` (`linkedStatId`, `optState`).
- **Plot settings memory:** figures belong to a context `_plotCtx` (the stat tab they were made for; tab.ctx). Switching
  `#psel` re-activates that context's open figure of the type, else restores `_plotOptMem` (saved on every #popts edit).
  Activating a stat tab restores only `asel`/`ao_*` (never plot options).
- **Plots:** `runPlot()` dispatches to `plotBarSD`, `plotHeatmapCustom`, `plotPCACustom`, ... built with `canvasTab` / `chartTab`.
  `plotStacked` (stacked bar, v0.20.0): `stackedData(barsFrom, scaleMode)` gives one bar per row or per group, values as
  entered or rescaled to 100 / 1 per bar (refuses negatives; blanks count as 0 with a note); `_shortNames` trims a shared
  gating path / " | stat" ending for the legend. In Publication exports stacked bars get evenly spaced greys (`stackGrey`).
  `plotPaired` (paired before–after lines, `pairedPlotLayout`) is a canvas plot: subjects = row × replicate cells, brackets from
  `lastStatPairs` captured at creation; a draw function's `_pubW` sets its Publication export width.
- **Stat-to-figure links (important rule):** significance stars, brackets and gene lists belong ONLY to the figure
  made for a specific run of a test. `runPlot()` clears `lastStat*` unless `_linkedPlotCtx` is true, which only
  Auto-plot (end of `runAnalysis`) and `goLinkedPlot` set. A plot drawn by hand must never show a test's marks.
  `tests/links.test.js` guards this. 🔗 buttons: `goLinkedPlot(statId)` and `goLinkedStat(plotId)` re-create a closed partner from `optState`.
  `AUTO_PLOT_CHOICES` lists the figures offered per test (first = recommended = `AUTO_PLOT_FOR_TYPE`), chosen in `#opt-autoplot-type`;
  canvas plots draw brackets with `_bracketLevels` / `_drawBrackets` from `lastStatPairs` captured at creation; Rank Product and large per-row t-tests link a heatmap of significant up/down genes.
- **Multiple comparisons:** `adjustP(p, method)` with bonferroni, holm, holm_sidak, fdr, none; labels in `CORR_LABEL/SHORT/HINT`, UI via `corrSelect`.
  Dunnett: `dunnettP` (numerical integral of the multivariate t); Tukey via `jStat.tukey`; ANOVA `onewayANOVA(groups, method, ctrls[])`;
  two-way ANOVA post-hoc uses pooled MSE; Kaplan-Meier `kaplanMeier`, `kmGroups`, `logRankK`; KS `ks2Sample` (exact), `lillieforsTest` (seeded Monte Carlo);
  Rank Product `rankProductTest(aRows, bRows, mode)` ranks up and down separately (average ranks for ties, exact p-values from each replicate's own ranks via `_rpNull`) with per-direction FDR.
  PCA: `pcaCompute` uses the Gram matrix + Jacobi (`_jacobiEig`) so it scales to tens of thousands of genes; `buildPCAMatrix`.
- **Run stamp:** `runOptionsSummary` ends every result's header with `· Run <ts>` (e.g. `Run 11/23/2026 6:34 PM`).
  Thistle Notebook's tests strip that stamp when comparing TP result texts: keep its wording and format, or tell the
  Thistle Notebook session before changing it.
- **Results tables:** `table.rtbl`; long tables show `SHOW_ROWS=200` with a full CSV (`csvButton`, `downloadCSV`);
  `exportStatTables(tabId)` produces the per-result CSV.
- **Export:** each plot tab's bar has `_exportTools(id)`: the style menu (`select.exp-style`, global `_exportStyle` via
  `setExportStyle`) and ⤓ Export, which opens `exportMenu` in a Thistle Flow-style `popover` (PNG / SVG / PDF).
  The header follows Thistle Flow: brand, `.hdr-actions` (⬆ Open CSV… primary, `.sep`, Save/Load project, Clear), Help + theme right.
  `_renderExport(pageId, mode)`. App style = screen look at 2x on an opaque background (Chart.js canvases are transparent,
  so they are flattened). Publication style (value `publication`) redraws the chart at `PUB_SCALE=3` with `_exportTheme=PUB_THEME`
  via `_pubifyConfig`, a Proxy-wrapped `Chart` constructor, `_pubDotsPlugin` (beeswarm dots) and `_niceAxis`. SVG is an embedded raster.
- **Help:** a modal (F1 or the Help button) with three panes generated from `docs/*.md` (see Release checklist).

## Names, licences, provenance
- Do not name commercial software in the UI, Help or code comments (no "Prism-like"); describe the behaviour instead.
  `.pprism` project files from early builds still load.
- Thistle suite icon: the thistle (32×32 viewBox, `translate(-1 0) scale(1.08)`) with an app badge in the
  bottom-right corner (TP: a blue table; Thistle Flow: a laser hitting a cell). The whole thistle is identical
  across the suite, including the head of five `#15803d` dots as in Thistle Flow. Since v0.13.3 (TF v0.17.2) the same
  badged picture is both the favicon and the header logo (`#hdr svg.app-logo`, 30 px). Write the favicon exactly as
  `<link rel="icon" href="data:image/svg+xml,...">` after `<title>`: NO `type` attribute and every character escaped
  (`encodeURIComponent`, then `(`→`%28`, `)`→`%29`); with `type="image/svg+xml"` Safari on iPad never showed it.
  The script also sets `document.title` again (next to `APP_VERSION`, and after DOMContentLoaded and load since v0.19.1):
  Orion 1.1 (WebKit) showed no icon when the title was only set during parsing. Inside another page (`window.top !== self`:
  Thistle Notebook, Confluence) TP removes its icon links, because Orion put TP's icon on Thistle Notebook's tab (v0.19.1).
  A 180×180 PNG on the slate background is the `apple-touch-icon`. `tests/smoke.test.js` checks all of this.
- Thistle suite file types: each app saves its own extension (`.tplot` here, `.tflow` for Thistle Flow) and writes
  `app` (its name) and `format` into the file. `identifyProjectFile` turns another Thistle app's file into a plain
  "open it in …" message (`THISTLE_APPS`; app names compared without spaces; Flow wrote `ThistleFlow` (format 2) and `FlowLite` (format 1),
  and since TF v0.17.0 writes `.tflow` with `"app": "Thistle Flow", "format": 3, "kind": "workspace"|"template"`, zip when it holds FCS files).
- Write algorithms from their published descriptions, never by porting code from GPL software (e.g. R). Cite the paper.
- Tables between apps (TF v0.20.0 → TP v0.15.0): Thistle Flow's "📊 Open in Thistle Plot" opens TP at `#from=thistle-flow`
  with `window.open`; after `restoreSession` TP sends `{type:'thistle-ready'}` to `window.opener` (`thistleHandshake`), accepts
  ONLY `{type:'thistle-table', version:1, csv}` from `window.opener` on its own origin or `THISTLE_ORIGINS`, imports the csv
  with `importRows` (shared with ⬆ Open CSV…) into a new dataset (`importFlowTable`; the empty starting table is reused),
  replies `{type:'thistle-table-received', rows, columns}` and clears the hash. Never eval the csv or insert it as HTML.
  Flow tables are imported with `importRows(rows, name, {sampleColumn:true})` (first column = text sample names, v0.17.2).
  ⬆ Open CSV… parses without dynamicTyping; `importRows` counts a cell as a number only if all of it is one (`Number`, not
  `parseFloat`), and a first column headed Sample/Name/ID/Row is names (v0.17.3, `tests/csvimport.test.js`).
  `tests/flowtable.test.js` with `tests/fixtures/fake-flow.html`. `transposeTable` (⇄ Transpose) swaps rows and groups.
- Paired data (paired tests, correlation, regression, dose, volcano, scatter) must be paired by row and replicate with
  `pairedCells` / `xyPairs`, never by zipping two `getGroupPooled` lists (a blank cell shifts every later pair).
- Independent statistical review (v0.16.0, `tests/audit.test.js`, references in `tools/validate/audit_refs.py`): `xyPairs`
  pairs replicate by replicate and returns `problem` for a row where X and Y hold values in different replicate columns;
  correlation and regression refuse it (only dose-response passes `{broadcast:true}`). Contingency tests read the table with
  `countTable` (blank, text or fractional counts are errors, never 0; Fisher only 2×2). Spearman p is exact for n ≤ 10
  (`_spearmanExactP`), KS uses `_ksPge` (P(D ≥ d) summed directly, no 1 − P cancellation) and flags ties, Holm–Šídák uses
  `-expm1(j·log1p(−p))`, `fitPolynomial` is Householder QR on centred/scaled X, `fit5PL` needs ≥ 5 distinct concentrations
  and refuses X < 0, one-way ANOVA drops empty groups with a note, `onewayANOVA` refuses Dunnett without one control,
  two-way ANOVA requires groups = nA × nB and names the correction family, paired Ratio refuses a normalization.
  `tools/validate/compare.py` checks Spearman against an exact permutation reference (scipy's default is the t approximation).
- Rank Product (v0.17.0 review case 01, v0.18.0 re-review): `rankProductTest` gives tied effects their average rank within
  each replicate (deliberately unlike RankProd 3.x, whose `order()` breaks ties by row order; RankProd 2.x averaged). p is
  exact under "each replicate's rank is a random draw from that replicate's own ranks" (ties and blanks kept): `_rpVals`
  per replicate, `_rpNull(vals, budget)` convolves the log rank fractions on a grid, floor = upper bound, ceil = lower
  bound; TP reports the upper bound (`rankProductTail` for tests). One null per direction and set of measured replicates,
  sharing a 2e8 work budget. Replaced the Heskes 2014 continuous bounds (ignore ties; ~10% too small at n = 3).
  References: `tools/validate/rankprod_refs.py` (exact counting). `res.tiedShare` drives the "tied" note.
  v0.19.0: `rankProductTest(a, b, mode, minPairs = 1, joint = false)`; rows with fewer pairs get NaN q; CSV has lower and
  upper bounds. 4PL/5PL fit a 0–1 rescaled response (unit-invariant EC50) and polish with a relative tolerance.
- Re-review (v0.18.0): flat responses give `fit5PL`/`fit4PL` `flat:true` and NaN EC50/Hill/asymmetry; `fitPolynomial`
  prints powers of (x − mean X) when the expanded 5-figure coefficients do not reproduce the fit; `ks2Sample` with ties
  labels its method "computed as if there were no ties".

## Hard-won pitfalls (do not reintroduce)
- Setting Chart.js options through setters in the Publication export caused infinite recursion: modify the config BEFORE constructing the chart.
- Chart.js canvases are transparent: PNG export must composite on an opaque background (the App-style PNG was blank once).
- Kaplan-Meier must handle censoring correctly (plot on a time axis with censor ticks); the estimate was wrong before.
- Power-iteration PCA crashed the page on 20,000 rows; keep the Gram-matrix method.
- Heatmap labels must not overlap the colour key; Publication heatmap group strips are greyscale.
- Option IDs used by `captureOptState` / `restoreOptState` must be stable, or 🔗 re-creation breaks.
- Colours must work in BOTH themes and for colour-blind readers (TP v0.13.4): text reaches WCAG AA (4.5:1) on its real
  background in dark and light mode; boxes use theme variables (`--ac` fills with white text, `--act` blue text,
  `--ok`/`--wa`/`--er`, `--hint-*`, `--badge-bg`, `--err-*`), never a hard-coded dark colour (the hint box and version
  badge stayed dark in light mode). `tests/theme.test.js` audits start, every test's hint, a result and Help in both
  themes. Group colours are the Okabe–Ito palette (`COLORS`); never put red next to green to carry meaning.
- Clear / new dataset must reset to the default empty 2-group table (names too).
- Do not fetch from the network at runtime beyond the three cdnjs libraries.

## Known gaps (candidates for future work)
Dunnett only for a single control; Kaplan-Meier has no Cox regression; two-way ANOVA needs a balanced design; SVG export is an
embedded raster; Publication style is greyscale only; project files store only the active dataset and plots only as snapshots;
Fisher/chi-square have no plot; TP has not been formally validated.

## Testing notes
- `tests/helpers.js` provides `openApp()`, `selectTest`, `selectPlot`, `loadGenes(N)`. Tests drive the app through its global functions
  inside `page.evaluate`. Exported PNGs land in `test-output/` (git-ignored); look at them when changing plots or export.
- When fixing a bug, first write the failing test, then fix.
- Tests run in Chromium by default. Set `TP_BROWSER=firefox` (or `webkit`) to run the same suite in another engine
  (`npx playwright install firefox` once). Mouse/clipboard behaviour differs: Firefox keeps mouse events on the text box
  where a drag began, and ignores `clipboardData` passed to a synthetic `ClipboardEvent`. Lab users run Firefox and Safari (Mac, and iPad with keyboard and trackpad).
- `TP_DEVICE=ipad` (or `ipad-portrait`) runs the suite in WebKit emulating Safari on an iPad (`npx playwright install webkit`,
  plus `npx playwright install-deps webkit` on Linux). iPad notes: Safari ignores theme colours on native `<select>` (we draw our own),
  the iOS file picker cannot filter `.tplot` (`IS_IOS` drops `accept`), keep object URLs alive (`_saveBlob`), no F1 key (Cmd+/).
