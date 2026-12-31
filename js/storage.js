/* =========================================
   データの保存と読み込み
   データの保存・読み込みは、必ずこのファイルを通して行います。
   （将来クラウド保存に変えるときは、このファイルだけを書き換えます）

   保存しているデータ
   - records    : 支出・収入の記録
                  { id, type: "expense"|"income", amount, date: "YYYY-MM-DD",
                    categoryId, payment: "cash"|"credit"|"emoney"|null, memo, createdAt }
                  （payment は支出のときだけ。収入は null）
   - fixedCosts : 固定費（毎月自動で支出に入る）
                  { id, name, amount, categoryId, payment, monthly, amounts, from: "YYYY-MM", until: "YYYY-MM"|null }
                  monthly が true の固定費（光熱費など）は、月ごとの金額を amounts { "YYYY-MM": 金額 } に入れる
                  （amount は使わない。入れていない月は 0 円として数え、「未入力」と出す）
                  payment は支払い方法（表示だけ。"bank" は口座引き落とし）。版1のころに登録したものは null（未設定）
                  from の月から until の月まで（until が null なら、ずっと）含める
   - savings    : 貯金の記録 { id, amount, date, memo, createdAt }（取り崩しは amount がマイナス）
   - savingsGoal: 貯金の目標金額（数字。未設定は null）
   - stickers   : ノーマネーデーに自分で選んだシール { "YYYY-MM-DD": シールのid }
                  （選んでいない日は「おまかせ」で、ここには入らない）
   - inputPrefs : 入力画面で前回選んだもの（カテゴリ・支払い方法）
   - snapshots  : 自動で取っておく控え（下の Snapshots を見る。バックアップのファイルには入れない）
   - appVersion : 前に開いたときのアプリの版（更新に気づくため）
   ========================================= */

