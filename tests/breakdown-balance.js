// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
const { chromium } = require('playwright');
const fs = require('fs');
const CHART = CHART_PATH ? fs.readFileSync(CHART_PATH) : null;
(async () => {
  const b = await chromium.launch(); const res = []; const errors = [];
  const check = (n, ok, d = '') => res.push(`${ok ? 'OK ' : 'NG '} ${n} ${d}`);
  const ctx = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await ctx.route('https://cdnjs.cloudflare.com/**', r => (CHART ? r.fulfill({ body: CHART, contentType: 'application/javascript' }) : r.abort()));
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://localhost:8765/index.html');
  await p.evaluate(() => {
    localStorage.clear();
    const r = (type, amount, date, categoryId, payment, n) => ({ id: 'r' + n, type, amount, date, categoryId, payment, memo: '', createdAt: `2026-12-01T00:00:0${n}.000Z` });
    localStorage.setItem('kakeibo.records', JSON.stringify([
      r('expense', 8900, '2026-12-01', 'advanceTransport', 'credit', 1), r('expense', 12520, '2026-12-01', 'daily', 'credit', 2),
      r('income', 282390, '2026-12-01', 'salary', null, 3), r('expense', 2034, '2026-12-01', 'advanceFood', 'emoney', 4),
      r('income', 50000, '2026-11-25', 'salary', null, 5)]));
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([
      { id: 'f1', name: '家賃', amount: 69344, categoryId: 'rent', payment: 'bank', from: '2026-11', until: null },
      { id: 'f2', name: '定期代', amount: 18800, categoryId: 'commute', payment: 'credit', from: '2026-12', until: null },
      { id: 'f3', name: 'YouTube premium', amount: 700, categoryId: 'otherExpense', payment: 'emoney', from: '2026-12', until: null }]));
  });
  await p.goto('http://localhost:8765/breakdown.html?month=2026-12'); await p.waitForTimeout(500);
  const vals = await p.$$eval('.balance-value', e => e.map(x => x.textContent));
  check('12月 収入/支出（差額の枠はない）', vals.join(' ') === (CHART ? '¥282,390 ¥112,298' : '¥282,390 ¥112,298 ¥170,092'), vals.join(' '));
  check('12月 真ん中', (await p.textContent('.donut-center-value')) === '¥170,092');
  // 元データから別に計算
  const indep = await p.evaluate(() => {
    const r = JSON.parse(localStorage.getItem('kakeibo.records')).filter(x => x.date.startsWith('2026-12'));
    const f = JSON.parse(localStorage.getItem('kakeibo.fixedCosts')).filter(x => x.from <= '2026-12');
    return r.reduce((a, x) => a + (x.type === 'income' ? x.amount : -x.amount), 0) - f.reduce((a, x) => a + x.amount, 0);
  });
  check('別計算と一致', indep === 170092, indep);
  await p.screenshot({ path: SHOTS + '/b-plus.png' });
  await p.click('[aria-label="前の月"]'); await p.waitForTimeout(400);
  const v11 = await p.$$eval('.balance-value', e => e.map(x => x.textContent));
  check('11月 赤字', v11.join(' ') === (CHART ? '¥50,000 ¥69,344' : '¥50,000 ¥69,344 −¥19,344') && (await p.textContent('.donut-center')).includes('赤字'), v11.join(' '));
  check('11月 真ん中は赤', await p.$eval('.donut-center-value', e => e.classList.contains('is-minus')));
  await p.screenshot({ path: SHOTS + '/b-minus.png' });
  await p.click('[aria-label="前の月"]'); await p.waitForTimeout(300);
  check('10月 記録なし', (await p.$$('.balance-item')).length === 3 && (await p.textContent('main')).includes('支出はまだありません'));
  for (const w of [360, 390, 768, 1280]) {
    await p.setViewportSize({ width: w, height: 900 });
    await p.goto('http://localhost:8765/breakdown.html?month=2026-12'); await p.waitForTimeout(300);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check('はみ出しなし ' + w, over <= 0, over);
  }
  // グラフが読めなかったとき：まん中の差額のかわりに、差額の枠を出す
  await p.route('https://cdnjs.cloudflare.com/**', r => r.abort());
  await p.goto('http://localhost:8765/breakdown.html?month=2026-12'); await p.waitForTimeout(300);
  const vf = await p.$$eval('.balance-value', e => e.map(x => x.textContent));
  check('グラフなしなら差額の枠', vf.join(' ') === '¥282,390 ¥112,298 ¥170,092' && !(await p.isVisible('.donut-center')), vf.join(' '));
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
