// テスト：内訳でカテゴリを押すと、そのカテゴリだけのシートが出る（tests/run.sh から動かす。架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CHART = CHART_PATH ? fs.readFileSync(CHART_PATH) : null;
(async () => {
  const browser = await chromium.launch();
  const errors = [], results = [];
  const check = (name, ok, detail = '') => results.push(`${ok ? 'OK ' : 'NG '} ${name} ${detail}`);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  await ctx.route('https://cdnjs.cloudflare.com/**', r => (CHART ? r.fulfill({ body: CHART, contentType: 'application/javascript' }) : r.abort()));
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/font|ERR_FAILED/i.test(m.text())) errors.push('console ' + m.text()); });
  await page.goto(BASE + 'index.html');
  await page.evaluate(() => {
    localStorage.clear();
    const f = (id, name, amount, categoryId, extra = {}) => ({ id, name, amount, categoryId, from: '2026-01', until: null, payment: 'credit', monthly: false, amounts: {}, ...extra });
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([
      f('f1', '家賃', 69344, 'rent'),
      f('f2', 'YouTube premium', 1280, 'subscription'),
      f('f3', 'Claude', 3000, 'subscription', { from: '2026-12' }), // 12月から
      f('f4', '電気・ガス', 0, 'utility', { monthly: true, amounts: { '2026-11': 6000, '2026-12': 5000 } })]));
    let n = 0;
    const r = (date, amount, categoryId, memo = '', type = 'expense') => ({ id: 'r' + ++n, type, amount, date, categoryId, payment: type === 'income' ? null : 'credit', memo, createdAt: `${date}T09:00:${String(n).padStart(2, '0')}.000Z` });
    localStorage.setItem('kakeibo.records', JSON.stringify([
      r('2026-12-01', 282390, 'salary', '', 'income'),
      r('2026-12-02', 4200, 'advanceTransport', 'タクシー'),
      r('2026-12-05', 6100, 'advanceTransport', 'とても長いメモとても長いメモとても長いメモとても長いメモ'),
      r('2026-12-08', 8800, 'advanceTransport', ''),
      r('2026-11-10', 12400, 'advanceTransport'),
      r('2026-07-10', 11000, 'advanceTransport'), // 6か月前（12月から数えて7月が1番目）
      r('2026-06-10', 99999, 'advanceTransport'), // 7か月前：推移に入らない
      r('2026-12-03', 1580, 'food', 'スーパー'),
      r('2026-12-09', 800, 'utility', 'ガスの点検')]));
  });
  await page.goto(BASE + 'breakdown.html?month=2026-12');
  await page.waitForTimeout(300);
  const main = await page.textContent('main');
  check('固定費の注意書きはない', !main.includes('毎月自動で含まれています'));
  check('光熱費の推移のカードはない', !main.includes('光熱費の推移'));
  check('シートは閉じている', !(await page.isVisible('.day-sheet-panel')) || !(await page.$eval('.day-sheet', e => e.classList.contains('is-open'))));

  // 変動費のカテゴリ
  await page.click('.legend-button[data-category="advanceTransport"]');
  await page.waitForTimeout(100);
  const body = () => page.textContent('.day-sheet-body');
  let t = await body();
  check('シートが開く', await page.$eval('.day-sheet', e => e.classList.contains('is-open')));
  check('タイトル', (await page.textContent('.day-sheet-title')).trim() === '立替交通費');
  // 別計算：12月 4200+6100+8800 = 19100、11月 12400 → 差 +6700
  check('この月の合計', t.includes('¥19,100'), t.slice(0, 80));
  check('件数', t.includes('3件'));
  const expense = 69344 + 1280 + 3000 + 5000 + 4200 + 6100 + 8800 + 1580 + 800;
  check('支出の割合', t.includes(`支出の${Math.round(19100 / expense * 100)}%`), expense);
  check('前の月との差', t.includes('前の月より +¥6,700'));
  await page.click('.day-sheet .chart-table summary');
  const rows = await page.$$eval('.day-sheet .chart-table tbody tr', els => els.map(e => e.innerText.replace(/\s+/g, ' ')));
  check('推移は6か月', rows.length === 6 && rows[0].includes('7月') && rows[5].includes('12月'), JSON.stringify(rows));
  check('推移の金額', rows[0].includes('¥11,000') && rows[4].includes('¥12,400') && rows[5].includes('¥19,100') && rows[1].includes('¥0'));
  check('推移のグラフが描かれた', !CHART || await page.evaluate(() => !!Chart.getChart(document.querySelector('.day-sheet canvas'))));
  const recs = await page.$$eval('.day-sheet .record-row', els => els.map(e => e.innerText.replace(/\s+/g, ' ')));
  check('記録は新しい順で3件', recs.length === 3 && recs[0].includes('12/8') && recs[2].includes('12/2'), JSON.stringify(recs));
  check('メモなしの表示', (recs[0] || '').includes('メモなし'));
  check('カテゴリ名をくり返さない', !recs.some(x => x.includes('立替交通費')));
  check('固定費の見出しはない', !t.includes('固定費'));
  await page.screenshot({ path: SHOTS + '/category-sheet-variable.png' });

  // Esc で閉じて、押した行に戻る
  await page.keyboard.press('Escape');
  check('Escで閉じる', !(await page.$eval('.day-sheet', e => e.classList.contains('is-open'))));
  check('閉じたら押した行に戻る', await page.evaluate(() => document.activeElement?.dataset.category === 'advanceTransport'));

  // 固定費のカテゴリ
  await page.click('.legend-button[data-category="subscription"]');
  t = await body();
  check('サブスクの合計 4,280', t.includes('¥4,280') && t.includes('2件'));
  check('前の月より +3,000（Claudeは12月から）', t.includes('前の月より +¥3,000'));
  check('固定費が出る', t.includes('固定費') && t.includes('YouTube premium') && t.includes('Claude'));
  check('記録の見出しはない', !t.includes('記録（'));
  await page.screenshot({ path: SHOTS + '/category-sheet-fixed.png' });
  await page.click('.day-sheet-backdrop', { position: { x: 20, y: 20 } });
  check('外側を押すと閉じる', !(await page.$eval('.day-sheet', e => e.classList.contains('is-open'))));

  // 固定費と記録の両方があるカテゴリ（光熱費：5000+800、前の月 6000）
  await page.click('.legend-button[data-category="utility"]');
  t = await body();
  check('光熱費は固定費と記録の両方', t.includes('¥5,800') && t.includes('電気・ガス') && t.includes('ガスの点検') && t.includes('2件'));
  check('減ったとき', t.includes('前の月より −¥200'));
  await page.click('.day-sheet-close');

  // 円グラフの輪を押しても開く（いちばん大きい家賃）
  if (CHART) {
    const box = await page.locator('.is-donut canvas').boundingBox();
    await page.mouse.click(box.x + box.width / 2 + box.width * 0.36, box.y + box.height / 2);
    await page.waitForTimeout(100);
    check('輪を押すと開く', (await page.textContent('.day-sheet-title')).includes('家賃'));
    await page.keyboard.press('Escape');
  }

  // 記録を押すと修正画面へ
  await page.click('.legend-button[data-category="food"]');
  await page.click('.day-sheet .record-row');
  await page.waitForURL(/input\.html\?id=/);
  check('記録を押すと修正画面', page.url().includes('input.html?id='));

  for (const w of [390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(BASE + 'breakdown.html?month=2026-12'); await page.waitForTimeout(200);
    await page.click('.legend-button[data-category="advanceTransport"]');
    const over = await page.evaluate(() => Math.max(document.documentElement.scrollWidth - window.innerWidth, ...[...document.querySelectorAll('.day-sheet-body *')].map(e => e.getBoundingClientRect().right - window.innerWidth)));
    if (over > 0) check(`はみ出し ${w}`, false, over);
  }
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
