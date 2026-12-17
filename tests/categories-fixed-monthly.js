// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
// カテゴリの分け方・毎月金額が変わる固定費・上の帯・入力画面の見出し
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const res = []; const errors = [];
  const check = (n, ok, d = '') => res.push(`${ok ? 'OK ' : 'NG '} ${n} ${d}`);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', deviceScaleFactor: 2 });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://cdnjs.cloudflare.com/**', r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  const fixed = () => p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.fixedCosts') || '[]'));
  await p.goto(BASE + 'index.html');
  await p.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('kakeibo.records', JSON.stringify([
      { id: 'old', type: 'expense', amount: 50000, date: '2026-11-27', categoryId: 'rent', payment: 'cash', memo: '', createdAt: '2026-11-27T00:00:00Z' },
      { id: 'inc', type: 'income', amount: 200000, date: '2026-12-01', categoryId: 'salary', payment: null, memo: '', createdAt: '2026-12-01T00:00:00Z' }]));
    // 前の形（版3まで）の固定費：monthly / amounts がない
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([
      { id: 'f1', name: '家賃', amount: 69344, categoryId: 'rent', payment: 'bank', from: '2026-11', until: null },
      { id: 'f2', name: 'サブスク', amount: 700, categoryId: 'otherExpense', payment: 'emoney', from: '2026-11', until: null }]));
  });

  // 上の帯：家計簿の文字はなく、money diary だけ
  await p.goto(BASE + 'index.html?month=2026-12');
  const title = await p.textContent('.header-title');
  check('帯は money diary だけ', title.trim() === 'money diary', title);
  check('帯の字の大きさ', (await p.$eval('.header-title', e => getComputedStyle(e).fontSize)) === '18px');
  await p.locator('.header').screenshot({ path: SHOTS + '/header.png' });
  check('前の形の固定費もそのまま', (await p.textContent('main')).includes('¥70,044'));

  // 入力画面
  await p.goto(BASE + 'input.html');
  check('「かんたん入力」が見えない', !(await p.textContent('main')).includes('かんたん入力') && (await p.$eval('#page-title', e => e.getBoundingClientRect().height <= 1)));
  const chips = await p.$$eval('#categories .chip', e => e.map(x => x.textContent.trim()));
  console.log('入力:', chips.join(' '));
  check('変動費に家賃・定期代・水道代なし', !['家賃', '定期代', '水道代', '投資'].some(n => chips.includes(n)));
  check('変動費に光熱費・娯楽費あり', chips.includes('光熱費') && chips.includes('娯楽費'));
  await p.screenshot({ path: SHOTS + '/input-top.png' });
  await p.goto(BASE + 'input.html?id=old');
  check('修正中は前の家賃が残る', (await p.textContent('#categories .chip.is-selected')).includes('家賃'));

  // 固定費のカテゴリ
  await p.goto(BASE + 'fixed-costs.html?month=2026-12');
  const opts = await p.$$eval('#fixed-category option', e => e.map(x => x.textContent));
  check('固定費は7つだけ、この順番', opts.join(' ') === '家賃 定期代 光熱費 水道代 税金 投資 サブスク', opts.join(' '));
  check('変動費にお土産、固定費にはない', !opts.includes('お土産') && (await p.evaluate(() => Categories.choices('expense', 'variable').some((c) => c.name === 'お土産'))));
  check('家賃を選ぶと毎月入力はオフ', !(await p.isChecked('#fixed-monthly')));
  await p.selectOption('#fixed-category', { label: '光熱費' });
  check('光熱費を選ぶと毎月入力がオン', await p.isChecked('#fixed-monthly'));
  check('金額の見出しが変わる', (await p.textContent('label[for=fixed-amount]')).includes('12月の金額'));
  // 金額なしで追加できる
  await p.fill('#fixed-name', '電気・ガス');
  await p.click('form.card button[type=submit]');
  await p.waitForTimeout(150);
  let f = await fixed();
  const elec = f.find(x => x.name === '電気・ガス');
  check('金額なしで追加できる', elec && elec.monthly === true && Object.keys(elec.amounts).length === 0);
  // 水道代は12月の金額つきで
  await p.fill('#fixed-name', '水道');
  await p.selectOption('#fixed-category', { label: '水道代' });
  await p.fill('#fixed-amount', '3200');
  await p.click('form.card button[type=submit]');
  await p.waitForTimeout(150);
  f = await fixed();
  check('水道代を12月の金額つきで追加', f.find(x => x.name === '水道').amounts['2026-12'] === 3200);
  // 前の形の固定費（その他のサブスク）を変更するときは、その他が残る
  await p.click('.fixed-row:has-text("サブスク") button:has-text("変更")');
  check('前のカテゴリ（その他）が残る', (await p.$eval('#fixed-category', s => s.options[s.selectedIndex].textContent)) === 'その他');
  await p.click('button:has-text("変更をやめる")');
  await p.screenshot({ path: SHOTS + '/fixed-page.png', fullPage: true });

  // ホーム：未入力のお知らせと、金額を入れる
  await p.goto(BASE + 'index.html?month=2026-12');
  check('未入力のお知らせ', (await p.textContent('.fixed-warning')).includes('電気・ガス'));
  // 12月の固定費 = 69344 + 700 + 0 + 3200
  check('未入力は0円で合計', (await p.textContent('main')).includes('¥73,244'));
  await p.screenshot({ path: SHOTS + '/home-fixed.png', fullPage: true });
  await p.click('.amount-button.is-empty');
  check('金額を入れる画面', await p.isVisible('.dialog-input'));
  await p.click('.dialog-button.is-ok');
  check('空だとエラー', await p.isVisible('.dialog .field-error'));
  await p.fill('.dialog-input', '8600');
  await p.locator('.dialog-panel').screenshot({ path: SHOTS + '/amount-dialog.png' });
  await p.click('.dialog-button.is-ok');
  await p.waitForTimeout(150);
  check('お知らせが消える', !(await p.$('.fixed-warning')));
  check('合計に入る', (await p.textContent('main')).includes('¥81,844'));
  // 別に計算：収入200000 − 固定費81844 = 118156
  check('残りが合う', (await p.textContent('.summary-value')) === '¥118,156', await p.textContent('.summary-value'));
  // 1月はまた未入力（月ごと）
  await p.goto(BASE + 'index.html?month=2027-01');
  check('1月は電気・ガスと水道が未入力', (await p.textContent('.fixed-warning')).includes('電気・ガス') && (await p.textContent('.fixed-warning')).includes('水道'));
  // 12月の金額を変えても、1月には入らない
  await p.goto(BASE + 'fixed-costs.html?month=2026-12');
  await p.click('.fixed-row:has-text("電気・ガス") .amount-button');
  await p.fill('.dialog-input', '9100');
  await p.click('.dialog-button.is-ok');
  await p.waitForTimeout(150);
  f = await fixed();
  const e2 = f.find(x => x.name === '電気・ガス');
  check('12月だけ変わる', e2.amounts['2026-12'] === 9100 && e2.amounts['2027-01'] === undefined, JSON.stringify(e2.amounts));
  check('金額を入れる前に控え', (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.snapshots')).some(s => s.reason === '固定費の月の金額を入れる前'))));
  // 内訳の光熱費の推移に入る
  await p.goto(BASE + 'breakdown.html?month=2026-12');
  check('内訳に光熱費・水道代', (await p.textContent('.legend-list')).includes('光熱費') && (await p.textContent('.legend-list')).includes('水道代'));

  // バックアップ：版4、版3を読むと monthly false
  check('バックアップは版4', (await p.evaluate(() => Backup.create().version)) === 4);
  const v3 = await p.evaluate(() => Backup.parse(JSON.stringify({ app: 'kakeibo-backup', version: 3, exportedAt: '2026-11-01T00:00:00Z', data: { records: [], fixedCosts: [{ id: 'x', name: '家賃', amount: 1, categoryId: 'rent', payment: 'bank', from: '2026-11', until: null }], savings: [], savingsGoal: null, stickers: {} } })));
  check('版3も読める', v3.backup && v3.backup.data.fixedCosts[0].monthly === false && JSON.stringify(v3.backup.data.fixedCosts[0].amounts) === '{}');

  for (const w of [320, 768, 1280]) {
    await p.setViewportSize({ width: w, height: 800 });
    for (const u of ['index.html?month=2026-12', 'input.html', 'fixed-costs.html?month=2026-12']) {
      await p.goto(BASE + u);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) check(`はみ出し ${w} ${u}`, false, over);
    }
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
