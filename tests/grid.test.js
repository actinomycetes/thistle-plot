// Data table and panes, driven with real mouse and keyboard input:
// copy/paste of a block (also where the browser copies only selected text, as Safari does), Shift+arrow selection,
// pane dividers that always let go, resizable columns, and −Grp / −Row deleting what is selected.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { openApp } = require('./helpers');

let app, p;
before(async () => { app = await openApp({ consoleErrors: true }); p = app.page; });
after(async () => { await app.close(); });
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const cell = (g, row, r) => p.locator(`#dtbl input[data-g="${g}"][data-row="${row}"][data-r="${r}"]`);
const centre = async l => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
async function drag(from, to) {
  const [x1, y1] = await centre(from), [x2, y2] = await centre(to);
  await p.mouse.move(x1, y1); await p.mouse.down(); await p.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 }); await p.mouse.move(x2, y2, { steps: 4 }); await p.mouse.up();
  await p.waitForTimeout(80);
}
const reset = () => p.evaluate(() => { loadExample(); gridSel = { active: false, startG: -1, startRow: -1, startR: -1, endG: -1, endRow: -1, endR: -1 }; });

test('a dragged block is copied and pasted with the keyboard; the selection sits, fully selected, in a text box (needed by Safari)', async () => {
  await reset();
  await drag(cell(0, 0, 0), cell(0, 1, 1));
  const box = await p.evaluate(() => { const a = document.activeElement; return { id: a.id, v: a.value, s: a.selectionStart, e: a.selectionEnd }; });
  assert.strictEqual(box.id, 'grid-clip', 'focus moves to the selection box');
  assert.strictEqual(box.v, '2.1\t2.3\n3.2\t2.8');
  assert.ok(box.s === 0 && box.e === box.v.length, 'all its text is selected, so any browser copies it');
  await p.keyboard.press(`${MOD}+c`);
  await cell(1, 3, 0).click(); await p.keyboard.press(`${MOD}+v`); await p.waitForTimeout(150);
  assert.deepStrictEqual(await p.evaluate(() => [G.groups[1].data[3].slice(0, 2), G.groups[1].data[4].slice(0, 2)]), [[2.1, 2.3], [3.2, 2.8]]);
});

test('Shift+arrows select cells; Delete clears them; typing edits the first cell', async () => {
  await reset();
  await cell(0, 0, 0).click();
  await p.keyboard.press('Shift+ArrowDown'); await p.keyboard.press('Shift+ArrowRight');
  // the cell's text is all selected after a click, so Shift+Right moves to the next cell
  const sel = await p.evaluate(() => ({ n: document.querySelectorAll('#dtbl .sel-cell').length, act: document.activeElement.id, v: document.activeElement.value }));
  assert.strictEqual(sel.n, 4, JSON.stringify(sel)); assert.strictEqual(sel.act, 'grid-clip');
  await p.keyboard.press('Delete');
  assert.deepStrictEqual(await p.evaluate(() => [G.groups[0].data[0].slice(0, 2), G.groups[0].data[1].slice(0, 2)]), [['', ''], ['', '']]);
  await p.keyboard.press('Shift+ArrowUp'); // still selected: shrink to one row
  await p.keyboard.type('7'); await p.keyboard.press('Enter');
  assert.strictEqual(await p.evaluate(() => G.groups[0].data[0][0]), 7);
});

