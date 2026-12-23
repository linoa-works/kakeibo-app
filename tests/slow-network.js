// テスト：電波が弱いとき（字体と Chart.js がなかなか届かない）でも、すぐ画面が出て押せる（tests/run.sh から動かす。架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CHART_PATH = __dirname + '/.cache/chart.umd.js';
const CHART = fs.existsSync(CHART_PATH) ? fs.readFileSync(CHART_PATH) : null;
const DELAY = 3000;
(async () => {
  const browser = await chromium.launch();
  const errors = [], results = [];
  const check = (name, ok, detail = '') => results.push(`${ok ? 'OK ' : 'NG '} ${name} ${detail}`);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let release;
  const chartGate = new Promise((r) => (release = r));
  await ctx.route('https://fonts.googleapis.com/**', async (r) => { await wait(DELAY); r.fulfill({ body: '/* 字体 */', contentType: 'text/css' }); });
  await ctx.route('https://cdnjs.cloudflare.com/**', async (r) => { await chartGate; CHART ? r.fulfill({ body: CHART, contentType: 'application/javascript' }) : r.abort(); });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/font|ERR_FAILED/i.test(m.text())) errors.push('console ' + m.text()); });

  await page.goto(BASE + 'index.html', { waitUntil: 'commit' });
  await page.waitForFunction(() => typeof Records !== 'undefined');
  await page.evaluate(() => {
    localStorage.clear();
    const r = (id, date, amount, categoryId, type = 'expense') => ({ id, type, amount, date, categoryId, payment: type === 'income' ? null : 'cash', memo: '', createdAt: date + 'T00:00:00.000Z' });
    localStorage.setItem('kakeibo.records', JSON.stringify([r('a', '2026-12-02', 1200, 'food'), r('b', '2026-12-03', 800, 'daily'), r('c', '2026-12-01', 200000, 'salary', 'income')]));
  });

  // 字体が届かなくても、すぐ画面が出る
  for (const url of ['index.html', 'calendar.html', 'breakdown.html']) {
    const t = Date.now();
    await page.goto(BASE + url + '?month=2026-12', { waitUntil: 'commit' });
    await page.waitForFunction(() => { const c = document.querySelector('main .card'); return c && c.getBoundingClientRect().height > 0; }, null, { polling: 20 });
    const ms = Date.now() - t;
    check(`${url}：字体を待たずに画面が出る`, ms < DELAY / 2, `${ms}ms`);
  }

  // 内訳：Chart.js が届く前から、カテゴリを押せて、読み込み中の印が出る
  const before = await page.evaluate(() => ({ loading: !!document.querySelector('.chart-box.is-loading'), center: !!document.querySelector('.donut-center') }));
  check('グラフは読み込み中の印', before.loading);
  check('まん中の差額は先に出る', before.center);
  for (const w of [320, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) check(`読み込み中のはみ出し ${w}`, false, over);
  }
  await page.screenshot({ path: SHOTS + '/slow-breakdown-loading.png' });
  await page.click('.legend-button[data-category="food"]');
  check('届く前でも、カテゴリを押せばシートが出る', await page.$eval('.day-sheet', e => e.classList.contains('is-open')));
  await page.keyboard.press('Escape');

  // Chart.js が届いたら、グラフを描く
  release();
  if (CHART) {
    await page.waitForFunction(() => window.Chart && Chart.getChart(document.querySelector('.chart-box canvas')), null, { timeout: 5000 }).catch(() => {});
    const after = await page.evaluate(() => ({ drawn: !!(window.Chart && Chart.getChart(document.querySelector('.chart-box canvas'))), loading: !!document.querySelector('.chart-box.is-loading') }));
    check('届いたらグラフを描く', after.drawn && !after.loading);
    await page.screenshot({ path: SHOTS + '/slow-breakdown-done.png' });
  } else {
    await page.waitForTimeout(300);
    check('届かなかったらお知らせ', (await page.textContent('main')).includes('グラフを読み込めませんでした'));
  }

  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
