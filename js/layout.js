/* =========================================
   全画面で使う部品
   - 上の帯（メニューボタン・アプリ名）
   - 下のタブ（ホーム・入力・内訳・貯金）
   - 左から出るメニュー
   - 画面を作る小さな道具（h・toast など）
   ========================================= */

/**
 * 画面の部品を作る
 * h("div", { class: "card" }, "文字", h("span", {}, "中身"))
 * 文字はそのまま文字として入るので、入力された内容を安全に表示できる。
 */
function h(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (value === null || value === undefined || value === false) return;
    if (key.startsWith("on") && typeof value === "function") {
      element.addEventListener(key.slice(2), value);
    } else if (key === "style" && typeof value === "object") {
      Object.entries(value).forEach(([name, v]) => element.style.setProperty(name, v));
    } else {
      element.setAttribute(key, value === true ? "" : value);
    }
  });
  children.flat().forEach((child) => {
    if (child === null || child === undefined || child === false) return;
    element.append(child instanceof Node ? child : document.createTextNode(String(child)));
  });
  return element;
}

// 絵（アイコン）を作る。中身は下の ICONS から選ぶ
function icon(name, className = "icon") {
  const wrapper = document.createElement("span");
  wrapper.className = className;
  wrapper.setAttribute("aria-hidden", "true");
  wrapper.innerHTML = ICONS[name];
  return wrapper;
}

const ICONS = {
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  home: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path class="fill-soft" d="M6 13v10h16V13l-8-7z"/><path d="M3.5 14 14 5l10.5 9"/><path d="M11.5 23v-5.5a2.5 2.5 0 0 1 5 0V23"/></svg>',
  input: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><rect class="fill-soft" x="5" y="5" width="14" height="18" rx="2"/><path d="M9 3.5h6v3H9z"/><path d="M8.5 11h7M8.5 15h4"/><path class="fill-accent" d="m16.5 20.5 7-7 2 2-7 7-2.6.6z"/></svg>',
  chart: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><rect class="fill-soft" x="4" y="4.5" width="20" height="19" rx="2"/><path class="fill-accent" d="M9 20v-5h3v5zM13.5 20v-9h3v9zM18 20v-7h1.5"/></svg>',
  calendar: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><rect class="fill-soft" x="4" y="6" width="20" height="18" rx="2.5"/><path d="M4 11h20M9.5 3.5v5M18.5 3.5v5"/><path class="fill-accent" d="m17.5 14.5 1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.3 1.3.4-2.6-1.9-1.8 2.7-.4z"/></svg>',
  fixed: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path class="fill-soft" d="M6.5 4h13v19.5l-2.2-1.5-2.1 1.5-2.2-1.5-2.1 1.5-2.2-1.5-2.2 1.5z"/><path d="M9.5 9.5h7M9.5 13.5h4.5"/><circle class="fill-accent" cx="20" cy="19.5" r="5"/><path d="M17.8 19.3a2.2 2.2 0 0 1 3.9-1.3M22.2 19.7a2.2 2.2 0 0 1-3.9 1.3M21.8 16.9v1.3h-1.3M18.2 22.1v-1.3h1.3"/></svg>',
  backup: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path class="fill-soft" d="M8.2 21.5h12a4.6 4.6 0 0 0 .5-9.2 6.8 6.8 0 0 0-13 1.7 3.8 3.8 0 0 0 .5 7.5z"/><path class="fill-accent" d="M14 12.5l-3.4 3.6h2.2v3.8h2.4v-3.8h2.2z"/></svg>',
  bag: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path class="fill-accent" d="M10 3.5h8l-2 4h-4z"/><path class="fill-accent" d="M11.5 7.5C6.5 10 5 15 5 18c0 4 3.5 6 9 6s9-2 9-6c0-3-1.5-8-6.5-10.5z"/><path d="M11.5 13.5 14 16.5l2.5-3M14 16.5V21M11.5 18h5M11.5 20.2h5"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M12 3c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6z"/><path d="M5 17.5c.3 1.2.8 1.7 2 2-1.2.3-1.7.8-2 2-.3-1.2-.8-1.7-2-2 1.2-.3 1.7-.8 2-2z"/></svg>',
  chevronLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14.5 6-6 6 6 6"/></svg>',
  chevronRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9.5 6 6 6-6 6"/></svg>',
  moneyBag:
    '<svg viewBox="0 0 120 100" fill="none" stroke-linejoin="round" stroke-linecap="round">' +
    '<circle class="bag-sparkle" cx="16" cy="22" r="3"/>' +
    '<path class="bag-sparkle" d="M100 18c.5 3 1.8 4.3 4.8 4.8-3 .5-4.3 1.8-4.8 4.8-.5-3-1.8-4.3-4.8-4.8 3-.5 4.3-1.8 4.8-4.8z"/>' +
    '<path class="bag-body" d="M46 8h30l-7 18H53z"/>' +
    '<path class="bag-body" d="M53 26C30 36 24 56 24 66c0 17 15 26 37 26s37-9 37-26c0-10-6-30-29-40z"/>' +
    '<rect class="bag-band" x="50" y="24" width="22" height="7" rx="3"/>' +
    '<path class="bag-mark" d="m51 47 10 12 10-12M61 59v18M52 64h18M52 71h18"/>' +
    '<circle class="bag-coin" cx="21" cy="84" r="6"/>' +
    "</svg>",
};

