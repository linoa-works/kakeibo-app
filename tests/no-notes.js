// テスト：しくみの注意書きを画面に出さない・はみ出しがない（tests/run.sh から動かす。架空のデータだけを使う）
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
  await p.goto(BASE + 'index.html');
  await p.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('kakeibo.records', JSON.stringify([{ id: 'r1', type: 'expense', date: '2026-12-05', amount: 1200, categoryId: 'food', payment: 'cash', memo: '' }]));
    localStorage.setItem('kakeibo.fixedCosts', JSON.stringify([{ id: 'f1', name: '家賃', amount: 50000, categoryId: 'rent', payment: 'bank', monthly: false, amounts: {}, from: '2026-12', until: null }]));
  });
  const words = ['自動で含まれます', '二重に数え', '棒の長さは', '1回だけ数えます', '日にちを押すと', '記録を押すと'];
  for (const u of ['index.html?month=2026-12', 'input.html', 'breakdown.html?month=2026-12', 'calendar.html?month=2026-12']) {
    for (const w of [390, 768, 1280]) {
      await p.setViewportSize({ width: w, height: 844 });
      await p.goto(BASE + u);
      const text = await p.textContent('main');
      check(`注意書きなし ${w} ${u}`, text.length > 20 && !words.some(x => text.includes(x)), words.filter(x => text.includes(x)).join());
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(`はみ出しなし ${w} ${u}`, over <= 0, over);
      if (w === 390 && u.startsWith('index') && process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/no-notes.png', fullPage: true });
    }
  }
  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし'); await b.close();
})();
