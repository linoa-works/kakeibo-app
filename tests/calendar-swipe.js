// テスト：カレンダーのシートを左右にスライドして、前の日・次の日へ（tests/run.sh から動かす。架空のデータだけを使う）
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
    const r = (id, date, amount, memo, type = 'expense') => ({ id, type, amount, date, categoryId: type === 'income' ? 'salary' : 'food', payment: type === 'income' ? null : 'cash', memo, createdAt: `${date}T00:00:00.000Z` });
    // 12/1 は記録がたくさん（シートの中を縦にスクロールできるように）
    const many = Array.from({ length: 10 }, (_, i) => r('a' + i, '2026-12-01', 100 + i, 'お昼' + i));
    localStorage.setItem('kakeibo.records', JSON.stringify([...many, r('b', '2026-12-02', 1200, 'スーパー'), r('c', '2026-12-31', 3000, 'おせち')]));
  });
  await page.goto(BASE + 'calendar.html?month=2026-12');
  await page.click('.cal-cell[data-date="2026-12-01"]');
  await page.waitForTimeout(100);
  const title = () => page.textContent('#day-sheet-title');
  check('12/1 を開く', (await title()).startsWith('12月1日'));

  // 指で横にスライドする
  const cdp = await ctx.newCDPSession(page);
  const drag = async (x0, y0, x1, y1) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 10, y: y0 + (y1 - y0) * i / 10 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(100);
  };
  // シートの高さは日によって変わるので、毎回シートの中のまん中あたりをなぞる
  const mid = async () => { const b = await page.locator('.day-sheet-body').boundingBox(); return b.y + Math.min(120, b.height / 2); };
  let cy = await mid();
  await drag(300, cy, 120, cy);
  check('左へスライド → 次の日', (await title()).startsWith('12月2日'), await title());
  check('中身も次の日', (await page.textContent('.day-sheet-body')).includes('スーパー'));
  check('カレンダーの選んだマスも動く', await page.evaluate(() => document.querySelector('.cal-cell.is-selected')?.dataset.date === '2026-12-02'));
  cy = await mid();
  await drag(100, cy, 300, cy);
  check('右へスライド → 前の日', (await title()).startsWith('12月1日'), await title());

  // 少しだけ動かしたときは、そのまま
  cy = await mid();
  await drag(200, cy, 170, cy);
  check('少しだけなら動かない', (await title()).startsWith('12月1日'));
  // 縦に動かしたときは、日にちは変わらない
  cy = await mid();
  await drag(200, cy + 100, 230, cy - 100);
  check('縦に動かしても日にちは変わらない', (await title()).startsWith('12月1日'));

  // スライドしたあとに、記録の修正画面へ行ってしまわない（記録の上からスライド）
  await page.evaluate(() => { document.querySelector('.day-sheet-body').scrollTop = 0; }); // 前の縦の動きでスクロールしているので、上に戻す
  const row = await page.locator('.day-sheet .record-row').first().boundingBox();
  await drag(row.x + row.width - 20, row.y + row.height / 2, row.x + 20, row.y + row.height / 2);
  check('記録の上からスライドしても、修正画面に行かない', page.url().includes('calendar.html'), page.url());
  check('記録の上からでも次の日へ', (await title()).startsWith('12月2日'), await title());

  // キーボード
  await page.keyboard.press('ArrowLeft');
  check('← キーで前の日', (await title()).startsWith('12月1日'));
  await page.keyboard.press('ArrowRight');
  check('→ キーで次の日', (await title()).startsWith('12月2日'));

  // 月をまたぐ（12/31 → 1/1）
  await page.keyboard.press('Escape');
  await page.click('.cal-cell[data-date="2026-12-31"]');
  await page.keyboard.press('ArrowRight');
  check('12/31 の次は 1/1', (await title()).startsWith('1月1日'), await title());
  check('カレンダーも1月になる', (await page.textContent('.month-label')) === '2027年1月' && page.url().includes('month=2027-01'), page.url());
  await page.keyboard.press('ArrowLeft');
  check('1/1 の前は 12/31、カレンダーも12月', (await title()).startsWith('12月31日') && (await page.textContent('.month-label')) === '2026年12月');
  check('12/31 の中身', (await page.textContent('.day-sheet-body')).includes('おせち'));

  // データなしの日へも動ける（12/1 の前は 11/30）
  await page.keyboard.press('Escape');
  await page.click('.cal-cell[data-date="2026-12-01"]');
  await page.keyboard.press('ArrowLeft');
  check('11/30 はデータなし', (await title()).startsWith('11月30日') && (await page.textContent('.day-sheet-body')).includes('データなし'));

  // 閉じたら、そのとき見ていた日のマスに戻る
  await page.keyboard.press('Escape');
  check('閉じたら見ていた日のマスへ', await page.evaluate(() => document.activeElement?.dataset?.date === '2026-11-30'));

  // シールを選ぶボタンはふつうに押せる（スライドのあとでなければ）
  await page.goto(BASE + 'calendar.html?month=2026-12');
  await page.click('.cal-cell[data-date="2026-12-03"]');
  await page.click('.sticker-choice:has-text("くま")');
  check('シールはふつうに選べる', await page.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.stickers') || '{}')['2026-12-03'] === 'bear'));

  for (const w of [390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(BASE + 'calendar.html?month=2026-12'); await page.waitForTimeout(150);
    await page.click('.cal-cell[data-date="2026-12-02"]');
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) check(`はみ出し ${w}`, false, over);
  }
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