// アドレスの「?month=2026-12」などを読む
function getParam(name) {
  return new URLSearchParams(location.search).get(name);
}

// 画面の下に、短いお知らせを出す
function toast(message) {
  let box = document.getElementById("toast");
  if (!box) {
    box = h("div", { id: "toast", class: "toast", role: "status", "aria-live": "polite" });
    document.body.append(box);
  }
  box.textContent = message;
  box.classList.add("is-shown");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.remove("is-shown"), 2200);
}

// カテゴリの色の丸
function categoryDot(category) {
  return h("span", { class: "dot", style: { "--dot": `var(--cat-${category.color})` }, "aria-hidden": "true" });
}

// 記録1件の行（ホームの「最近の記録」などで使う）
function recordRow(record) {
  const category = Categories.find(record.type, record.categoryId);
  const payment = record.type === "expense" ? Payments.name(record.payment) : "";
  return h(
    "a",
    { class: "record-row", href: `input.html?id=${encodeURIComponent(record.id)}`, "aria-label": `${DateUtil.short(record.date)} ${category.name} ${Money.signed(record.amount, record.type)}（修正する）` },
    h("span", { class: "record-date" }, DateUtil.short(record.date)),
    h(
      "span",
      { class: "record-main" },
      h("span", { class: "record-title" }, categoryDot(category), h("span", { class: "record-category" }, category.name), record.memo ? h("span", { class: "record-memo" }, record.memo) : null),
      payment ? h("span", { class: "record-sub" }, payment) : null
    ),
    h("span", { class: "record-amount" + (record.type === "income" ? " is-income" : "") }, Money.signed(record.amount, record.type))
  );
}

// 固定費1件の名前（下に支払い方法を小さく出す。毎月金額が変わるものは、そのことも出す）
function fixedCostName(item) {
  const category = Categories.find("expense", item.categoryId);
  const payment = (Payments.name(item.payment) || "支払い方法：未設定") + (item.monthly ? "・毎月入力" : "");
  return h("span", { class: "line-name" }, categoryDot(category), h("span", { class: "line-text" }, h("span", {}, item.name), h("span", { class: "line-sub" }, payment)));
}

/**
 * 支払い方法別の支出の一覧（ホーム・内訳で使う）
 * withMeter が true なら、支出全体に対する割合の棒も出す
 */
function paymentSplitList(summary) {
  const rows = Summary.paymentRows(summary);
  if (rows.length === 0) {
    return h("p", { class: "note" }, "この月の支出はまだありません。");
  }
  const percent = (amount) => (summary.expense > 0 ? (amount / summary.expense) * 100 : 0);
  // 0円でなければ、細くても見えるように最低 6px
  const segment = (amount, className) => (amount > 0 ? h("span", { class: `meter-segment ${className}`, style: { width: `max(${percent(amount).toFixed(1)}%, 6px)` } }) : null);
  const part = (name, amount, className) => (amount > 0 ? h("span", { class: `pay-split-item ${className}` }, h("span", { class: "pay-split-name" }, name), h("b", {}, Money.format(amount))) : null);
  return h(
    "ul",
    { class: "plain-list" },
    rows.map((row) =>
      h(
        "li",
        { class: "meter-row" },
        h("div", { class: "line-row" }, h("span", {}, row.name), h("span", { class: "line-value" }, Money.format(row.total))),
        h(
          "div",
          { class: "meter is-split", role: "img", "aria-label": `支出全体の${Math.round(percent(row.total))}%（固定費${Money.format(row.fixed)}・変動費${Money.format(row.variable)}）` },
          segment(row.fixed, "is-fixed"),
          segment(row.variable, "is-variable")
        ),
        h("p", { class: "pay-split" }, part("固定", row.fixed, "is-fixed"), part("変動", row.variable, "is-variable"))
      )
    )
  );
}