const AppStorage = {
  PREFIX: "kakeibo.",

  // ブラウザにデータを保存できるか（プライベートモードなどでは使えないことがある）
  isAvailable() {
    try {
      const key = this.PREFIX + "__test";
      localStorage.setItem(key, "1");
      localStorage.removeItem(key);
      return true;
    } catch (error) {
      return false;
    }
  },

  load(key, fallback) {
    try {
      const text = localStorage.getItem(this.PREFIX + key);
      return text === null ? fallback : JSON.parse(text);
    } catch (error) {
      return fallback;
    }
  },

  // 保存できたら true、できなかったら false を返す
  save(key, value) {
    try {
      localStorage.setItem(this.PREFIX + key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  },
};

// データにつける、重ならない番号を作る
function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* ---------- 支出・収入の記録 ---------- */
const Records = {
  all() {
    return AppStorage.load("records", []);
  },

  get(id) {
    return this.all().find((record) => record.id === id) || null;
  },

  // 指定した月（"YYYY-MM"）の記録
  inMonth(ym) {
    return this.all().filter((record) => record.date.slice(0, 7) === ym);
  },

  add(record) {
    const list = this.all();
    list.push({ ...record, id: newId(), createdAt: new Date().toISOString() });
    return AppStorage.save("records", list);
  },

  update(id, changes) {
    Snapshots.take("記録を修正する前");
    const list = this.all().map((record) => (record.id === id ? { ...record, ...changes } : record));
    return AppStorage.save("records", list);
  },

  remove(id) {
    Snapshots.take("記録を削除する前");
    return AppStorage.save("records", this.all().filter((record) => record.id !== id));
  },
};

/* ---------- 固定費 ----------
   金額などを変えたときは、その月から新しい内容にして、前の月まではそのまま残す。
   （過去の月の集計が、あとから変わらないようにするため） */
const FixedCosts = {
  all() {
    // 支払い方法がない古いデータは「未設定（null）」、毎月の金額がない古いデータは「毎月同じ金額」として扱う
    return AppStorage.load("fixedCosts", []).map((item) => ({
      ...item,
      payment: item.payment ?? null,
      monthly: Boolean(item.monthly),
      amounts: item.amounts && typeof item.amounts === "object" ? item.amounts : {},
    }));
  },

  // 指定した月に含まれる固定費（amount は、その月の金額にして返す）
  // needsAmount：毎月金額が変わる固定費で、その月の金額をまだ入れていない
  activeIn(ym) {
    return this.all()
      .filter((item) => item.from <= ym && (item.until === null || ym <= item.until))
      .map((item) => {
        if (!item.monthly) return { ...item, needsAmount: false };
        const amount = item.amounts[ym];
        return { ...item, amount: amount ?? 0, needsAmount: amount === undefined || amount === null };
      });
  },

  // 毎月金額が変わる固定費の、ym の月の金額を入れる（null で未入力に戻す）
  setMonthAmount(id, ym, amount) {
    Snapshots.take("固定費の月の金額を入れる前");
    const list = this.all();
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) return false;
    const amounts = { ...list[index].amounts };
    if (amount === null) delete amounts[ym];
    else amounts[ym] = amount;
    list[index] = { ...list[index], amounts };
    return AppStorage.save("fixedCosts", list);
  },

  add(item, ym) {
    const list = this.all();
    list.push({ ...item, id: newId(), from: ym, until: null });
    return AppStorage.save("fixedCosts", list);
  },

  // ym の月から内容を変える
  change(id, ym, changes) {
    Snapshots.take("固定費を変更する前");
    const list = this.all();
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) return false;
    const old = list[index];
    if (old.from === ym) {
      // この月から始まったものは、そのまま書き換える
      list[index] = { ...old, ...changes };
    } else {
      // 前の月までで終わりにして、この月からの新しい内容を足す
      // 新しい内容は、前の内容のすぐ後ろに入れる（並び順が変わらないように）
      list[index] = { ...old, until: Month.prev(ym) };
      list.splice(index + 1, 0, { ...old, ...changes, id: newId(), from: ym, until: old.until });
    }
    return AppStorage.save("fixedCosts", list);
  },

  // ym の月の固定費の中で、id の固定費を to 番目（0 から数える）に動かす
  // 並び順は保存している順番そのもの。ほかの月にしかない固定費の位置は変えない
  // （金額は変わらないので、控えは取らない）
  moveTo(id, ym, to) {
    const list = this.all();
    const slots = list.map((item, index) => index).filter((index) => list[index].from <= ym && (list[index].until === null || ym <= list[index].until));
    const active = slots.map((index) => list[index]);
    const from = active.findIndex((item) => item.id === id);
    if (from < 0 || to < 0 || to >= active.length) return false;
    if (from === to) return true;
    const [moving] = active.splice(from, 1);
    active.splice(to, 0, moving);
    // この月の固定費が入っていた場所に、新しい順番で入れなおす
    slots.forEach((slot, i) => (list[slot] = active[i]));
    return AppStorage.save("fixedCosts", list);
  },

  // ym の月から含めないようにする
  stop(id, ym) {
    Snapshots.take("固定費をやめる前");
    const list = this.all();
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) return false;
    if (list[index].from === ym) {
      list.splice(index, 1);
    } else {
      list[index] = { ...list[index], until: Month.prev(ym) };
    }
    return AppStorage.save("fixedCosts", list);
  },
};

/* ---------- 貯金 ----------
   amount は、貯めたときはプラス、取り崩したときはマイナス */
const Savings = {
  all() {
    return AppStorage.load("savings", []);
  },

  // 全部の合計（upToDate を渡すと、その日までの合計）
  total(upToDate = null) {
    return this.all()
      .filter((item) => upToDate === null || item.date <= upToDate)
      .reduce((sum, item) => sum + item.amount, 0);
  },

  add(item) {
    const list = this.all();
    list.push({ ...item, id: newId(), createdAt: new Date().toISOString() });
    return AppStorage.save("savings", list);
  },

  remove(id) {
    Snapshots.take("貯金の記録を削除する前");
    return AppStorage.save("savings", this.all().filter((item) => item.id !== id));
  },

  goal() {
    return AppStorage.load("savingsGoal", null);
  },

  // 目標を決める（null で未設定にもどす）
  setGoal(amount) {
    Snapshots.take("貯金目標を変える前");
    return AppStorage.save("savingsGoal", amount);
  },
};

