// テスト：貯金を年ごとに数える（tests/run.sh から動かす。架空のデータだけを使う）
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const res = []; const errors = [];
  const check = (n, ok, d = '') => res.push(`${ok ? 'OK ' : 'NG '} ${n} ${d}`);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', timezoneId: 'Asia/Tokyo' });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://cdnjs.cloudflare.com/**', r => process.env.CHART_PATH ? r.fulfill({ path: process.env.CHART_PATH, contentType: 'text/javascript' }) : r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.clock.setFixedTime(new Date('2027-03-15T12:00:00+09:00'));
  const yen = (n) => (n < 0 ? '−' : '') + '¥' + Math.abs(n).toLocaleString('ja-JP');
  const data = [['2026-10-25', 30000], ['2026-12-31', 60000], ['2027-01-01', 20000], ['2027-02-10', 25000], ['2027-02-20', -5000], ['2027-03-10', 20000]];
  // アプリとは別に計算
  const sum = (test) => data.filter(([d]) => test(d)).reduce((s, [, a]) => s + a, 0);
  const y26 = sum(d => d.startsWith('2026')), y27 = sum(d => d.startsWith('2027')), all = sum(() => true);
  await p.goto(BASE + 'index.html');
  await p.evaluate((rows) => {
    localStorage.clear();
    localStorage.setItem('kakeibo.savings', JSON.stringify(rows.map(([date, amount], i) => ({ id: 's' + i, date, amount, memo: '', createdAt: date + 'T00:00:00Z' }))));
    localStorage.setItem('kakeibo.savingsGoal', '240000');
  }, data);
  const value = () => p.textContent('.summary-value');
  const rows = async () => p.$$eval('.chart-table tbody tr', els => els.map(e => [...e.children].map(c => c.textContent)));

  await p.goto(BASE + 'savings.html');
  await p.waitForTimeout(300);
  check('今年を開く', (await p.textContent('.month-label')) === '2027年');
  check('今年に貯めた金額', (await value()) === yen(y27), await value());
  check('これまでの合計', (await p.textContent('.savings-all-total')).includes(yen(all)));
  const goal = await p.textContent('.savings-goal-text');
  check('1年の目標は今年の分と比べる', goal.includes(yen(240000 - y27)) && goal.includes(`${Math.floor(y27 / 2400)}%`), goal);
  let r = await rows();
  check('表は1月から今月まで', r.length === 3 && r[0][0] === '1月' && r[0][2] === yen(20000) && r[1][2] === yen(40000) && r[2][2] === yen(y27), JSON.stringify(r));
  check('履歴は今年の分だけ', (await p.$$('.history-row')).length === 4);
  if (process.env.CHART_PATH) {
    const c = await p.evaluate(() => { const x = Chart.getChart(document.querySelector('.chart-box canvas')); return [x.data.labels.length, x.data.datasets[0].data]; });
    check('グラフは12か月分、先の月は線なし', c[0] === 12 && c[1][2] === y27 && c[1][3] === null, JSON.stringify(c));
  }
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/savings-year.png', fullPage: true });

  await p.click('[aria-label="前の年"]');
  await p.waitForTimeout(150);
  check('2026年に貯めた金額', (await value()) === yen(y26), await value());
  check('2026年末までの合計', (await p.textContent('.savings-all-total')) === `2026年末までの合計 ${yen(y26)}`);
  r = await rows();
  check('前の年は12月まで', r.length === 12 && r[11][2] === yen(y26));
  await p.reload();
  check('開き直しても同じ年', (await p.textContent('.month-label')) === '2026年');

  // 2026年を見ながら、2027年の日付で記録すると2027年が開く
  await p.fill('#savings-amount', '1000');
  await p.fill('#savings-date', '2027-03-15');
  await p.click('#savings-form button[type=submit]');
  await p.waitForTimeout(150);
  check('記録した年が開く', (await p.textContent('.month-label')) === '2027年' && (await value()) === yen(y27 + 1000), await value());
  await p.click('[aria-label="次の年"]');
  await p.waitForTimeout(150);
  check('来年は0円', (await value()) === '¥0' && (await p.textContent('main')).includes('2028年の貯金の記録はまだありません'));

  // これまで全部に切り替える
  const now = all + 1000;
  await p.click('#savings-view-all');
  await p.waitForTimeout(300);
  check('全部の合計', (await value()) === yen(now), await value());
  check('全部では年のボタンと1年の目標を出さない', !(await p.isVisible('.month-nav')) && !(await p.$('#goal-amount')));
  r = await rows();
  check('全部の表は2026年10月から今月まで', r.length === 6 && r[0][0] === '2026年10月' && r[2][2] === yen(y26) && r[5][2] === yen(now), JSON.stringify(r));
  check('全部の履歴', (await p.$$('.history-row')).length === 7);
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/savings-all.png' });
  await p.reload();
  check('開き直しても全部のまま', (await value()) === yen(now) && (await p.getAttribute('#savings-view-all', 'aria-checked')) === 'true');
  // 全部のまま、ほかの年の日付で記録しても全部のまま
  await p.fill('#savings-amount', '500');
  await p.fill('#savings-date', '2026-11-01');
  await p.click('#savings-form button[type=submit]');
  await p.waitForTimeout(150);
  check('記録しても全部のまま', (await value()) === yen(now + 500) && p.url().includes('view=all'), p.url());
  await p.click('#savings-view-year');
  await p.waitForTimeout(150);
  check('1年ごとに戻る（記録した年）', await p.isVisible('.month-nav') && await p.isVisible('#goal-amount') && (await value()) === yen(y26 + 500), await value());

  // ホーム
  await p.goto(BASE + 'index.html');
  const home = await p.textContent('.savings-text');
  check('ホームも今年の分', home.includes(`2027年は ${yen(y27 + 1000)}`) && home.includes(yen(240000 - y27 - 1000)) && home.includes(`合計は ${yen(all + 1500)}`), home);

  for (const w of [320, 390, 768, 1280]) {
    await p.setViewportSize({ width: w, height: 844 });
    for (const u of ['savings.html', 'savings.html?year=2026', 'savings.html?view=all', 'index.html']) {
      await p.goto(BASE + u);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(`はみ出しなし ${w} ${u}`, over <= 0, over);
    }
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
