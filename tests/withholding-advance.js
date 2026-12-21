// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
// 収入の「源泉徴収された税金」（給料）と「うち立替の戻り分」（立替+歩合）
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
  await p.goto(BASE + 'index.html');
  await p.evaluate(() => localStorage.clear());
  const recs = () => p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.records') || '[]'));
  const shown = (sel) => p.isVisible(sel);

  // 支出のときは出ない
  await p.goto(BASE + 'input.html');
  check('支出では欄が出ない', !(await shown('#tax-card')));
  // 給料：源泉徴収の欄だけ
  await p.click('[data-type=income]');
  await p.click('#categories .chip:has-text("給料")');
  check('給料：源泉徴収の欄', (await shown('#withholding')) && !(await shown('#advance-back')));
  await p.fill('#amount', '179,580');
  await p.fill('#withholding', '20420');
  check('入力中に区切る', (await p.inputValue('#withholding')) === '20,420');
  const line = await p.textContent('#gross-line');
  check('報酬（額面）の行', line.includes('¥200,000') && line.includes('源泉徴収 ¥20,420'), line);
  await p.locator('#record-form').screenshot({ path: SHOTS + '/withholding.png' });
  await p.click('#submit-button');
  await p.waitForTimeout(150);
  let r = (await recs()).find(x => x.categoryId === 'salary');
  check('給料を保存', r && r.amount === 179580 && r.withholding === 20420 && r.advanceBack === 0, JSON.stringify(r));
  check('保存のあと欄を空にする', (await p.inputValue('#withholding')) === '' && !(await shown('#gross-line')));

  // 立替+歩合：立替の欄だけ
  await p.click('#categories .chip:has-text("立替+歩合")');
  check('立替+歩合：立替の欄', !(await shown('#withholding')) && (await shown('#advance-back')));
  await p.fill('#amount', '67695');
  await p.fill('#advance-back', '70000');
  await p.click('#submit-button');
  check('立替が振込より多いとエラー', (await shown('#advance-back-error')) && (await recs()).length === 1);
  await p.fill('#advance-back', '12340');
  check('エラーが消える', !(await shown('#advance-back-error')));
  check('報酬 = 67695 − 12340', (await p.textContent('#gross-line')).includes('¥55,355'));
  await p.click('#submit-button');
  await p.waitForTimeout(150);
  r = (await recs()).find(x => x.categoryId === 'advanceCommission');
  check('立替+歩合を保存', r && r.amount === 67695 && r.advanceBack === 12340 && r.withholding === 0, JSON.stringify(r));

  // DOSA：欄なし。給料で入れかけた源泉徴収は保存しない
  await p.click('#categories .chip:has-text("給料")');
  await p.fill('#amount', '1000');
  await p.fill('#withholding', '100');
  await p.click('#categories .chip:has-text("DOSA")');
  check('DOSA：欄が出ない', !(await shown('#tax-card')));
  await p.click('#submit-button');
  await p.waitForTimeout(150);
  r = (await recs()).find(x => x.categoryId === 'dosa');
  check('DOSAは0で保存', r && r.withholding === 0 && r.advanceBack === 0);

  // 源泉徴収が振込より大きいとエラー
  await p.click('#categories .chip:has-text("給料")');
  await p.fill('#amount', '1000');
  await p.fill('#withholding', '5000');
  await p.click('#submit-button');
  check('源泉が振込より多いとエラー', await shown('#withholding-error'));

  // 家計の計算は振込額のまま
  const ym = new Date().toISOString().slice(0, 7);
  const income = await p.evaluate((ym) => Summary.month(ym).income, ym);
  check('収入は振込額の合計', income === 179580 + 67695 + 1000, income);

  // 修正：源泉の金額が入っていて、変えられる。給料以外に変えると0になる
  const sid = (await recs()).find(x => x.categoryId === 'salary').id;
  await p.goto(BASE + 'input.html?id=' + sid);
  check('修正前に源泉を表示', (await p.textContent('#edit-original')).includes('源泉徴収 ¥20,420'));
  check('修正画面に源泉が入っている', (await p.inputValue('#withholding')) === '20,420');
  await p.fill('#withholding', '20000');
  await p.click('#submit-button');
  await p.waitForURL(/index/);
  check('源泉を修正', (await recs()).find(x => x.id === sid).withholding === 20000);
  await p.goto(BASE + 'input.html?id=' + sid);
  await p.click('#categories .chip:has-text("その他")');
  await p.click('#submit-button');
  await p.waitForURL(/index/);
  r = (await recs()).find(x => x.id === sid);
  check('カテゴリを変えると源泉は0', r.categoryId === 'otherIncome' && r.withholding === 0);

  // 計算と古い記録
  const g = await p.evaluate(() => [TaxCalc.gross({ amount: 100 }), TaxCalc.gross({ amount: 90, withholding: 10, advanceBack: 30 })]);
  check('TaxCalc.gross', g[0] === 100 && g[1] === 70, g.join(','));

  // バックアップ：版5。版4は 0 を足して読める
  check('バックアップは版5', (await p.evaluate(() => Backup.create().version)) === 5);
  const v4 = await p.evaluate(() => Backup.parse(JSON.stringify({ app: 'kakeibo-backup', version: 4, exportedAt: '2026-11-01T00:00:00Z', data: { records: [{ id: 'o', type: 'income', amount: 5, date: '2026-11-01', categoryId: 'salary', payment: null, memo: '', createdAt: '' }], fixedCosts: [], savings: [], savingsGoal: null, stickers: {} } })));
  check('版4も読める', v4.backup && v4.backup.data.records[0].withholding === 0 && v4.backup.data.records[0].advanceBack === 0);

  // はみ出し
  for (const w of [390, 768, 1280]) {
    await p.setViewportSize({ width: w, height: 800 });
    await p.goto(BASE + 'input.html');
    await p.click('[data-type=income]');
    await p.click('#categories .chip:has-text("給料")');
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) check('はみ出し ' + w, false, over);
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
