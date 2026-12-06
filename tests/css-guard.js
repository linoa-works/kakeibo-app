// テスト：tests/run.sh から動かす（架空のデータだけを使う）
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const CHART_PATH = process.env.CHART_PATH || '';
const APP_DIR = require('path').join(__dirname, '..') + '/';
// CSS の大事な部分が消えていないか（見た目の消えすぎを防ぐ）
const fs = require('fs');
const css = fs.readFileSync(APP_DIR + 'css/style.css', 'utf8');
const need = ['.snapshot-row {', '.edit-banner {', '.dialog-panel {', '.dialog-amount {', '.amount-button {', '.fixed-warning {', '.check-field {', '.day-sheet-panel {', '.sticker {', '.cal-cell {', '.bottom-nav {', '#categories {', '.summary-card {', '.chip {', '.toast {'];
const missing = need.filter((s) => !css.includes('\n' + s));
console.log(missing.length ? 'NG 消えているCSS: ' + missing.join(' ') : 'OK 大事なCSSはすべてある');