test('pane dividers let go when the button is released anywhere, even outside the window', async () => {
  const r = await p.evaluate(async () => {
    const h = document.getElementById('vs'), lp = document.getElementById('lpanel'), b = h.getBoundingClientRect();
    const ev = (t, x, buttons) => new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, clientX: x, clientY: b.top + 50, buttons, button: 0, isPrimary: true });
    h.dispatchEvent(ev('pointerdown', b.left + 2, 1));
    document.dispatchEvent(ev('pointermove', b.left + 60, 1)); const w1 = lp.getBoundingClientRect().width;
    // the release happened outside the window: the next move arrives with no button pressed
    document.dispatchEvent(ev('pointermove', b.left + 150, 0)); const stuck1 = h.classList.contains('dragging');
    document.dispatchEvent(ev('pointermove', b.left + 250, 0)); const w2 = lp.getBoundingClientRect().width;
    // a drag that loses the window (e.g. switching app) also ends
    h.dispatchEvent(ev('pointerdown', b.left + 2, 1)); window.dispatchEvent(new Event('blur'));
    document.dispatchEvent(ev('pointermove', b.left + 300, 1)); const w3 = lp.getBoundingClientRect().width;
    return { w1, w2, w3, stuck1, stuck2: h.classList.contains('dragging') };
  });
  assert.strictEqual(r.stuck1, false); assert.strictEqual(r.stuck2, false);
  assert.strictEqual(r.w2, r.w1, 'moving without the button does not resize'); assert.strictEqual(r.w3, r.w1);
  // a real mouse drag still resizes
  const [x, y] = await centre(p.locator('#vs'));
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 80, y, { steps: 5 }); await p.mouse.up();
  const w4 = await p.evaluate(() => document.getElementById('lpanel').getBoundingClientRect().width);
  assert.ok(Math.abs(w4 - (r.w1 + 80 - 58)) < 25 || w4 > r.w1 + 40, `resized to ${w4}`);
  await p.mouse.move(x + 200, y + 40, { steps: 3 });
  assert.strictEqual(await p.evaluate(() => document.getElementById('lpanel').getBoundingClientRect().width), w4, 'no longer follows the pointer');
});

test('columns can be resized by dragging a header edge, fitted by double-click, and keep their width in a project file', async () => {
  await reset();
  const grip = p.locator('#dtbl th.grp-hdr').nth(1).locator('.col-grip');
  await grip.scrollIntoViewIfNeeded();
  const w0 = await p.evaluate(() => document.querySelector('#dtbl input[data-g="1"][data-row="0"][data-r="0"]').getBoundingClientRect().width);
  const [x, y] = await centre(grip);
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 90, y, { steps: 5 }); await p.mouse.up();
  const r = await p.evaluate(() => ({ w: G.groups[1].w, cell: document.querySelector('#dtbl input[data-g="1"][data-row="0"][data-r="0"]').getBoundingClientRect().width,
    other: document.querySelector('#dtbl input[data-g="0"][data-row="0"][data-r="0"]').getBoundingClientRect().width }));
  assert.ok(r.w > 72 && r.cell > w0 + 20, JSON.stringify(r)); assert.ok(Math.abs(r.other - w0) < 1, 'other groups unchanged');
  await p.evaluate(() => { G.groups[0].name = 'A very long group name for the control samples'; renderGrid(); autoFitCol(0); autoFitCol(-1); });
  const fit = await p.evaluate(() => { const i = document.querySelector('#dtbl input.grp[data-gi="0"]'); return { w: G.groups[0].w, scroll: i.scrollWidth, client: i.clientWidth, rn: G.rowNameW }; });
  assert.ok(fit.scroll <= fit.client + 2, 'the name fits: ' + JSON.stringify(fit)); assert.ok(fit.rn >= 36);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => saveProject())]);
  const snap = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
  assert.strictEqual(snap.G.groups[1].w, r.w); assert.strictEqual(snap.G.rowNameW, fit.rn);
});

test('−Grp and −Row delete the selected groups and rows (not only the last); undo brings them back', async () => {
  await reset();
  const before = await p.evaluate(() => ({ g: G.groups.map(x => x.name), rows: G.rowNames.slice() }));
  await cell(1, 2, 0).click(); // a cell in the middle group
  await p.click('button[onclick="gDelGroup()"]');
  assert.deepStrictEqual(await p.evaluate(() => G.groups.map(x => x.name)), before.g.filter((_, i) => i !== 1));
  await p.click('button[onclick="gDelRow()"]'); // the row of the cell used last is gone with the group; falls back to the last row
  await p.keyboard.press(`${MOD}+z`); await p.keyboard.press(`${MOD}+z`);
  assert.deepStrictEqual(await p.evaluate(() => G.groups.map(x => x.name)), before.g);
  // a block over two rows and two groups
  await drag(cell(0, 1, 2), cell(1, 2, 0));
  await p.click('button[onclick="gDelRow()"]');
  assert.deepStrictEqual(await p.evaluate(() => G.rowNames), before.rows.filter((_, i) => i !== 1 && i !== 2));
  await p.keyboard.press(`${MOD}+z`);
  await drag(cell(0, 1, 2), cell(1, 2, 0));
  await p.click('button[onclick="gDelGroup()"]');
  assert.deepStrictEqual(await p.evaluate(() => G.groups.map(x => x.name)), before.g.slice(2));
  await p.keyboard.press(`${MOD}+z`);
  // a group name that was clicked
  await p.locator('#dtbl input.grp[data-gi="2"]').click();
  await p.click('button[onclick="gDelGroup()"]');
  assert.deepStrictEqual(await p.evaluate(() => G.groups.map(x => x.name)), before.g.slice(0, 2));
  assert.deepStrictEqual(app.errors, []);
});

