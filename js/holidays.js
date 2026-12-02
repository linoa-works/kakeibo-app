/* =========================================
   日本の祝日（カレンダーで赤くするため）
   インターネットから取りに行かず、決まりから計算する（2020年以降の決まり）。
   - 決まった日（元日・建国記念の日など）
   - 「第○月曜日」の祝日（成人の日・海の日・敬老の日・スポーツの日）
   - 春分の日・秋分の日（計算式。2099年まで使える）
   - 振替休日（祝日が日曜なら、次の祝日でない日が休み）
   - 国民の休日（祝日と祝日にはさまれた平日）
   祝日の決まりが変わったときは、このファイルを直す。
   ========================================= */

const Holidays = {
  cache: {},

  // その日の祝日の名前（祝日でなければ null）
  name(dateText) {
    const year = Number(dateText.slice(0, 4));
    return this.ofYear(year)[dateText] || null;
  },

  // その年の祝日 { "YYYY-MM-DD": 名前 }
  ofYear(year) {
    if (this.cache[year]) return this.cache[year];
    const list = {};
    const key = (m, d) => `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const add = (m, d, name) => (list[key(m, d)] = name);
    // m 月の第 n 月曜日
    const nthMonday = (m, n) => {
      const first = new Date(year, m - 1, 1).getDay();
      return 1 + ((8 - first) % 7) + (n - 1) * 7;
    };
    const base = year - 1980;
    const spring = Math.floor(20.8431 + 0.242194 * base - Math.floor(base / 4));
    const autumn = Math.floor(23.2488 + 0.242194 * base - Math.floor(base / 4));

    add(1, 1, "元日");
    add(1, nthMonday(1, 2), "成人の日");
    add(2, 11, "建国記念の日");
    if (year >= 2020) add(2, 23, "天皇誕生日");
    add(3, spring, "春分の日");
    add(4, 29, "昭和の日");
    add(5, 3, "憲法記念日");
    add(5, 4, "みどりの日");
    add(5, 5, "こどもの日");
    // 2020年・2021年はオリンピックのため日にちが特別
    if (year === 2020) {
      add(7, 23, "海の日");
      add(7, 24, "スポーツの日");
      add(8, 10, "山の日");
    } else if (year === 2021) {
      add(7, 22, "海の日");
      add(7, 23, "スポーツの日");
      add(8, 8, "山の日");
    } else {
      add(7, nthMonday(7, 3), "海の日");
      add(8, 11, "山の日");
      add(10, nthMonday(10, 2), "スポーツの日");
    }
    add(9, nthMonday(9, 3), "敬老の日");
    add(9, autumn, "秋分の日");
    add(11, 3, "文化の日");
    add(11, 23, "勤労感謝の日");

    // 国民の休日：祝日と祝日にはさまれた日（日曜でなく、祝日でもない）
    Object.keys(list).forEach((dateText) => {
      const next = this.shift(dateText, 1);
      const after = this.shift(dateText, 2);
      if (list[after] && !list[next] && new Date(next.replaceAll("-", "/")).getDay() !== 0 && next.slice(0, 4) === String(year)) {
        list[next] = "国民の休日";
      }
    });

    // 振替休日：祝日が日曜なら、そのあとの祝日でない最初の日
    Object.keys(list)
      .sort()
      .forEach((dateText) => {
        if (new Date(dateText.replaceAll("-", "/")).getDay() !== 0) return;
        let day = this.shift(dateText, 1);
        while (list[day]) day = this.shift(day, 1);
        if (day.slice(0, 4) === String(year)) list[day] = "振替休日";
      });

    this.cache[year] = list;
    return list;
  },

  // 日付を n 日ずらす
  shift(dateText, n) {
    const [y, m, d] = dateText.split("-").map(Number);
    const date = new Date(y, m - 1, d + n);
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  },
};