// 支出の内わけ（固定支出・変動支出）。ホームと内訳の「支出」の箱の中に出す
function expenseSplit(summary) {
  return splitLines([
    { name: "固定", amount: summary.fixedTotal, color: "var(--split-fixed)" },
    { name: "変動", amount: summary.variableExpense, color: "var(--split-variable)" },
  ]);
}

// 収入の内わけ（カテゴリごと。その月にあるものだけ、多い順）。ホームと内訳の「収入」の箱の中に出す
function incomeSplit(summary) {
  const totals = new Map();
  summary.records.filter((r) => r.type === "income").forEach((r) => totals.set(r.categoryId, (totals.get(r.categoryId) || 0) + r.amount));
  if (totals.size === 0) return null;
  return splitLines(
    [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, amount]) => {
        const category = Categories.find("income", id);
        return { name: category.name, amount, color: `var(--cat-${category.color})` };
      })
  );
}

// 内わけの行（名前は色つき、¥の位置は縦にそろえる）
function splitLines(rows) {
  return h(
    "span",
    { class: "expense-split" },
    rows.map((row) => [h("span", { class: "split-name", style: { "--split-color": row.color } }, row.name), h("b", {}, Money.format(row.amount))]).flat()
  );
}

/* ---------- 上の帯・下のタブ・メニューを差し込む ---------- */
const NAV_ITEMS = [
  { page: "home", href: "index.html", label: "ホーム", icon: "home" },
  { page: "input", href: "input.html", label: "入力", icon: "input" },
  { page: "breakdown", href: "breakdown.html", label: "内訳", icon: "chart" },
  { page: "calendar", href: "calendar.html", label: "カレンダー", icon: "calendar" },
  { page: "savings", href: "savings.html", label: "貯金", icon: "bag" },
];

const MENU_EXTRA = [
  { page: "fixed", href: "fixed-costs.html", label: "固定費の編集", icon: "fixed" },
  { page: "backup", href: "backup.html", label: "バックアップ", icon: "backup" },
];

function setupLayout() {
  const page = document.body.dataset.page;

  // 更新のあと・その日はじめて開いたときは、自動の控えを取る
  if (AppStorage.isAvailable()) Snapshots.onOpen();

  // 上の帯
  const menuButton = h("button", { class: "round-button", type: "button", "aria-label": "メニューを開く", "aria-expanded": "false", "aria-controls": "drawer" }, icon("menu"));
  const header = h("header", { class: "header" }, menuButton, h("a", { class: "header-title", href: "index.html", "aria-label": `${APP_CONFIG.appName}（ホームへ）` }, APP_CONFIG.appSubtitle), h("span", { class: "header-spacer", "aria-hidden": "true" }));
  document.body.prepend(header);

  // 下のタブ
  const nav = h(
    "nav",
    { class: "bottom-nav", "aria-label": "画面の切り替え" },
    NAV_ITEMS.map((item) =>
      h("a", { class: "bottom-nav-item" + (item.page === page ? " is-active" : ""), href: item.href, "aria-current": item.page === page ? "page" : null }, icon(item.icon, "nav-icon"), h("span", {}, item.label))
    )
  );
  document.body.append(nav);

  // 左から出るメニュー
  const closeButton = h("button", { class: "round-button", type: "button", "aria-label": "メニューを閉じる" }, icon("close"));
  const drawer = h(
    "div",
    { class: "drawer", id: "drawer", hidden: true },
    h("div", { class: "drawer-backdrop", "data-close": "1" }),
    h(
      "div",
      { class: "drawer-panel", role: "dialog", "aria-modal": "true", "aria-label": "メニュー" },
      h("div", { class: "drawer-head" }, h("span", { class: "drawer-title" }, "メニュー"), closeButton),
      h(
        "ul",
        { class: "drawer-list" },
        // メニューにも、下のタブと同じイラストをつける
        [...NAV_ITEMS, ...MENU_EXTRA].map((item) =>
          h("li", {}, h("a", { class: "drawer-link" + (item.page === page ? " is-active" : ""), href: item.href, "aria-current": item.page === page ? "page" : null }, icon(item.icon, "nav-icon drawer-icon"), h("span", {}, item.label)))
        )
      )
    )
  );
  document.body.append(drawer);

  const open = () => {
    drawer.hidden = false;
    menuButton.setAttribute("aria-expanded", "true");
    closeButton.focus();
  };
  const close = () => {
    drawer.hidden = true;
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.focus();
  };
  menuButton.addEventListener("click", open);
  closeButton.addEventListener("click", close);
  drawer.addEventListener("click", (event) => event.target.dataset.close && close());
  document.addEventListener("keydown", (event) => event.key === "Escape" && !drawer.hidden && close());

  // データを保存できないブラウザのとき
  if (!AppStorage.isAvailable()) {
    document.querySelector("main").prepend(
      h("p", { class: "notice is-danger" }, "このブラウザでは、データを保存できません（プライベートブラウズ中など）。ふつうのウィンドウで開いてください。")
    );
  }
}

