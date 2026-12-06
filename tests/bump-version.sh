#!/usr/bin/env bash
# =========================================
# アプリの版を上げる（main に入れる前に使う）
# 使い方：bash tests/bump-version.sh 1.14.0
# js/config.js の version と、すべての HTML の ?v= をそろえて書きかえる。
# =========================================
cd "$(dirname "$0")/.." || exit 1
NEW="$1"
if ! [[ "$NEW" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "版の番号を「1.14.0」のような形で指定してください"
  exit 1
fi
OLD=$(sed -n 's/^  version: "\([0-9.]*\)",/\1/p' js/config.js)
sed -i "s/^  version: \"$OLD\",/  version: \"$NEW\",/" js/config.js
sed -i "s/?v=$OLD/?v=$NEW/g" ./*.html
echo "版を $OLD → $NEW にしました"
