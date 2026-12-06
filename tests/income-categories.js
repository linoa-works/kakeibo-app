// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
// 収入のカテゴリ：DOSA と 立替+歩合 を追加、賞与は選べない
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const res = []; const errors = [];
  const check = (n, ok, d = '') => res.push(`${ok ? 'OK ' : 'NG '} ${n} ${d}`);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', deviceScaleFactor: 2 });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://cdnjs.cloudflare.com/**', r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(BASE + 'index.html');
  await p.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('kakeibo.records', JSON.stringify([{ id: 'b1', type: 'income', amount: 300000, date: '2026-12-01', categoryId: 'bonus', payment: null, memo: '', createdAt: '2026-12-01T00:00:00Z' }]));
  });
  await p.goto(BASE + 'input.html');
  await p.click('[data-type=income]');
  const chips = await p.$$eval('#categories .chip', e => e.map(x => x.textContent.trim()));
  check('収入のカテゴリ', chips.join(' ') === '給料 DOSA 立替+歩合 副業 臨時収入 その他', chips.join(' '));
  await p.locator('#categories').screenshot({ path: SHOTS + '/income-cats.png' });
  await p.fill('#amount', '34890');
  await p.click('#categories .chip:has-text("DOSA")');
  await p.click('#submit-button');
  await p.waitForTimeout(150);
  await p.fill('#amount', '67695');
  await p.click('#categories .chip:has-text("立替+歩合")');
  await p.click('#submit-button');
  await p.waitForTimeout(150);
  const recs = await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.records')));
  check('DOSAと立替+歩合で記録', recs.some(r => r.categoryId === 'dosa' && r.amount === 34890) && recs.some(r => r.categoryId === 'advanceCommission' && r.amount === 67695));
  // 前の賞与の記録は、名前つきで表示され、修正しても賞与のまま
  await p.goto(BASE + 'calendar.html?month=2026-12');
  await p.click('.cal-cell[data-date="2026-12-01"]');
  check('賞与の記録の表示（カレンダーのシート）', (await p.textContent('.day-sheet-body')).includes('賞与'));
  await p.goto(BASE + 'index.html?month=2026-12');
  check('残り = 300000+34890+67695', (await p.textContent('.summary-value')) === '¥402,585', await p.textContent('.summary-value'));
  await p.goto(BASE + 'input.html?id=b1');
  check('修正中は賞与が選ばれている', (await p.textContent('#categories .chip.is-selected')).includes('賞与'));
  await p.fill('#amount', '310000');
  await p.click('#submit-button');
  await p.waitForURL(/index/);
  check('修正しても賞与のまま', (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.records')).find(r => r.id === 'b1').categoryId)) === 'bonus');
  const colors = await p.evaluate(() => ['dosa', 'advance-commission'].map(c => getComputedStyle(document.documentElement).getPropertyValue('--cat-' + c).trim()));
  check('色がある', colors.every(Boolean), colors.join(','));
  for (const w of [320, 1280]) {
    await p.setViewportSize({ width: w, height: 800 });
    await p.goto(BASE + 'input.html');
    await p.click('[data-type=income]');
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) check('はみ出し ' + w, false, over);
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