test('Shift+arrows across a group boundary select only the cells between the two corners (review of v0.22.0)', async () => {
  await reset();
  const before = await p.evaluate(() => JSON.stringify(G.groups.map(g => g.data)));
  await cell(0, 0, 2).click(); // last replicate of the first group
  await p.keyboard.press('Shift+ArrowDown'); await p.keyboard.press('Shift+ArrowRight');
  const sel = await p.evaluate(() => ({ n: document.querySelectorAll('#dtbl .sel-cell').length, v: document.activeElement.value,
    exp: [0, 1].map(row => [G.groups[0].data[row][2], G.groups[1].data[row][0]].join('\t')).join('\n') }));
  assert.strictEqual(sel.n, 4, 'two rows × two columns are highlighted');
  assert.strictEqual(sel.v, sel.exp, 'copy holds the same 2 × 2 block');
  await p.keyboard.press('Delete');
  const after = await p.evaluate(() => G.groups.map(g => g.data));
  const exp = JSON.parse(before);
  for (const row of [0, 1]) { exp[0][row][2] = ''; exp[1][row][0] = ''; }
  assert.deepStrictEqual(after, exp, 'Delete clears only those four cells');
});

test('a selection in one dataset does not choose the row or group that −Row / −Grp delete in another', async () => {
  await reset();
  await p.evaluate(() => { while (datasets.length > 1) removeDataset(datasets.length - 1); });
  // dataset B holds data before anything is selected, so the switch itself (not loading data) must forget A's selection
  await p.evaluate(() => { addDataset(); loadExample(); switchDataset(0); });
  await cell(0, 0, 0).click(); await p.keyboard.press('Shift+ArrowDown'); // rows 1–2 selected in dataset A
  assert.ok(await p.evaluate(() => _selIsMulti()), 'a block is selected in dataset A');
  await p.locator('#data-strip .ds-tab').nth(1).click(); // switch to B with a real click on its tab
  const b = await p.evaluate(() => ({ rows: G.nRows, groups: G.groups.length, first: G.rowNames[0], g0: G.groups[0].name, last: G.rowNames[G.nRows - 1], gl: G.groups[G.groups.length - 1].name }));
  await p.evaluate(() => { gDelRow(); gDelGroup(); });
  const a = await p.evaluate(() => ({ rows: G.rowNames.slice(), groups: G.groups.map(g => g.name), ds: activeDS }));
  assert.strictEqual(a.ds, 1);
  assert.strictEqual(a.rows.length, b.rows - 1); assert.strictEqual(a.groups.length, b.groups - 1);
  assert.ok(a.rows.includes(b.first) && !a.rows.includes(b.last), 'the last row was removed, not the first: ' + JSON.stringify(a.rows));
  assert.ok(a.groups.includes(b.g0) && !a.groups.includes(b.gl), 'the last group was removed, not the first');
  await p.evaluate(() => { while (datasets.length > 1) removeDataset(datasets.length - 1); });
});

test('after the replicate count changes, an old selection no longer decides which group −Grp removes (review of v0.22.1)', async () => {
  await reset();
  const names = await p.evaluate(() => G.groups.map(g => g.name));
  await cell(0, 0, 1).click(); await p.keyboard.press('Shift+ArrowDown'); // two cells of the first group, 2nd replicate
  await p.locator('#n-reps').fill('1'); await p.locator('#n-reps').press('Tab');
  assert.strictEqual(await p.evaluate(() => G.nReps), 1);
  await p.locator('button', { hasText: '−Grp' }).click();
  const left = await p.evaluate(() => G.groups.map(g => g.name));
  // the old selection no longer describes the table, so nothing is selected: −Grp removes the last group
  assert.deepStrictEqual(left, names.slice(0, -1), 'kept ' + JSON.stringify(left));
});

