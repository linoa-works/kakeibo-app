// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
const { chromium } = require('playwright');
const fs = require('fs');
const SP = SHOTS;
const BASE = 'http://localhost:8765/';
const CHART = CHART_PATH ? fs.readFileSync(CHART_PATH) : null;
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const results = [];
  const check = (name, ok, detail = '') => results.push(`${ok ? 'OK ' : 'NG '} ${name} ${detail}`);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  await ctx.route('https://cdnjs.cloudflare.com/**', r => (CHART ? r.fulfill({ body: CHART, contentType: 'application/javascript' }) : r.abort()));
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/font|ERR_FAILED/i.test(m.text())) errors.push('console ' + m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto(BASE + 'index.html');

  // 架空のデータ（11月・12月）
  await page.evaluate(() => {
    localStorage.clear();
    const r = (type, amount, date, categoryId, payment, memo, n) => ({ id: 'r' + n, type, amount, date, categoryId, payment, memo, createdAt: `2026-12-01T00:00:0${n % 10}.000Z` });
    const records = [
      r('expense', 8900, '2026-12-01', 'advanceTransport', 'credit', '浜松測定会の往復', 1),
      r('expense', 12520, '2026-12-01', 'daily', 'credit', 'コンタクト', 2),
      r('income', 34890, '2026-12-01', 'salary', null, 'DOSA', 3),
      r('income', 67695, '2026-12-01', 'salary', null, '', 4),
      r('income', 179805, '2026-12-01', 'salary', null, '', 5),
      r('expense', 2034, '2026-12-01', 'advanceFood', 'emoney', 'セブン', 6),
      r('expense', 9800, '2026-10-20', 'utility', 'credit', '電気', 7),
      r('expense', 4300, '2026-11-20', 'utility', 'cash', 'ガス', 8),
      r('expense', 3000, '2026-12-05', 'utility', 'credit', '水道', 9),
    ];
    const fixedCosts = [
      { id: 'f1', name: '家賃', amount: 69344, categoryId: 'rent', from: '2026-12', until: null },
      { id: 'f2', name: '定期代', amount: 18800, categoryId: 'commute', from: '2026-12', until: null },
      { id: 'f3', name: 'YouTube premium', amount: 700, categoryId: 'otherExpense', from: '2026-12', until: null },
      { id: 'f4', name: '電気（定額）', amount: 1000, categoryId: 'utility', from: '2026-11', until: null },
    ];
    localStorage.setItem('kakeibo.records', JSON.stringify(records));
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify(fixedCosts));
  });

  // 内訳
  await page.goto(BASE + 'breakdown.html?month=2026-12');
  await page.waitForTimeout(600);
  const legend = await page.$$eval('.legend-list .line-row', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  console.log(legend.join('\n'));
  // 別計算：12月の支出 = 8900+12520+2034+3000 + 69344+18800+700+1000
  const exp = 8900 + 12520 + 2034 + 3000 + 69344 + 18800 + 700 + 1000;
  check('支出合計(タイトル)', (await page.textContent('main')).includes(`支出 ¥${exp.toLocaleString()}`), exp);
  const sumLegend = legend.reduce((a, t) => a + Number(t.match(/¥([\d,]+)$/)[1].replace(/,/g, '')), 0);
  check('凡例の合計=支出', sumLegend === exp, sumLegend);
  check('光熱費 = 3000+1000', legend.some(t => t.startsWith('光熱費') && t.endsWith('¥4,000')));
  check('一番上は家賃', legend[0].startsWith('家賃'));
  check('ドーナツが描かれた', await page.evaluate(() => !!Chart.getChart(document.querySelector('.is-donut canvas'))));
  // 光熱費の推移は、光熱費を押したときのシートで見る
  await page.click('.legend-button[data-category="utility"]');
  await page.click('.day-sheet .chart-table summary');
  const trendRows = await page.$$eval('.day-sheet .chart-table tbody tr', els => els.map(e => e.innerText.replace(/\s+/g, ' ')));
  await page.keyboard.press('Escape');
  console.log(trendRows.join(' | '));
  check('光熱費推移 10月9800/11月5300/12月4000', trendRows.some(t => t.includes('10月') && t.includes('¥9,800')) && trendRows.some(t => t.includes('11月') && t.includes('¥5,300')) && trendRows.some(t => t.includes('12月') && t.includes('¥4,000')));
  check('変動費の件数', (await page.$$('main .record-row')).length === 4);
  await page.click('#variable-sort'); await page.click('#variable-sort');
  const firstByAmount = await page.textContent('main .record-row .record-amount');
  check('金額順で一番上は12,520', firstByAmount.includes('12,520'), firstByAmount);
  await page.screenshot({ path: SHOTS + '/390-breakdown.png', fullPage: true });

  // 前の月（10月）：固定費なし、光熱費だけ
  await page.click('[aria-label="前の月"]'); await page.click('[aria-label="前の月"]');
  await page.waitForTimeout(300);
  check('10月に切替', (await page.textContent('.month-label')) === '2026年10月');
  check('10月は支出9,800', (await page.textContent('main')).includes('支出 ¥9,800'));

  // 貯金
  await page.goto(BASE + 'savings.html?month=2026-12');
  check('空のとき0円', (await page.textContent('.summary-value')) === '¥0');
  await page.click('form.card button[type=submit] >> nth=0');
  check('金額なしエラー', await page.isVisible('#savings-amount-error'));
  const addSaving = async (amount, date, memo, withdraw) => {
    if (withdraw) await page.click('#savings-mode-withdraw'); else await page.click('#savings-mode-add');
    await page.fill('#savings-amount', String(amount));
    await page.fill('#savings-date', date);
    await page.fill('#savings-memo', memo);
    await page.click('form.card:has(#savings-amount) button[type=submit]');
    await page.waitForTimeout(150);
  };
  await addSaving(30000, '2026-10-25', '給料から積立');
  await addSaving(30000, '2026-11-25', '給料から積立');
  await addSaving(5000, '2026-11-30', '旅行', true);
  await addSaving(30000, '2026-12-25', '給料から積立');
  check('12月末 85,000', (await page.textContent('.summary-value')) === '¥85,000', await page.textContent('.summary-value'));
  await page.fill('#goal-amount', '300000');
  await page.click('form.card:has(#goal-amount) button[type=submit]');
  await page.waitForTimeout(150);
  const goalText = await page.textContent('.savings-goal-text');
  check('目標の残り', goalText.includes('¥215,000') && goalText.includes('28%'), goalText);
  check('履歴4件', (await page.$$('.history-row')).length === 4);
  await page.click('.chart-table summary');
  const sRows = await page.$$eval('.chart-table tbody tr', els => els.map(e => e.innerText.replace(/\s+/g, ' ')));
  check('11月末 55,000（+25,000）', sRows.some(t => t.includes('11月') && t.includes('+¥25,000') && t.includes('¥55,000')), sRows.slice(-3).join(' | '));
  check('折れ線が描かれた', await page.evaluate(() => !!Chart.getChart(document.querySelector('.chart-box canvas'))));
  await page.screenshot({ path: SHOTS + '/390-savings.png', fullPage: true });
  await page.goto(BASE + 'savings.html?month=2026-11');
  check('11月末 55,000', (await page.textContent('.summary-value')) === '¥55,000');
  await page.click('.history-row:has-text("旅行") button');
  await page.click('.dialog-button.is-danger');
  await page.waitForTimeout(150);
  check('削除で60,000', (await page.textContent('.summary-value')) === '¥60,000');
  await page.goto(BASE + 'index.html?month=2026-12');
  check('ホームの貯金', (await page.textContent('.savings-text')).includes('¥90,000'), await page.textContent('.savings-text'));

  // バックアップに貯金が入って戻る
  const backupCounts = await page.evaluate(() => { const b = Backup.create(); return [b.data.savings.length, b.data.savingsGoal]; });
  check('バックアップに貯金', backupCounts[0] === 3 && backupCounts[1] === 300000, backupCounts);

  // はみ出し
  for (const w of [390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    for (const p of ['index.html?month=2026-12', 'input.html', 'breakdown.html?month=2026-12', 'savings.html?month=2026-12', 'fixed-costs.html', 'backup.html']) {
      await page.goto(BASE + p);
      await page.waitForTimeout(250);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) check(`はみ出し ${w} ${p}`, false, over);
    }
  }
  check('3つの幅のはみ出しチェック終了', true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(BASE + 'breakdown.html?month=2026-12');
  await page.waitForTimeout(500);
  await page.screenshot({ path: SHOTS + '/1280-breakdown.png' });

  // Chart.js が読めないとき
  const ctx2 = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  await ctx2.route('https://cdnjs.cloudflare.com/**', r => r.abort());
  const p2 = await ctx2.newPage();
  p2.on('pageerror', e => errors.push('pageerror(no chart) ' + e.message));
  await p2.goto(BASE + 'index.html');
  await p2.evaluate(() => localStorage.setItem('kakeibo.records', JSON.stringify([{ id: 'a', type: 'expense', amount: 500, date: '2026-12-01', categoryId: 'utility', payment: 'cash', memo: '', createdAt: '2026-12-01T00:00:00Z' }])));
  await p2.goto(BASE + 'breakdown.html?month=2026-12');
  check('グラフなしでもお知らせ', (await p2.textContent('main')).includes('グラフを読み込めませんでした'));

  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
