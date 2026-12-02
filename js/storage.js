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
                  { id, name, amount, categoryId, payment, from: "YYYY-MM", until: "YYYY-MM"|null }
                  payment は支払い方法（表示だけ。"bank" は口座引き落とし）。版1のころに登録したものは null（未設定）
                  from の月から until の月まで（until が null なら、ずっと）含める
   - savings    : 貯金の記録 { id, amount, date, memo, createdAt }（取り崩しは amount がマイナス）
   - savingsGoal: 貯金の目標金額（数字。未設定は null）
   - stickers   : ノーマネーデーに自分で選んだシール { "YYYY-MM-DD": シールのid }
                  （選んでいない日は「おまかせ」で、ここには入らない）
   - inputPrefs : 入力画面で前回選んだもの（カテゴリ・支払い方法）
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
    const list = this.all().map((record) => (record.id === id ? { ...record, ...changes } : record));
    return AppStorage.save("records", list);
  },

  remove(id) {
    return AppStorage.save("records", this.all().filter((record) => record.id !== id));
  },
};

/* ---------- 固定費 ----------
   金額などを変えたときは、その月から新しい内容にして、前の月まではそのまま残す。
   （過去の月の集計が、あとから変わらないようにするため） */
const FixedCosts = {
  all() {
    // 支払い方法がない古いデータは「未設定（null）」として扱う
    return AppStorage.load("fixedCosts", []).map((item) => ({ ...item, payment: item.payment ?? null }));
  },

  // 指定した月に含まれる固定費
  activeIn(ym) {
    return this.all().filter((item) => item.from <= ym && (item.until === null || ym <= item.until));
  },

  add(item, ym) {
    const list = this.all();
    list.push({ ...item, id: newId(), from: ym, until: null });
    return AppStorage.save("fixedCosts", list);
  },

  // ym の月から内容を変える
  change(id, ym, changes) {
    const list = this.all();
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) return false;
    const old = list[index];
    if (old.from === ym) {
      // この月から始まったものは、そのまま書き換える
      list[index] = { ...old, ...changes };
    } else {
      // 前の月までで終わりにして、この月からの新しい内容を足す
      list[index] = { ...old, until: Month.prev(ym) };
      list.push({ ...old, ...changes, id: newId(), from: ym, until: old.until });
    }
    return AppStorage.save("fixedCosts", list);
  },

  // ym の月から含めないようにする
  stop(id, ym) {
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
    return AppStorage.save("savings", this.all().filter((item) => item.id !== id));
  },

  goal() {
    return AppStorage.load("savingsGoal", null);
  },

  // 目標を決める（null で未設定にもどす）
  setGoal(amount) {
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
  VERSION: 3,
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
    return this.KEYS.every((key) => AppStorage.save(key, backup.data[key]));
  },

  lastExportedAt() {
    return AppStorage.load("lastBackupAt", null);
  },

  markExported(isoString) {
    AppStorage.save("lastBackupAt", isoString);
  },
};
