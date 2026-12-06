// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
// 祝日の計算を、内閣府の一覧（2025〜2027年）と比べる
const fs = require('fs');
eval(fs.readFileSync(APP_DIR + 'js/holidays.js', 'utf8') + '; global.Holidays = Holidays;');
const expected = {
  2025: '01-01 01-13 02-11 02-23 02-24 03-20 04-29 05-03 05-04 05-05 05-06 07-21 08-11 09-15 09-23 10-13 11-03 11-23 11-24',
  2026: '01-01 01-12 02-11 02-23 03-20 04-29 05-03 05-04 05-05 05-06 07-20 08-11 09-21 09-22 09-23 10-12 11-03 11-23',
  2027: '01-01 01-11 02-11 02-23 03-21 03-22 04-29 05-03 05-04 05-05 07-19 08-11 09-20 09-23 10-11 11-03 11-23',
};
let ok = true;
for (const [y, list] of Object.entries(expected)) {
  const got = Object.keys(Holidays.ofYear(Number(y))).map((d) => d.slice(5)).sort().join(' ');
  const same = got === list;
  ok = ok && same;
  console.log(`${same ? 'OK ' : 'NG '} ${y}年`, same ? '' : `\n  計算: ${got}\n  正解: ${list}`);
}
console.log('名前の例:', Holidays.name('2026-09-22'), Holidays.name('2026-05-06'), Holidays.name('2026-12-23'));
