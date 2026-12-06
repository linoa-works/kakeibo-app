/* =========================================
   内訳画面
   ========================================= */

const TREND_MONTHS = 6; // 光熱費の推移で見せる月数
const TREND_CATEGORY_ID = "utility"; // 推移を見せるカテゴリ（光熱費）

// 変動費の一覧の並べ方（ボタンを押すたびに次へ）
const SORTS = [
  { id: "newest", label: "新しい順 ↓" },
  { id: "oldest", label: "古い順 ↑" },
  { id: "amount", label: "金額が大きい順" },
];

document.addEventListener("DOMContentLoaded", () => {
  const main = document.getElementById("breakdown");
  const content = h("div", { class: "stack" });
  let month = monthFromParam();
  let sortIndex = 0;

  main.append(
    monthNav(month, (ym) => {
      month = ym;
      render();
    }),
    content
  );
  render();

  function render() {
    const summary = Summary.month(month);
    const categoryBox = Charts.box(`${Month.label(month)}のカテゴリ別の支出のグラフ`, "chart-box is-donut");
    const trendBox = Charts.box(`光熱費の${TREND_MONTHS}か月の推移のグラフ`);
    const trend = Summary.categoryTrend(TREND_CATEGORY_ID, month, TREND_MONTHS);
    const hasTrend = trend.some((row) => row.amount > 0);

    content.replaceChildren(categoryCard(summary, categoryBox), paymentCard(summary), trendCard(trend, trendBox, hasTrend), variableCard(summary));

    // グラフは画面に置いてから描く
    const rows = Summary.byCategory(month);
    if (rows.length > 0) {
      categoryBox.draw(Charts.donutConfig(rows.map((row) => ({ label: row.category.name, amount: row.amount, color: Charts.cssVar(`--cat-${row.category.color}`) }))));
    }
    if (hasTrend) {
      trendBox.draw(Charts.seriesConfig("bar", trend.map((row) => Month.shortLabel(row.ym)), trend.map((row) => row.amount), "光熱費"));
    }
  }

  /* ---------- カテゴリ別内訳 ---------- */
  function categoryCard(summary, chartBox) {
    const rows = Summary.byCategory(month);
    const title = h("h2", { class: "card-title" }, `カテゴリ別内訳（支出 ${Money.format(summary.expense)}）`);
    const balance = balanceRow(summary);
    if (rows.length === 0) {
      return h("section", { class: "card" }, title, balance, h("p", { class: "note" }, "この月の支出はまだありません。"));
    }
    const fixedNames = summary.fixedList.map((item) => item.name);
    // 円グラフのまん中に、収入と支出の差額を出す（グラフが読めないときは出さない）
    const center = Charts.isReady()
      ? h(
          "div",
          { class: "donut-center", "aria-hidden": "true" },
          h("span", { class: "donut-center-label" }, "収入 − 支出"),
          h("span", { class: "donut-center-value" + (summary.remain < 0 ? " is-minus" : "") }, Money.format(summary.remain)),
          h("span", { class: "donut-center-label" }, summary.remain < 0 ? "赤字です" : "黒字です")
        )
      : null;
    return h(
      "section",
      { class: "card" },
      title,
      fixedNames.length > 0 ? h("p", { class: "note is-tight" }, `固定費（${fixedNames.join("・")}）も毎月自動で含まれています。`) : null,
      balance,
      h("div", { class: "donut-wrap" }, chartBox.element, center),
      h(
        "ul",
        { class: "plain-list legend-list" },
        rows.map((row) =>
          h(
            "li",
            { class: "line-row" },
            h("span", { class: "line-name" }, h("span", { class: "legend-mark", style: { "--dot": `var(--cat-${row.category.color})` }, "aria-hidden": "true" }), h("span", {}, row.category.name)),
            h("span", { class: "legend-values" }, h("span", { class: "legend-percent" }, percent(row.amount, summary.expense)), h("span", { class: "line-value" }, Money.format(row.amount)))
          )
        )
      )
    );
  }

  // 収入・支出・差額を横にならべる
  function balanceRow(summary) {
    const item = (label, amount, className = "", extra = null) => h("div", { class: "balance-item " + className }, h("span", { class: "balance-label" }, label), h("span", { class: "balance-value" }, Money.format(amount)), extra);
    return h(
      "div",
      { class: "balance-row" },
      item("収入", summary.income),
      item("支出", summary.expense),
      ...expenseSplitBoxes(summary, "balance-item", "balance-label", "balance-value"),
      item("差額", summary.remain, summary.remain < 0 ? "is-minus" : "is-diff")
    );
  }

  /* ---------- 支払い方法別の支出（棒は支出全体に対する割合） ---------- */
  function paymentCard(summary) {
    return h(
      "section",
      { class: "card" },
      h("h2", { class: "card-title" }, "支払い方法別の支出"),
      paymentList(summary, true),
      summary.variableExpense > 0 ? h("p", { class: "note" }, "固定費はここには入りません。棒の長さは、この月の支出全体（固定費をふくむ）に対する割合です。") : null
    );
  }

  /* ---------- 光熱費の推移 ---------- */
  function trendCard(trend, chartBox, hasTrend) {
    const title = h("h2", { class: "card-title" }, "光熱費の推移");
    if (!hasTrend) {
      return h("section", { class: "card" }, title, h("p", { class: "note" }, "光熱費の記録がまだありません。電気・ガス・水道代を「光熱費」カテゴリで記録すると、ここに推移が出ます。"));
    }
    return h(
      "section",
      { class: "card" },
      title,
      h("p", { class: "note is-tight" }, `${Month.label(trend[0].ym)}〜${Month.label(month)}`),
      chartBox.element,
      chartTable(
        "光熱費の推移",
        ["月", "光熱費"],
        trend.map((row) => [Month.label(row.ym), Money.format(row.amount)])
      )
    );
  }

  /* ---------- 変動費の一覧 ---------- */
  function variableCard(summary) {
    const sort = SORTS[sortIndex];
    const expenses = summary.records.filter((r) => r.type === "expense");
    let sorted = Summary.sortNewest(expenses);
    if (sort.id === "oldest") sorted = sorted.reverse();
    if (sort.id === "amount") sorted = [...sorted].sort((a, b) => b.amount - a.amount);

    const sortButton = h(
      "button",
      {
        class: "chip-button",
        type: "button",
        "aria-label": `並べ方：${sort.label}（押すと変わります）`,
        onclick: () => {
          sortIndex = (sortIndex + 1) % SORTS.length;
          render();
          document.querySelector("#variable-sort").focus();
        },
        id: "variable-sort",
      },
      sort.label
    );
    return h(
      "section",
      { class: "card" },
      h("div", { class: "card-head" }, h("h2", { class: "card-title" }, "変動費の一覧（固定費を除く）"), expenses.length > 1 ? sortButton : null),
      expenses.length === 0 ? h("p", { class: "note" }, "この月の支出の記録はまだありません。") : h("div", { class: "record-list" }, sorted.map(recordRow)),
      expenses.length > 0 ? h("p", { class: "note" }, `${expenses.length}件・合計 ${Money.format(summary.variableExpense)}。記録を押すと、修正・削除ができます。`) : null
    );
  }

  // 割合（四捨五入。0.5%未満は「1%未満」）
  function percent(amount, total) {
    if (total <= 0) return "0%";
    const value = (amount / total) * 100;
    return value < 0.5 ? "1%未満" : `${Math.round(value)}%`;
  }
});
