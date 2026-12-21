// テスト：固定費のカテゴリ「税金」（tests/run.sh から動かす。架空のデータだけを使う）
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
  await page.goto(BASE + 'fixed-costs.html?month=2026-12');
  const options = await page.$$eval('#fixed-category option', els => els.map(e => e.textContent));
  check('固定費で税金を選べる（水道代のあと）', options.indexOf('税金') === options.indexOf('水道代') + 1, JSON.stringify(options));
  await page.selectOption('#fixed-category', 'tax');
  check('税金は最初から毎月金額が変わる', await page.isChecked('#fixed-monthly'));
  // 国保を、12月だけ金額を入れて追加
  await page.fill('#fixed-name', '国保');
  await page.fill('#fixed-amount', '15300');
  await page.click('button:has-text("追加する")');
  await page.waitForTimeout(100);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.fixedCosts'))[0]);
  check('毎月入力で、12月の金額だけ入る', saved.categoryId === 'tax' && saved.monthly === true && saved.amounts['2026-12'] === 15300, JSON.stringify(saved));
  const inputOptions = await (async () => { await page.goto(BASE + 'input.html'); return page.textContent('#categories'); })();
  check('入力画面（変動費）には出ない', !inputOptions.includes('税金'));
  check('色がある', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cat-tax').trim() !== ''));
  await page.goto(BASE + 'breakdown.html?month=2026-12');
  check('内訳に税金', (await page.textContent('.legend-list')).includes('税金'));
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
