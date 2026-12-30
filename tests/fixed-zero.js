// テスト：毎月金額が変わる固定費に0円を入れる（tests/run.sh から動かす。架空のデータだけを使う）
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const res = []; const errors = [];
  const check = (n, ok, d = '') => res.push(`${ok ? 'OK ' : 'NG '} ${n} ${d}`);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://cdnjs.cloudflare.com/**', r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  const fixed = (name) => p.evaluate((n) => JSON.parse(localStorage.getItem('kakeibo.fixedCosts')).find(x => x.name === n), name);
  await p.goto(BASE + 'index.html');
  await p.evaluate(() => {
    localStorage.clear();
    const base = { payment: 'bank', from: '2026-12', until: null };
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([
      { ...base, id: 'f1', name: '家賃', amount: 50000, categoryId: 'rent', monthly: false, amounts: {} },
      { ...base, id: 'f2', name: '水道', amount: 0, categoryId: 'water', monthly: true, amounts: { '2026-12': 4000 } },
    ]));
  });

  // ホームから0円を入れる
  await p.goto(BASE + 'index.html?month=2027-01');
  check('はじめは未入力', (await p.textContent('.fixed-warning')).includes('水道'));
  await p.click('.amount-button.is-empty');
  await p.click('.dialog-button.is-ok');
  check('空のままはエラー', await p.isVisible('.dialog .field-error'));
  await p.fill('.dialog-input', '0');
  await p.click('.dialog-button.is-ok');
  await p.waitForTimeout(150);
  check('0円で保存', (await fixed('水道')).amounts['2027-01'] === 0);
  check('12月はそのまま', (await fixed('水道')).amounts['2026-12'] === 4000);
  check('未入力のお知らせが消える', !(await p.$('.fixed-warning')));
  check('¥0 と出る', (await p.textContent('.amount-button')).trim() === '¥0');
  check('合計は家賃だけ', (await p.textContent('.line-row.is-total')).includes('¥50,000'));
  await p.click('.amount-button');
  check('開き直すと 0 が入っている', (await p.inputValue('.dialog-input')) === '0');
  await p.click('.dialog-button.is-cancel');

  // 内訳の画面もエラーにならない
  await p.goto(BASE + 'breakdown.html?month=2027-01');
  check('内訳の画面に NaN が出ない', !(await p.textContent('main')).includes('NaN'));

  // 固定費の編集から（金額を押す・追加・変更）
  await p.goto(BASE + 'fixed-costs.html?month=2027-02');
  await p.click('.fixed-row:has-text("水道") .amount-button');
  await p.fill('.dialog-input', '0');
  await p.click('.dialog-button.is-ok');
  await p.waitForTimeout(150);
  check('固定費の編集でも0円', (await fixed('水道')).amounts['2027-02'] === 0);
  await p.goto(BASE + 'fixed-costs.html?month=2027-03');
  await p.click('.fixed-row:has-text("水道") button:has-text("変更")');
  await p.fill('#fixed-amount', '0');
  await p.click('#fixed button[type=submit]');
  await p.waitForTimeout(150);
  check('変更のフォームでも0円', (await fixed('水道')).amounts['2027-03'] === 0);
  await p.fill('#fixed-name', '下水道');
  await p.selectOption('#fixed-category', 'water');
  await p.fill('#fixed-amount', '0');
  await p.click('#fixed button[type=submit]');
  await p.waitForTimeout(150);
  check('追加でも0円', (await fixed('下水道'))?.amounts['2027-03'] === 0);

  // 毎月同じ金額の固定費は、これまでどおり1円以上
  await p.fill('#fixed-name', 'まちがい');
  await p.selectOption('#fixed-category', 'rent');
  await p.fill('#fixed-amount', '0');
  await p.click('#fixed button[type=submit]');
  check('毎月同じ金額は0円だとエラー', (await p.isVisible('#fixed-amount-error')) && !(await fixed('まちがい')));

  // バックアップにも0円が残る
  const kept = await p.evaluate(() => Backup.parse(JSON.stringify(Backup.create())).backup?.data.fixedCosts.find(x => x.name === '水道').amounts['2027-01']);
  check('バックアップを読んでも0円のまま', kept === 0, String(kept));

  // 金額を入れる画面のはみ出し
  for (const w of [320, 390, 768, 1280]) {
    await p.setViewportSize({ width: w, height: 800 });
    await p.goto(BASE + 'index.html?month=2027-01');
    await p.click('.amount-button');
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`はみ出しなし ${w}`, over <= 0, over);
    if (w === 390 && process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/fixed-zero.png' });
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
