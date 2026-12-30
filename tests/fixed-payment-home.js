// テスト：ホームに「支払い方法別の固定費」、内訳の支払い方法別は「（変動費）」（tests/run.sh から動かす。架空のデータだけを使う）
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

  // 元データ
  const records = [
    { amount: 17107, payment: 'cash' }, { amount: 79199, payment: 'credit' }, { amount: 39176, payment: 'emoney' },
  ];
  const fixed = [
    { name: '家賃', amount: 70000, categoryId: 'rent', payment: 'bank' },
    { name: '水道代', amount: 3000, categoryId: 'water', payment: 'bank' },
    { name: '定期代', amount: 10000, categoryId: 'commute', payment: 'credit' },
    { name: '動画サブスク', amount: 1280, categoryId: 'subscription', payment: 'credit' },
    { name: '音楽サブスク', amount: 980, categoryId: 'subscription', payment: 'emoney' },
    { name: '昔の固定費', amount: 500, categoryId: 'rent' }, // 支払い方法のない古いデータ
    { name: '光熱費', amount: 0, categoryId: 'utility', payment: 'bank', monthly: true }, // まだ金額が入っていない
  ];
  // ここで別に計算しておく
  const expectFixed = {};
  fixed.forEach((f) => { const k = f.payment || ''; expectFixed[k] = (expectFixed[k] || 0) + (f.monthly ? 0 : f.amount); });
  const variable = records.reduce((s, r) => s + r.amount, 0);
  const fixedTotal = Object.values(expectFixed).reduce((s, v) => s + v, 0);
  const expense = variable + fixedTotal;
  const yen = (n) => '¥' + n.toLocaleString('en-US');

  await page.goto(BASE + 'index.html');
  await page.evaluate(({ records, fixed }) => {
    localStorage.clear();
    localStorage.setItem('kakeibo.records', JSON.stringify(records.map((r, i) => ({ id: 'r' + i, type: 'expense', amount: r.amount, date: '2026-12-10', categoryId: 'food', payment: r.payment, memo: '', createdAt: '2026-12-10T00:00:00.000Z' }))));
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify(fixed.map((f, i) => ({ id: 'f' + i, name: f.name, amount: f.amount, categoryId: f.categoryId, ...(f.payment ? { payment: f.payment } : {}), monthly: !!f.monthly, amounts: {}, from: '2026-12', until: null }))));
  }, { records, fixed });

  // ホーム
  await page.goto(BASE + 'index.html?month=2026-12');
  const card = 'section.card:has(h2:text-is("支払い方法別の固定費"))';
  check('ホームに支払い方法別の固定費', await page.isVisible(card));
  check('ホームに変動費の支払い方法別はない', !(await page.isVisible('section.card:has(h2:text("支払い方法別の支出"))')));
  const rows = await page.$$eval(card + ' .line-row', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ')));
  const want = [['口座引き落とし', expectFixed.bank], ['クレカ', expectFixed.credit], ['電子マネー', expectFixed.emoney], ['支払い方法なし', expectFixed['']]];
  check('並びと金額', rows.join('|') === want.map(([n, v]) => `${n} ${yen(v)}`).join('|'), rows.join('|'));
  check('現金（0円）の行は出ない', !rows.some((t) => t.startsWith('現金')));
  const meters = await page.$$eval(card + ' .meter', (els) => els.map((e) => e.getAttribute('aria-label')));
  check('棒は支出全体に対する割合', meters[0] === `支出全体の${Math.round((expectFixed.bank / expense) * 100)}%`, meters.join(','));
  check('合計は固定費の合計と一致', Object.values(expectFixed).reduce((s, v) => s + v, 0) === fixedTotal);
  await page.locator(card).screenshot({ path: SHOTS + '/fixed-payment-home.png' });

  // 内訳
  await page.goto(BASE + 'breakdown.html?month=2026-12');
  const bcard = 'section.card:has(h2:text-is("支払い方法別の支出（変動費）"))';
  check('内訳の見出しに（変動費）', await page.isVisible(bcard));
  const brows = await page.$$eval(bcard + ' .line-row', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ')));
  check('内訳は記録だけ', brows.join('|') === records.map((r, i) => `${['現金', 'クレカ', '電子マネー'][i]} ${yen(r.amount)}`).join('|'), brows.join('|'));

  // 固定費がない月
  await page.evaluate(() => localStorage.setItem('kakeibo.fixedCosts', '[]'));
  await page.goto(BASE + 'index.html?month=2026-12');
  check('固定費がない月のお知らせ', (await page.textContent(card)).includes('この月の固定費はありません'));

  for (const w of [390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(BASE + 'index.html?month=2026-12'); await page.waitForTimeout(100);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) check(`はみ出し ${w}`, false, over);
  }
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
