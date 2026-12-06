// テスト：固定費の順番を ≡ で変える（tests/run.sh から動かす。架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
(async () => {
  const browser = await chromium.launch();
  const errors = [], results = [];
  const check = (name, ok, detail = '') => results.push(`${ok ? 'OK ' : 'NG '} ${name} ${detail}`);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, hasTouch: true });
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

  // ≡ をつかんで、toName の行の場所まで動かす（マウス）
  const drag = async (name, toName) => {
    const hb = await page.locator(`.fixed-row:has-text("${name}") .drag-handle`).boundingBox();
    const tb = await page.locator(`.fixed-row:has-text("${toName}") .drag-handle`).boundingBox(); // 相手の≡の位置まで動かす
    const x = hb.x + hb.width / 2, y = hb.y + hb.height / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x, tb.y + tb.height / 2 + (tb.y > hb.y ? 10 : -10), { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(50);
  };
  const order = async (want, label) => check(label, JSON.stringify(await names()) === JSON.stringify(want), JSON.stringify(await names()));

  await page.goto(BASE + 'fixed-costs.html?month=2026-12');
  await order(['家賃', '定期代', 'YouTube premium'], '最初の順番');
  check('≡ が3つ', (await page.$$('.drag-handle')).length === 3);

  await drag('YouTube premium', '家賃');
  await order(['YouTube premium', '家賃', '定期代'], 'いちばん上へ動かす');
  check('ほかの月だけの固定費の位置はそのまま', (await stored())[1] === 'old', JSON.stringify(await stored()));
  await drag('家賃', '定期代');
  await order(['YouTube premium', '定期代', '家賃'], '1つ下へ動かす');

  // 少しだけ動かしたときは、順番はそのまま
  const hb = await page.locator('.fixed-row:has-text("定期代") .drag-handle').boundingBox();
  await page.mouse.move(hb.x + 10, hb.y + 10); await page.mouse.down(); await page.mouse.move(hb.x + 10, hb.y + 30, { steps: 3 }); await page.mouse.up();
  await order(['YouTube premium', '定期代', '家賃'], '少し動かしただけなら変わらない');
  check('はなしたら行が元の位置にもどる', await page.$$eval('.fixed-row', els => els.every(e => !e.style.transform && !e.classList.contains('is-dragging'))));

  // キーボード：≡ を選んで ↑ ↓
  await page.focus('.fixed-row:has-text("家賃") .drag-handle');
  await page.keyboard.press('ArrowUp');
  await order(['YouTube premium', '家賃', '定期代'], 'キーボードで上へ');
  check('キーボードで動かしたあとも≡を選んだまま', await page.evaluate(() => document.activeElement.closest('.fixed-row')?.innerText.includes('家賃')));
  await page.keyboard.press('ArrowDown');
  await order(['YouTube premium', '定期代', '家賃'], 'キーボードで下へ');

  // 指で動かす（スマホ）
  const cdp = await ctx.newCDPSession(page);
  const touchDrag = async (name, toName) => {
    const h1 = await page.locator(`.fixed-row:has-text("${name}") .drag-handle`).boundingBox();
    const t1 = await page.locator(`.fixed-row:has-text("${toName}") .drag-handle`).boundingBox();
    const x = h1.x + h1.width / 2, y0 = h1.y + h1.height / 2, y1 = t1.y + t1.height / 2 + (t1.y > h1.y ? 10 : -10);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * i / 12 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(50);
  };
  await touchDrag('家賃', 'YouTube premium');
  await order(['家賃', 'YouTube premium', '定期代'], '指で上へ');
  await touchDrag('家賃', '定期代');
  await order(['YouTube premium', '定期代', '家賃'], '指で下へ');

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
  check('1つだけなら≡なし', (await page.$$('.drag-handle')).length === 0);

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
