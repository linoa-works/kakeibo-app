/* =========================================
   グラフ（Chart.js）を作る道具
   色・字体は css/style.css の :root から読む。
   Chart.js が読み込めないとき（電波がないなど）は、グラフの代わりにお知らせを出す。
   表（数字の一覧）はグラフとは別に必ず出すので、グラフがなくても数字は見られる。
   ========================================= */

const Charts = {
  // :root の色などを読む
  cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  },

  isReady() {
    return typeof window.Chart === "function";
  },

  // Chart.js が届いたら fn を呼ぶ（届かなかったら onFail）。
  // Chart.js は async で読むので、画面を作るときにはまだ届いていないことがある
  whenReady(fn, onFail) {
    if (this.isReady()) return fn();
    const script = document.getElementById("chart-lib");
    // もう読み終わっている（または失敗している）なら、待たない
    if (!script || script.dataset.state) return onFail();
    script.addEventListener("load", () => (this.isReady() ? fn() : onFail()), { once: true });
    script.addEventListener("error", onFail, { once: true });
  },

  // 全部のグラフに共通の設定
  setupDefaults() {
    if (!this.isReady() || this.defaultsDone) return;
    Chart.defaults.font.family = this.cssVar("--font-base");
    Chart.defaults.font.size = 13;
    Chart.defaults.color = this.cssVar("--color-sub");
    Chart.defaults.animation = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 400 };
    this.defaultsDone = true;
  },

  /**
   * グラフを置く場所を作る
   * @param label 画面の読み上げ用の説明
   * @returns {{ element, draw(config) }}
   */
  box(label, className = "chart-box") {
    const canvas = h("canvas", { role: "img", "aria-label": label });
    const element = h("div", { class: className }, canvas);
    let chart = null;
    let latest = null; // まだ Chart.js が届いていないあいだに頼まれた、いちばん新しいグラフ
    const fail = () => {
      element.classList.remove("is-loading");
      element.replaceChildren(h("p", { class: "note" }, "グラフを読み込めませんでした（電波が弱いときなど）。数字は下の表で見られます。"));
    };
    const render = (config) => {
      this.setupDefaults();
      if (chart) chart.destroy();
      element.classList.remove("is-loading");
      chart = new Chart(canvas, config);
    };
    return {
      element,
      draw: (config) => {
        if (this.isReady()) return render(config);
        // 届くまでは場所だけとっておき、届いたらいちばん新しいグラフを描く
        const waiting = latest !== null;
        latest = config;
        element.classList.add("is-loading");
        if (!waiting) this.whenReady(() => render(latest), fail);
      },
    };
  },

  // ドーナツグラフ（rows: [{ label, amount, color }]）
  donutConfig(rows) {
    return {
      type: "doughnut",
      data: {
        labels: rows.map((row) => row.label),
        datasets: [
          {
            data: rows.map((row) => row.amount),
            backgroundColor: rows.map((row) => row.color),
            borderColor: this.cssVar("--color-card"),
            borderWidth: 3,
            hoverOffset: 6,
          },
        ],
      },
      options: {
        cutout: "62%",
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (item) => ` ${item.label} ${Money.format(item.raw)}` } },
        },
      },
    };
  },

  // 棒グラフ・折れ線グラフ（labels と values は同じ長さ）
  seriesConfig(type, labels, values, seriesLabel) {
    const color = this.cssVar("--color-chart");
    return {
      type,
      data: {
        labels,
        datasets: [
          {
            label: seriesLabel,
            data: values,
            backgroundColor: type === "line" ? this.cssVar("--color-chart-soft") : color,
            borderColor: color,
            borderWidth: type === "line" ? 2.5 : 0,
            borderRadius: 6,
            maxBarThickness: 32,
            fill: type === "line",
            tension: 0.3,
            pointRadius: 3,
            pointBackgroundColor: color,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (item) => ` ${Money.format(item.raw)}` } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } },
          y: {
            beginAtZero: true,
            grid: { color: this.cssVar("--color-line") },
            border: { display: false },
            ticks: { maxTicksLimit: 5, callback: (value) => Charts.shortYen(value) },
          },
        },
      },
    };
  },

  // 目盛り用の短い金額 "¥12万" など
  shortYen(value) {
    if (Math.abs(value) >= 10000) return "¥" + (value / 10000).toLocaleString("ja-JP", { maximumFractionDigits: 1 }) + "万";
    return "¥" + value.toLocaleString("ja-JP");
  },
};

// 「表で見る」（グラフと同じ数字を表で出す）
function chartTable(caption, headers, rows) {
  return h(
    "details",
    { class: "chart-table" },
    h("summary", {}, "表で見る"),
    h(
      "table",
      {},
      h("caption", { class: "visually-hidden" }, caption),
      h("thead", {}, h("tr", {}, headers.map((text, i) => h("th", { scope: "col", class: i > 0 ? "is-number" : null }, text)))),
      h("tbody", {}, rows.map((cells) => h("tr", {}, cells.map((text, i) => (i === 0 ? h("th", { scope: "row" }, text) : h("td", { class: "is-number" }, text))))))
    )
  );
}
