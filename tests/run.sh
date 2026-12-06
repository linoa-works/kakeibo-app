#!/usr/bin/env bash
# =========================================
# テストをまとめて動かす（アプリには入らない、確認用）
# 使い方：bash tests/run.sh
# 成功した行は出さず、失敗（NG）とエラーだけを出す。全部通れば最後に1行だけ出る。
# スクリーンショットは SHOTS（なければ一時フォルダ）に保存される。
# =========================================
cd "$(dirname "$0")/.." || exit 1

# グラフのライブラリ（Chart.js）を、確認用に一度だけ用意する（アプリはCDNから読むので関係ない）
CACHE="tests/.cache"
mkdir -p "$CACHE"
if [ ! -f "$CACHE/chart.umd.js" ]; then
  (cd "$CACHE" && npm pack chart.js@4.4.1 --silent >/dev/null 2>&1 \
    && tar xzf chart.js-4.4.1.tgz --strip-components=2 package/dist/chart.umd.js \
    && rm -f chart.js-4.4.1.tgz) \
    || echo "（Chart.js を用意できなかったので、グラフを描く確認だけ失敗します）"
fi
if [ -f "$CACHE/chart.umd.js" ]; then export CHART_PATH="$PWD/$CACHE/chart.umd.js"; fi
export SHOTS="${SHOTS:-$(mktemp -d)}"

# アプリを動かす小さなサーバー
python3 -m http.server 8765 >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
sleep 1

fail=0
for t in tests/*.js; do
  out=$(timeout 180 node "$t" 2>&1)
  bad=$(echo "$out" | grep -E "^NG|^ERRORS: [^な]|Error|^  |^pageerror|^console")
  if [ -n "$bad" ]; then
    echo "■ $t"
    echo "$bad"
    fail=1
  fi
done

if [ "$fail" = 0 ]; then echo "すべてのテストが通りました（スクリーンショット：$SHOTS）"; fi
exit "$fail"
