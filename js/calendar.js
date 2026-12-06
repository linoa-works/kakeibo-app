/* =========================================
   カレンダー画面（ノーマネーデー）
   - お金を使わなかった日（今日まで）には、自動でシールが貼られる
   - 日にちを押すと、画面の下から大きなシートが出て、その日の内訳が見られる
     （ノーマネーデーなら、シールを貼り替えられる）
   - 数えるのは記録した支出だけ（収入・固定費は入れない）
   ========================================= */

const WEEK_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

document.addEventListener("DOMContentLoaded", () => {
  const main = document.getElementById("calendar");
  const content = h("div", { class: "stack" });
  let month = monthFromParam();
  let selected = null; // シートで見ている日
  let poppedDate = null; // シールを貼ったばかりの日（ぽんっと動かす）

  /* ---------- 下から出るシート（ページに1つだけ作っておく） ---------- */
  const sheetBody = h("div", { class: "day-sheet-body" });
  const sheetTitle = h("h2", { class: "day-sheet-title", id: "day-sheet-title" });
  const closeButton = h("button", { type: "button", class: "round-button is-small day-sheet-close", "aria-label": "閉じる", onclick: () => closeSheet() }, icon("close"));
  const grabber = h("div", { class: "day-sheet-grabber", "aria-hidden": "true" }, h("span"));
  const panel = h(
    "div",
    { class: "day-sheet-panel", role: "dialog", "aria-modal": "true", "aria-labelledby": "day-sheet-title" },
    grabber,
    h("div", { class: "day-sheet-head" }, sheetTitle, closeButton),
    sheetBody
  );
  const daySheet = h("div", { class: "day-sheet", id: "day-sheet" }, h("div", { class: "day-sheet-backdrop", onclick: () => closeSheet() }), panel);
  document.body.append(daySheet);
  let returnFocus = null;

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && daySheet.classList.contains("is-open")) closeSheet();
  });

  // つまみを下に引っぱると閉じる
  let dragStart = null;
  grabber.addEventListener("pointerdown", (event) => {
    dragStart = event.clientY;
    grabber.setPointerCapture(event.pointerId);
  });
  grabber.addEventListener("pointermove", (event) => {
    if (dragStart === null) return;
    const distance = Math.max(0, event.clientY - dragStart);
    panel.style.transform = `translateY(${distance}px)`;
  });
  grabber.addEventListener("pointerup", (event) => {
    if (dragStart === null) return;
    const distance = event.clientY - dragStart;
    dragStart = null;
    panel.style.transform = "";
    if (distance > 80) closeSheet();
  });

  function openSheet(date, trigger) {
    selected = date;
    returnFocus = trigger || null;
    renderSheet();
    daySheet.classList.add("is-open");
    document.body.classList.add("is-sheet-open");
    render();
    closeButton.focus({ preventScroll: true });
  }

  function closeSheet() {
    daySheet.classList.remove("is-open");
    document.body.classList.remove("is-sheet-open");
    const date = selected;
    selected = null;
    render();
    // 閉じたら、押した日にちのマスに戻る
    const cell = document.querySelector(`.cal-cell[data-date="${date}"]`);
    (cell || returnFocus)?.focus({ preventScroll: true });
  }

  main.append(
    monthNav(month, (ym) => {
      month = ym;
      render();
    }),
    content
  );
  render();

  function render() {
    const today = DateUtil.today();
    const days = Summary.dailyExpense(month);
    const [year, mon] = month.split("-").map(Number);
    const dayCount = new Date(year, mon, 0).getDate();
    const dateOf = (d) => `${month}-${String(d).padStart(2, "0")}`;

    // 今日までの日（先の日は数えない）
    const pastDays = [];
    for (let d = 1; d <= dayCount; d++) if (dateOf(d) <= today) pastDays.push(dateOf(d));
    const nmdCount = pastDays.filter((date) => !days[date]).length;

    // 今日（またはその月の最後の日）から、さかのぼって何日続けてノーマネーデーか
    let streak = 0;
    for (let i = pastDays.length - 1; i >= 0 && !days[pastDays[i]]; i--) streak++;

    content.replaceChildren(calendarCard(year, mon, dayCount, dateOf, days, today), statsCard(pastDays.length, nmdCount, streak));
    poppedDate = null;
  }

  /* ---------- カレンダー ---------- */
  function calendarCard(year, mon, dayCount, dateOf, days, today) {
    const start = APP_CONFIG.weekStartsOn;
    const weekClass = (w) => (w === 0 ? " is-sunday" : w === 6 ? " is-saturday" : "");

    const head = [];
    for (let i = 0; i < 7; i++) {
      const w = (start + i) % 7;
      head.push(h("span", { class: "cal-week" + weekClass(w) }, WEEK_NAMES_EN[w]));
    }

    const cells = [];
    const blanks = (new Date(year, mon - 1, 1).getDay() - start + 7) % 7;
    for (let i = 0; i < blanks; i++) cells.push(h("span", { class: "cal-cell is-blank", "aria-hidden": "true" }));
    for (let d = 1; d <= dayCount; d++) {
      const date = dateOf(d);
      const info = days[date];
      const isFuture = date > today;
      const w = new Date(year, mon - 1, d).getDay();
      const holiday = Holidays.name(date);
      let label = `${mon}月${d}日` + (holiday ? `（${holiday}）` : "");
      let inside = null;
      if (info) {
        label += `、支出 ${Money.format(info.amount)}`;
        // 金額は「¥」をつけて全部の数字で出す。入りきらないときは、カンマのところで折り返す
        const parts = ("¥" + info.amount.toLocaleString("ja-JP")).split(",");
        inside = h("span", { class: "cal-amount" }, parts.map((part, i) => (i < parts.length - 1 ? [part + ",", h("wbr")] : part)).flat());
      } else if (!isFuture) {
        const id = StickerArt.forDate(date);
        label += `、NMD（シール：${StickerArt.name(id)}）`;
        inside = StickerArt.element(id, "sticker is-cell" + (date === poppedDate ? " is-pop" : ""), StickerArt.tilt(date));
      }
      cells.push(
        h(
          "button",
          {
            type: "button",
            "data-date": date,
            class: "cal-cell" + (date === selected ? " is-selected" : "") + (date === today ? " is-today" : "") + (isFuture ? " is-future" : ""),
            "aria-label": label + "（押すと内訳が出ます）",
            onclick: (event) => openSheet(date, event.currentTarget),
          },
          // 祝日は日曜と同じ赤い色
          h("span", { class: "cal-day" + (holiday ? " is-holiday" : weekClass(w)) }, d),
          inside
        )
      );
    }
    // 最後の週の残りのマスも線を引くために、空のマスでうめる
    while (cells.length % 7 !== 0) cells.push(h("span", { class: "cal-cell is-blank", "aria-hidden": "true" }));

    return h(
      "section",
      { class: "card cal-card", "aria-label": `${Month.label(month)}のカレンダー` },
      h("div", { class: "cal-grid" }, h("div", { class: "cal-weeks" }, head), h("div", { class: "cal-days" }, cells))
    );
  }

  /* ---------- 日数のまとめ ---------- */
  function statsCard(pastCount, nmdCount, streak) {
    if (pastCount === 0) {
      return h("section", { class: "card" }, h("p", { class: "note is-tight" }, "まだ先の月です。この月になると、お金を使わなかった日にシールが貼られます。"));
    }
    // NMDの日数：シール・見出し・日数を横に1列にならべる
    const isThisMonth = month === Month.current();
    const [, mon] = month.split("-").map(Number);
    const sub = streak >= 2 && isThisMonth ? `今日まで${streak}日つづけてNMD` : "お金を使わなかった日";
    return h(
      "section",
      { class: "card" },
      h(
        "div",
        { class: "nmd-summary" },
        StickerArt.element("nmd", "sticker", -6),
        h("span", { class: "nmd-summary-text" }, h("span", { class: "nmd-summary-title" }, isThisMonth ? "今月のNMD" : `${mon}月のNMD`), h("span", { class: "nmd-summary-sub" }, sub)),
        h("span", { class: "nmd-summary-count", "aria-label": `${nmdCount}日` }, nmdCount, h("span", {}, "日"))
      ),
      h("p", { class: "note" }, "日にちを押すと、その日の内訳が出ます。")
    );
  }

  /* ---------- シートの中身（選んだ日の内訳・シールの貼り替え） ---------- */
  function renderSheet() {
    const today = DateUtil.today();
    const [, m, d] = selected.split("-").map(Number);
    const weekday = ["日", "月", "火", "水", "木", "金", "土"][new Date(selected.replaceAll("-", "/")).getDay()];
    const holiday = Holidays.name(selected);
    sheetTitle.textContent = `${m}月${d}日（${weekday}${holiday ? "・" + holiday : ""}）`;

    const parts = [];
    // その日の記録（支出と収入）。先の日づけで入れた記録も、ここから直せるようにする
    const dayRecords = Records.inMonth(selected.slice(0, 7)).filter((r) => r.date === selected);
    const list = Summary.sortNewest(dayRecords.filter((r) => r.type === "expense"));
    const incomes = Summary.sortNewest(dayRecords.filter((r) => r.type === "income"));
    if (list.length > 0) {
      const total = list.reduce((sum, r) => sum + r.amount, 0);
      parts.push(
        h("div", { class: "day-sheet-total" }, h("span", { class: "balance-label" }, "この日の支出"), h("span", { class: "day-sheet-amount" }, Money.format(total)), h("span", { class: "note is-tight" }, `${list.length}件`)),
        h("div", { class: "record-list" }, list.map(recordRow))
      );
    } else if (selected > today) {
      parts.push(h("p", { class: "day-sheet-lead" }, "まだ先の日です。"), h("p", { class: "note" }, "この日になって、お金を使わなかったら、シールが貼られます。"));
    } else {
      parts.push(...nmdParts());
    }
    // 収入はNMDの数え方には入れないが、ここで見たり直したりできる
    if (incomes.length > 0) {
      parts.push(h("h3", { class: "card-subtitle" }, "この日の収入"), h("div", { class: "record-list" }, incomes.map(recordRow)));
    }
    if (list.length > 0 || incomes.length > 0) parts.push(h("p", { class: "note" }, "記録を押すと、修正・削除ができます。"));
    sheetBody.replaceChildren(...parts);
    // 中身も、上から順にふわっと出す
    if (!prefersReducedMotion()) {
      [...sheetBody.children].forEach((child, index) => {
        child.style.setProperty("--rise-index", index + 2);
        child.classList.add("rise");
      });
    }
  }

  // ノーマネーデーの中身：大きなシールと、シール選び
  function nmdParts() {
    const current = StickerArt.forDate(selected);
    const chosen = Stickers.chosen(selected);
    const choose = (id) => {
      if (!Stickers.choose(selected, id)) {
        notify("保存できませんでした");
        return;
      }
      toast(id ? `「${StickerArt.name(id)}」のシールを貼りました` : "おまかせのシールに戻しました");
      poppedDate = selected;
      const keepScroll = sheetBody.scrollTop;
      renderSheet();
      // 貼り替えたときは、中身をふわっと出し直さない（大きなシールだけ、ぽんっと動かす）
      [...sheetBody.children].forEach((child) => child.classList.remove("rise"));
      sheetBody.querySelector(".sticker.is-large")?.classList.add("is-pop");
      sheetBody.scrollTop = keepScroll;
      render();
      document.getElementById(id ? `sticker-${id}` : "sticker-auto")?.focus({ preventScroll: true });
    };

    return [
      h(
        "div",
        { class: "nmd-hero" },
        StickerArt.element(current, "sticker is-large", StickerArt.tilt(selected)),
        h("div", { class: "nmd-text" }, h("span", { class: "day-sheet-lead" }, "NMD！"), h("span", { class: "note is-tight" }, chosen ? "自分で選んだシールです。" : "シールはおまかせで貼られています。下から好きなシールに貼り替えられます。"))
      ),
      h("p", { class: "field-label" }, "シールを選ぶ"),
      h(
        "div",
        { class: "sticker-picker", role: "radiogroup", "aria-label": "シールを選ぶ" },
        APP_CONFIG.stickers.map((sticker) =>
          h(
            "button",
            {
              type: "button",
              id: `sticker-${sticker.id}`,
              class: "sticker-choice" + (chosen === sticker.id ? " is-selected" : ""),
              role: "radio",
              "aria-checked": String(chosen === sticker.id),
              onclick: () => choose(sticker.id),
            },
            StickerArt.element(sticker.id, "sticker is-choice"),
            h("span", {}, sticker.name)
          )
        )
      ),
      h("button", { type: "button", id: "sticker-auto", class: "text-button", disabled: !chosen, onclick: () => choose(null) }, chosen ? "おまかせに戻す" : "今はおまかせです"),
    ];
  }
});
