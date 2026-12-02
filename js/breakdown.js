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

    content.replaceChildren(categoryCard(summary, categoryBox), calendarCard(summary), paymentCard(summary), trendCard(trend, trendBox, hasTrend), variableCard(summary));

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
    const item = (label, amount, className = "") => h("div", { class: "balance-item " + className }, h("span", { class: "balance-label" }, label), h("span", { class: "balance-value" }, Money.format(amount)));
    return h(
      "div",
      { class: "balance-row" },
      item("収入", summary.income),
      item("支出", summary.expense),
      item("差額", summary.remain, summary.remain < 0 ? "is-minus" : "is-diff")
    );
  }

  /* ---------- 使った日・使わなかった日のカレンダー ---------- */
  function calendarCard(summary) {
    const days = Summary.dailyExpense(month);
    const today = DateUtil.today();
    const [year, mon] = month.split("-").map(Number);
    const dayCount = new Date(year, mon, 0).getDate();
    const dateOf = (d) => `${month}-${String(d).padStart(2, "0")}`;

    // 今日までの日（未来の日は数えない）
    const pastDays = [];
    for (let d = 1; d <= dayCount; d++) if (dateOf(d) <= today) pastDays.push(dateOf(d));
    const spentDays = pastDays.filter((date) => days[date]).length;
    const noSpendDays = pastDays.length - spentDays;

    // 今日（または月末）から、さかのぼって何日続けて使っていないか
    let streak = 0;
    for (let i = pastDays.length - 1; i >= 0 && !days[pastDays[i]]; i--) streak++;

    // 選んだ日（はじめは、今月なら今日）
    let selected = month === Month.current() ? today : null;
    const grid = h("div", { class: "calendar-grid", role: "group", "aria-label": `${Month.label(month)}のカレンダー` });
    const detail = h("div", { class: "calendar-detail" });

    const level = (amount) => 1 + APP_CONFIG.calendarLevels.filter((limit) => amount >= limit).length;
    const shortYen = (amount) => (amount >= 10000 ? `${(amount / 10000).toLocaleString("ja-JP", { maximumFractionDigits: 1 })}万` : amount.toLocaleString("ja-JP"));

    function drawGrid() {
      const weekNames = ["日", "月", "火", "水", "木", "金", "土"];
      const start = APP_CONFIG.weekStartsOn;
      const head = [];
      for (let i = 0; i < 7; i++) {
        const w = (start + i) % 7;
        head.push(h("span", { class: "calendar-week" + (w === 0 ? " is-sunday" : w === 6 ? " is-saturday" : ""), "aria-hidden": "true" }, weekNames[w]));
      }
      const blanks = (new Date(year, mon - 1, 1).getDay() - start + 7) % 7;
      const cells = [];
      for (let i = 0; i < blanks; i++) cells.push(h("span", { class: "calendar-cell is-blank", "aria-hidden": "true" }));
      for (let d = 1; d <= dayCount; d++) {
        const date = dateOf(d);
        const info = days[date];
        const isFuture = date > today;
        const w = new Date(year, mon - 1, d).getDay();
        let className = "calendar-cell";
        let label = `${mon}月${d}日`;
        if (info) {
          className += ` is-spent level-${level(info.amount)}`;
          label += ` 支出 ${Money.format(info.amount)}（${info.count}件）`;
        } else if (!isFuture) {
          className += " is-no-spend";
          label += " 使わなかった日";
        } else {
          className += " is-future";
        }
        if (date === today) className += " is-today";
        if (date === selected) className += " is-selected";
        cells.push(
          h(
            "button",
            { type: "button", class: className, "aria-label": label, "aria-pressed": String(date === selected), onclick: () => { selected = date; drawGrid(); drawDetail(); } },
            h("span", { class: "calendar-day" + (w === 0 ? " is-sunday" : w === 6 ? " is-saturday" : "") }, d),
            info ? h("span", { class: "calendar-amount" }, shortYen(info.amount)) : !isFuture ? h("span", { class: "calendar-mark", "aria-hidden": "true" }, "○") : null
          )
        );
      }
      grid.replaceChildren(h("div", { class: "calendar-row is-head" }, head), h("div", { class: "calendar-days" }, cells));
    }

    function drawDetail() {
      if (!selected) {
        detail.replaceChildren(h("p", { class: "note" }, "日にちを押すと、その日の記録が見られます。"));
        return;
      }
      const [, m, d] = selected.split("-").map(Number);
      const list = Summary.sortNewest(Records.inMonth(month).filter((r) => r.type === "expense" && r.date === selected));
      const title = h("h3", { class: "card-subtitle" }, `${m}月${d}日の支出`);
      if (list.length === 0) {
        detail.replaceChildren(title, h("p", { class: "note is-tight" }, selected > today ? "まだ先の日です。" : "この日はお金を使っていません。"));
        return;
      }
      detail.replaceChildren(
        title,
        h("div", { class: "record-list" }, list.map(recordRow)),
        h("p", { class: "note" }, `${list.length}件・合計 ${Money.format(days[selected].amount)}`)
      );
    }

    drawGrid();
    drawDetail();

    const limits = APP_CONFIG.calendarLevels.map((n) => Money.format(n));
    return h(
      "section",
      { class: "card" },
      h("h2", { class: "card-title" }, "使った日カレンダー"),
      pastDays.length === 0
        ? h("p", { class: "note is-tight" }, "まだ先の月です。")
        : h(
            "div",
            { class: "calendar-stats" },
            h("div", { class: "calendar-stat is-spent" }, h("span", { class: "balance-label" }, "使った日"), h("span", { class: "balance-value" }, `${spentDays}日`)),
            h("div", { class: "calendar-stat is-no-spend" }, h("span", { class: "balance-label" }, "使わなかった日"), h("span", { class: "balance-value" }, `${noSpendDays}日`))
          ),
      streak >= 2 && month === Month.current() ? h("p", { class: "calendar-streak" }, `今日まで${streak}日続けて、お金を使っていません`) : null,
      grid,
      h(
        "div",
        { class: "calendar-legend" },
        h("span", { class: "legend-item" }, h("span", { class: "legend-chip is-no-spend" }, "○"), "使わなかった日"),
        h("span", { class: "legend-item" }, h("span", { class: "legend-chip level-1" }), h("span", { class: "legend-chip level-2" }), h("span", { class: "legend-chip level-3" }), `使った日（${limits[0]}・${limits[1]}以上で濃く）`)
      ),
      detail,
      h("p", { class: "note" }, "記録した支出で数えます。固定費は日にちがないので入りません。")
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