/* ---------- 下から出るシート（カレンダー・内訳で使う） ----------
   ページに1つだけ作っておき、中身（title・body）を入れかえて使う。
   閉じるのは ×・外側・Esc・つまみを下に引く。
   onClose：閉じたときに呼ぶ（なければ、開いたボタンに戻る） */
function bottomSheet({ onClose = null } = {}) {
  const body = h("div", { class: "day-sheet-body" });
  const title = h("h2", { class: "day-sheet-title", id: "day-sheet-title" });
  const closeButton = h("button", { type: "button", class: "round-button is-small day-sheet-close", "aria-label": "閉じる", onclick: () => close() }, icon("close"));
  const grabber = h("div", { class: "day-sheet-grabber", "aria-hidden": "true" }, h("span"));
  const panel = h(
    "div",
    { class: "day-sheet-panel", role: "dialog", "aria-modal": "true", "aria-labelledby": "day-sheet-title" },
    grabber,
    h("div", { class: "day-sheet-head" }, title, closeButton),
    body
  );
  const element = h("div", { class: "day-sheet", id: "day-sheet" }, h("div", { class: "day-sheet-backdrop", onclick: () => close() }), panel);
  document.body.append(element);
  let returnFocus = null;
  const isOpen = () => element.classList.contains("is-open");

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) close();
  });

  // つまみを下に引っぱると閉じる
  let dragStart = null;
  grabber.addEventListener("pointerdown", (event) => {
    dragStart = event.clientY;
    grabber.setPointerCapture(event.pointerId);
  });
  grabber.addEventListener("pointermove", (event) => {
    if (dragStart === null) return;
    panel.style.transform = `translateY(${Math.max(0, event.clientY - dragStart)}px)`;
  });
  grabber.addEventListener("pointerup", (event) => {
    if (dragStart === null) return;
    const distance = event.clientY - dragStart;
    dragStart = null;
    panel.style.transform = "";
    if (distance > 80) close();
  });

  function open(trigger) {
    returnFocus = trigger || null;
    element.classList.add("is-open");
    document.body.classList.add("is-sheet-open");
    closeButton.focus({ preventScroll: true });
  }

  function close() {
    if (!isOpen()) return;
    element.classList.remove("is-open");
    document.body.classList.remove("is-sheet-open");
    if (onClose) onClose(returnFocus);
    else if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  }

  return { element, title, body, open, close, isOpen };
}