/* ---------- ノーマネーデーのシール ---------- */
const Stickers = {
  all() {
    const value = AppStorage.load("stickers", {});
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  },

  // その日に自分で選んだシール（おまかせなら null）
  chosen(date) {
    return this.all()[date] || null;
  },

  // シールを選ぶ（null で「おまかせ」に戻す）
  choose(date, stickerId) {
    const map = this.all();
    if (stickerId) map[date] = stickerId;
    else delete map[date];
    return AppStorage.save("stickers", map);
  },
};

/* ---------- 入力画面で前回選んだもの ---------- */
const InputPrefs = {
  load() {
    return AppStorage.load("inputPrefs", {});
  },

  save(prefs) {
    return AppStorage.save("inputPrefs", { ...this.load(), ...prefs });
  },
};

/* ---------- バックアップ ----------
   形：{ app: "kakeibo-backup", version, exportedAt, data }
   データの形を変えたら VERSION を上げ、migrate() で古い形も読めるようにする。 */
const Backup = {
  APP_MARK: "kakeibo-backup",
  // 版1：最初の形 ／ 版2：固定費に支払い方法（payment）がついた ／ 版3：シール（stickers）がついた
  // 版4：固定費に「毎月金額が変わる」（monthly・amounts）がついた
  VERSION: 4,
  KEYS: ["records", "fixedCosts", "savings", "savingsGoal", "stickers"],
  // データがないときの中身
  EMPTY: { records: [], fixedCosts: [], savings: [], savingsGoal: null, stickers: {} },

  // 今のデータをまとめる
  create() {
    const data = {};
    this.KEYS.forEach((key) => (data[key] = AppStorage.load(key, this.EMPTY[key])));
    return {
      app: this.APP_MARK,
      version: this.VERSION,
      exportedAt: new Date().toISOString(),
      data,
    };
  },

  /**
   * 読み込んだ文字を調べて、正しいバックアップなら中身を返す
   * @returns {{ backup } | { error }}
   */
  parse(text) {
    let backup;
    try {
      backup = JSON.parse(text);
    } catch (error) {
      return { error: "ファイルを読み込めませんでした。このアプリで書き出したバックアップのファイルを選んでください。" };
    }
    if (!backup || backup.app !== this.APP_MARK || !backup.data || typeof backup.data !== "object") {
      return { error: "この家計簿アプリのバックアップのファイルではないようです。" };
    }
    if (typeof backup.version !== "number" || backup.version > this.VERSION) {
      return { error: "このバックアップは新しい版のアプリで作られたため、読み込めません。" };
    }
    const data = this.migrate(backup.version, backup.data);
    const arraysOk = ["records", "fixedCosts", "savings"].every((key) => Array.isArray(data[key]));
    if (!arraysOk) {
      return { error: "バックアップの中身が壊れているようです。" };
    }
    return { backup: { ...backup, data } };
  },

  // 古い版のバックアップを、今の形に直す
  migrate(version, data) {
    let fixedCosts = Array.isArray(data.fixedCosts) ? data.fixedCosts : [];
    if (version < 2) {
      // 版1の固定費には支払い方法がないので「未設定」にする
      fixedCosts = fixedCosts.map((item) => ({ ...item, payment: null }));
    }
    if (version < 4) {
      // 版3までの固定費は、すべて「毎月同じ金額」
      fixedCosts = fixedCosts.map((item) => ({ ...item, monthly: false, amounts: {} }));
    }
    return {
      records: data.records || [],
      fixedCosts,
      savings: data.savings || [],
      savingsGoal: data.savingsGoal ?? null,
      // 版2までにはシールがないので、空にする
      stickers: data.stickers && typeof data.stickers === "object" && !Array.isArray(data.stickers) ? data.stickers : {},
    };
  },

  // 今のデータを、バックアップの中身で置き換える
  restore(backup) {
    Snapshots.take("バックアップを読み込む前");
    return this.KEYS.every((key) => AppStorage.save(key, backup.data[key]));
  },

  lastExportedAt() {
    return AppStorage.load("lastBackupAt", null);
  },

  markExported(isoString) {
    AppStorage.save("lastBackupAt", isoString);
  },
};

