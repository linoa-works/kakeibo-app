/* =========================================
   内訳画面
   ========================================= */

const TREND_MONTHS = 6; // カテゴリのシートで見せる推移の月数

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
  let sheetCategoryId = null; // シートで見ているカテゴリ
  const sheet = bottomSheet({
    onClose: () => {
      const id = sheetCategoryId;
      sheetCategoryId = null;
      // 閉じたら、押したカテゴリの行に戻る
      content.querySelector(`.legend-button[data-category="${id}"]`)?.focus({ preventScroll: true });
    },
  });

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
    content.replaceChildren(categoryCard(summary, categoryBox), paymentCard(summary), variableCard(summary));

    // グラフは画面に置いてから描く。輪のカテゴリを押しても、そのカテゴリのシートが出る
    const rows = Summary.byCategory(month);
    if (rows.length > 0) {
      const config = Charts.donutConfig(rows.map((row) => ({ label: row.category.name, amount: row.amount, color: Charts.cssVar(`--cat-${row.category.color}`) })));
      config.options.onClick = (event, elements) => {
        if (elements.length > 0) openCategory(rows[elements[0].index].category.id, null);
      };
      config.options.onHover = (event, elements) => {
        event.native.target.style.cursor = elements.length > 0 ? "pointer" : "";
      };
      categoryBox.draw(config);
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
    // 円グラフのまん中に、収入と支出の差額を出す（グラフが読めなかったときは消す）
    const center = h(
      "div",
      { class: "donut-center", "aria-hidden": "true" },
      h("span", { class: "donut-center-label" }, "収入 − 支出"),
      h("span", { class: "donut-center-value" + (summary.remain < 0 ? " is-minus" : "") }, Money.format(summary.remain)),
      h("span", { class: "donut-center-label" }, summary.remain < 0 ? "赤字です" : "黒字です")
    );
    Charts.whenReady(() => {}, () => center.remove());
    return h(
      "section",
      { class: "card" },
      title,
      balance,
      h("div", { class: "donut-wrap" }, chartBox.element, center),
      h(
        "ul",
        { class: "plain-list legend-list" },
        // 押すと、そのカテゴリだけの内訳がシートで出る
        rows.map((row) =>
          h(
            "li",
            {},
            h(
              "button",
              {
                type: "button",
                class: "line-row legend-button",
                "data-category": row.category.id,
                "aria-label": `${row.category.name} ${percent(row.amount, summary.expense)} ${Money.format(row.amount)}（押すと内訳を見られます）`,
                onclick: (event) => openCategory(row.category.id, event.currentTarget),
              },
              h("span", { class: "line-name" }, h("span", { class: "legend-mark", style: { "--dot": `var(--cat-${row.category.color})` }, "aria-hidden": "true" }), h("span", {}, row.category.name)),
              h("span", { class: "legend-values" }, h("span", { class: "legend-percent" }, percent(row.amount, summary.expense)), h("span", { class: "line-value" }, Money.format(row.amount)))
            )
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
      item("収入", summary.income, "", incomeSplit(summary)),
      item("支出", summary.expense, "", expenseSplit(summary)),
      item("差額", summary.remain, summary.remain < 0 ? "is-minus" : "is-diff")
    );
  }

  /* ---------- 支払い方法別の支出（棒は支出全体に対する割合） ---------- */
  function paymentCard(summary) {
    return h(
      "section",
      { class: "card" },
      h("h2", { class: "card-title" }, "支払い方法別の支出（変動費）"),
      paymentList(summary, true),
      summary.variableExpense > 0 ? h("p", { class: "note" }, "入力画面で記録した支出の合計です（固定費は入りません）。クレカ・電子マネーも、使った日に数えます。棒の長さは、この月の支出全体（固定費をふくむ）に対する割合です。") : null
    );
  }

  /* ---------- カテゴリのシート ----------
     この月の合計・前の月との差・6か月の推移・固定費・記録を出す */
  function openCategory(categoryId, trigger) {
    sheetCategoryId = categoryId;
    const category = Categories.find("expense", categoryId);
    const color = `--cat-${category.color}`;
    const summary = Summary.month(month);
    const records = Summary.sortNewest(summary.records.filter((r) => r.type === "expense" && r.categoryId === categoryId));
    const fixed = summary.fixedList.filter((item) => item.categoryId === categoryId);
    const trend = Summary.categoryTrend(categoryId, month, TREND_MONTHS);
    const total = trend[trend.length - 1].amount; // この月（記録＋固定費）
    const diff = total - trend[trend.length - 2].amount;
    const count = records.length + fixed.length;

    sheet.title.replaceChildren(h("span", { class: "sheet-category-mark", style: { "--dot": `var(${color})` }, "aria-hidden": "true" }), h("span", {}, category.name));
    const trendBox = Charts.box(`${category.name}の${TREND_MONTHS}か月の推移のグラフ`, "chart-box is-small");
    const diffText = diff === 0 ? "前の月と同じ" : `前の月より ${diff > 0 ? "+" : "−"}${Money.format(Math.abs(diff))}`;
    const parts = [
      h(
        "div",
        { class: "day-sheet-total" },
        h("span", { class: "balance-label" }, `${Month.label(month)}の合計`),
        h("span", { class: "day-sheet-amount" }, Money.format(total)),
        h("span", { class: "note is-tight" }, `支出の${percent(total, summary.expense)}・${count}件`)
      ),
      h("p", { class: "sheet-compare" + (diff > 0 ? " is-up" : "") }, diffText),
      h("h3", { class: "sheet-section" }, `${TREND_MONTHS}か月の推移`),
      trendBox.element,
      chartTable(
        `${category.name}の推移`,
        ["月", category.name],
        trend.map((row) => [Month.label(row.ym), Money.format(row.amount)])
      ),
      fixed.length > 0
        ? [
            h("h3", { class: "sheet-section" }, "固定費"),
            h("ul", { class: "plain-list" }, fixed.map((item) => h("li", { class: "line-row" }, fixedCostName(item), h("span", { class: "line-value" }, item.needsAmount ? "まだ入っていません" : Money.format(item.amount))))),
          ]
        : null,
      records.length > 0 ? [h("h3", { class: "sheet-section" }, "記録（押すと修正できます）"), h("div", { class: "record-list" }, records.map(categoryRecordRow))] : null,
    ];
    sheet.body.replaceChildren(...parts.flat().filter(Boolean));
    sheet.open(trigger);
    sheet.body.scrollTop = 0;

    // 推移のグラフ（この月だけカテゴリの色にする）
    const config = Charts.seriesConfig("bar", trend.map((row) => Month.shortLabel(row.ym)), trend.map((row) => row.amount), category.name);
    config.data.datasets[0].backgroundColor = trend.map((row, i) => (i === trend.length - 1 ? Charts.cssVar(color) : Charts.cssVar("--color-chart")));
    trendBox.draw(config);
  }

  // シートの記録の1行（カテゴリ名はくり返さず、メモを大きく出す）
  function categoryRecordRow(record) {
    return h(
      "a",
      { class: "record-row", href: `input.html?id=${encodeURIComponent(record.id)}`, "aria-label": `${DateUtil.short(record.date)} ${record.memo || "メモなし"} ${Money.signed(record.amount, record.type)}（修正する）` },
      h("span", { class: "record-date" }, DateUtil.short(record.date)),
      h(
        "span",
        { class: "record-main" },
        h("span", { class: "record-title" }, h("span", { class: "record-category" + (record.memo ? "" : " is-empty") }, record.memo || "メモなし")),
        h("span", { class: "record-sub is-flat" }, Payments.name(record.payment))
      ),
      h("span", { class: "record-amount" }, Money.signed(record.amount, record.type))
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
