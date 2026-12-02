/* =========================================
   カレンダー画面（ノーマネーデー）
   - お金を使わなかった日（今日まで）には、自動でシールが貼られる
   - 日にちを押すと、その日の支出を見たり、シールを貼り替えたりできる
   - 数えるのは記録した支出だけ（収入・固定費は入れない）
   ========================================= */

const MONTH_NAMES_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

document.addEventListener("DOMContentLoaded", () => {
  const main = document.getElementById("calendar");
  const content = h("div", { class: "stack" });
  let month = monthFromParam();
  let selected = null;

  main.append(
    monthNav(month, (ym) => {
      month = ym;
      selected = defaultSelected();
      render();
    }),
    content
  );
  selected = defaultSelected();
  render();

  // はじめに選んでおく日（今月なら今日）
  function defaultSelected() {
    return month === Month.current() ? DateUtil.today() : null;
  }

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

    content.replaceChildren(
      sheet(year, mon, dayCount, dateOf, days, today),
      statsCard(pastDays.length, nmdCount, streak),
      detailCard(days, today)
    );
  }

  /* ---------- チェック柄の枠と、カレンダーの紙 ---------- */
  function sheet(year, mon, dayCount, dateOf, days, today) {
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
      let label = `${mon}月${d}日`;
      let inside = null;
      if (info) {
        label += `、支出 ${Money.format(info.amount)}`;
        inside = h("span", { class: "cal-amount" }, shortYen(info.amount));
      } else if (!isFuture) {
        const id = StickerArt.forDate(date);
        label += `、ノーマネーデー（シール：${StickerArt.name(id)}）`;
        inside = StickerArt.element(id, "sticker is-cell", StickerArt.tilt(date));
      }
      cells.push(
        h(
          "button",
          {
            type: "button",
            class: "cal-cell" + (date === selected ? " is-selected" : "") + (date === today ? " is-today" : "") + (isFuture ? " is-future" : ""),
            "aria-label": label,
            "aria-pressed": String(date === selected),
            onclick: () => {
              selected = date;
              render();
              document.getElementById("day-detail")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            },
          },
          h("span", { class: "cal-day" + weekClass(w) }, d),
          inside
        )
      );
    }
    // 最後の週の残りのマスも線を引くために、空のマスでうめる
    while (cells.length % 7 !== 0) cells.push(h("span", { class: "cal-cell is-blank", "aria-hidden": "true" }));

    return h(
      "section",
      { class: "plaid-frame", "aria-label": `${Month.label(month)}のノーマネーデーカレンダー` },
      h("p", { class: "plaid-title" }, "ノーマネーデー カレンダー"),
      h(
        "div",
        { class: "cal-sheet" },
        h(
          "div",
          { class: "cal-head" },
          h("span", { class: "cal-year" }, year),
          h("span", { class: "cal-month" }, mon),
          h("span", { class: "cal-month-en" }, MONTH_NAMES_EN[mon - 1])
        ),
        h("div", { class: "cal-grid" }, h("div", { class: "cal-weeks" }, head), h("div", { class: "cal-days" }, cells))
      )
    );
  }

  /* ---------- 日数のまとめ ---------- */
  function statsCard(pastCount, nmdCount, streak) {
    if (pastCount === 0) {
      return h("section", { class: "card" }, h("p", { class: "note is-tight" }, "まだ先の月です。この月になると、お金を使わなかった日にシールが貼られます。"));
    }
    return h(
      "section",
      { class: "card" },
      h(
        "div",
        { class: "calendar-stats" },
        h("div", { class: "calendar-stat is-nmd" }, h("span", { class: "balance-label" }, "ノーマネーデー"), h("span", { class: "balance-value" }, `${nmdCount}日`)),
        h("div", { class: "calendar-stat" }, h("span", { class: "balance-label" }, "使った日"), h("span", { class: "balance-value" }, `${pastCount - nmdCount}日`))
      ),
      streak >= 2 && month === Month.current() ? h("p", { class: "calendar-streak" }, `今日まで${streak}日つづけて、ノーマネーデーです`) : null,
      h("p", { class: "note" }, "記録した支出で数えます。収入と固定費は入りません。今日より先の日は数えません。")
    );
  }

  /* ---------- 選んだ日の中身（支出の一覧・シールの貼り替え） ---------- */
  function detailCard(days, today) {
    const card = h("section", { class: "card", id: "day-detail" });
    if (!selected) {
      card.append(h("p", { class: "note is-tight" }, "日にちを押すと、その日の支出が見られます。ノーマネーデーなら、シールを貼り替えられます。"));
      return card;
    }
    const [, m, d] = selected.split("-").map(Number);
    const title = `${m}月${d}日`;

    if (selected > today) {
      card.append(h("h2", { class: "card-title" }, title), h("p", { class: "note is-tight" }, "まだ先の日です。"));
      return card;
    }

    const info = days[selected];
    if (info) {
      const list = Summary.sortNewest(Records.inMonth(month).filter((r) => r.type === "expense" && r.date === selected));
      card.append(
        h("h2", { class: "card-title" }, `${title}の支出`),
        h("div", { class: "record-list" }, list.map(recordRow)),
        h("p", { class: "note" }, `${list.length}件・合計 ${Money.format(info.amount)}。この日はお金を使ったので、シールはありません。`)
      );
      return card;
    }

    // ノーマネーデー：シールを選ぶ
    const current = StickerArt.forDate(selected);
    const chosen = Stickers.chosen(selected);
    const choose = (id) => {
      if (!Stickers.choose(selected, id)) {
        alert("保存できませんでした。");
        return;
      }
      toast(id ? `「${StickerArt.name(id)}」のシールを貼りました` : "おまかせのシールに戻しました");
      render();
      document.getElementById(id ? `sticker-${id}` : "sticker-auto")?.focus();
    };

    card.append(
      h(
        "div",
        { class: "nmd-hero" },
        StickerArt.element(current, "sticker is-large", StickerArt.tilt(selected)),
        h("div", { class: "nmd-text" }, h("span", { class: "card-title" }, `${title}はノーマネーデー！`), h("span", { class: "note is-tight" }, chosen ? "自分で選んだシールです。" : "シールはおまかせで貼られています。下から好きなシールに貼り替えられます。"))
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
      h(
        "button",
        { type: "button", id: "sticker-auto", class: "text-button", disabled: !chosen, onclick: () => choose(null) },
        chosen ? "おまかせに戻す" : "今はおまかせです"
      )
    );
    return card;
  }

  // マスの中の短い金額 "2,034" "1.2万"
  function shortYen(amount) {
    return amount >= 10000 ? `${(amount / 10000).toLocaleString("ja-JP", { maximumFractionDigits: 1 })}万` : amount.toLocaleString("ja-JP");
  }
});