/* ---------- 月の切り替え（ホーム・内訳・貯金で使う） ---------- */
function monthNav(ym, onChange) {
  const label = h("h1", { class: "month-label", "aria-live": "polite" }, Month.label(ym));
  let current = ym;
  const go = (diff) => {
    current = Month.shift(current, diff);
    label.textContent = Month.label(current);
    history.replaceState(null, "", `?month=${current}`);
    onChange(current);
  };
  const nav = h(
    "div",
    { class: "month-nav" },
    h("button", { class: "round-button is-small", type: "button", "aria-label": "前の月", onclick: () => go(-1) }, icon("chevronLeft")),
    label,
    h("button", { class: "round-button is-small", type: "button", "aria-label": "次の月", onclick: () => go(1) }, icon("chevronRight"))
  );
  // ボタンを押さずに月を変えたとき（カレンダーのシートで次の月の日へ進んだときなど）に、表示だけ合わせる
  nav.setMonth = (next) => {
    current = next;
    label.textContent = Month.label(current);
    history.replaceState(null, "", `?month=${current}`);
  };
  return nav;
}

// 年を変えるボタン（貯金画面）。見た目は monthNav と同じ
function yearNav(year, onChange) {
  const label = h("h1", { class: "month-label", "aria-live": "polite" }, `${year}年`);
  let current = year;
  const nav = h(
    "div",
    { class: "month-nav" },
    h("button", { class: "round-button is-small", type: "button", "aria-label": "前の年", onclick: () => go(-1) }, icon("chevronLeft")),
    label,
    h("button", { class: "round-button is-small", type: "button", "aria-label": "次の年", onclick: () => go(1) }, icon("chevronRight"))
  );
  // ボタンを押さずに年を変えたとき（ほかの年の日付で記録したとき）に、表示だけ合わせる
  nav.setYear = (next) => {
    current = next;
    label.textContent = `${current}年`;
    history.replaceState(null, "", `?year=${current}`);
  };
  const go = (diff) => {
    nav.setYear(current + diff);
    onChange(current);
  };
  return nav;
}

// アドレスの ?year= を読む（なければ ?month= の年、それもなければ今年）
function yearFromParam() {
  const year = getParam("year");
  return Number(/^[1-9]\d{3}$/.test(year || "") ? year : monthFromParam().slice(0, 4));
}

// アドレスの ?month= を読む（なければ今月）
function monthFromParam() {
  const ym = getParam("month");
  return Month.isValid(ym) ? ym : Month.current();
}

/* ---------- 確認の画面・お知らせの画面 ----------
   ブラウザの confirm() や alert() は、開く場所（お試し版・一部のスマホ）によって
   出ないことがあるので、アプリの中で自分で出す。 */

/**
 * 「よろしいですか？」の画面を出す。押した結果を true / false で返す
 * 使い方：if (!(await askConfirm({ title, message, okLabel, danger: true }))) return;
 */
function askConfirm({ title, message = "", okLabel = "OK", cancelLabel = "やめる", danger = false, alertOnly = false }) {
  return new Promise((resolve) => {
    const before = document.activeElement;
    const cancelButton = alertOnly ? null : h("button", { type: "button", class: "dialog-button is-cancel" }, cancelLabel);
    const okButton = h("button", { type: "button", class: "dialog-button" + (danger ? " is-danger" : " is-ok") }, okLabel);
    const titleId = "dialog-title-" + Date.now();
    const box = h(
      "div",
      { class: "dialog" },
      h("div", { class: "dialog-backdrop" }),
      h(
        "div",
        { class: "dialog-panel", role: "alertdialog", "aria-modal": "true", "aria-labelledby": titleId },
        h("h2", { class: "dialog-title", id: titleId }, title),
        message ? h("p", { class: "dialog-message" }, message) : null,
        h("div", { class: "dialog-buttons" }, cancelButton, okButton)
      )
    );
    const finish = (result) => {
      document.removeEventListener("keydown", onKey, true);
      box.remove();
      before?.focus?.({ preventScroll: true });
      resolve(result);
    };
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        finish(false);
      }
    };
    okButton.addEventListener("click", () => finish(true));
    cancelButton?.addEventListener("click", () => finish(false));
    box.querySelector(".dialog-backdrop").addEventListener("click", () => finish(alertOnly));
    document.addEventListener("keydown", onKey, true);
    document.body.append(box);
    // 消すなどの大事な操作では、まちがって押さないように「やめる」を選んでおく
    (danger && cancelButton ? cancelButton : okButton).focus({ preventScroll: true });
  });
}

/**
 * 金額を入れてもらう画面。入れた金額（数字）を返す。やめたときは null
 * 水道代のように請求がない月もあるので、0円も入れられる（空のままは入れられない）
 * 使い方：const amount = await askAmount({ title: "12月の光熱費", value: 8600 });
 */
