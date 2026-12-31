// テスト：支出のカテゴリ「研修費」（tests/run.sh から動かす。架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
(async () => {
  const browser = await chromium.launch();
  const errors = [], results = [];
  const check = (name, ok, detail = '') => results.push(`${ok ? 'OK ' : 'NG '} ${name} ${detail}`);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  await ctx.route('https://cdnjs.cloudflare.com/**', r => r.abort());
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.goto(BASE + 'index.html');
  await page.evaluate(() => localStorage.clear());

  // 入力画面：娯楽費のすぐ前に出る
  await page.goto(BASE + 'input.html');
  const chips = await page.$$eval('#categories .chip', els => els.map(e => e.innerText.trim()));
  check('入力画面に研修費（娯楽費の前）', chips.includes('研修費') && chips.indexOf('研修費') === chips.indexOf('娯楽費') - 1, JSON.stringify(chips));
  await page.screenshot({ path: SHOTS + '/training-input.png' });

  // 固定費では選べない
  await page.goto(BASE + 'fixed-costs.html?month=2026-12');
  check('固定費には出ない', !(await page.$$eval('#fixed-category option', els => els.map(e => e.textContent))).includes('研修費'));

  // 記録が内訳に出る
  await page.evaluate(() => localStorage.setItem('kakeibo.records', JSON.stringify([{ id: 'c1', type: 'expense', amount: 4980, date: '2026-12-20', categoryId: 'training', payment: 'credit', memo: 'セミナー', createdAt: '2026-12-20T00:00:00.000Z' }])));
  await page.goto(BASE + 'breakdown.html?month=2026-12');
  const legend = await page.textContent('.legend-list');
  check('内訳に研修費', legend.includes('研修費') && legend.includes('¥4,980'), legend);
  check('色がある', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cat-training').trim() !== ''));

  for (const w of [390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(BASE + 'input.html'); await page.waitForTimeout(150);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) check(`はみ出し ${w}`, false, over);
  }
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
