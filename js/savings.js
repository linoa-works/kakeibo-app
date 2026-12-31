/* =========================================
   貯金画面
   上のボタンで「1年ごと」と「これまで全部」を切り替える。
   1年ごと：大きい金額は、その年に貯めた金額（1月に0円から始まる）。
   これまで全部：はじめて記録した月からの合計。
   目標は1年の目標なので、その年に貯めた金額と比べる。
   ========================================= */

const SAVINGS_HISTORY_COUNT = 10; // 履歴で最初に見せる件数

document.addEventListener("DOMContentLoaded", () => {
  const main = document.getElementById("savings");
  const content = h("div", { class: "stack" });
  const month = monthFromParam(); // ホームから黒字を持ってきたときの月
  let year = yearFromParam();
  let view = getParam("view") === "all" ? "all" : "year"; // "year"：1年ごと ／ "all"：これまで全部
  let mode = "add"; // "add"：貯める ／ "withdraw"：取り崩す
  let formDate = DateUtil.today();
  let showAllHistory = false;
  // ホームの「黒字分を貯金に入れる」から来たときは、その月の黒字の金額を入れておく
  let surplus = null;
  if (getParam("surplus") === "1") {
    view = "year";
    const remain = Summary.month(month).remain;
    if (remain > 0) {
      surplus = { month, amount: remain };
      // 日付は、その月の終わり（今月なら今日）
      formDate = month >= Month.current() ? DateUtil.today() : Month.lastDay(month);
    }
    history.replaceState(null, "", `?year=${year}`);
  }

  const nav = yearNav(year, (next) => {
    year = next;
    surplus = null;
    showAllHistory = false;
    render();
  });
  const viewBox = h("div", { class: "savings-view" });
  main.append(viewBox, nav, content);
  render();

  // 「1年ごと」「これまで全部」を切り替える
  function changeView(next) {
    view = next;
    surplus = null;
    showAllHistory = false;
    updateUrl();
    render(`savings-view-${next}`);
  }

  // 開き直しても同じ表示になるように、アドレスに残す
  function updateUrl() {
    history.replaceState(null, "", view === "all" ? "?view=all" : `?year=${year}`);
  }

  function viewSwitch() {
    return h(
      "div",
      { class: "segmented is-small", role: "radiogroup", "aria-label": "貯金の見かた" },
      segmentButton("savings-view-year", "1年ごと", view === "year", () => changeView("year")),
      segmentButton("savings-view-all", "これまで全部", view === "all", () => changeView("all"))
    );
  }

  function render(focusId = null) {
    const isAll = view === "all";
    const summary = isAll ? Summary.savingsAll() : Summary.savingsYear(year);
    const trendBox = Charts.box(isAll ? "これまでの貯金の積み上がりのグラフ" : `${year}年の貯金の積み上がりのグラフ`);
    viewBox.replaceChildren(viewSwitch());
    nav.hidden = isAll;

    content.replaceChildren(isAll ? allHeroCard(summary) : heroCard(summary.total), trendCard(summary, trendBox), recordForm(), historyCard(summary.list));
    // 目標は1年の目標なので、「1年ごと」のときだけ出す
    if (!isAll) content.append(goalForm());
    if (summary.list.length > 0) {
      // 1年ごと：横は1月〜12月。まだ来ていない月は線を引かない
      // これまで全部：横ははじめて記録した月から今月まで（"26/10" のように短く出す）
      const labels = isAll ? summary.rows.map((row) => row.ym.slice(2).replace("-", "/")) : Array.from({ length: 12 }, (_, i) => `${i + 1}月`);
      trendBox.draw(Charts.seriesConfig("line", labels, labels.map((_, i) => summary.rows[i]?.total ?? null), isAll ? "これまでの合計" : "1月からの合計"));
    }
    if (focusId) document.getElementById(focusId)?.focus();
    if (surplus) document.getElementById("savings-form")?.scrollIntoView({ block: "center" });
  }

  /* ---------- その年に貯めた金額 ---------- */
  function heroCard(total) {
    const isThisYear = String(year) === Month.current().slice(0, 4);
    const allTotal = Savings.total(`${year}-12-31`);
    const goal = Savings.goal();
    let goalText = "目標はまだ未設定です。下から設定できます。";
    let meter = null;
    if (goal) {
      const ratio = Math.max(0, Math.min(total / goal, 1));
      goalText = total >= goal ? `1年の目標 ${Money.format(goal)} を達成しました！` : `1年の目標 ${Money.format(goal)} まで、あと ${Money.format(goal - total)}（${Math.floor(ratio * 100)}%）`;
      meter = h("div", { class: "meter is-on-summary", role: "img", "aria-label": `目標の${Math.floor(ratio * 100)}%` }, h("span", { class: "meter-bar", style: { width: `${(ratio * 100).toFixed(1)}%` } }));
    }
    return h(
      "section",
      { class: "summary-card savings-hero", "aria-label": "その年に貯めた金額" },
      icon("moneyBag", "money-bag is-hero"),
      h("p", { class: "summary-label" }, `${year}年に貯めた金額`),
      countUpValue(total),
      h("p", { class: "savings-all-total" }, `${isThisYear ? "これまでの合計" : `${year}年末までの合計`} ${Money.format(allTotal)}`),
      h("p", { class: "savings-goal-text" }, goalText),
      meter
    );
  }

  /* ---------- これまで全部の金額 ---------- */
  function allHeroCard(summary) {
    return h(
      "section",
      { class: "summary-card savings-hero", "aria-label": "これまでに貯めた金額" },
      icon("moneyBag", "money-bag is-hero"),
      h("p", { class: "summary-label" }, "これまでに貯めた金額"),
      countUpValue(summary.total),
      summary.list.length > 0 ? h("p", { class: "savings-goal-text" }, `${Month.label(summary.rows[0].ym)}から`) : null
    );
  }

  /* ---------- 積み上がり ---------- */
  function trendCard(summary, chartBox) {
    const isAll = view === "all";
    const title = h("h2", { class: "card-title" }, isAll ? "これまでの積み上がり" : "1年の積み上がり");
    if (summary.list.length === 0) {
      return h("section", { class: "card" }, title, h("p", { class: "note" }, isAll ? "貯金の記録はまだありません。" : `${year}年の貯金の記録はまだありません。`));
    }
    return h(
      "section",
      { class: "card" },
      title,
      chartBox.element,
      chartTable(
        isAll ? "これまでの貯金の積み上がり" : `${year}年の貯金の積み上がり`,
        ["月", "その月", isAll ? "合計" : "1月からの合計"],
        summary.rows.map((row) => [isAll ? Month.label(row.ym) : monthName(row.ym), row.added === 0 ? "—" : (row.added > 0 ? "+" : "") + Money.format(row.added), Money.format(row.total)])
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
      segmentButton(`savings-mode-${id}`, label, mode === id, () => {
        mode = id;
        render(`savings-mode-${id}`);
      });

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
      // ほかの年の日付で記録したら、その年を開く
      const savedYear = Number(formDate.slice(0, 4));
      if (savedYear !== year) {
        year = savedYear;
        showAllHistory = false;
        nav.setYear(year);
        updateUrl();
      }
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
  function historyCard(records) {
    const list = Summary.sortNewest(records);
    const shown = showAllHistory ? list : list.slice(0, SAVINGS_HISTORY_COUNT);
    return h(
      "section",
      { class: "card" },
      h("h2", { class: "card-title" }, view === "all" ? "これまでの履歴" : `${year}年の履歴`),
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
      h("h2", { class: "card-title" }, "1年の貯金目標"),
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
  // 2つから選ぶボタン（1年ごと／これまで全部、貯める／取り崩す）
  function segmentButton(id, label, selected, onclick) {
    return h("button", { type: "button", id, class: "segmented-item" + (selected ? " is-selected" : ""), role: "radio", "aria-checked": String(selected), onclick }, label);
  }

  // "2027-03" → "3月"
  function monthName(ym) {
    return `${Number(ym.slice(5))}月`;
  }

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
