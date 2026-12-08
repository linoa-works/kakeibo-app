// テスト：家計簿をつけはじめる前（config.js の startDate より前）の日は「データなし」（tests/run.sh から動かす。架空のデータだけを使う）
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
  const start = await page.evaluate(() => APP_CONFIG.startDate);
  check('つけはじめた日は 2026-12-01', start === '2026-12-01', start);
  await page.evaluate(() => {
    localStorage.clear();
    const r = (id, date, amount) => ({ id, type: 'expense', amount, date, categoryId: 'food', payment: 'cash', memo: '', createdAt: `${date}T00:00:00.000Z` });
    // 11月にも1件だけある（あとから入れた記録）。12月は 2日・4日 だけ支出
    localStorage.setItem('kakeibo.records', JSON.stringify([r('a', '2026-11-20', 500), r('b', '2026-12-02', 1200), r('c', '2026-12-04', 800)]));
  });

  // 11月：まるごとデータなし
  await page.goto(BASE + 'calendar.html?month=2026-11');
  await page.waitForTimeout(200);
  const nov = await page.evaluate(() => ({
    nodata: document.querySelectorAll('.cal-cell.is-nodata').length,
    stickers: document.querySelectorAll('.cal-days .sticker').length,
    amount20: document.querySelector('.cal-cell[data-date="2026-11-20"]').innerText,
    stats: document.querySelectorAll('main .card')[1].innerText,
    label1: document.querySelector('.cal-cell[data-date="2026-11-01"]').getAttribute('aria-label'),
  }));
  check('11月の記録のない日はデータなし（29日）', nov.nodata === 29, nov.nodata);
  check('11月はシールなし', nov.stickers === 0, nov.stickers);
  check('記録のある日は金額を出す', nov.amount20.includes('¥500'));
  check('まとめはデータなし', nov.stats.includes('データなし') && nov.stats.includes('12月1日からつけています') && !nov.stats.includes('NMD'), nov.stats);
  check('読み上げもデータなし', nov.label1.includes('データなし'), nov.label1);
  await page.screenshot({ path: SHOTS + '/nodata-nov.png' });

  await page.click('.cal-cell[data-date="2026-11-03"]');
  const sheet = await page.textContent('.day-sheet-body');
  check('データなしの日のシート', sheet.includes('データなし') && sheet.includes('つけはじめる前') && !sheet.includes('シールを選ぶ'), sheet);
  await page.keyboard.press('Escape');

  // 10月も、データなし
  await page.goto(BASE + 'calendar.html?month=2026-10');
  check('10月もデータなし', (await page.$$('.cal-cell.is-nodata')).length === 31);

  // 12月：1日からNMDとして数える（1日は支出なしでもシール）
  await page.goto(BASE + 'calendar.html?month=2026-12');
  await page.waitForTimeout(200);
  const today = await page.evaluate(() => DateUtil.today());
  const dec = await page.evaluate(() => ({
    nodata: document.querySelectorAll('.cal-cell.is-nodata').length,
    sticker1: !!document.querySelector('.cal-cell[data-date="2026-12-01"] .sticker'),
    count: document.querySelector('.nmd-summary-count')?.firstChild.textContent,
  }));
  check('12月にデータなしはない', dec.nodata === 0, dec.nodata);
  check('12月1日はNMDのシール', dec.sticker1);
  // 別計算：12/1〜今日（12月なら）のうち、2日・4日以外の日数
  const last = today.slice(0, 7) === '2026-12' ? Number(today.slice(8)) : today > '2026-12' ? 31 : 0;
  const expected = last - [2, 4].filter((d) => d <= last).length;
  check('12月のNMDの日数', Number(dec.count) === expected, `${dec.count} / ${expected}`);

  for (const w of [390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(BASE + 'calendar.html?month=2026-11'); await page.waitForTimeout(200);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) check(`はみ出し ${w}`, false, over);
  }
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
