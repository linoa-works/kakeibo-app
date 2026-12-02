/* =========================================
   貯金画面
   「貯まった金額」は、選んでいる月の終わりの時点の合計。
   ========================================= */

const SAVINGS_TREND_MONTHS = 12; // 積み上がりで見せる月数
const SAVINGS_HISTORY_COUNT = 10; // 履歴で最初に見せる件数

document.addEventListener("DOMContentLoaded", () => {
  const main = document.getElementById("savings");
  const content = h("div", { class: "stack" });
  let month = monthFromParam();
  let mode = "add"; // "add"：貯める ／ "withdraw"：取り崩す
  let formDate = DateUtil.today();
  let showAllHistory = false;
  // ホームの「黒字分を貯金に入れる」から来たときは、その月の黒字の金額を入れておく
  let surplus = null;
  if (getParam("surplus") === "1") {
    const remain = Summary.month(month).remain;
    if (remain > 0) {
      surplus = { month, amount: remain };
      // 日付は、その月の終わり（今月なら今日）
      formDate = month >= Month.current() ? DateUtil.today() : Month.lastDay(month);
    }
    history.replaceState(null, "", `?month=${month}`);
  }

  main.append(
    monthNav(month, (ym) => {
      month = ym;
      surplus = null;
      render();
    }),
    content
  );
  render();

  function render(focusId = null) {
    const trendBox = Charts.box(`貯金の${SAVINGS_TREND_MONTHS}か月の積み上がりのグラフ`);
    const trend = Summary.savingsTrend(month, SAVINGS_TREND_MONTHS);
    const hasSavings = Savings.all().length > 0;

    content.replaceChildren(heroCard(), trendCard(trend, trendBox, hasSavings), recordForm(), historyCard(), goalForm());
    if (hasSavings) {
      trendBox.draw(Charts.seriesConfig("line", trend.map((row) => Month.shortLabel(row.ym)), trend.map((row) => row.total), "貯金の合計"));
    }
    if (focusId) document.getElementById(focusId)?.focus();
    if (surplus) document.getElementById("savings-form")?.scrollIntoView({ block: "center" });
  }

  /* ---------- 貯まった金額 ---------- */
  function heroCard() {
    const total = Savings.total(Month.lastDay(month));
    const goal = Savings.goal();
    let goalText = "目標はまだ未設定です。下から設定できます。";
    let meter = null;
    if (goal) {
      const ratio = Math.max(0, Math.min(total / goal, 1));
      goalText = total >= goal ? `目標 ${Money.format(goal)} を達成しました！` : `目標 ${Money.format(goal)} まで、あと ${Money.format(goal - total)}（${Math.floor(ratio * 100)}%）`;
      meter = h("div", { class: "meter is-on-summary", role: "img", "aria-label": `目標の${Math.floor(ratio * 100)}%` }, h("span", { class: "meter-bar", style: { width: `${(ratio * 100).toFixed(1)}%` } }));
    }
    return h(
      "section",
      { class: "summary-card savings-hero", "aria-label": "貯まった金額" },
      icon("moneyBag", "money-bag is-hero"),
      h("p", { class: "summary-label" }, month === Month.current() ? "貯まった金額" : `${Month.label(month)}末の貯金`),
      countUpValue(total),
      h("p", { class: "savings-goal-text" }, goalText),
      meter
    );
  }

  /* ---------- 積み上がり ---------- */
  function trendCard(trend, chartBox, hasSavings) {
    const title = h("h2", { class: "card-title" }, "積み上がり");
    if (!hasSavings) {
      return h("section", { class: "card" }, title, h("p", { class: "note" }, "貯金の記録がまだありません。下のフォームから追加すると、月ごとの積み上がりがここに出ます。"));
    }
    return h(
      "section",
      { class: "card" },
      title,
      h("p", { class: "note is-tight" }, `${Month.label(trend[0].ym)}〜${Month.label(month)}（各月の終わりの合計）`),
      chartBox.element,
      chartTable(
        "貯金の積み上がり",
        ["月", "その月", "合計"],
        trend.map((row) => [Month.label(row.ym), row.added === 0 ? "—" : (row.added > 0 ? "+" : "") + Money.format(row.added), Money.format(row.total)])
      )
    );
  }

  /* ---------- 貯金を記録 ---------- */
  function recordForm() {
    const amountInput = h("input", { class: "amount-input", id: "savings-amount", type: "text", inputmode: "numeric", autocomplete: "off", placeholder: "0", "aria-describedby": "savings-amount-error" });
    const amountError = h("p", { class: "field-error", id: "savings-amount-error", hidden: true });
    const dateInput = h("input", { class: "plain-input is-small", id: "savings-date", type: "date", value: formDate });
    const dateError = h("p", { class: "field-error", hidden: true });
    const memoInput = h("input", { class: "plain-input is-small", id: "savings-memo", type: "text", maxlength: "40", autocomplete: "off", placeholder: mode === "add" ? "例：給料から積立" : "例：旅行に使った" });
    bindAmount(amountInput, amountError);
    dateInput.addEventListener("change", () => (formDate = dateInput.value));
    if (surplus && mode === "add") {
      amountInput.value = surplus.amount.toLocaleString("ja-JP");
      memoInput.value = `${Month.label(surplus.month)}の黒字から`;
    }

    const modeButton = (id, label) =>
      h(
        "button",
        {
          type: "button",
          class: "segmented-item" + (mode === id ? " is-selected" : ""),
          role: "radio",
          "aria-checked": String(mode === id),
          onclick: () => {
            mode = id;
            render(`savings-mode-${id}`);
          },
          id: `savings-mode-${id}`,
        },
        label
      );

    const submit = (event) => {
      event.preventDefault();
      const amount = Money.parse(amountInput.value);
      const amountMessage = amountProblem(amount);
      showMessage(amountError, amountMessage);
      showMessage(dateError, DateUtil.isValid(dateInput.value) ? "" : "日付を選んでください。");
      if (amountMessage) return amountInput.focus();
      if (!dateError.hidden) return dateInput.focus();

      const signed = mode === "add" ? amount : -amount;
      if (!Savings.add({ amount: signed, date: dateInput.value, memo: memoInput.value.trim() })) {
        notify("保存できませんでした");
        return;
      }
      formDate = dateInput.value;
      surplus = null;
      toast(mode === "add" ? `貯金に ${Money.format(amount)} を追加しました` : `貯金から ${Money.format(amount)} を取り崩しました`);
      render("savings-amount");
    };

    return h(
      "form",
      { class: "card", id: "savings-form", novalidate: true, onsubmit: submit },
      h("h2", { class: "card-title" }, "貯金を記録"),
      surplus && mode === "add" ? surplusNotice() : null,
      h("div", { class: "segmented is-small", role: "radiogroup", "aria-label": "貯めるか取り崩すか" }, modeButton("add", "貯める"), modeButton("withdraw", "取り崩す")),
      h("label", { class: "visually-hidden", for: "savings-amount" }, "金額"),
      h("div", { class: "amount-field is-spaced" }, h("span", { class: "amount-yen", "aria-hidden": "true" }, "¥"), amountInput),
      amountError,
      h(
        "div",
        { class: "two-columns" },
        h("div", {}, h("label", { class: "field-label", for: "savings-date" }, "日付"), dateInput, dateError),
        h("div", {}, h("label", { class: "field-label", for: "savings-memo" }, "メモ（任意）"), memoInput)
      ),
      h("button", { class: "primary-button is-compact", type: "submit" }, mode === "add" ? "貯金に追加" : "取り崩しを記録")
    );
  }

  // 黒字分の金額が入っていることのお知らせ
  function surplusNotice() {
    const already = Savings.all()
      .filter((item) => item.date.slice(0, 7) === surplus.month)
      .reduce((sum, item) => sum + item.amount, 0);
    return h(
      "p",
      { class: "notice is-soft surplus-notice" },
      `${Month.label(surplus.month)}の黒字 ${Money.format(surplus.amount)} が入っています。実際に貯金した金額に直してから「貯金に追加」を押してください。`,
      already !== 0 ? ` この月はすでに ${Money.format(already)} を貯金に記録しています。` : null,
      " ",
      h("button", { class: "inline-button", type: "button", onclick: () => { surplus = null; formDate = DateUtil.today(); render("savings-amount"); } }, "空にする")
    );
  }

  /* ---------- 貯金の履歴 ---------- */
  function historyCard() {
    const list = Summary.sortNewest(Savings.all());
    const shown = showAllHistory ? list : list.slice(0, SAVINGS_HISTORY_COUNT);
    return h(
      "section",
      { class: "card" },
      h("h2", { class: "card-title" }, "貯金の履歴"),
      list.length === 0
        ? h("p", { class: "note is-tight" }, "まだ記録がありません。")
        : h(
            "ul",
            { class: "plain-list" },
            shown.map((item) =>
              h(
                "li",
                { class: "history-row" },
                h("span", { class: "record-date" }, DateUtil.full(item.date).slice(2)),
                h("span", { class: "history-memo" }, item.memo || (item.amount >= 0 ? "貯金" : "取り崩し")),
                h("span", { class: "record-amount" + (item.amount >= 0 ? " is-income" : "") }, (item.amount >= 0 ? "+" : "−") + Money.format(Math.abs(item.amount))),
                h(
                  "button",
                  {
                    class: "chip-button is-danger is-small",
                    type: "button",
                    "aria-label": `${DateUtil.full(item.date)}の${Money.format(Math.abs(item.amount))}を削除`,
                    onclick: async () => {
                      const ok = await askConfirm({
                        title: "この貯金の記録を削除しますか？",
                        message: `${DateUtil.full(item.date)}　${Money.format(item.amount)}\n削除すると、元に戻せません。`,
                        okLabel: "削除する",
                        danger: true,
                      });
                      if (!ok) return;
                      if (!Savings.remove(item.id)) return notify("削除できませんでした");
                      toast("削除しました");
                      render();
                    },
                  },
                  "削除"
                )
              )
            )
          ),
      list.length > shown.length
        ? h("button", { class: "text-button", type: "button", onclick: () => { showAllHistory = true; render(); } }, `残り${list.length - shown.length}件も見る`)
        : null
    );
  }

  /* ---------- 貯金目標 ---------- */
  function goalForm() {
    const goal = Savings.goal();
    const input = h("input", { class: "amount-input", id: "goal-amount", type: "text", inputmode: "numeric", autocomplete: "off", placeholder: "例：300,000", value: goal ? goal.toLocaleString("ja-JP") : "", "aria-describedby": "goal-error" });
    const error = h("p", { class: "field-error", id: "goal-error", hidden: true });
    bindAmount(input, error);
    const submit = (event) => {
      event.preventDefault();
      const amount = Money.parse(input.value);
      const message = amountProblem(amount);
      showMessage(error, message);
      if (message) return input.focus();
      if (!Savings.setGoal(amount)) return notify("保存できませんでした");
      toast(`目標を ${Money.format(amount)} にしました`);
      render();
    };
    return h(
      "form",
      { class: "card", novalidate: true, onsubmit: submit },
      h("h2", { class: "card-title" }, "貯金目標"),
      h("label", { class: "visually-hidden", for: "goal-amount" }, "目標の金額"),
      h("div", { class: "amount-field is-spaced" }, h("span", { class: "amount-yen", "aria-hidden": "true" }, "¥"), input),
      error,
      h("button", { class: "primary-button is-compact", type: "submit" }, goal ? "目標を変更" : "目標を設定"),
      goal
        ? h(
            "button",
            {
              class: "text-button",
              type: "button",
              onclick: async () => {
                if (!(await askConfirm({ title: "貯金目標を消しますか？", message: "目標は未設定に戻ります。貯金の記録は消えません。", okLabel: "消す", danger: true }))) return;
                Savings.setGoal(null);
                toast("目標を消しました");
                render();
              },
            },
            "目標を消す"
          )
        : null
    );
  }

  /* ---------- 小さな道具 ---------- */
  // 入力しながら「1,280」のように区切る
  function bindAmount(input, errorBox) {
    input.addEventListener("input", () => {
      const value = Money.parse(input.value);
      input.value = value === null ? "" : Math.min(value, APP_CONFIG.maxAmount * 10).toLocaleString("ja-JP");
      showMessage(errorBox, "");
    });
  }

  function amountProblem(amount) {
    if (amount === null || amount === 0) return "金額を入力してください（1円以上）。";
    if (amount > APP_CONFIG.maxAmount) return `金額は${APP_CONFIG.maxAmount.toLocaleString("ja-JP")}円までで入力してください。`;
    return "";
  }

  function showMessage(box, message) {
    box.textContent = message;
    box.hidden = message === "";
  }
});