/* ---------- 自動の控え ----------
   データを失わないように、この端末の中に控えを自動で取っておく。
   ・アプリを更新したあと、初めて開いたとき（"update"）
   ・毎日、初めて開いたとき（"daily"）
   ・記録の修正や削除など、データを書きかえる前（"change"）
   それぞれ決まった数までとっておき、古いものから消す。
   「バックアップ」画面から、好きな時点に戻せる。 */
const Snapshots = {
  KEY: "snapshots",
  // 種類ごとに、とっておく数
  LIMITS: { update: 3, daily: 7, change: 10, undo: 2 },
  // 控え全体の大きさの上限（文字数。ブラウザの保存の上限は 5MB くらいなので、その 1/5 まで）
  // こえたら古い控えから消す（いちばん新しい控えは必ず残す）
  MAX_SIZE: 1000000,
  // 毎日の控えを取った日（画面を開くたびに控えを全部読まなくてすむように、日にちだけ別に覚えておく）
  DAILY_KEY: "snapshotDailyDate",

  all() {
    const list = AppStorage.load(this.KEY, []);
    return Array.isArray(list) ? list : [];
  },

  // 控えを取る。前の控えと中身が同じなら取らない
  take(reason, kind = "change") {
    const data = Backup.create().data;
    const text = JSON.stringify(data);
    const list = this.all();
    const sameKind = list.filter((item) => item.kind === kind);
    if (sameKind.length > 0 && JSON.stringify(sameKind[sameKind.length - 1].data) === text) return true;
    // データが何もないときは取らない
    if (data.records.length === 0 && data.fixedCosts.length === 0 && data.savings.length === 0) return true;
    list.push({ id: newId(), kind, reason, takenAt: new Date().toISOString(), data });
    return this.saveTrimmed(list);
  },

  // 種類ごとの数を守って保存する。いっぱいで保存できないときは、古いものから消して、もう一度
  saveTrimmed(list) {
    let kept = list;
    Object.entries(this.LIMITS).forEach(([kind, limit]) => {
      const ofKind = kept.filter((item) => item.kind === kind);
      const drop = new Set(ofKind.slice(0, Math.max(0, ofKind.length - limit)).map((item) => item.id));
      kept = kept.filter((item) => !drop.has(item.id));
    });
    // 大きくなりすぎたら、古いものから消す
    while (kept.length > 1 && JSON.stringify(kept).length > this.MAX_SIZE) kept = kept.slice(1);
    while (kept.length > 0) {
      if (AppStorage.save(this.KEY, kept)) return true;
      kept = kept.slice(1);
    }
    return false;
  },

  // いちばん新しい控えだけを残して、ほかを消す（「バックアップ」画面の「整理する」）。消した数を返す
  clearOld() {
    const list = this.all();
    if (list.length <= 1) return 0;
    return AppStorage.save(this.KEY, list.slice(-1)) ? list.length - 1 : 0;
  },

  // 開いたときに呼ぶ：更新のあと・その日はじめて、なら控えを取る
  onOpen() {
    const version = AppStorage.load("appVersion", null);
    // スマホに残っていた前の版の画面で開いたときは、版の記録を前にもどさない
    if (AppUpdate.isNewer(version, APP_CONFIG.version)) {
      AppUpdate.refresh();
    } else if (version !== APP_CONFIG.version) {
      if (version !== null) this.take(`アプリの更新（${APP_CONFIG.version}）のとき`, "update");
      AppStorage.save("appVersion", APP_CONFIG.version);
    }
    // 今日の控えをもう取っていたら、控えは読まない（ここが毎回いちばん重かった）
    const today = DateUtil.today();
    if (AppStorage.load(this.DAILY_KEY, null) === today) return;
    const hasToday = this.all().some((item) => item.kind === "daily" && toLocalDate(item.takenAt) === today);
    if (!hasToday) this.take("毎日の自動の控え", "daily");
    AppStorage.save(this.DAILY_KEY, today);
  },

  // ある控えの時点に戻す（戻す前の今のデータも、控えに取っておく）
  restore(id) {
    const snapshot = this.all().find((item) => item.id === id);
    if (!snapshot) return false;
    this.take("控えから戻す前", "undo");
    return Backup.KEYS.every((key) => AppStorage.save(key, snapshot.data[key] ?? Backup.EMPTY[key]));
  },
};

