/* =========================================
   アプリの設定（人によって変わる値はここにまとめる）
   色は css/style.css の :root にある「--cat-○○」を名前で指定します。
   ========================================= */
const APP_CONFIG = {
  appName: "家計簿",
  // アプリの版。main に入れて公開するたびに上げる（上がると、開いたときに自動の控えを取る）
  version: "1.20.0",
  // アプリ名の下に出す、小さな英字
  appSubtitle: "money diary",

  // 1回に入力できる金額の上限（円）
  maxAmount: 99999999,

  // この日数バックアップを書き出していないと、ホームでお知らせする
  backupReminderDays: 30,

  // カレンダーの週の始まり（0：日曜 ／ 1：月曜）
  weekStartsOn: 0,

  // 家計簿をつけはじめた日。これより前の日は、カレンダーで「データなし」にする（シールを貼らず、NMDにも数えない）
  startDate: "2026-12-01",

  // ノーマネーデー（お金を使わなかった日）のシール。id は保存に使うので、あとから変えない
  // 絵は js/stickers.js にある
  stickers: [
    { id: "nmd", name: "NMD" },
    { id: "tulip", name: "チューリップ" },
    { id: "littleFlower", name: "小花" },
    { id: "daisy", name: "デイジー" },
    { id: "flowerPot", name: "植木鉢" },
    { id: "bunny", name: "うさぎ" },
    { id: "chick", name: "ひよこ" },
    { id: "bear", name: "くま" },
    { id: "cat", name: "ねこ" },
    { id: "shortcake", name: "ケーキ" },
    { id: "donut", name: "ドーナツ" },
    { id: "muffin", name: "マフィン" },
    { id: "pudding", name: "プリン" },
    { id: "latte", name: "カフェラテ" },
    { id: "creamSoda", name: "ソーダ" },
    { id: "tea", name: "紅茶" },
    // since：この日からおまかせの候補に入る（前の日のおまかせのシールが変わらないように）
    { id: "twinTulip", name: "チューリップ2", since: "2026-12-09" },
    { id: "sprig", name: "青い小花", since: "2026-12-09" },
    { id: "starFlower", name: "星の花", since: "2026-12-09" },
    { id: "bellFlower", name: "すずらん", since: "2026-12-09" },
    { id: "berryBranch", name: "木の実", since: "2026-12-09" },
  ],

  // 支出のカテゴリ（id は保存に使うので、あとから変えない）
  // use：どこで選べるか。"variable"＝入力画面（変動費）だけ、"fixed"＝固定費だけ、"both"＝両方
  // monthly：固定費にしたとき、最初から「毎月金額が変わる」にしておく（光熱費・水道代・税金）
  expenseCategories: [
    { id: "food", name: "食費", color: "food", use: "variable" },
    { id: "eatout", name: "外食", color: "eatout", use: "variable" },
    { id: "transport", name: "交通費", color: "transport", use: "variable" },
    { id: "commute", name: "定期代", color: "commute", use: "fixed" },
    { id: "beauty", name: "美容", color: "beauty", use: "variable" },
    { id: "oshi", name: "推し活", color: "oshi", use: "variable" },
    { id: "shopping", name: "買い物", color: "shopping", use: "variable" },
    { id: "clothes", name: "衣服費", color: "clothes", use: "variable" },
    { id: "daily", name: "日用品", color: "daily", use: "variable" },
    { id: "rent", name: "家賃", color: "rent", use: "fixed" },
    { id: "utility", name: "光熱費", color: "utility", use: "both", monthly: true },
    { id: "water", name: "水道代", color: "water", use: "fixed", monthly: true },
    // 国保・住民税など。払う月が決まっているので、払った月だけ金額を入れる
    { id: "tax", name: "税金", color: "tax", use: "fixed", monthly: true },
    { id: "medical", name: "医療", color: "medical", use: "variable" },
    { id: "social", name: "交際費", color: "social", use: "variable" },
    { id: "entertainment", name: "娯楽費", color: "entertainment", use: "variable" },
    { id: "souvenir", name: "お土産", color: "souvenir", use: "variable" },
    { id: "invest", name: "投資", color: "invest", use: "fixed" },
    { id: "subscription", name: "サブスク", color: "subscription", use: "fixed" },
    { id: "advanceTransport", name: "立替交通費", color: "advance-transport", use: "variable" },
    { id: "advanceFood", name: "立替食費", color: "advance-food", use: "variable" },
    { id: "otherExpense", name: "その他", color: "other", use: "variable" },
  ],

  // 固定費のカテゴリを出す順番
  fixedCategoryOrder: ["rent", "commute", "utility", "water", "tax", "invest", "subscription"],

  // 収入のカテゴリ
  // withholding: true …… 報酬から税金が引かれて（源泉徴収されて）振り込まれる収入。入力画面に「源泉徴収された税金」の欄を出す
  // advanceBack: true …… 立て替えたお金の戻りがまざる収入。入力画面に「うち立替の戻り分」の欄を出す
  incomeCategories: [
    { id: "salary", name: "給料", color: "salary", withholding: true },
    { id: "dosa", name: "DOSA", color: "dosa" },
    { id: "advanceCommission", name: "立替+歩合", color: "advance-commission", advanceBack: true },
    // 賞与は選べなくした（hidden）。前に記録したものの表示のために残している
    { id: "bonus", name: "賞与", color: "bonus", hidden: true },
    { id: "side", name: "副業", color: "side" },
    { id: "extra", name: "臨時収入", color: "extra" },
    { id: "otherIncome", name: "その他", color: "other" },
  ],

  // 支払い方法（入力画面で選ぶもの）。id は保存に使うので、あとから変えない
  payments: [
    { id: "cash", name: "現金" },
    { id: "credit", name: "クレカ" },
    { id: "emoney", name: "電子マネー" },
  ],

  // 固定費の支払い方法（表示するだけで、支払い方法別の集計には入れない）
  fixedPayments: [
    { id: "bank", name: "口座引き落とし" },
    { id: "credit", name: "クレカ" },
    { id: "emoney", name: "電子マネー" },
    { id: "cash", name: "現金" },
  ],

  // 固定費を新しく追加するときに、最初に選ばれている支払い方法
  defaultFixedPayment: "bank",
};
