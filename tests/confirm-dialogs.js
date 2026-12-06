// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
// 削除・やめる・置き換えが、ブラウザの確認画面なしで動くか
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const res = []; const errors = [];
  const check = (n, ok, d = '') => res.push(`${ok ? 'OK ' : 'NG '} ${n} ${d}`);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', acceptDownloads: true });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://cdnjs.cloudflare.com/**', r => r.abort());
  // お試し版と同じように、ブラウザの confirm/alert が何も返さない状態にする
  await ctx.addInitScript(() => { window.confirm = () => false; window.alert = () => {}; });
  const p = await ctx.newPage();
  let nativeDialogs = 0;
  p.on('dialog', d => { nativeDialogs++; d.dismiss(); });
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(BASE + 'index.html');
  await p.evaluate(() => {
    localStorage.clear();
    const r = (id, amount, memo) => ({ id, type: 'expense', amount, date: '2026-11-10', categoryId: 'food', payment: 'cash', memo, createdAt: '2026-11-10T00:00:0' + id.slice(1) + '.000Z' });
    localStorage.setItem('kakeibo.records', JSON.stringify([r('r1', 1000, 'ランチ'), r('r2', 2000, 'スーパー')]));
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([{ id: 'f1', name: 'サブスク', amount: 700, categoryId: 'otherExpense', payment: 'emoney', from: '2026-10', until: null }]));
    localStorage.setItem('kakeibo.savings', JSON.stringify([{ id: 's1', amount: 5000, date: '2026-11-01', memo: '', createdAt: '2026-11-01T00:00:00Z' }]));
    localStorage.setItem('kakeibo.savingsGoal', '100000');
  });

  // 記録の削除：やめる → 消えない
  await p.goto(BASE + 'input.html?id=r1');
  await p.click('#delete-button');
  check('確認の画面が出る', await p.isVisible('.dialog-panel'), await p.textContent('.dialog-panel'));
  check('最初は「やめる」が選ばれている', await p.evaluate(() => document.activeElement.classList.contains('is-cancel')));
  await p.click('.dialog-button.is-cancel');
  check('やめると消えない', (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.records')).length)) === 2 && !(await p.$('.dialog')));
  // Esc でも閉じる
  await p.click('#delete-button');
  await p.keyboard.press('Escape');
  check('Escでやめる', !(await p.$('.dialog')) && (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.records')).length)) === 2);
  // 削除する
  await p.click('#delete-button');
  await p.screenshot({ path: SHOTS + '/dialog.png' });
  await p.click('.dialog-button.is-danger');
  await p.waitForURL(/index/);
  check('記録を削除できる', (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.records')).map(x => x.id).join())) === 'r2');

  // カレンダーのシートから記録を開いて削除
  await p.goto(BASE + 'calendar.html?month=2026-11');
  await p.click('.cal-cell[data-date="2026-11-10"]');
  await p.waitForTimeout(100);
  await p.click('.day-sheet .record-row');
  await p.waitForURL(/input/);
  await p.click('#delete-button');
  await p.click('.dialog-button.is-danger');
  await p.waitForURL(/index/);
  check('カレンダーから開いて削除できる', (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.records')).length)) === 0);

  // 固定費をやめる
  await p.goto(BASE + 'fixed-costs.html?month=2026-11');
  await p.click('.fixed-row:has-text("サブスク") button:has-text("やめる")');
  await p.click('.dialog-button.is-danger');
  await p.waitForTimeout(100);
  check('固定費をやめられる', (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.fixedCosts'))[0].until)) === '2026-10');

  // 貯金の削除・目標を消す
  await p.goto(BASE + 'savings.html?month=2026-11');
  await p.click('.history-row button');
  await p.click('.dialog-button.is-danger');
  await p.waitForTimeout(100);
  check('貯金の記録を削除できる', (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.savings')).length)) === 0);
  await p.click('button:has-text("目標を消す")');
  await p.click('.dialog-button.is-danger');
  await p.waitForTimeout(100);
  check('目標を消せる', (await p.evaluate(() => localStorage.getItem('kakeibo.savingsGoal'))) === 'null');

  // バックアップの置き換え
  await p.goto(BASE + 'backup.html');
  fs.writeFileSync(SHOTS + '/b3.json', JSON.stringify({ app: 'kakeibo-backup', version: 3, exportedAt: '2026-11-01T00:00:00Z', data: { records: [{ id: 'x', type: 'income', amount: 1, date: '2026-11-01', categoryId: 'salary', payment: null, memo: '', createdAt: '2026-11-01T00:00:00Z' }], fixedCosts: [], savings: [], savingsGoal: null, stickers: {} } }));
  await p.setInputFiles('#import-file', SHOTS + '/b3.json');
  await p.waitForSelector('#import-preview:not([hidden])');
  await p.click('#import-button');
  await p.click('.dialog-button.is-danger');
  await p.waitForTimeout(100);
  check('バックアップで置き換えられる', (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.records'))[0].id)) === 'x');

  check('ブラウザの確認画面は使っていない', nativeDialogs === 0, nativeDialogs);
  for (const w of [320, 1280]) {
    await p.setViewportSize({ width: w, height: 800 });
    await p.goto(BASE + 'input.html?id=x');
    await p.click('#delete-button');
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check('確認の画面のはみ出しなし ' + w, over <= 0, over);
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
