// テスト：固定費の順番を変える（tests/run.sh から動かす。架空のデータだけを使う）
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
  page.on('console', m => { if (m.type() === 'error' && !/font|ERR_FAILED/i.test(m.text())) errors.push('console ' + m.text()); });
  await page.goto(BASE + 'index.html');
  await page.evaluate(() => {
    localStorage.clear();
    const f = (id, name, amount, categoryId, from, until = null) => ({ id, name, amount, categoryId, from, until, payment: 'bank', monthly: false, amounts: {} });
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([
      f('f1', '家賃', 69344, 'rent', '2026-10'),
      f('old', '昔のサブスク', 500, 'subscription', '2026-01', '2026-09'), // 12月には入らない
      f('f2', '定期代', 18800, 'commute', '2026-10'),
      f('f3', 'YouTube premium', 700, 'subscription', '2026-10')]));
  });
  const names = () => page.$$eval('.fixed-row .fixed-name, .fixed-row .line-row > :first-child', els => [...new Set(els.map(e => e.closest('.fixed-row')))].map(li => li.querySelector('.line-row > :first-child').innerText.split('\n')[0].trim()));
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.fixedCosts')).map(i => i.id));

  await page.goto(BASE + 'fixed-costs.html?month=2026-12');
  check('最初の順番', JSON.stringify(await names()) === JSON.stringify(['家賃', '定期代', 'YouTube premium']), JSON.stringify(await names()));
  check('いちばん上の↑は押せない', await page.isDisabled('[aria-label="「家賃」を1つ上へ"]'));
  check('いちばん下の↓は押せない', await page.isDisabled('[aria-label="「YouTube premium」を1つ下へ"]'));

  await page.click('[aria-label="「YouTube premium」を1つ上へ"]');
  await page.click('[aria-label="「YouTube premium」を1つ上へ"]');
  check('2回上へ', JSON.stringify(await names()) === JSON.stringify(['YouTube premium', '家賃', '定期代']), JSON.stringify(await names()));
  check('ほかの月だけの固定費の位置はそのまま', (await stored())[1] === 'old', JSON.stringify(await stored()));
  await page.click('[aria-label="「家賃」を1つ下へ"]');
  check('下へ', JSON.stringify(await names()) === JSON.stringify(['YouTube premium', '定期代', '家賃']), JSON.stringify(await names()));

  // ホームも同じ順番
  await page.goto(BASE + 'index.html?month=2026-12');
  const home = await page.$$eval('section.card:has(h2:text("固定費")) li.line-row', els => els.map(e => e.innerText.split('\n')[0].trim()));
  check('ホームも同じ順番', home[0].includes('YouTube') && home[1].includes('定期代') && home[2].includes('家賃'), JSON.stringify(home));

  // 前の月から続くものを変更しても、順番は変わらない
  await page.goto(BASE + 'fixed-costs.html?month=2026-12');
  await page.click('.fixed-row:has-text("定期代") button:has-text("変更")');
  await page.fill('#fixed-amount', '19000');
  await page.click('button:has-text("変更を保存する")');
  check('変更しても順番はそのまま', JSON.stringify(await names()) === JSON.stringify(['YouTube premium', '定期代', '家賃']), JSON.stringify(await names()));
  await page.goto(BASE + 'fixed-costs.html?month=2026-11');
  check('前の月も前の内容で同じ順番', JSON.stringify(await names()) === JSON.stringify(['YouTube premium', '定期代', '家賃']), JSON.stringify(await names()));
  check('合計は変わらない（11月）', (await page.textContent('.line-row.is-total')).includes('¥88,844'));

  // 1つだけのときはボタンを出さない
  await page.evaluate(() => localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([{ id: 'a', name: '家賃', amount: 1, categoryId: 'rent', from: '2026-12', until: null, payment: 'bank' }])));
  await page.goto(BASE + 'fixed-costs.html?month=2026-12');
  check('1つだけならボタンなし', (await page.$$('.order-button')).length === 0);

  await page.evaluate(() => localStorage.setItem('kakeibo.fixedCosts', JSON.stringify(['家賃', '定期代', 'YouTube premium', '水道代'].map((name, i) => ({ id: 'z' + i, name, amount: 1000 * (i + 1), categoryId: 'rent', from: '2026-12', until: null, payment: 'bank' })))));
  for (const w of [390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(BASE + 'fixed-costs.html?month=2026-12'); await page.waitForTimeout(200);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) check(`はみ出し ${w}`, false, over);
    if (w === 390) await page.screenshot({ path: SHOTS + '/fixed-order.png', clip: { x: 0, y: 0, width: 390, height: 700 } });
  }
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
