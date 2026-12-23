// テスト：自動の控えを軽くする仕組みと「端末の中の整理」（tests/run.sh から動かす。架空のデータだけを使う）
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
  // 控え（kakeibo.snapshots）を読んだ回数を数える
  await ctx.addInitScript(() => {
    window.__snapReads = 0;
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) { if (key === 'kakeibo.snapshots') window.__snapReads++; return get.call(this, key); };
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/font|ERR_FAILED/i.test(m.text())) errors.push('console ' + m.text()); });

  // 1年ぶんくらいのデータ
  await page.goto(BASE + 'index.html');
  await page.evaluate(() => {
    localStorage.clear();
    const recs = []; let n = 0;
    for (let m = 1; m <= 12; m++) for (let d = 1; d <= 28; d++) for (let k = 0; k < 3; k++) {
      const date = `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      recs.push({ id: 'r' + n++, type: 'expense', amount: 500 + k, date, categoryId: 'food', payment: 'cash', memo: 'メモ' + n, createdAt: date + 'T00:00:00.000Z' });
    }
    localStorage.setItem('kakeibo.records', JSON.stringify(recs));
    localStorage.setItem('kakeibo.appVersion', JSON.stringify(APP_CONFIG.version));
  });

  // 毎回ちがうデータで控えを取りつづけても、控えは上限より大きくならない
  const sizes = await page.evaluate(() => {
    for (let i = 0; i < 25; i++) {
      const list = Records.all(); list[0].memo = 'かえた' + i;
      localStorage.setItem('kakeibo.records', JSON.stringify(list));
      Snapshots.take('テスト' + i, i % 2 ? 'change' : 'daily');
    }
    const list = Snapshots.all();
    return { size: localStorage.getItem('kakeibo.snapshots').length, count: list.length, newest: list[list.length - 1].reason, max: Snapshots.MAX_SIZE };
  });
  check('控えは上限より大きくならない', sizes.size <= sizes.max, `${sizes.size} / ${sizes.max}・${sizes.count}個`);
  check('いちばん新しい控えは残る', sizes.newest === 'テスト24', sizes.newest);

  // 今日の控えを取ったあとは、画面を開いても控えを読まない
  await page.goto(BASE + 'index.html'); // ここで今日の控えを取る（または取ってあるのを確かめる）
  await page.goto(BASE + 'calendar.html');
  check('2回目からは、開くときに控えを読まない', (await page.evaluate(() => window.__snapReads)) === 0, await page.evaluate(() => window.__snapReads));
  check('毎日の控えの日にち', (await page.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.snapshotDailyDate')))) === (await page.evaluate(() => DateUtil.today())));
  // 日にちが変わったら、また控えを取る
  await page.evaluate(() => localStorage.setItem('kakeibo.snapshotDailyDate', JSON.stringify('2000-01-01')));
  const beforeDaily = await page.evaluate(() => Snapshots.all().filter((s) => s.kind === 'daily').length);
  await page.evaluate(() => { const l = Snapshots.all().filter((s) => s.kind !== 'daily'); localStorage.setItem('kakeibo.snapshots', JSON.stringify(l)); });
  await page.goto(BASE + 'index.html');
  check('日にちが変わったら、毎日の控えを取る', (await page.evaluate(() => Snapshots.all().some((s) => s.kind === 'daily' && toLocalDate(s.takenAt) === DateUtil.today()))), beforeDaily);

  // 「端末の中の整理」
  await page.evaluate(() => localStorage.setItem('kakeibo.oldThing', JSON.stringify('前の版の残り')));
  const recordsBefore = await page.evaluate(() => localStorage.getItem('kakeibo.records'));
  await page.goto(BASE + 'backup.html');
  const usage = await page.textContent('#storage-usage');
  check('使っている量を出す', usage.includes('使っている量') && usage.includes('上限の') && usage.includes('自動の控え') && usage.includes('前の版の残り'), usage.replace(/\s+/g, ' '));
  check('整理のボタンは押せる', !(await page.isDisabled('#storage-clean')));
  await page.screenshot({ path: SHOTS + '/storage-before.png', fullPage: true });
  await page.click('#storage-clean');
  check('確認が出る', (await page.textContent('.dialog-panel')).includes('記録・固定費・貯金・シールは消えません'));
  await page.click('.dialog-button.is-danger');
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => ({ snaps: Snapshots.all().length, old: localStorage.getItem('kakeibo.oldThing'), records: localStorage.getItem('kakeibo.records') }));
  check('控えは1つだけ残る', after.snaps === 1, after.snaps);
  check('前の版の残りが消える', after.old === null);
  check('記録はそのまま', after.records === recordsBefore);
  check('軽くなったお知らせ', (await page.textContent('body')).includes('軽くなりました'));
  check('消すものがないと押せない', await page.isDisabled('#storage-clean'));
  check('控えの一覧も1つ', (await page.$$('.snapshot-row')).length === 1);
  await page.screenshot({ path: SHOTS + '/storage-after.png', fullPage: true });

  // やめたときは消さない
  await page.evaluate(() => { Snapshots.take('もう1つ', 'change'); localStorage.setItem('kakeibo.records', '[]'); Snapshots.take('さらに', 'undo'); });
  await page.reload();
  const count = await page.evaluate(() => Snapshots.all().length);
  await page.click('#storage-clean');
  await page.click('.dialog-button:not(.is-danger)');
  check('やめたら消さない', (await page.evaluate(() => Snapshots.all().length)) === count, count);

  for (const w of [390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(BASE + 'backup.html'); await page.waitForTimeout(150);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) check(`はみ出し ${w}`, false, over);
  }
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
  await browser.close();
})();
