// テスト：前の版の画面が端末に残っていたら、新しい版で開き直す（tests/run.sh から動かす。架空のデータだけを使う）
// 画面を10分覚えさせるサーバー（GitHub Pages と同じ）を自分で用意して、更新のようすをまねする
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const DIR = path.join(__dirname, '..');
const OLD = fs.readFileSync(DIR + '/js/config.js', 'utf8').match(/version: "([^"]+)"/)[1];
const NEW = '99.0.0';
let updated = false, htmlCount = 0;
const server = http.createServer((req, res) => {
  const file = path.join(DIR, new URL(req.url, 'http://x').pathname);
  if (!file.startsWith(DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(file);
  if (updated && /\.html$|config\.js$/.test(file)) body = body.toString().split(OLD).join(NEW);
  if (file.endsWith('.html')) htmlCount++;
  const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'max-age=600' });
  res.end(body);
});
(async () => {
  await new Promise(r => server.listen(0, r));
  const BASE = `http://localhost:${server.address().port}/`;
  const res = [], errors = [];
  const check = (n, ok, d = '') => res.push(`${ok ? 'OK ' : 'NG '} ${n} ${d}`);
  // route を使うと端末の覚え（キャッシュ）が止まるので、外のサイトは名前を引けないようにして止める
  const b = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] });
  const p = await (await b.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } })).newPage();
  p.on('pageerror', e => errors.push(e.message));
  const version = () => p.evaluate(() => APP_CONFIG.version);
  const stored = () => p.evaluate(() => AppStorage.load('appVersion', null));

  // 更新の前に、内訳・貯金・カレンダーを開いておく（端末が前の版を覚える）
  for (const u of ['breakdown.html', 'savings.html?month=2026-11&surplus=1', 'calendar.html', 'fixed-costs.html']) await p.goto(BASE + u);
  check('はじめは前の版', (await version()) === OLD);
  updated = true;
  await p.goto(BASE + 'input.html');
  check('入力は新しい版', (await version()) === NEW && (await stored()) === NEW);

  await p.goto(BASE + 'breakdown.html');
  await p.waitForFunction((v) => APP_CONFIG.version === v, NEW, { timeout: 5000 }).catch(() => {});
  check('内訳は新しい版で開き直す', (await version()) === NEW, await version());
  await p.goto(BASE + 'savings.html?month=2026-11&surplus=1');
  await p.waitForFunction((v) => APP_CONFIG.version === v, NEW, { timeout: 5000 }).catch(() => {});
  check('貯金も開き直す', (await version()) === NEW, await version());

  // 入力をはじめていたら、開き直さない
  await p.goto(BASE + 'fixed-costs.html', { waitUntil: 'commit' });
  await p.evaluate(() => new Promise(r => { const t = () => { dispatchEvent(new Event('keydown')); r(); }; document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', t) : t(); }));
  await p.waitForTimeout(600);
  check('入力中は開き直さない', (await version()) === OLD, await version());
  check('前の版で開いても、版の記録は前にもどらない', (await stored()) === NEW);

  // サーバーにも新しい版がないときは、何度も開き直さない
  updated = false; htmlCount = 0;
  await p.goto(BASE + 'backup.html');
  await p.waitForTimeout(800);
  check('くり返し開き直さない', htmlCount <= 2, htmlCount);
  check('そのまま使える', (await p.textContent('main')).includes('バックアップ'));

  console.log(res.join('\n')); console.log('ERRORS:', errors.join('\n') || 'なし');
  await b.close(); server.close();
})();