function askAmount({ title, message = "", value = null, okLabel = "保存する" }) {
  return new Promise((resolve) => {
    const before = document.activeElement;
    const titleId = "dialog-title-" + Date.now();
    const input = h("input", {
      class: "boxed-input dialog-input",
      type: "text",
      inputmode: "numeric",
      autocomplete: "off",
      placeholder: "例：8,600",
      value: value === null ? "" : value.toLocaleString("ja-JP"),
      "aria-label": "金額（円）",
    });
    const error = h("p", { class: "field-error", hidden: true });
    const okButton = h("button", { type: "submit", class: "dialog-button is-ok" }, okLabel);
    const cancelButton = h("button", { type: "button", class: "dialog-button is-cancel" }, "やめる");
    const form = h(
      "form",
      { class: "dialog-panel", role: "dialog", "aria-modal": "true", "aria-labelledby": titleId, novalidate: true },
      h("h2", { class: "dialog-title", id: titleId }, title),
      message ? h("p", { class: "dialog-message" }, message) : null,
      h("div", { class: "dialog-amount" }, h("span", { class: "amount-yen", "aria-hidden": "true" }, "¥"), input),
      error,
      h("div", { class: "dialog-buttons" }, cancelButton, okButton)
    );
    const box = h("div", { class: "dialog" }, h("div", { class: "dialog-backdrop" }), form);
    const finish = (result) => {
      document.removeEventListener("keydown", onKey, true);
      box.remove();
      before?.focus?.({ preventScroll: true });
      resolve(result);
    };
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        finish(null);
      }
    };
    input.addEventListener("input", () => {
      const parsed = Money.parse(input.value);
      input.value = parsed === null ? "" : Math.min(parsed, APP_CONFIG.maxAmount * 10).toLocaleString("ja-JP");
      error.hidden = true;
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const amount = Money.parse(input.value);
      let message = "";
      if (amount === null) message = "金額を入力してください（請求がない月は 0）。";
      else if (amount > APP_CONFIG.maxAmount) message = `金額は${APP_CONFIG.maxAmount.toLocaleString("ja-JP")}円までで入力してください。`;
      if (message) {
        error.textContent = message;
        error.hidden = false;
        input.focus();
        return;
      }
      finish(amount);
    });
    cancelButton.addEventListener("click", () => finish(null));
    box.querySelector(".dialog-backdrop").addEventListener("click", () => finish(null));
    document.addEventListener("keydown", onKey, true);
    document.body.append(box);
    input.focus();
  });
}

// お知らせだけの画面（OK だけ）
function notify(title, message = "") {
  return askConfirm({ title, message, okLabel: "OK", alertOnly: true });
}

/* ---------- 動き ---------- */
// 動きを減らす設定になっているか
function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// 開いたときに、カードを上から順に、ふわっと出す
// （動きが動かなくても、カードはふつうに見えるようにしてある）
function playEntrance() {
  if (prefersReducedMotion()) return;
  const main = document.querySelector("main");
  if (!main) return;
  const items = [];
  [...main.children].forEach((child) => {
    if (child.classList.contains("stack")) items.push(...child.children);
    else items.push(child);
  });
  items.slice(0, 10).forEach((item, index) => {
    item.style.setProperty("--rise-index", index);
    item.classList.add("rise");
    item.addEventListener("animationend", () => item.classList.remove("rise"), { once: true });
  });
}

/**
 * 金額が 0 から数え上がっていく動き（約0.9秒）
 * 最後は必ず本当の金額になる
 */
function countUp(element, amount, format = Money.format) {
  if (prefersReducedMotion() || amount === 0) {
    element.textContent = format(amount);
    return;
  }
  const start = performance.now();
  const duration = 900;
  const step = (now) => {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 4);
    element.textContent = format(t < 1 ? Math.round(amount * eased) : amount);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// 大きな金額の部品（数え上がる動きつき。読み上げは最後の金額だけ）
function countUpValue(amount) {
  const element = h("p", { class: "summary-value", "aria-label": Money.format(amount) }, Money.format(amount));
  countUp(element, amount);
  return element;
}

document.addEventListener("DOMContentLoaded", () => {
  setupLayout();
  // 各画面が中身を作り終わってから（このあとすぐ）、動きを始める
  setTimeout(playEntrance, 0);
});