/* ---------- 前の版の画面で開いたときに、新しい版で開き直す ----------
   スマホは画面（HTML）を1つずつしばらく覚えているので、更新のすぐあとは
   「入力は新しい版、内訳は前の版」のようにまざることがある。
   もっと新しい版で開いたことがあるのに前の版の画面が出たら、読み直す。 */
const AppUpdate = {
  // a の版が b の版より新しいか（"1.30.0" と "1.29.0" など）
  isNewer(a, b) {
    if (typeof a !== "string" || typeof b !== "string") return false;
    const x = a.split(".").map(Number);
    const y = b.split(".").map(Number);
    for (let i = 0; i < 3; i++) {
      if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    }
    return false;
  },

  async refresh() {
    const href = location.href;
    // 入力をはじめていたら、書いたものが消えないように開き直さない
    let touched = false;
    const touch = () => (touched = true);
    ["pointerdown", "keydown", "input"].forEach((name) => addEventListener(name, touch, { capture: true, once: true }));
    try {
      const response = await fetch(href, { cache: "reload" });
      if (!response.ok) return;
      const found = (await response.text()).match(/js\/config\.js\?v=([\d.]+)/);
      if (!found || !this.isNewer(found[1], APP_CONFIG.version) || touched) return;
      // 同じ画面を何度も開き直さないように、1つの版につき1回だけにする
      const key = `${AppStorage.PREFIX}refreshed:${location.pathname}`;
      if (sessionStorage.getItem(key) === found[1]) return;
      sessionStorage.setItem(key, found[1]);
      history.replaceState(null, "", href);
      location.reload();
    } catch (error) {
      // 電波がないときなどは、そのまま使えるようにする
    }
  },
};

/* ---------- 端末の中で使っている量（「バックアップ」画面の「端末の中の整理」） ----------
   大きさは文字数で数える（ブラウザの保存の上限は、だいたい 500万文字＝5MB） */
const StorageInfo = {
  LIMIT: 5000000,
  // このアプリが使っている名前。これ以外の「kakeibo.」で始まるものは、前の版の残り
  KNOWN: ["records", "fixedCosts", "savings", "savingsGoal", "stickers", "snapshots", "appVersion", "inputPrefs", "lastBackupAt", "snapshotDailyDate"],

  keys() {
    const list = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(AppStorage.PREFIX)) list.push(key.slice(AppStorage.PREFIX.length));
      }
    } catch (error) {
      return [];
    }
    return list;
  },

  sizeOf(key) {
    try {
      return (localStorage.getItem(AppStorage.PREFIX + key) || "").length + key.length;
    } catch (error) {
      return 0;
    }
  },

  usage() {
    const keys = this.keys();
    const leftovers = keys.filter((key) => !this.KNOWN.includes(key));
    return {
      total: keys.reduce((sum, key) => sum + this.sizeOf(key), 0),
      snapshots: this.sizeOf("snapshots"),
      snapshotCount: Snapshots.all().length,
      leftovers,
    };
  },

  // 前の版の残りを消す
  removeLeftovers() {
    const leftovers = this.usage().leftovers;
    leftovers.forEach((key) => {
      try {
        localStorage.removeItem(AppStorage.PREFIX + key);
      } catch (error) {
        // 消せなくても、アプリは動く
      }
    });
    return leftovers.length;
  },

  // 1234567 → "1.2MB"、45678 → "45KB"
  format(size) {
    return size >= 1000000 ? `${(size / 1000000).toFixed(1)}MB` : `${Math.max(1, Math.round(size / 1000))}KB`;
  },
};

// "2026-12-02T01:23:45Z" → その端末の日付 "2026-12-02"
function toLocalDate(iso) {
  const date = new Date(iso);
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}
