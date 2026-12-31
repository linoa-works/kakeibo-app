/* =========================================
   計算と表示の形をととのえる道具
   ========================================= */

/* ---------- 月（"YYYY-MM"） ---------- */
const Month = {
  current() {
    return DateUtil.today().slice(0, 7);
  },

  isValid(ym) {
    return typeof ym === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(ym);
  },

  // ずらす（-1 で前の月、1 で次の月）
  shift(ym, diff) {
    const [year, month] = ym.split("-").map(Number);
    const date = new Date(year, month - 1 + diff, 1);
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
  },

  prev(ym) {
    return this.shift(ym, -1);
  },

  next(ym) {
    return this.shift(ym, 1);
  },

  // "2026年12月"
  label(ym) {
    const [year, month] = ym.split("-").map(Number);
    return `${year}年${month}月`;
  },

  // グラフ用の短い名前 "12月"（1月だけ "2027年1月" のように年をつける）
  shortLabel(ym) {
    const [year, month] = ym.split("-").map(Number);
    return month === 1 ? `${year}年1月` : `${month}月`;
  },

  // その月の最後の日 "2026-12-31"
  lastDay(ym) {
    const [year, month] = ym.split("-").map(Number);
    return ym + "-" + String(new Date(year, month, 0).getDate()).padStart(2, "0");
  },
};

/* ---------- 日付（"YYYY-MM-DD"） ---------- */
const DateUtil = {
  // 今日（端末の時刻で）
  today() {
    const now = new Date();
    return (
      now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0")
    );
  },

  isValid(text) {
    if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    const [year, month, day] = text.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  },

  // days 日ずらした日にち（"2026-12-31" と 1 → "2027-01-01"）
  shift(text, days) {
    const [year, month, day] = text.split("-").map(Number);
    const date = new Date(year, month - 1, day + days);
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  },

  // "12/1"
  short(text) {
    const [, month, day] = text.split("-").map(Number);
    return `${month}/${day}`;
  },

  // "2026/12/01"
  full(text) {
    return text.replaceAll("-", "/");
  },
};

/* ---------- 金額 ---------- */
const Money = {
  // 12345 → "¥12,345"（マイナスは "−¥12,345"）
  format(amount) {
    const text = "¥" + Math.abs(amount).toLocaleString("ja-JP");
    return amount < 0 ? "−" + text : text;
  },

  // 符号つき（支出は "−¥"、収入は "+¥"）
  signed(amount, type) {
    return (type === "income" ? "+" : "−") + "¥" + amount.toLocaleString("ja-JP");
  },

  // 入力欄の文字から数字だけを取り出す（全角数字も使える）。数字がなければ null
  parse(text) {
    const digits = String(text)
      .replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
      .replace(/\D/g, "");
    return digits === "" ? null : Number(digits);
  },
};

/* ---------- カテゴリ・支払い方法を探す ---------- */
const Categories = {
  list(type) {
    return type === "income" ? APP_CONFIG.incomeCategories : APP_CONFIG.expenseCategories;
  },

  /**
   * 選べるカテゴリ（where："variable"＝入力画面 ／ "fixed"＝固定費）
   * keepId：今の記録が使っているカテゴリ。選べないカテゴリでも、修正のときは残しておく
   */
  choices(type, where, keepId = null) {
    // hidden のカテゴリは選べない（前の記録を修正するときだけ残す）
    if (type === "income") return APP_CONFIG.incomeCategories.filter((category) => !category.hidden || category.id === keepId);
    const list = APP_CONFIG.expenseCategories.filter((category) => !category.use || category.use === "both" || category.use === where || category.id === keepId);
    if (where !== "fixed") return list;
    // 固定費は、決めた順番にならべる（順番にないものは最後）
    const order = APP_CONFIG.fixedCategoryOrder;
    const rank = (id) => (order.includes(id) ? order.indexOf(id) : order.length);
    return [...list].sort((a, b) => rank(a.id) - rank(b.id));
  },

  // 固定費にしたとき、最初から「毎月金額が変わる」にするカテゴリか
  isMonthly(id) {
    return Boolean(APP_CONFIG.expenseCategories.find((category) => category.id === id)?.monthly);
  },

  // 見つからないとき（設定から消したなど）は「その他」として扱う
  find(type, id) {
    const list = this.list(type);
    return list.find((category) => category.id === id) || { id, name: "（不明なカテゴリ）", color: "other" };
  },
};

const Payments = {
  // 入力の支払い方法と、固定費の支払い方法の両方から探す
  name(id) {
    const found = [...APP_CONFIG.payments, ...APP_CONFIG.fixedPayments].find((payment) => payment.id === id);
    return found ? found.name : "";
  },
};

