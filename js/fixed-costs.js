/* =========================================
   固定費の編集画面
   選んでいる月から、追加・変更・やめるが反映される。
   それより前の月の集計は変わらない。
   ========================================= */

document.addEventListener("DOMContentLoaded", () => {
  const main = document.getElementById("fixed");
  const content = h("div", { class: "stack" });
  let month = monthFromParam();
  let editingId = null; // 変更中の固定費（なければ追加）

  main.append(
    h("p", { class: "page-kicker" }, "固定費の編集"),
    monthNav(month, (ym) => {
      month = ym;
      editingId = null;
      render();
    }),
    content
  );
  render();

  function render() {
    const list = FixedCosts.activeIn(month);
    content.replaceChildren(
      h("p", { class: "notice is-soft" }, `${Month.label(month)}分から反映されます。${Month.label(Month.prev(month))}より前の集計は変わりません。`),
      listCard(list),
      formCard(list.find((item) => item.id === editingId) || null),
      h("a", { class: "text-button", href: `index.html?month=${month}` }, "ホームに戻る")
    );
  }

  /* ---------- この月の固定費 ---------- */
  function listCard(list) {
    const total = list.reduce((sum, item) => sum + item.amount, 0);
    return h(
      "section",
      { class: "card" },
      h("h2", { class: "card-title" }, `${Month.label(month)}の固定費`),
      list.length === 0
        ? h("p", { class: "note" }, "この月に入る固定費はありません。下から追加できます。")
        : h(
            "ul",
            { class: "plain-list" },
            list.map((item, index) => {
              const category = Categories.find("expense", item.categoryId);
              return h(
                "li",
                { class: "fixed-row" },
                h(
                  "div",
                  { class: "fixed-head" },
                  list.length > 1 ? orderButtons(item, index, list.length) : null,
                  h("div", { class: "line-row" }, fixedCostName(item), monthAmount(item))
                ),
                h(
                  "div",
                  { class: "fixed-meta" },
                  h("span", { class: "note" }, `${category.name}・${Month.label(item.from)}から`),
                  h(
                    "span",
                    { class: "fixed-actions" },
                    h("button", { class: "chip-button", type: "button", onclick: () => startEdit(item.id) }, "変更"),
                    h("button", { class: "chip-button is-danger", type: "button", onclick: () => stop(item) }, "やめる")
                  )
                )
              );
            })
          ),
      list.length > 0 ? h("div", { class: "line-row is-total" }, h("span", {}, "固定費合計"), h("span", { class: "line-value" }, Money.format(total))) : null
    );
  }

  // 順番を変えるボタン（↑ と ↓）。いちばん上・いちばん下では押せない
  function orderButtons(item, index, count) {
    const button = (step, disabled) =>
      h(
        "button",
        { class: "order-button", type: "button", disabled, "data-move": `${item.id}:${step}`, "aria-label": `「${item.name}」を1つ${step < 0 ? "上" : "下"}へ`, onclick: () => move(item, step) },
        step < 0 ? "↑" : "↓"
      );
    return h("span", { class: "order-buttons" }, button(-1, index === 0), button(1, index === count - 1));
  }

  function move(item, step) {
    if (!FixedCosts.move(item.id, month, step)) return notify("保存できませんでした");
    render();
    // 動かした固定費の同じボタンに合わせて、続けて押せるようにする（端まで来たら合わせない）
    const again = content.querySelector(`[data-move="${item.id}:${step}"]`);
    if (again && !again.disabled) again.focus();
  }

  // 金額。毎月金額が変わるものは、押すとこの月の金額を入れられる
  function monthAmount(item) {
    if (!item.monthly) return h("span", { class: "line-value" }, Money.format(item.amount));
    const enter = async () => {
      const amount = await askAmount({ title: `${Month.label(month)}の${item.name}`, message: "この月の金額を入れてください。", value: item.needsAmount ? null : item.amount });
      if (amount === null) return;
      if (!FixedCosts.setMonthAmount(item.id, month, amount)) return notify("保存できませんでした");
      toast(`${item.name}：${Money.format(amount)} を入れました`);
      render();
    };
    return item.needsAmount
      ? h("button", { type: "button", class: "amount-button is-empty", onclick: enter }, "金額を入れる")
      : h("button", { type: "button", class: "amount-button", onclick: enter, "aria-label": `${item.name} ${Money.format(item.amount)}（押すと金額を変えられます）` }, Money.format(item.amount));
  }

  function startEdit(id) {
    editingId = id;
    render();
    document.getElementById("fixed-name").focus();
  }

  async function stop(item) {
    const message =
      item.from === month
        ? `${Month.label(month)}から始まった固定費なので、削除します。`
        : `${Month.label(month)}分から含めないようにします。${Month.label(Month.prev(month))}までの集計はそのままです。`;
    const ok = await askConfirm({ title: `「${item.name}」をやめますか？`, message, okLabel: "やめる", cancelLabel: "そのままにする", danger: true });
    if (!ok) return;
    if (!FixedCosts.stop(item.id, month)) {
      notify("保存できませんでした");
      return;
    }
    editingId = null;
    toast(`「${item.name}」をやめました`);
    render();
  }

  /* ---------- 追加・変更のフォーム ---------- */
  function formCard(editing) {
    const nameInput = h("input", { class: "boxed-input", id: "fixed-name", type: "text", maxlength: "30", autocomplete: "off", placeholder: "例：家賃、電気代", value: editing ? editing.name : "", "aria-describedby": "fixed-name-error" });
    // 毎月金額が変わる固定費で、この月の金額がまだないときは、金額の欄を空にしておく
    const startAmount = editing && !(editing.monthly && editing.needsAmount) ? editing.amount.toLocaleString("ja-JP") : "";
    const amountInput = h("input", { class: "boxed-input", id: "fixed-amount", type: "text", inputmode: "numeric", autocomplete: "off", placeholder: "例：69,344", value: startAmount, "aria-describedby": "fixed-amount-error" });
    const categorySelect = h(
      "select",
      { class: "boxed-input", id: "fixed-category" },
      // 固定費で選べるカテゴリ（立て替えなどの変動費だけのものは出さない。変更中の固定費のカテゴリは残す）
      Categories.choices("expense", "fixed", editing ? editing.categoryId : null).map((category, index) => h("option", { value: category.id, selected: editing ? editing.categoryId === category.id : index === 0 }, category.name))
    );
    // 毎月金額が変わるか（光熱費・水道代は、最初から入れておく）
    const monthlyBox = h("input", { type: "checkbox", id: "fixed-monthly", checked: editing ? editing.monthly : Categories.isMonthly(categorySelect.value) });
    const amountLabel = h("label", { class: "field-label", for: "fixed-amount" });
    const updateAmountLabel = () => {
      amountLabel.textContent = monthlyBox.checked ? `${Month.label(month)}の金額（あとから入れてもOK）` : "金額（円）";
      amountInput.placeholder = monthlyBox.checked ? "例：8,600" : "例：69,344";
    };
    updateAmountLabel();
    monthlyBox.addEventListener("change", updateAmountLabel);
    categorySelect.addEventListener("change", () => {
      monthlyBox.checked = Categories.isMonthly(categorySelect.value);
      updateAmountLabel();
    });
    // 支払い方法（前の版で登録して未設定のものは「選んでください」から始める）
    const currentPayment = editing ? editing.payment : APP_CONFIG.defaultFixedPayment;
    const paymentSelect = h(
      "select",
      { class: "boxed-input", id: "fixed-payment", "aria-describedby": "fixed-payment-error" },
      currentPayment ? null : h("option", { value: "", selected: true }, "選んでください"),
      APP_CONFIG.fixedPayments.map((payment) => h("option", { value: payment.id, selected: payment.id === currentPayment }, payment.name))
    );
    const paymentError = h("p", { class: "field-error", id: "fixed-payment-error", hidden: true }, "支払い方法を選んでください。");
    const nameError = h("p", { class: "field-error", id: "fixed-name-error", hidden: true });
    const amountError = h("p", { class: "field-error", id: "fixed-amount-error", hidden: true });

    amountInput.addEventListener("input", () => {
      const value = Money.parse(amountInput.value);
      amountInput.value = value === null ? "" : value.toLocaleString("ja-JP");
    });

    const submit = (event) => {
      event.preventDefault();
      const name = nameInput.value.trim();
      const amount = Money.parse(amountInput.value);
      nameError.hidden = name !== "";
      nameError.textContent = "名前を入力してください。";
      const monthly = monthlyBox.checked;
      let amountMessage = "";
      if (monthly && amount === null) amountMessage = ""; // 毎月入力のものは、あとから入れてもよい
      else if (amount === null || amount === 0) amountMessage = "金額を入力してください（1円以上）。";
      else if (amount > APP_CONFIG.maxAmount) amountMessage = `金額は${APP_CONFIG.maxAmount.toLocaleString("ja-JP")}円までで入力してください。`;
      amountError.textContent = amountMessage;
      amountError.hidden = amountMessage === "";
      paymentError.hidden = paymentSelect.value !== "";
      if (name === "") return nameInput.focus();
      if (amountMessage) return amountInput.focus();
      if (paymentSelect.value === "") return paymentSelect.focus();

      const values = { name, categoryId: categorySelect.value, payment: paymentSelect.value, monthly };
      let ok = true;
      if (editing) {
        const base = FixedCosts.all().find((item) => item.id === editing.id);
        // 毎月入力のものは、この月の金額だけを入れる（ほかの月の金額は変えない）
        if (monthly && amount !== null) ok = FixedCosts.setMonthAmount(base.id, month, amount);
        if (!monthly) values.amount = amount;
        const changed =
          name !== base.name || values.categoryId !== base.categoryId || values.payment !== base.payment || monthly !== base.monthly || (!monthly && amount !== base.amount);
        if (ok && changed) ok = FixedCosts.change(base.id, month, values);
      } else {
        ok = FixedCosts.add({ ...values, amount: monthly ? 0 : amount, amounts: monthly && amount !== null ? { [month]: amount } : {} }, month);
      }
      if (!ok) {
        notify("保存できませんでした");
        return;
      }
      toast(editing ? `「${name}」を${Month.label(month)}分から変更しました` : `「${name}」を追加しました`);
      editingId = null;
      render();
    };

    return h(
      "form",
      { class: "card", novalidate: true, onsubmit: submit },
      h("h2", { class: "card-title" }, editing ? `「${editing.name}」を変更` : "固定費を追加"),
      editing && editing.from !== month ? h("p", { class: "note" }, `${Month.label(month)}分から新しい内容になります。${Month.label(Month.prev(month))}までは前の内容のままです。`) : null,
      h("div", { class: "form-field" }, h("label", { class: "field-label", for: "fixed-name" }, "名前"), nameInput, nameError),
      h("div", { class: "form-field" }, h("label", { class: "field-label", for: "fixed-category" }, "カテゴリ"), categorySelect),
      h("label", { class: "check-field", for: "fixed-monthly" }, monthlyBox, h("span", {}, "毎月金額が変わる（光熱費・水道代など）。月ごとに金額を入れます")),
      h("div", { class: "form-field" }, amountLabel, amountInput, amountError),
      h("div", { class: "form-field" }, h("label", { class: "field-label", for: "fixed-payment" }, "支払い方法"), paymentSelect, paymentError),
      h("button", { class: "primary-button is-compact", type: "submit" }, editing ? "変更を保存する" : "追加する"),
      editing
        ? h("button", { class: "text-button", type: "button", onclick: () => { editingId = null; render(); } }, "変更をやめる")
        : null
    );
  }
});
