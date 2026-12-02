/* =========================================
   ノーマネーデーのシールの絵
   シールの種類と名前は js/config.js の stickers にある。
   色は css/style.css の「--st-○○」。
   絵は2回描く：1回目は白いふち（シールの切り口）、2回目が本体。
   ========================================= */

// 星の形（中心 cx,cy・外の半径 R・内の半径 r）
function starPath(cx, cy, R, r) {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? r : R;
    d += (i ? "L" : "M") + (cx + radius * Math.cos(angle)).toFixed(1) + " " + (cy + radius * Math.sin(angle)).toFixed(1);
  }
  return d + "Z";
}

// body：ふちをつける形 ／ detail：上に描く細かいところ（目など）
const STICKER_ART = {
  nmd: {
    body: '<circle class="f-mint" cx="20" cy="20" r="16"/>',
    detail: '<circle class="l-white" cx="20" cy="20" r="12.6" stroke-dasharray="2.2 2.2"/><text class="st-text" x="20" y="23.4">NMD</text>',
  },
  star: {
    body: `<path class="f-yellow" d="${starPath(20, 21.5, 18, 8.5)}"/>`,
    detail: '<circle class="f-ink" cx="16.8" cy="22" r="1.4"/><circle class="f-ink" cx="23.2" cy="22" r="1.4"/><ellipse class="f-pink" cx="14.6" cy="24.6" rx="1.6" ry="1"/><ellipse class="f-pink" cx="25.4" cy="24.6" rx="1.6" ry="1"/>',
  },
  flower: {
    body: [0, 1, 2, 3, 4]
      .map((i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        return `<circle class="f-pink" cx="${(20 + 9 * Math.cos(a)).toFixed(1)}" cy="${(20 + 9 * Math.sin(a)).toFixed(1)}" r="7"/>`;
      })
      .join(""),
    detail: '<circle class="f-yellow" cx="20" cy="20" r="5.2"/>',
  },
  heart: {
    body: '<path class="f-red" d="M20 34C8.5 26 4.5 19 7.6 12.6 10.4 7.4 17 7.6 20 12.6 23 7.6 29.6 7.4 32.4 12.6 35.5 19 31.5 26 20 34Z"/>',
    detail: '<ellipse class="f-white" cx="13.2" cy="15" rx="2.4" ry="1.6" transform="rotate(-35 13.2 15)"/>',
  },
  clover: {
    // ハートの形の葉っぱ4まいと、くき
    body:
      '<path class="f-green" d="M20.5 20.5q3.5 7 9.5 11.5l1.6-1.8q-6-4.5-9.4-10.6z"/>' +
      [45, 135, 225, 315]
        .map((deg) => `<path class="f-green" transform="rotate(${deg} 20 20) translate(20 20) scale(1.25) translate(-20 -20)" d="M20 20C14.5 16.5 11.6 12.6 13.6 9.4 15.4 6.8 18.8 7.2 20 9.8 21.2 7.2 24.6 6.8 26.4 9.4 28.4 12.6 25.5 16.5 20 20Z"/>`)
        .join(""),
    detail: '<circle class="f-white" cx="20" cy="20" r="1.6"/>',
  },
  paw: {
    body: '<ellipse class="f-brown" cx="20" cy="25.5" rx="8.6" ry="7.4"/><circle class="f-brown" cx="10.6" cy="16" r="4"/><circle class="f-brown" cx="16.6" cy="10.4" r="4.2"/><circle class="f-brown" cx="23.4" cy="10.4" r="4.2"/><circle class="f-brown" cx="29.4" cy="16" r="4"/>',
    detail: '',
  },
  piggy: {
    body: '<path class="f-pig" d="M9.5 13 8 5.5l7 4M30.5 13 32 5.5l-7 4"/><circle class="f-pig" cx="20" cy="21" r="14"/>',
    detail: '<ellipse class="f-pig-dark" cx="20" cy="24.5" rx="5.6" ry="3.8"/><circle class="f-ink" cx="18" cy="24.5" r="1"/><circle class="f-ink" cx="22" cy="24.5" r="1"/><circle class="f-ink" cx="14.6" cy="18" r="1.4"/><circle class="f-ink" cx="25.4" cy="18" r="1.4"/>',
  },
  smile: {
    body: '<circle class="f-yellow" cx="20" cy="20" r="15.5"/>',
    detail: '<circle class="f-ink" cx="15" cy="17" r="1.7"/><circle class="f-ink" cx="25" cy="17" r="1.7"/><path class="l-ink" d="M13.5 22.5c3.5 5 9.5 5 13 0"/><ellipse class="f-pink" cx="11.6" cy="22" rx="2" ry="1.2"/><ellipse class="f-pink" cx="28.4" cy="22" rx="2" ry="1.2"/>',
  },
};

const StickerArt = {
  ids() {
    return APP_CONFIG.stickers.map((sticker) => sticker.id);
  },

  name(id) {
    const found = APP_CONFIG.stickers.find((sticker) => sticker.id === id);
    return found ? found.name : "";
  },

  // おまかせのシール（日付から決まるので、毎回同じシールになる）
  auto(date) {
    const ids = this.ids();
    return ids[this.seed(date) % ids.length];
  },

  // 日付から作る、ばらばらに見える数（同じ日付なら、いつも同じ数）
  seed(date) {
    let value = 2166136261;
    for (const char of date) {
      value ^= char.charCodeAt(0);
      value = Math.imul(value, 16777619) >>> 0;
    }
    return value;
  },

  // その日のシール（自分で選んだもの。なければおまかせ）
  forDate(date) {
    const chosen = Stickers.chosen(date);
    return chosen && STICKER_ART[chosen] ? chosen : this.auto(date);
  },

  // シールの絵を作る。tilt：少しかたむける角度（度）
  element(id, className = "sticker", tilt = 0) {
    const art = STICKER_ART[id] || STICKER_ART.nmd;
    const wrapper = document.createElement("span");
    wrapper.className = className;
    wrapper.setAttribute("aria-hidden", "true");
    if (tilt) wrapper.style.transform = `rotate(${tilt}deg)`;
    wrapper.innerHTML = `<svg viewBox="0 0 40 40"><g class="st-edge">${art.body}</g><g>${art.body}</g>${art.detail}</svg>`;
    return wrapper;
  },

  // 日付から決まる、少しのかたむき（-12〜12度）
  tilt(date) {
    return (Math.floor(this.seed(date) / 8) % 25) - 12;
  },
};