/* ---------- 月のまとめ ---------- */
const Summary = {
  month(ym) {
    const records = Records.inMonth(ym);
    const fixedList = FixedCosts.activeIn(ym);

    const income = records.filter((r) => r.type === "income").reduce((sum, r) => sum + r.amount, 0);
    const variableExpense = records.filter((r) => r.type === "expense").reduce((sum, r) => sum + r.amount, 0);
    const fixedTotal = fixedList.reduce((sum, item) => sum + item.amount, 0);
    const expense = variableExpense + fixedTotal;

    // 支払い方法別（記録した支出だけ。固定費は下の byFixedPayment で別に数える）
    const byPayment = {};
    APP_CONFIG.payments.forEach((payment) => (byPayment[payment.id] = 0));
    records
      .filter((r) => r.type === "expense" && r.payment in byPayment)
      .forEach((r) => (byPayment[r.payment] += r.amount));

    // 固定費の支払い方法別（金額がまだ入っていない「毎月金額が変わる」固定費は 0円。支払い方法のない古いデータは ""）
    const byFixedPayment = {};
    APP_CONFIG.fixedPayments.forEach((payment) => (byFixedPayment[payment.id] = 0));
    fixedList.forEach((item) => {
      const key = item.payment in byFixedPayment ? item.payment : "";
      byFixedPayment[key] = (byFixedPayment[key] || 0) + item.amount;
    });

    return { records, fixedList, income, variableExpense, fixedTotal, expense, remain: income - expense, byPayment, byFixedPayment };
  },

  // 支払い方法別の支出（固定費と変動費を分けて持つ）。0円の支払い方法は入れない
  // 並びは、入力の支払い方法 → 固定費だけの支払い方法（口座引き落としなど）→ 支払い方法のない古い固定費
  paymentRows(summary) {
    const list = [...APP_CONFIG.payments];
    APP_CONFIG.fixedPayments.forEach((payment) => {
      if (!list.some((item) => item.id === payment.id)) list.push(payment);
    });
    list.push({ id: "", name: "支払い方法なし" });
    return list
      .map((payment) => {
        const fixed = summary.byFixedPayment[payment.id] || 0;
        const variable = summary.byPayment[payment.id] || 0;
        return { id: payment.id, name: payment.name, fixed, variable, total: fixed + variable };
      })
      .filter((row) => row.total > 0);
  },

  // カテゴリ別の支出（固定費も、そのカテゴリに入れる）。多い順
  byCategory(ym) {
    const totals = new Map();
    const addTo = (categoryId, amount) => totals.set(categoryId, (totals.get(categoryId) || 0) + amount);
    Records.inMonth(ym)
      .filter((r) => r.type === "expense")
      .forEach((r) => addTo(r.categoryId, r.amount));
    FixedCosts.activeIn(ym).forEach((item) => addTo(item.categoryId, item.amount));
    return [...totals.entries()]
      .map(([categoryId, amount]) => ({ category: Categories.find("expense", categoryId), amount }))
      .filter((row) => row.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  },

  // あるカテゴリの支出の、月ごとの合計（endYm までの months か月分。固定費も入れる）
  categoryTrend(categoryId, endYm, months) {
    const rows = [];
    for (let i = months - 1; i >= 0; i--) {
      const ym = Month.shift(endYm, -i);
      const recorded = Records.inMonth(ym)
        .filter((r) => r.type === "expense" && r.categoryId === categoryId)
        .reduce((sum, r) => sum + r.amount, 0);
      const fixed = FixedCosts.activeIn(ym)
        .filter((item) => item.categoryId === categoryId)
        .reduce((sum, item) => sum + item.amount, 0);
      rows.push({ ym, amount: recorded + fixed });
    }
    return rows;
  },

  // 貯金の1年の積み上がり（1月に0円から始まる）
  // 返す形：{ list: その年の記録, total: その年に貯めた金額, rows: [{ ym, added, total }, ...] }
  // rows は1月から。今年は今月まで（それより先の日付の記録があれば、その月まで）
  savingsYear(year) {
    const list = Savings.all().filter((item) => item.date.slice(0, 4) === String(year));
    const last = this.savingsLastMonth(list);
    return this.savingsRows(list, `${year}-01`, last < `${year}-12` ? last : `${year}-12`);
  },

  // 貯金のこれまで全部の積み上がり（はじめて記録した月から）。返す形は savingsYear と同じ
  savingsAll() {
    const list = Savings.all();
    const last = this.savingsLastMonth(list);
    const first = list.reduce((min, item) => (item.date.slice(0, 7) < min ? item.date.slice(0, 7) : min), last);
    return this.savingsRows(list, first, last);
  },

  // 積み上がりの終わりの月（今月。それより先の日付の記録があれば、その月）
  savingsLastMonth(list) {
    return list.reduce((max, item) => (item.date.slice(0, 7) > max ? item.date.slice(0, 7) : max), Month.current());
  },

  // first の月から last の月まで、月ごとに足していく
  savingsRows(list, first, last) {
    const rows = [];
    let total = 0;
    for (let ym = first; ym <= last; ym = Month.next(ym)) {
      const added = list.filter((item) => item.date.slice(0, 7) === ym).reduce((sum, item) => sum + item.amount, 0);
      total += added;
      rows.push({ ym, added, total });
    }
    return { list, total, rows };
  },

  // 日ごとの支出（記録した支出だけ。固定費は日付がないので入れない）
  // 返す形：{ "2026-12-01": { amount, count }, ... }
  dailyExpense(ym) {
    const days = {};
    Records.inMonth(ym)
      .filter((r) => r.type === "expense")
      .forEach((r) => {
        days[r.date] = days[r.date] || { amount: 0, count: 0 };
        days[r.date].amount += r.amount;
        days[r.date].count += 1;
      });
    return days;
  },

  // 新しい順（日付が同じなら、あとで入力したものが先）
  sortNewest(records) {
    return [...records].sort((a, b) => (a.date === b.date ? (b.createdAt > a.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1));
  },
};
