// テスト：ホームの「支払い方法別の支出」（固定費と変動費を色分け）、内訳には出さない（tests/run.sh から動かす。架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
(async () => {
  const browser = await chromium.launch();
  const errors = [], results = [];
  const check = (name, ok, detail = '') => results.push(`${ok ? 'OK ' : 'NG '} ${name} ${detail}`);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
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
  const fixedBy = {}, varBy = {};
  fixed.forEach((f) => { const k = f.payment || ''; fixedBy[k] = (fixedBy[k] || 0) + (f.monthly ? 0 : f.amount); });
  records.forEach((r) => (varBy[r.payment] = (varBy[r.payment] || 0) + r.amount));
  const fixedTotal = Object.values(fixedBy).reduce((s, v) => s + v, 0);
  const variable = Object.values(varBy).reduce((s, v) => s + v, 0);
  const expense = fixedTotal + variable;
  const yen = (n) => '¥' + n.toLocaleString('en-US');
  const want = [['cash', '現金'], ['credit', 'クレカ'], ['emoney', '電子マネー'], ['bank', '口座引き落とし'], ['', '支払い方法なし']]
    .map(([id, name]) => ({ name, f: fixedBy[id] || 0, v: varBy[id] || 0 }))
    .filter((r) => r.f + r.v > 0);

  await page.goto(BASE + 'index.html');
  await page.evaluate(({ records, fixed }) => {
    localStorage.clear();
    localStorage.setItem('kakeibo.records', JSON.stringify(records.map((r, i) => ({ id: 'r' + i, type: 'expense', amount: r.amount, date: '2026-12-10', categoryId: 'food', payment: r.payment, memo: '', createdAt: '2026-12-10T00:00:00.000Z' }))));
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify(fixed.map((f, i) => ({ id: 'f' + i, name: f.name, amount: f.amount, categoryId: f.categoryId, ...(f.payment ? { payment: f.payment } : {}), monthly: !!f.monthly, amounts: {}, from: '2026-12', until: null }))));
  }, { records, fixed });

  await page.goto(BASE + 'index.html?month=2026-12');
  const card = 'section.card:has(h2:text-is("支払い方法別の支出"))';
  check('ホームに支払い方法別の支出', await page.isVisible(card));
  const legend = (await page.textContent(card + ' .pay-split.is-legend')).replace(/\s+/g, ' ');
  check('見出しの下に固定費・変動費の合計', legend.includes(`固定費${yen(fixedTotal)}`) && legend.includes(`変動費${yen(variable)}`), legend);
  const got = await page.$$eval(card + ' .meter-row', (els) => els.map((e) => ({
    head: e.querySelector('.line-row').innerText.replace(/\s+/g, ' '),
    split: e.querySelector('.pay-split').innerText.replace(/\s+/g, ' ').trim(),
    fixedSeg: !!e.querySelector('.meter-segment.is-fixed'),
    varSeg: !!e.querySelector('.meter-segment.is-variable'),
    label: e.querySelector('.meter').getAttribute('aria-label'),
    oneLine: (() => { const items = [...e.querySelectorAll('.pay-split-item')]; return items.every((x) => x.getBoundingClientRect().top === items[0].getBoundingClientRect().top); })(),
  })));
  check('並びと合計', got.map((g) => g.head).join('|') === want.map((w) => `${w.name} ${yen(w.f + w.v)}`).join('|'), got.map((g) => g.head).join('|'));
  check('固定・変動の金額（0円は出さない）', got.map((g) => g.split).join('|') === want.map((w) => [w.f ? `固定 ${yen(w.f)}` : '', w.v ? `変動 ${yen(w.v)}` : ''].filter(Boolean).join(' ')).join('|'), got.map((g) => g.split).join('|'));
  check('棒の色分け', got.every((g, i) => g.fixedSeg === want[i].f > 0 && g.varSeg === want[i].v > 0));
  check('棒は支出全体に対する割合', got[1].label.startsWith(`支出全体の${Math.round(((want[1].f + want[1].v) / expense) * 100)}%`), got[1].label);
  check('固定・変動は1行', got.every((g) => g.oneLine));
  check('棒の色は淡い色', await page.evaluate(() => getComputedStyle(document.querySelector('.meter-segment.is-fixed')).backgroundColor === 'rgb(246, 225, 166)'));
  await page.locator(card).screenshot({ path: SHOTS + '/payment-split-home.png' });

  // 内訳には支払い方法別のカードはない
  await page.goto(BASE + 'breakdown.html?month=2026-12');
  check('内訳に支払い方法別はない', !(await page.isVisible('section.card:has(h2:text("支払い方法別"))')));

  // 支出がない月
  await page.goto(BASE + 'index.html?month=2026-10');
  check('支出がない月のお知らせ', (await page.textContent(card)).includes('この月の支出はまだありません'));

  for (const w of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(BASE + 'index.html?month=2026-12'); await page.waitForTimeout(100);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) check(`はみ出し ${w}`, false, over);
  }
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
