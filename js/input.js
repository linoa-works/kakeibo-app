/* =========================================
   入力画面（新しく記録する・記録を修正する）
   アドレスに ?id=○○ がついているときは、その記録の修正になる。
   ========================================= */

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("record-form");
  const amountInput = document.getElementById("amount");
  const dateInput = document.getElementById("date");
  const memoInput = document.getElementById("memo");
  const categoryBox = document.getElementById("categories");
  const paymentBox = document.getElementById("payments");
  const paymentCard = document.getElementById("payment-card");
  const typeButtons = document.querySelectorAll(".segmented-item");

  const prefs = InputPrefs.load();
  const editId = getParam("id");
  const editing = editId ? Records.get(editId) : null;

  // 今選んでいるもの
  const state = {
    type: "expense",
    categoryId: { expense: prefs.expenseCategoryId, income: prefs.incomeCategoryId },
    payment: prefs.payment || APP_CONFIG.payments[0].id,
  };

  if (editId && !editing) {
    toast("その記録は見つかりませんでした。新しく記録できます。");
  }

  if (editing) {
    document.getElementById("page-title").textContent = "記録を修正";
    document.title = "記録を修正｜家計簿";
    document.getElementById("submit-button").textContent = "上書きして保存する";
    document.body.classList.add("is-editing");
    const original = Categories.find(editing.type, editing.categoryId);
    document.getElementById("edit-original").textContent =
      `修正前：${DateUtil.full(editing.date)}　${original.name}　${Money.signed(editing.amount, editing.type)}` + (editing.memo ? `　${editing.memo}` : "");
    document.getElementById("edit-banner").hidden = false;
    document.getElementById("delete-button").hidden = false;
    document.getElementById("cancel-link").hidden = false;
    document.getElementById("cancel-link").href = `index.html?month=${editing.date.slice(0, 7)}`;
    state.type = editing.type;
    state.categoryId[editing.type] = editing.categoryId;
    if (editing.payment) state.payment = editing.payment;
    amountInput.value = editing.amount.toLocaleString("ja-JP");
    dateInput.value = editing.date;
    memoInput.value = editing.memo || "";
  } else {
    dateInput.value = DateUtil.today();
  }

  /* ---------- 画面を今の状態に合わせる ---------- */
  function render() {
    typeButtons.forEach((button) => {
      const selected = button.dataset.type === state.type;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-checked", String(selected));
    });

    // カテゴリ（前に選んだものがなければ、いちばん上）
    // 入力画面で選べるカテゴリ（家賃などの固定費だけのものは出さない。修正中の記録のカテゴリは残す）
    const categories = Categories.choices(state.type, "variable", editing && editing.type === state.type ? editing.categoryId : null);
    if (!categories.some((c) => c.id === state.categoryId[state.type])) {
      state.categoryId[state.type] = categories[0].id;
    }
    categoryBox.replaceChildren(
      ...categories.map((category) => {
        const selected = category.id === state.categoryId[state.type];
        return h(
          "button",
          {
            type: "button",
            class: "chip" + (selected ? " is-selected" : ""),
            role: "radio",
            "aria-checked": String(selected),
            style: { "--chip-color": `var(--cat-${category.color})` },
            onclick: () => {
              state.categoryId[state.type] = category.id;
              render();
            },
          },
          categoryDot(category),
          category.name
        );
      })
    );

    // 支払い方法（収入のときは出さない）
    paymentCard.hidden = state.type === "income";
    paymentBox.replaceChildren(
      ...APP_CONFIG.payments.map((payment) => {
        const selected = payment.id === state.payment;
        return h(
          "button",
          {
            type: "button",
            class: "chip is-plain" + (selected ? " is-selected" : ""),
            role: "radio",
            "aria-checked": String(selected),
            onclick: () => {
              state.payment = payment.id;
              render();
            },
          },
          payment.name
        );
      })
    );
  }

  typeButtons.forEach((button) =>
    button.addEventListener("click", () => {
      state.type = button.dataset.type;
      render();
    })
  );

  // 金額は入力しながら「1,280」のように区切る
  amountInput.addEventListener("input", () => {
    const value = Money.parse(amountInput.value);
    amountInput.value = value === null ? "" : Math.min(value, APP_CONFIG.maxAmount * 10).toLocaleString("ja-JP");
    showError("amount", "");
  });
  dateInput.addEventListener("change", () => showError("date", ""));

  /* ---------- 入力のまちがいを表示する ---------- */
  function showError(field, message) {
    const box = document.getElementById(`${field}-error`);
    box.textContent = message;
    box.hidden = message === "";
  }

  function validate() {
    const amount = Money.parse(amountInput.value);
    const errors = {};
    if (amount === null || amount === 0) {
      errors.amount = "金額を入力してください（1円以上）。";
    } else if (amount > APP_CONFIG.maxAmount) {
      errors.amount = `金額は${APP_CONFIG.maxAmount.toLocaleString("ja-JP")}円までで入力してください。`;
    }
    if (!DateUtil.isValid(dateInput.value)) {
      errors.date = "日付を選んでください。";
    }
    ["amount", "date"].forEach((field) => showError(field, errors[field] || ""));
    return { amount, errors };
  }

  /* ---------- 記録する ---------- */
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const { amount, errors } = validate();
    if (Object.keys(errors).length > 0) {
      (errors.amount ? amountInput : dateInput).focus();
      return;
    }

    const record = {
      type: state.type,
      amount,
      date: dateInput.value,
      categoryId: state.categoryId[state.type],
      payment: state.type === "expense" ? state.payment : null,
      memo: memoInput.value.trim(),
    };

    const ok = editing ? Records.update(editing.id, record) : Records.add(record);
    if (!ok) {
      notify("保存できませんでした", "ブラウザの保存できる量がいっぱいか、保存が許可されていない可能性があります。");
      return;
    }

    InputPrefs.save({
      [state.type === "income" ? "incomeCategoryId" : "expenseCategoryId"]: record.categoryId,
      ...(state.type === "expense" ? { payment: state.payment } : {}),
    });

    if (editing) {
      location.href = `index.html?month=${record.date.slice(0, 7)}`;
      return;
    }

    // 続けて入力しやすいように、金額とメモだけ空にする
    const label = Categories.find(record.type, record.categoryId).name;
    toast(`${label} ${Money.signed(record.amount, record.type)} を記録しました`);
    amountInput.value = "";
    memoInput.value = "";
    amountInput.focus();
  });

  /* ---------- 削除する ---------- */
  document.getElementById("delete-button").addEventListener("click", async () => {
    const category = Categories.find(editing.type, editing.categoryId);
    const ok = await askConfirm({
      title: "この記録を削除しますか？",
      message: `${DateUtil.full(editing.date)}　${category.name}　${Money.signed(editing.amount, editing.type)}\n削除すると、元に戻せません。`,
      okLabel: "削除する",
      danger: true,
    });
    if (!ok) return;
    if (!Records.remove(editing.id)) {
      notify("削除できませんでした", "もう一度ためしてください。");
      return;
    }
    location.href = `index.html?month=${editing.date.slice(0, 7)}`;
  });

  render();
});
