// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
const { chromium } = require('playwright');
const fs = require('fs');
const CHART = CHART_PATH ? fs.readFileSync(CHART_PATH) : null;
const BASE = 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const res = []; const errors = [];
  const check = (n, ok, d = '') => res.push(`${ok ? 'OK ' : 'NG '} ${n} ${d}`);
  const ctx = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await ctx.route('https://cdnjs.cloudflare.com/**', r => (CHART ? r.fulfill({ body: CHART, contentType: 'application/javascript' }) : r.abort()));
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('dialog', d => d.accept());
  await p.goto(BASE + 'index.html');
  await p.evaluate(() => {
    localStorage.clear();
    const r = (type, amount, date, categoryId, payment, n) => ({ id: 'r' + n, type, amount, date, categoryId, payment, memo: '', createdAt: `2026-12-01T00:00:0${n}.000Z` });
    localStorage.setItem('kakeibo.records', JSON.stringify([
      r('income', 282390, '2026-11-25', 'salary', null, 1), r('expense', 23454, '2026-11-10', 'food', 'cash', 2),
      r('income', 50000, '2026-12-01', 'salary', null, 3)]));
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([
      { id: 'f1', name: '家賃', amount: 69344, categoryId: 'rent', payment: 'bank', from: '2026-11', until: null }]));
  });
  // 11月：282,390 − 23,454 − 69,344 = 189,592（黒字）
  await p.goto(BASE + 'index.html?month=2026-11');
  check('黒字の月にボタン', await p.isVisible('.summary-action'));
  await p.screenshot({ path: SHOTS + '/s-home.png' });
  await p.click('.summary-action');
  await p.waitForURL(/savings/);
  check('アドレスから surplus を消す', !p.url().includes('surplus'), p.url());
  check('金額が入る', (await p.inputValue('#savings-amount')) === '189,592', await p.inputValue('#savings-amount'));
  check('日付は月末', (await p.inputValue('#savings-date')) === '2026-11-30', await p.inputValue('#savings-date'));
  check('メモ', (await p.inputValue('#savings-memo')) === '2026年11月の黒字から');
  check('お知らせ', (await p.textContent('.surplus-notice')).includes('¥189,592'));
  await p.screenshot({ path: SHOTS + '/s-form.png' });
  // 金額を直して記録
  await p.fill('#savings-amount', '150000');
  await p.click('#savings-form button[type=submit]');
  await p.waitForTimeout(200);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.savings')));
  check('直した金額で記録', saved.length === 1 && saved[0].amount === 150000 && saved[0].date === '2026-11-30', JSON.stringify(saved));
  check('記録後は空', (await p.inputValue('#savings-amount')) === '' && !(await p.$('.surplus-notice')));
  check('11月末の貯金', (await p.textContent('.summary-value')) === '¥150,000');
  // もう一度ボタンから来ると「すでに記録」が出る
  await p.goto(BASE + 'savings.html?month=2026-11&surplus=1');
  check('すでに記録の表示', (await p.textContent('.surplus-notice')).includes('すでに ¥150,000'));
  await p.click('.surplus-notice .inline-button');
  check('空にする', (await p.inputValue('#savings-amount')) === '' && !(await p.$('.surplus-notice')));
  // 月を変えると消える
  await p.goto(BASE + 'savings.html?month=2026-11&surplus=1');
  await p.click('[aria-label="次の月"]');
  check('月を変えると消える', !(await p.$('.surplus-notice')));
  // 12月：50,000 − 69,344 = 赤字 → ボタンなし。URLで来ても入らない
  await p.goto(BASE + 'index.html?month=2026-12');
  check('赤字の月はボタンなし', !(await p.$('.summary-action')));
  await p.goto(BASE + 'savings.html?month=2026-12&surplus=1');
  check('赤字なら入らない', (await p.inputValue('#savings-amount')) === '');
  for (const w of [360, 390, 768, 1280]) {
    await p.setViewportSize({ width: w, height: 900 });
    for (const u of ['index.html?month=2026-11', 'savings.html?month=2026-11&surplus=1']) {
      await p.goto(BASE + u); await p.waitForTimeout(250);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) check(`はみ出し ${w} ${u}`, false, over);
    }
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
