/* =========================================
   ホーム画面
   ========================================= */

document.addEventListener("DOMContentLoaded", () => {
  const main = document.getElementById("home");
  const content = h("div", { class: "stack" });
  let showAll = false;

  const render = (ym) => {
    const summary = Summary.month(ym);
    content.replaceChildren(
      backupReminder(),
      summaryCard(summary),
      h("a", { class: "primary-button", href: "input.html" }, "＋ 支出・収入を入力する"),
      fixedCard(summary, ym),
      paymentCard(summary),
      savingsCard(),
      recentCard(summary, () => {
        showAll = true;
        render(ym);
      })
    );
  };

  const initial = monthFromParam();
  main.append(
    monthNav(initial, (ym) => {
      showAll = false;
      render(ym);
    }),
    content
  );
  render(initial);

  /* ---------- この月の残り ---------- */
  function summaryCard(summary) {
    const isPlus = summary.remain >= 0;
    const status = summary.income === 0 && summary.expense === 0 ? "まだ記録がありません" : isPlus ? "黒字です" : "赤字です";
    return h(
      "section",
      { class: "summary-card", "aria-label": "この月の残り" },
      h("p", { class: "summary-label" }, "この月の残り（収入 − 支出）"),
      h("p", { class: "summary-value" }, Money.format(summary.remain)),
      h("p", { class: "summary-status" + (isPlus ? "" : " is-minus") }, status, isPlus && summary.remain > 0 ? icon("sparkle", "sparkle") : null),
      h(
        "div",
        { class: "summary-boxes" },
        h("div", { class: "summary-box" }, h("span", { class: "summary-box-label" }, "収入"), h("span", { class: "summary-box-value" }, Money.format(summary.income))),
        h("div", { class: "summary-box" }, h("span", { class: "summary-box-label" }, "支出"), h("span", { class: "summary-box-value" }, Money.format(summary.expense)))
      )
    );
  }

  /* ---------- 固定費 ---------- */
  function fixedCard(summary, ym) {
    const head = h("div", { class: "card-head" }, h("h2", { class: "card-title" }, "固定費（毎月自動）"), h("a", { class: "chip-button", href: `fixed-costs.html?month=${ym}` }, "編集する"));
    if (summary.fixedList.length === 0) {
      return h(
        "section",
        { class: "card" },
        head,
        h("p", { class: "note" }, "家賃やサブスクなど、毎月同じ金額の支出を登録すると、入力しなくても毎月の支出に自動で入ります。")
      );
    }
    return h(
      "section",
      { class: "card" },
      head,
      h(
        "ul",
        { class: "plain-list" },
        summary.fixedList.map((item) => {
          const category = Categories.find("expense", item.categoryId);
          return h("li", { class: "line-row" }, h("span", { class: "line-name" }, categoryDot(category), h("span", {}, item.name)), h("span", { class: "line-value" }, Money.format(item.amount)));
        })
      ),
      h("div", { class: "line-row is-total" }, h("span", {}, "固定費合計"), h("span", { class: "line-value" }, Money.format(summary.fixedTotal))),
      h("p", { class: "note" }, "毎月、入力しなくても支出と残高に自動で含まれます。通常の記録とは別なので、二重に数えることはありません。")
    );
  }

  /* ---------- 支払い方法別の支出 ---------- */
  function paymentCard(summary) {
    const used = APP_CONFIG.payments.filter((payment) => summary.byPayment[payment.id] > 0);
    return h(
      "section",
      { class: "card" },
      h("h2", { class: "card-title" }, "支払い方法別の支出"),
      used.length === 0
        ? h("p", { class: "note" }, "この月の支出の記録はまだありません。")
        : h(
            "ul",
            { class: "plain-list" },
            used.map((payment) => h("li", { class: "line-row" }, h("span", {}, payment.name), h("span", { class: "line-value" }, Money.format(summary.byPayment[payment.id]))))
          ),
      h("p", { class: "note" }, "クレカ・電子マネーも現金と同じ扱いです。使った日に支出として数えるので、後の引き落としで二重に数えることはありません。固定費はここには入りません。")
    );
  }

  /* ---------- 貯金 ---------- */
  function savingsCard() {
    const total = Savings.total();
    const goal = Savings.goal();
    const text = goal ? `現在 ${Money.format(total)} 貯まっています。目標 ${Money.format(goal)} まで、あと ${Money.format(Math.max(goal - total, 0))} です。` : `現在 ${Money.format(total)} 貯まっています。目標はまだ未設定です。`;
    return h(
      "a",
      { class: "card savings-link", href: "savings.html" },
      icon("moneyBag", "money-bag"),
      h("span", { class: "savings-body" }, h("span", { class: "savings-head" }, h("span", { class: "card-title" }, "貯金"), h("span", { class: "more-link" }, "詳しく見る ›")), h("span", { class: "savings-text" }, text))
    );
  }

  /* ---------- 最近の記録 ---------- */
  function recentCard(summary, onShowAll) {
    const sorted = Summary.sortNewest(summary.records);
    const limit = APP_CONFIG.recentCount;
    const shown = showAll ? sorted : sorted.slice(0, limit);
    return h(
      "section",
      { class: "card" },
      h("h2", { class: "card-title" }, "最近の記録"),
      sorted.length === 0
        ? h("p", { class: "note" }, "この月の記録はまだありません。「＋ 支出・収入を入力する」から記録しましょう。")
        : h("div", { class: "record-list" }, shown.map(recordRow)),
      sorted.length > shown.length ? h("button", { class: "text-button", type: "button", onclick: onShowAll }, `残り${sorted.length - shown.length}件も見る`) : null,
      sorted.length > 0 ? h("p", { class: "note" }, "記録を押すと、修正・削除ができます。") : null
    );
  }

  /* ---------- バックアップのお知らせ ---------- */
  function backupReminder() {
    if (Records.all().length === 0) return null;
    const last = Backup.lastExportedAt();
    const days = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null;
    if (days !== null && days < APP_CONFIG.backupReminderDays) return null;
    const text = days === null ? "まだバックアップを書き出していません。" : `最後のバックアップから${days}日たっています。`;
    return h("p", { class: "notice" }, text, " ", h("a", { href: "backup.html" }, "バックアップを書き出す"));
  }
});
