// テスト：シールの手描きの質感と、新しいお花のシール（tests/run.sh から動かす。架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
(async () => {
  const browser = await chromium.launch();
  const errors = [], results = [];
  const check = (name, ok, detail = '') => results.push(`${ok ? 'OK ' : 'NG '} ${name} ${detail}`);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  // このテストは11月の日も使うので、つけはじめた日（startDate）を昔にしておく（データなしは tests/calendar-nodata.js で確かめる）
  await ctx.route('**/js/config.js*', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace(/startDate: "[^"]*"/, 'startDate: "2000-01-01"') }); });
  await ctx.route('https://cdnjs.cloudflare.com/**', r => r.abort());
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/font|ERR_FAILED/i.test(m.text())) errors.push('console ' + m.text()); });
  await page.goto(BASE + 'index.html');
  await page.evaluate(() => localStorage.clear());
  await page.goto(BASE + 'calendar.html?month=2026-12');
  await page.waitForTimeout(200);

  const info = await page.evaluate(() => {
    const OLD = ['nmd', 'tulip', 'littleFlower', 'daisy', 'flowerPot', 'bunny', 'chick', 'bear', 'cat', 'shortcake', 'donut', 'muffin', 'pudding', 'latte', 'creamSoda', 'tea'];
    // 前のしくみ（16種類から選ぶ）で決まっていたおまかせのシールと同じか
    const days = [];
    for (let d = new Date('2025-01-01'); d <= new Date('2026-12-08'); d.setDate(d.getDate() + 1)) days.push(d.toISOString().slice(0, 10));
    const changed = days.filter((date) => StickerArt.auto(date) !== OLD[StickerArt.seed(date) % OLD.length]);
    // 12/9 からは、新しいお花も候補に入る
    const later = [];
    for (let d = new Date('2026-12-09'); d <= new Date('2027-12-31'); d.setDate(d.getDate() + 1)) later.push(StickerArt.auto(d.toISOString().slice(0, 10)));
    const all = StickerArt.ids();
    return {
      changed: changed.length,
      newUsed: ['twinTulip', 'sprig', 'starFlower', 'bellFlower', 'berryBranch'].filter((id) => later.includes(id)),
      count: all.length,
      missingArt: APP_CONFIG.stickers.filter((s) => !STICKER_ART[s.id]).map((s) => s.id),
      blush: Object.values(STICKER_ART).some((art) => art.includes('f-blush')),
      filters: document.querySelectorAll('#st-crayon').length,
      artGroups: document.querySelectorAll('.sticker g.st-art').length,
      filtered: [...document.querySelectorAll('.sticker g.st-art')].every((g) => getComputedStyle(g).filter.includes('st-crayon')),
      edgeNotFiltered: [...document.querySelectorAll('.sticker g.st-edge')].every((g) => getComputedStyle(g).filter === 'none'),
    };
  });
  check('12/8までのおまかせのシールは前と同じ', info.changed === 0, info.changed);
  check('12/9からは新しいお花も出る', info.newUsed.length === 5, JSON.stringify(info.newUsed));
  check('シールは21種類', info.count === 21, info.count);
  check('絵のないシールはない', info.missingArt.length === 0, JSON.stringify(info.missingArt));
  check('ほっぺは描かない', !info.blush);
  check('フィルターはページに1つ', info.filters === 1, info.filters);
  check('本体に質感がかかる', info.artGroups > 0 && info.filtered, info.artGroups);
  check('白いふちには質感をかけない', info.edgeNotFiltered);

  // シールを選ぶところに、新しいお花も出る（今日までのNMDの日を開く）
  await page.evaluate(() => localStorage.setItem('kakeibo.records', '[]'));
  await page.goto(BASE + 'calendar.html?month=2026-11');
  await page.click('.cal-cell[data-date="2026-11-03"]');
  await page.waitForTimeout(200);
  const choices = await page.$$eval('.sticker-choice', els => els.map(e => e.innerText.trim()));
  check('選ぶところに21種類', choices.length === 21, choices.length);
  check('新しいお花の名前', ['チューリップ2', '青い小花', '星の花', 'すずらん', '木の実'].every(n => choices.includes(n)), JSON.stringify(choices.slice(-5)));
  await page.click('.sticker-choice:has-text("すずらん")');
  await page.waitForTimeout(100);
  check('新しいお花を貼れる', await page.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.stickers'))['2026-11-03'] === 'bellFlower'));
  await page.screenshot({ path: SHOTS + '/stickers-sheet.png' });

  for (const w of [390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(BASE + 'calendar.html?month=2026-11'); await page.waitForTimeout(200);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) check(`はみ出し ${w}`, false, over);
    if (w === 390) await page.screenshot({ path: SHOTS + '/stickers-calendar.png' });
  }
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
