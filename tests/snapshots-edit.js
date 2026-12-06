// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
// 自動の控え・修正画面の分かりやすさ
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
  const snaps = () => p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.snapshots') || '[]'));
  const records = () => p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.records') || '[]'));
  await p.goto(BASE + 'backup.html');
  await p.evaluate(() => {
    localStorage.clear();
    const r = (id, amount, memo) => ({ id, type: 'expense', amount, date: '2026-12-01', categoryId: 'food', payment: 'cash', memo, createdAt: '2026-12-01T00:00:0' + id.slice(1) + '.000Z' });
    localStorage.setItem('kakeibo.records', JSON.stringify([r('r1', 1200, 'スーパー'), r('r2', 800, 'パン')]));
  });

  // はじめて開く：毎日の控えだけ（更新の控えは、前の版がないので取らない）
  await p.goto(BASE + 'index.html');
  let s = await snaps();
  check('毎日の控えが取れる', s.length === 1 && s[0].kind === 'daily' && s[0].data.records.length === 2, JSON.stringify(s.map(x => x.kind)));
  check('版を覚える', (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.appVersion')))) === (await p.evaluate(() => APP_CONFIG.version)));
  // 同じ日にもう一度開いても増えない
  await p.goto(BASE + 'input.html');
  check('同じ日は1つだけ', (await snaps()).length === 1);

  // アプリが更新された（前の版が違う）
  await p.evaluate(() => localStorage.setItem('kakeibo.appVersion', JSON.stringify('1.0.0')));
  await p.goto(BASE + 'index.html');
  s = await snaps();
  check('更新のときに控え', s.some(x => x.kind === 'update' && x.reason.includes('更新')), JSON.stringify(s.map(x => x.kind)));

  // 修正画面：はっきり分かる
  await p.goto(BASE + 'input.html');
  check('新しい記録では帯なし', !(await p.isVisible('#edit-banner')));
  await p.goto(BASE + 'input.html?id=r1');
  const banner = await p.textContent('#edit-banner');
  check('修正中の帯', (await p.isVisible('#edit-banner')) && banner.includes('修正前：2026/12/01　食費　−¥1,200　スーパー'), banner.replace(/\s+/g, ' '));
  check('ボタンは「上書きして保存する」', (await p.textContent('#submit-button')) === '上書きして保存する');
  await p.screenshot({ path: SHOTS + '/edit-banner.png' });
  // まちがえて上書き
  await p.fill('#amount', '500');
  await p.click('#categories .chip:has-text("外食")');
  await p.click('#submit-button');
  await p.waitForURL(/index/);
  check('上書きされた', (await records()).find(x => x.id === 'r1').amount === 500);
  s = await snaps();
  const before = s.filter(x => x.kind === 'change').pop();
  check('上書きの前に控え', before && before.reason === '記録を修正する前' && before.data.records.find(x => x.id === 'r1').amount === 1200);

  // バックアップ画面から戻す
  await p.goto(BASE + 'backup.html');
  const rows = await p.$$eval('.snapshot-row', e => e.map(x => x.innerText.replace(/\s+/g, ' ')));
  check('控えの一覧', rows.length === s.length && rows[0].includes('記録を修正する前'), rows.join(' / '));
  await p.screenshot({ path: SHOTS + '/snapshots.png', fullPage: true });
  await p.click('.snapshot-row >> nth=0 >> button');
  await p.click('.dialog-button.is-ok');
  await p.waitForTimeout(100);
  const r1 = (await records()).find(x => x.id === 'r1');
  check('元に戻った', r1.amount === 1200 && r1.categoryId === 'food');
  check('戻す前も控えに', (await snaps()).some(x => x.kind === 'undo' && x.data.records.find(y => y.id === 'r1').amount === 500));

  // 削除の前にも控え
  await p.goto(BASE + 'input.html?id=r2');
  await p.click('#delete-button');
  await p.click('.dialog-button.is-danger');
  await p.waitForURL(/index/);
  check('削除の前のデータが控えにある', (await snaps()).some(x => x.kind === 'change' && x.data.records.some(y => y.id === 'r2')) && !(await records()).some(y => y.id === 'r2'));

  // 修正をたくさんしても、控えは決まった数まで
  for (let i = 0; i < 13; i++) await p.evaluate((i) => Records.update('r1', { amount: 100 + i }), i);
  const counts = (await snaps()).reduce((a, x) => ((a[x.kind] = (a[x.kind] || 0) + 1), a), {});
  check('修正の控えは10まで', counts.change === 10, JSON.stringify(counts));
  // バックアップのファイルには控えを入れない
  check('バックアップに控えは入らない', await p.evaluate(() => !('snapshots' in Backup.create().data)));

  for (const w of [320, 1280]) {
    await p.setViewportSize({ width: w, height: 800 });
    for (const u of ['backup.html', 'input.html?id=r1']) {
      await p.goto(BASE + u);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) check(`はみ出し ${w} ${u}`, false, over);
    }
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
