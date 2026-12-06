// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
// HTML の ?v= が、config.js の version と同じか
const fs = require('fs');
const dir = APP_DIR + '';
const v = fs.readFileSync(dir + 'js/config.js', 'utf8').match(/version: "([^"]+)"/)[1];
const bad = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html'))) {
  const s = fs.readFileSync(dir + f, 'utf8');
  const refs = [...s.matchAll(/(?:href|src)="((?:css|js)\/[^"]+)"/g)].map((m) => m[1]);
  refs.filter((r) => !r.endsWith('?v=' + v)).forEach((r) => bad.push(f + ': ' + r));
}
console.log(bad.length ? 'NG 版がそろっていない: ' + bad.join(' / ') : `OK すべて ?v=${v}`);