test('copy, Delete, Undo, paste with the keyboard puts the block back where it was and leaves other cells alone (review of v0.22.2)', async () => {
  for (const redoToo of [false, true]) {
    await reset();
    const before = await p.evaluate(() => JSON.stringify(G.groups.map(g => g.data)));
    await cell(1, 0, 0).click(); await p.keyboard.press('Shift+ArrowDown'); // first two values of Treatment A, Rep1
    await p.keyboard.press(`${MOD}+c`); await p.keyboard.press('Delete');
    await p.keyboard.press(`${MOD}+z`);
    if (redoToo) { await p.keyboard.press(`${MOD}+y`); await p.keyboard.press(`${MOD}+z`); }
    assert.strictEqual(await p.evaluate(() => JSON.stringify(G.groups.map(g => g.data))), before, 'Undo restores the values');
    await p.keyboard.press(`${MOD}+v`); await p.waitForTimeout(150);
    assert.strictEqual(await p.evaluate(() => JSON.stringify(G.groups.map(g => g.data))), before, 'the paste lands on the same Treatment A cells; Control is unchanged');
  }
});

test('with no block selected, the hidden copy box ignores paste and Delete', async () => {
  await reset();
  const before = await p.evaluate(() => JSON.stringify(G.groups.map(g => g.data)));
  await cell(1, 0, 0).click(); await p.keyboard.press('Shift+ArrowDown'); await p.keyboard.press(`${MOD}+c`);
  // _resetGridSel() also moves focus out of the box; check that it does, then check the fallback guard on its own
  assert.notStrictEqual(await p.evaluate(() => { _resetGridSel(); return document.activeElement.id; }), 'grid-clip');
  await cell(1, 0, 0).click(); await p.keyboard.press('Shift+ArrowDown');
  await p.evaluate(() => { gridSel = { active: false, startG: -1, startRow: -1, startR: -1, endG: -1, endRow: -1, endR: -1 }; }); // selection gone, focus left in the box
  assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'grid-clip');
  await p.keyboard.press(`${MOD}+v`); await p.keyboard.press('Delete'); await p.keyboard.type('9'); await p.waitForTimeout(150);
  assert.strictEqual(await p.evaluate(() => JSON.stringify(G.groups.map(g => g.data))), before);
});

test('undo and redo follow the dataset across switches and index changes', async () => {
  const fresh = await openApp();
  const page = fresh.page;
  try {
    const input = page.locator('#dtbl input[data-g="0"][data-row="0"][data-r="0"]');
    const edit = async value => { await input.fill(value); await input.press('Tab'); };
    const add = () => page.locator('#data-strip .tab-add').click();
    const switchTo = index => page.locator('#data-strip .ds-tab').nth(index).click();

    await edit('11');
    await add();
    await page.keyboard.press(`${MOD}+z`);
    assert.strictEqual(await input.inputValue(), '');
    assert.ok(await page.locator('#btn-undo').isDisabled());
    await edit('22');
    await page.locator('#btn-undo').click();

    await switchTo(0);
    assert.ok(await page.locator('#btn-redo').isDisabled());
    assert.strictEqual(await input.inputValue(), '11');
    await page.locator('#btn-undo').click();
    assert.strictEqual(await input.inputValue(), '');

    await switchTo(1);
    await page.locator('#data-strip .ds-close').first().click();
    await page.locator('#btn-redo').click();
    assert.strictEqual(await input.inputValue(), '22');
  } finally {
    await fresh.close();
  }
});

test('reducing replicates or groups can be undone and redone', async () => {
  await reset();
  const snapshot = () => p.evaluate(() => JSON.stringify(G));
  const before = await snapshot();
  for (const field of ['#n-reps', '#n-grps']) {
    const count = p.locator(field);
    await count.fill('1');
    await count.press('Tab');
    const reduced = await snapshot();
    assert.notStrictEqual(reduced, before);
    await p.locator('#btn-undo').click();
    assert.strictEqual(await snapshot(), before);
    await p.locator('#btn-redo').click();
    assert.strictEqual(await snapshot(), reduced);
    await p.locator('#btn-undo').click();
  }
});

