// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
const { chromium } = require('playwright');
const fs = require('fs');
const SP = SHOTS;
const BASE = 'http://localhost:8765/';
const CHART = CHART_PATH ? fs.readFileSync(CHART_PATH) : null;
(async () => {
  const browser = await chromium.launch();
  const errors = [], results = [];
  const check = (name, ok, detail = '') => results.push(`${ok ? 'OK ' : 'NG '} ${name} ${detail}`);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  await ctx.route('https://cdnjs.cloudflare.com/**', r => (CHART ? r.fulfill({ body: CHART, contentType: 'application/javascript' }) : r.abort()));
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/font|ERR_FAILED/i.test(m.text())) errors.push('console ' + m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto(BASE + 'index.html');
  await page.evaluate(() => {
    localStorage.clear();
    const r = (type, amount, categoryId, payment, n) => ({ id: 'r' + n, type, amount, date: '2026-12-01', categoryId, payment, memo: '', createdAt: `2026-12-01T00:00:0${n}.000Z` });
    localStorage.setItem('kakeibo.records', JSON.stringify([
      r('expense', 8900, 'advanceTransport', 'credit', 1), r('expense', 12520, 'daily', 'credit', 2),
      r('income', 282390, 'salary', null, 3), r('expense', 2034, 'advanceFood', 'emoney', 4)]));
    // 版1の形（payment なし）の固定費がある状態
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([
      { id: 'f1', name: '家賃', amount: 69344, categoryId: 'rent', from: '2026-12', until: null },
      { id: 'f2', name: '定期代', amount: 18800, categoryId: 'commute', from: '2026-12', until: null },
      { id: 'f3', name: 'YouTube premium', amount: 700, categoryId: 'otherExpense', from: '2026-12', until: null }]));
  });
  await page.goto(BASE + 'index.html?month=2026-12');
  check('未設定の表示', (await page.textContent('main')).includes('支払い方法：未設定'));

  // 固定費の編集で支払い方法を設定（12月からなので、その場で書き換え）
  await page.goto(BASE + 'fixed-costs.html?month=2026-12');
  const setPay = async (name, label) => {
    await page.click(`.fixed-row:has-text("${name}") button:has-text("変更")`);
    await page.click('form.card button[type=submit]');
    check(`${name} 未選択でエラー`, await page.isVisible('#fixed-payment-error'));
    await page.selectOption('#fixed-payment', { label });
    await page.click('form.card button[type=submit]');
    await page.waitForTimeout(100);
  };
  await setPay('家賃', '口座引き落とし');
  await setPay('定期代', 'クレカ');
  await setPay('YouTube premium', '電子マネー');
  check('固定費は3件のまま', (await page.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.fixedCosts')).length)) === 3);
  // 新しく追加するときは口座引き落としが最初に選ばれている
  check('追加の初期値', (await page.inputValue('#fixed-payment')) === 'bank');
  await page.screenshot({ path: SHOTS + '/p-fixed.png', fullPage: true });

  // ホームの支払い方法別：変動費（記録）は「変動」、固定費は「固定」に分けて出る
  await page.goto(BASE + 'index.html?month=2026-12');
  const rows = await page.$$eval('section.card:has(h2:text-is("支払い方法別の支出")) .meter-row', els => els.map(e => e.innerText.replace(/\s+/g, ' ')));
  check('クレカの変動は記録だけ 21,420', rows.some(t => t.startsWith('クレカ') && t.includes('変動 ¥21,420')), rows.join(' | '));
  check('電子マネーの変動 2,034', rows.some(t => t.startsWith('電子マネー') && t.includes('変動 ¥2,034')));
  check('口座引き落としは固定だけ', rows.some(t => t.startsWith('口座引き落とし') && t.includes('固定') && !t.includes('変動')));
  const fixedText = await page.textContent('section.card:has(h2:text("固定費"))');
  check('固定費に支払い方法を表示', fixedText.includes('口座引き落とし') && fixedText.includes('クレカ') && fixedText.includes('電子マネー'), fixedText.replace(/\s+/g,' '));
  check('残りは変わらない', (await page.textContent('.summary-value')) === '¥170,092');
  await page.screenshot({ path: SHOTS + '/p-home.png', fullPage: true });
  await page.goto(BASE + 'input.html');
  check('入力に口座引き落としはない', !(await page.textContent('#payments')).includes('口座'));
  // 版1のバックアップを読み込める
  fs.writeFileSync(SHOTS + '/v1.json', JSON.stringify({ app: 'kakeibo-backup', version: 1, exportedAt: '2026-11-01T00:00:00Z', data: { records: [], fixedCosts: [{ id: 'x', name: '家賃', amount: 1000, categoryId: 'rent', from: '2026-11', until: null }], savings: [], savingsGoal: null } }));
  await page.goto(BASE + 'backup.html');
  await page.setInputFiles('#import-file', SHOTS + '/v1.json');
  await page.waitForSelector('#import-preview:not([hidden])');
  await page.click('#import-button');
  await page.click('.dialog-button.is-danger');
  await page.waitForTimeout(100);
  const fc = await page.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.fixedCosts')));
  check('版1→payment null', fc.length === 1 && fc[0].payment === null);
  check('新しいバックアップは版4', (await page.evaluate(() => Backup.create().version)) === 4);

  for (const w of [390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    for (const p of ['index.html?month=2026-12', 'input.html', 'breakdown.html?month=2026-12', 'fixed-costs.html?month=2026-12']) {
      await page.goto(BASE + p); await page.waitForTimeout(200);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) check(`はみ出し ${w} ${p}`, false, over);
    }
  }
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
