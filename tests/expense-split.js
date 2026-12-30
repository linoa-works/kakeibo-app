// テスト：ホームと内訳の支出を固定・変動に分ける／最近の記録をなくす／カレンダーのシートに収入も出す
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const res = []; const errors = [];
  const check = (n, ok, d = '') => res.push(`${ok ? 'OK ' : 'NG '} ${n} ${d}`);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', deviceScaleFactor: 2 });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://cdnjs.cloudflare.com/**', r => r.abort());
  const p = await ctx.newPage();
  // 12月25日を「まだ先の日」として確かめるので、今日を 2026年12月10日に固定する
  await p.clock.setFixedTime(new Date('2026-12-10T12:00:00'));
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(BASE + 'index.html');
  await p.evaluate(() => {
    localStorage.clear();
    const r = (id, type, amount, date, categoryId) => ({ id, type, amount, date, categoryId, payment: type === 'expense' ? 'cash' : null, memo: '', createdAt: '2026-12-01T00:00:0' + id.length + '.000Z' });
    localStorage.setItem('kakeibo.records', JSON.stringify([
      r('e1', 'expense', 1200, '2026-12-01', 'food'), r('e2', 'expense', 800, '2026-12-03', 'eatout'),
      r('i1', 'income', 200000, '2026-12-01', 'salary'), r('i2', 'income', 30000, '2026-12-25', 'dosa')]));
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([{ id: 'f1', name: '家賃', amount: 69344, categoryId: 'rent', payment: 'bank', monthly: false, amounts: {}, from: '2026-12', until: null }]));
  });
  // ホーム：支出 = 固定 69,344 + 変動 2,000
  await p.goto(BASE + 'index.html?month=2026-12');
  const box = (await p.textContent('.summary-boxes')).replace(/\s+/g, '');
  check('ホームの支出に固定・変動', box.includes('¥71,344') && box.includes('固定¥69,344') && box.includes('変動¥2,000'), box);
  check('収入の内わけ（多い順）', box.includes('給料¥200,000') && box.includes('DOSA¥30,000') && box.indexOf('給料') < box.indexOf('DOSA'), box);
  check('最近の記録がない', !(await p.textContent('main')).includes('最近の記録'));
  await p.locator('.summary-card').screenshot({ path: SHOTS + '/split-home.png' });
  // 内訳
  await p.goto(BASE + 'breakdown.html?month=2026-12');
  const bal = (await p.textContent('.balance-row')).replace(/\s+/g, '');
  check('内訳の収入の内わけ', bal.includes('給料¥200,000') && bal.includes('DOSA¥30,000'), bal);
  check('内訳の支出に固定・変動', bal.includes('固定¥69,344') && bal.includes('変動¥2,000'), bal);
  await p.locator('.balance-row').screenshot({ path: SHOTS + '/split-breakdown.png' });
  // カレンダーのシート：支出と収入
  await p.goto(BASE + 'calendar.html?month=2026-12');
  await p.click('.cal-cell[data-date="2026-12-01"]');
  const sheet = await p.textContent('.day-sheet-body');
  check('支出の日に収入も出る', sheet.includes('この日の支出') && sheet.includes('この日の収入') && sheet.includes('給料'));
  await p.keyboard.press('Escape');
  // 先の日（25日）の収入も直せる
  await p.click('.cal-cell[data-date="2026-12-25"]');
  const future = await p.textContent('.day-sheet-body');
  check('先の日の収入も出る', future.includes('まだ先の日') && future.includes('DOSA'));
  await p.click('.day-sheet .record-row');
  await p.waitForURL(/input\.html\?id=i2/);
  check('収入の記録を修正画面で開ける', (await p.textContent('#edit-banner')).includes('DOSA'));
  for (const w of [320, 1280]) {
    await p.setViewportSize({ width: w, height: 800 });
    for (const u of ['index.html?month=2026-12', 'breakdown.html?month=2026-12']) {
      await p.goto(BASE + u);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) check(`はみ出し ${w} ${u}`, false, over);
    }
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