test('clipboard paste reads complete numbers in blocks and fills', async () => {
  await reset();
  const paste = async (text, selectTarget) => {
    const source = await p.evaluateHandle(() => {
      const el = document.createElement('textarea');
      document.body.append(el);
      return el;
    });
    await source.fill(text);
    await source.selectText();
    await p.keyboard.press(`${MOD}+c`);
    await source.evaluate(el => el.remove());
    await selectTarget();
    await p.keyboard.press(`${MOD}+v`);
  };
  await paste('12 mg\t1,234.5\t1,25\n2026-12-10\t2e-3\t1e999', () => cell(0, 0, 0).click());
  const values = () => p.evaluate(() => G.groups[0].data.slice(0, 2));
  assert.deepStrictEqual(await values(), [['', '', 1.25], ['', 0.002, '']]);

  await paste('3,5', () => drag(cell(0, 0, 0), cell(0, 1, 1)));
  assert.deepStrictEqual(await values(), [[3.5, 3.5, 1.25], [3.5, 3.5, '']]);
  await paste('10 kg', () => drag(cell(0, 0, 0), cell(0, 1, 1)));
  assert.deepStrictEqual(await values(), [['', '', 1.25], ['', '', '']]);
});

test('the copied block determines the paste size and grows the grid from the destination’s top-left cell', async () => {
  for (const target of ['single cell', 'smaller selection', 'larger selection']) {
    await reset();
    await p.evaluate(() => {
      G.rowNameW = 36;
      G.groups.forEach(g => { g.w = 36; });
      renderGrid();
      const grid = document.getElementById('tbl-wrap');
      grid.scrollLeft = 0;
      grid.scrollTop = 0;
    });
    const before = await p.evaluate(() => G);
    const firstRow = before.nRows - 2;
    const firstCol = before.groups.length * before.nReps - 2;

    await drag(cell(0, 0, 0), cell(0, 2, 2));
    await p.keyboard.press(`${MOD}+c`);
    if (target === 'single cell') {
      await cell(2, firstRow, 1).click();
    } else if (target === 'smaller selection') {
      await cell(2, firstRow + 1, 2).scrollIntoViewIfNeeded();
      await drag(cell(2, firstRow + 1, 2), cell(2, firstRow, 1));
    } else {
      await cell(1, firstRow + 1, 2).scrollIntoViewIfNeeded();
      await drag(cell(1, firstRow + 1, 2), cell(0, firstRow - 1, 0));
    }
    await p.keyboard.press(`${MOD}+v`);

    const row = target === 'larger selection' ? firstRow - 1 : firstRow;
    const col = target === 'larger selection' ? 0 : firstCol;
    const nr = before.nReps;
    const nRows = Math.max(before.nRows, row + 3);
    const nGroups = Math.max(before.groups.length, Math.ceil((col + 3) / nr));
    const expected = Array.from({ length: nGroups }, (_, g) =>
      Array.from({ length: nRows }, (_, r) =>
        Array.from({ length: nr }, (_, rep) => before.groups[g]?.data[r]?.[rep] ?? '')));
    before.groups[0].data.slice(0, 3).forEach((source, dr) => source.forEach((value, dc) => {
      const absolute = col + dc;
      expected[Math.floor(absolute / nr)][row + dr][absolute % nr] = value;
    }));
    assert.deepStrictEqual(await p.evaluate(() => G.groups.map(g => g.data)), expected, target);
    assert.strictEqual(await p.locator('#n-grps').inputValue(), String(nGroups));
    await p.keyboard.press(`${MOD}+z`);
    assert.deepStrictEqual(await p.evaluate(() => G), before, 'undo removes only the paste and its new cells');
  }
});

test('a copied column keeps a trailing blank row and can be pasted from one cell', async () => {
  await reset();
  await p.evaluate(() => { G.groups[0].data[1][0] = ''; renderGrid(); });
  await drag(cell(0, 0, 0), cell(0, 1, 0));
  await p.keyboard.press(`${MOD}+c`);
  await cell(1, 2, 0).click();
  await p.keyboard.press(`${MOD}+v`);
  assert.deepStrictEqual(await p.evaluate(() => G.groups[1].data.slice(2, 4).map(row => row[0])), [2.1, '']);
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press(`${MOD}+v`);
  assert.deepStrictEqual(await p.evaluate(() => G.groups[1].data.slice(2, 4).map(row => row.slice(0, 2))), [[2.1, 2.1], ['', '']]);
});
