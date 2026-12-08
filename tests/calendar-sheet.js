// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const res = []; const errors = [];
  const check = (n, ok, d = '') => res.push(`${ok ? 'OK ' : 'NG '} ${n} ${d}`);
  const ctx = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', deviceScaleFactor: 2 });
  // このテストは11月の日も使うので、つけはじめた日（startDate）を昔にしておく（データなしは tests/calendar-nodata.js で確かめる）
  await ctx.route('**/js/config.js*', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace(/startDate: "[^"]*"/, 'startDate: "2000-01-01"') }); });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://cdnjs.cloudflare.com/**', r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/font|ERR_FAILED|cdnjs/i.test(m.text())) errors.push('console ' + m.text()); });
  await p.goto(BASE + 'index.html');
  const today = await p.evaluate(() => DateUtil.today());
  await p.evaluate(() => {
    localStorage.clear();
    let n = 0;
    const r = (type, amount, date, categoryId) => ({ id: 'r' + n++, type, amount, date, categoryId, payment: type === 'expense' ? 'cash' : null, memo: 'テスト' + n, createdAt: `2026-11-01T00:00:${String(n).padStart(2, '0')}.000Z` });
    localStorage.setItem('kakeibo.records', JSON.stringify([
      r('expense', 800, '2026-11-01', 'food'), r('expense', 1500, '2026-11-03', 'food'), r('expense', 2000, '2026-11-03', 'daily'),
      r('expense', 12000, '2026-11-10', 'shopping'), r('expense', 2999, '2026-11-15', 'eatout'), r('expense', 9999, '2026-11-20', 'beauty'),
      r('expense', 25400, '2026-11-28', 'oshi'), r('income', 200000, '2026-11-05', 'salary'),
      r('expense', 2034, '2026-12-01', 'food')]));
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([{ id: 'f1', name: '家賃', amount: 69344, categoryId: 'rent', payment: 'bank', from: '2026-11', until: null }]));
  });
  // 下のタブ
  await p.goto(BASE + 'calendar.html?month=2026-11');
  const tabs = await p.$$eval('.bottom-nav-item', e => e.map(x => x.textContent.trim()));
  check('タブ5つ', tabs.join(',') === 'ホーム,入力,内訳,カレンダー,貯金', tabs.join(','));
  check('カレンダーが選ばれている', (await p.textContent('.bottom-nav-item.is-active')).includes('カレンダー'));
  check('見出しなし', !(await p.$('.cal-head')) && !(await p.$('.plaid-frame')));
  const weeks = await p.$$eval('.cal-week', e => e.map(x => x.textContent));
  check('曜日', weeks.join(' ') === 'Sun Mon Tue Wed Thu Fri Sat');
  const cells = await p.$$eval('.cal-cell:not(.is-blank)', e => e.map(x => ({ label: x.getAttribute('aria-label'), sticker: !!x.querySelector('.sticker'), text: x.innerText.replace(/\s+/g, ' ') })));
  check('30日', cells.length === 30);
  check('NMDは24日にシール', cells.filter(c => c.sticker).length === 24);
  check('使った日に金額', cells[2].text === '3 ¥3,500' && cells[9].text === '10 ¥12,000', cells[2].text + ' / ' + cells[9].text);
  check('収入だけの5日はNMD', cells[4].sticker);
  check('マス目は7の倍数', (await p.$$('.cal-cell')).length % 7 === 0);
  const stats = await p.$$eval('.nmd-summary-count', e => e.map(x => x.textContent));
  check('NMD24日だけ', stats.join(' ') === '24日' && !(await p.textContent('.nmd-summary')).includes('使った日') && (await p.textContent('.nmd-summary')).includes('11月のNMD'), stats.join(' '));
  // おまかせのシールは、開き直しても同じ
  const auto1 = await p.$$eval('.cal-cell', e => e.map(x => x.getAttribute('aria-label')).join('|'));
  await p.reload();
  const auto2 = await p.$$eval('.cal-cell', e => e.map(x => x.getAttribute('aria-label')).join('|'));
  check('おまかせは毎回同じ', auto1 === auto2);
  // 5日を押して、シールを貼り替え
  await p.click('.cal-cell:not(.is-blank) >> nth=4');
  await p.waitForTimeout(100);
  check('シートが開く', await p.isVisible('.day-sheet.is-open .day-sheet-panel'));
  check('ノーマネーデー表示', (await p.textContent('#day-sheet-title')) === '11月5日（木）' && (await p.textContent('.day-sheet-body')).includes('NMD！'));
  check('画面は動かない', (await p.evaluate(() => scrollY)) === 0);
  check('おまかせ中は戻すボタン無効', await p.isDisabled('#sticker-auto'));
  await p.click('#sticker-bunny');
  await p.waitForTimeout(100);
  check('うさぎを保存', (await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.stickers'))['2026-11-05'])) === 'bunny');
  check('マスにうさぎ', (await p.getAttribute('.cal-cell:not(.is-blank) >> nth=4', 'aria-label')).includes('うさぎ'));
  check('選んだシールに印', (await p.getAttribute('#sticker-bunny', 'aria-checked')) === 'true');
  await p.screenshot({ path: SHOTS + '/cal2-top.png' });
  await p.screenshot({ path: SHOTS + '/cal2-detail.png' });
  await p.click('#sticker-auto');
  await p.waitForTimeout(100);
  check('おまかせに戻す', !(await p.evaluate(() => JSON.parse(localStorage.getItem('kakeibo.stickers'))['2026-11-05'])));
  // 使った日を押す
  await p.keyboard.press('Escape');
  check('Escで閉じる', !(await p.isVisible('.day-sheet.is-open')));
  await p.click('.cal-cell:not(.is-blank) >> nth=2');
  const detail = await p.textContent('.day-sheet-body');
  check('使った日の詳細', (await p.textContent('#day-sheet-title')).startsWith('11月3日') && detail.includes('¥3,500') && detail.includes('2件'), detail);
  await p.screenshot({ path: SHOTS + '/cal2-spent.png' });
  await p.click('.day-sheet-backdrop', { position: { x: 20, y: 20 } });
  check('外を押すと閉じる', !(await p.isVisible('.day-sheet.is-open')));
  // 今月
  await p.goto(BASE + 'calendar.html?month=2026-12');
  const day = Number(today.slice(8));
  const s12 = await p.$$eval('.nmd-summary-count', e => e.map(x => x.textContent));
  check('12月は今日まで', s12.join(' ') === `${day - 1}日`, s12.join(' '));
  check('先の日にシールなし', (await p.$$('.cal-cell.is-future .sticker')).length === 0 && (await p.$$('.cal-cell.is-future')).length === 31 - day);
  // バックアップ：版3、シールが入る
  await p.evaluate(() => Stickers.choose('2026-11-07', 'latte'));
  const bk = await p.evaluate(() => Backup.create());
  check('バックアップ版4にシール', bk.version === 4 && bk.data.stickers['2026-11-07'] === 'latte');
  const v2 = await p.evaluate(() => Backup.parse(JSON.stringify({ app: 'kakeibo-backup', version: 2, exportedAt: '2026-11-01T00:00:00Z', data: { records: [], fixedCosts: [], savings: [], savingsGoal: null } })));
  check('版2も読める（シールは空）', v2.backup && JSON.stringify(v2.backup.data.stickers) === '{}');
  // 内訳からカレンダーがなくなった
  await p.goto(BASE + 'breakdown.html?month=2026-11');
  check('内訳にカレンダーなし', !(await p.textContent('main')).includes('カレンダー'));
  // はみ出し
  for (const w of [320, 360, 390, 768, 1280]) {
    await p.setViewportSize({ width: w, height: 900 });
    for (const u of ['calendar.html?month=2026-11', 'index.html', 'breakdown.html?month=2026-11']) {
      await p.goto(BASE + u); await p.waitForTimeout(200);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) check(`はみ出し ${w} ${u}`, false, over);
    }
    if (w === 320) await p.screenshot({ path: SHOTS + '/cal2-320.png' });
    if (w === 1280) { await p.goto(BASE + 'calendar.html?month=2026-11'); await p.screenshot({ path: SHOTS + '/cal2-1280.png' }); }
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
