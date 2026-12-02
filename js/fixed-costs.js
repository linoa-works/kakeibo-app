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
            list.map((item) => {
              const category = Categories.find("expense", item.categoryId);
              return h(
                "li",
                { class: "fixed-row" },
                h(
                  "div",
                  { class: "line-row" },
                  fixedCostName(item),
                  h("span", { class: "line-value" }, Money.format(item.amount))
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
    const nameInput = h("input", { class: "boxed-input", id: "fixed-name", type: "text", maxlength: "30", autocomplete: "off", placeholder: "例：家賃、YouTube Premium", value: editing ? editing.name : "", "aria-describedby": "fixed-name-error" });
    const amountInput = h("input", { class: "boxed-input", id: "fixed-amount", type: "text", inputmode: "numeric", autocomplete: "off", placeholder: "例：69,344", value: editing ? editing.amount.toLocaleString("ja-JP") : "", "aria-describedby": "fixed-amount-error" });
    const categorySelect = h(
      "select",
      { class: "boxed-input", id: "fixed-category" },
      // 固定費で選べるカテゴリ（立て替えなどの変動費だけのものは出さない。変更中の固定費のカテゴリは残す）
      Categories.choices("expense", "fixed", editing ? editing.categoryId : null).map((category) => h("option", { value: category.id, selected: editing ? editing.categoryId === category.id : category.id === "otherExpense" }, category.name))
    );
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
      let amountMessage = "";
      if (amount === null || amount === 0) amountMessage = "金額を入力してください（1円以上）。";
      else if (amount > APP_CONFIG.maxAmount) amountMessage = `金額は${APP_CONFIG.maxAmount.toLocaleString("ja-JP")}円までで入力してください。`;
      amountError.textContent = amountMessage;
      amountError.hidden = amountMessage === "";
      paymentError.hidden = paymentSelect.value !== "";
      if (name === "") return nameInput.focus();
      if (amountMessage) return amountInput.focus();
      if (paymentSelect.value === "") return paymentSelect.focus();

      const values = { name, amount, categoryId: categorySelect.value, payment: paymentSelect.value };
      const ok = editing ? FixedCosts.change(editing.id, month, values) : FixedCosts.add(values, month);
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
      h("div", { class: "form-field" }, h("label", { class: "field-label", for: "fixed-amount" }, "金額（円）"), amountInput, amountError),
      h("div", { class: "form-field" }, h("label", { class: "field-label", for: "fixed-category" }, "カテゴリ"), categorySelect),
      h("div", { class: "form-field" }, h("label", { class: "field-label", for: "fixed-payment" }, "支払い方法"), paymentSelect, paymentError),
      h("button", { class: "primary-button is-compact", type: "submit" }, editing ? "変更を保存する" : "追加する"),
      editing
        ? h("button", { class: "text-button", type: "button", onclick: () => { editingId = null; render(); } }, "変更をやめる")
        : null
    );
  }
});
