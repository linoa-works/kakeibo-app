/* =========================================
   ノーマネーデーのシールの絵（オリジナル）
   お花・動物・カフェの食べ物と飲み物。
   シールの種類と名前は js/config.js の stickers にある。
   色は css/style.css の「--st-○○」。
   絵は2回描く：1回目は白いふち（シールの切り口）、2回目が本体。
   本体には「手描きのゆれ・クレヨンのざらつき」のフィルター（#st-crayon）をかける。
   質感の決まりは CLAUDE.md の「シールの絵のルール」。
   ========================================= */

/* ---------- 絵を作る小さな道具（大きさは 40×40 のます目） ---------- */
const S = {
  // 線だけ
  line: (d, extra = "") => `<path class="ln" d="${d}" ${extra}/>`,
  // ぬり＋ふちの線
  path: (d, fill, extra = "") => `<path class="ol f-${fill}" d="${d}" ${extra}/>`,
  circle: (cx, cy, r, fill) => `<circle class="ol f-${fill}" cx="${cx}" cy="${cy}" r="${r}"/>`,
  ellipse: (cx, cy, rx, ry, fill, extra = "") => `<ellipse class="ol f-${fill}" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${extra}/>`,
  // 線のない小さなぬり（目・ほっぺなど）
  dot: (cx, cy, r, fill = "line") => `<circle class="f-${fill}" cx="${cx}" cy="${cy}" r="${r}"/>`,
  // いくつかの形を、外がわだけ線でかこむ（花びらや、顔と耳をひとつにつなげる）
  blob: (shapes, fill) => `<g class="ol-under f-${fill}">${shapes}</g><g class="f-${fill}">${shapes}</g>`,
  // ゆるい顔（cx,cy：目のまん中 ／ gap：顔の大きさの目安。目は小さく、まん中に寄せる。ほっぺは描かない）
  face: (cx, cy, gap = 3.4) => S.dot(cx - gap * 0.62, cy, 0.85) + S.dot(cx + gap * 0.62, cy, 0.85) + S.line(`M${cx - 0.9} ${cy + 1.5}q.9 .8 1.8 0`),
  // 葉っぱ（x,y：つけね。左向き・右向き。s：大きさ）
  leafL: (x, y, s = 1) => S.path(`M${x} ${y}c${-3.6 * s} ${0.2 * s} ${-5.6 * s} ${-2 * s} ${-6 * s} ${-3.8 * s} ${2.8 * s} ${-0.4 * s} ${5 * s} ${1.2 * s} ${6 * s} ${3.8 * s}Z`, "leaf"),
  leafR: (x, y, s = 1) => S.path(`M${x} ${y}c${3.6 * s} ${0.2 * s} ${5.6 * s} ${-2 * s} ${6 * s} ${-3.8 * s} ${-2.8 * s} ${-0.4 * s} ${-5 * s} ${1.2 * s} ${-6 * s} ${3.8 * s}Z`, "leaf"),
  // チューリップの花（cx,cy：花のまん中あたり）
  tulipHead: (cx, cy, s, fill) =>
    S.path(`M${cx - 6 * s} ${cy - 5 * s}l${2.6 * s} ${2.4 * s} ${3.4 * s} ${-3.6 * s} ${3.4 * s} ${3.6 * s} ${2.6 * s} ${-2.4 * s}c${0.9 * s} ${6 * s} ${-1.6 * s} ${10 * s} ${-6 * s} ${10 * s}s${-6.9 * s} ${-4 * s} ${-6 * s} ${-10 * s}Z`, fill),
  // 星の形（r：大きさ）
  star: (cx, cy, r, fill) => {
    let d = "";
    for (let i = 0; i < 10; i++) {
      const a = ((-90 + i * 36) * Math.PI) / 180;
      const rr = i % 2 ? r * 0.55 : r;
      d += (i ? "L" : "M") + (cx + rr * Math.cos(a)).toFixed(1) + " " + (cy + rr * Math.sin(a)).toFixed(1);
    }
    return S.path(d + "Z", fill);
  },
  // すずらんのベル（x,y：ベルのまん中。上に短い柄をつける）
  bell: (x, y, r) =>
    S.line(`M${x} ${y - r - 1.6}v1.6`) +
    S.path(`M${x - r} ${y + r * 0.7}C${x - r} ${y - r * 0.9} ${x + r} ${y - r * 0.9} ${x + r} ${y + r * 0.7}l${-r * 0.5} ${-r * 0.35} ${-r * 0.5} ${r * 0.4} ${-r * 0.5} ${-r * 0.4} ${-r * 0.5} ${r * 0.35}Z`, "white"),
  // 枝の先の、まるい実や花（[[x, y, r], ...]）
  berries: (list, fill) => list.map(([x, y, r]) => S.circle(x, y, r, fill)).join(""),
  // まわりに n こならべた円（花びら）
  ring: (cx, cy, n, dist, r, start = -90) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((start + (360 / n) * i) * Math.PI) / 180;
      return `<circle cx="${(cx + dist * Math.cos(a)).toFixed(1)}" cy="${(cy + dist * Math.sin(a)).toFixed(1)}" r="${r}"/>`;
    }).join(""),
};

// ドーナツのアイシングの、なみなみの形
function wavyCircle(cx, cy, r, wave, count) {
  let d = "";
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const rr = r + wave * Math.sin(a * count);
    d += (i ? "L" : "M") + (cx + rr * Math.cos(a)).toFixed(1) + " " + (cy + rr * Math.sin(a)).toFixed(1);
  }
  return d + "Z";
}

const STICKER_ART = {
  /* ---------- NMD のマーク ---------- */
  nmd: S.circle(20, 20, 15, "mint") + '<circle class="ln-white" cx="20" cy="20" r="11.8" stroke-dasharray="2.2 2.2"/><text class="st-text" x="20" y="23.3">NMD</text>',

  /* ---------- お花 ---------- */
  tulip:
    S.line("M20 22V35") +
    S.path("M20 34C13.5 33 10.5 27.5 11 22.5 16 24 19 28 20 34Z", "leaf") +
    S.path("M20 34C26.5 33 29.5 27.5 29 22.5 24 24 21 28 20 34Z", "leaf") +
    S.path("M13 9.5 16.6 12.6 20 8 23.4 12.6 27 9.5C28.2 16.8 25.2 22 20 22 14.8 22 11.8 16.8 13 9.5Z", "red"),
  littleFlower:
    S.line("M20 21Q21.2 28 20 35") +
    S.path("M20.4 31C16.4 31.2 14 28.8 13.6 26.8 16.8 26.4 19.4 28.2 20.4 31Z", "leaf") +
    S.path("M20.6 28.6C24.4 28.4 26.6 26.2 27 24.4 23.8 24 21.4 25.8 20.6 28.6Z", "leaf") +
    S.blob(S.ring(20, 14.5, 5, 5.8, 4.8), "lilac") +
    S.circle(20, 14.5, 2.6, "cream"),
  daisy:
    S.line("M20 22Q19 29 20 35") +
    S.path("M19.6 30.5C15.4 30.6 13 27.8 12.8 25.6 16.4 25.6 19 27.8 19.6 30.5Z", "leaf") +
    S.blob(
      Array.from({ length: 8 }, (_, i) => `<ellipse cx="20" cy="10" rx="2.8" ry="5" transform="rotate(${i * 45} 20 15.5)"/>`).join(""),
      "white"
    ) +
    S.circle(20, 15.5, 3.4, "yellow"),
  flowerPot:
    S.line("M20 24V15") +
    S.path("M20 21.4C16.6 21.8 14.2 19.8 13.6 17.8 16.6 17.4 19 18.8 20 21.4Z", "leaf") +
    S.path("M20 20.4C23.4 20.8 25.8 18.8 26.4 16.8 23.4 16.4 21 17.8 20 20.4Z", "leaf") +
    S.path("M13.2 27.5H26.8L25.2 36H14.8Z", "terracotta") +
    S.path("M11.8 24.2H28.2V28H11.8Z", "terracotta") +
    S.blob(S.ring(20, 10.5, 5, 4.2, 3.6), "yellow") +
    S.circle(20, 10.5, 1.8, "orange"),

  /* ---------- 動物 ---------- */
  bunny:
    S.blob(
      '<ellipse cx="14.6" cy="11" rx="3.8" ry="8.4" transform="rotate(-10 14.6 11)"/><ellipse cx="25.4" cy="11" rx="3.8" ry="8.4" transform="rotate(10 25.4 11)"/><ellipse cx="20" cy="25" rx="12.4" ry="10"/>',
      "cream"
    ) +
    '<ellipse class="f-pink-light" cx="14.8" cy="11.5" rx="1.6" ry="5" transform="rotate(-10 14.8 11.5)"/><ellipse class="f-pink-light" cx="25.2" cy="11.5" rx="1.6" ry="5" transform="rotate(10 25.2 11.5)"/>' +
    S.face(20, 24.5, 4.2),
  chick:
    S.line("M19.5 12.6q.4-3.6 3.4-3.2") +
    S.line("M15.6 33.6v2.8M14.2 36.4h2.8M24.4 33.6v2.8M23 36.4h2.8") +
    S.ellipse(20, 23, 12, 11, "chick") +
    S.line("M29.4 23.6q2.8 2.2.2 5") +
    S.path("M18.4 24.4 20 23.2 21.6 24.4 20 26Z", "orange") +
    S.dot(16.4, 21.4, 1) +
    S.dot(23.6, 21.4, 1),
  bear:
    S.blob('<circle cx="11.6" cy="12.4" r="4.8"/><circle cx="28.4" cy="12.4" r="4.8"/><ellipse cx="20" cy="22.5" rx="12.6" ry="11"/>', "bear") +
    S.dot(11.6, 12.4, 2.2, "bear-dark") +
    S.dot(28.4, 12.4, 2.2, "bear-dark") +
    S.ellipse(20, 26, 4.8, 3.6, "cream") +
    '<ellipse class="f-line" cx="20" cy="24.6" rx="1.6" ry="1.1"/>' +
    S.line("M20 25.6v1.3M18.6 27.2q1.4 1 2.8 0") +
    S.dot(14.6, 21, 1) +
    S.dot(25.4, 21, 1),
  cat:
    S.blob('<path d="M9.6 18 11 6.4 18.4 12.4Z"/><path d="M30.4 18 29 6.4 21.6 12.4Z"/><ellipse cx="20" cy="22.6" rx="12.6" ry="10.6"/>', "cat") +
    '<path class="f-pink-light" d="M11.8 14.6 12.4 9.6 15.6 12.4Z"/><path class="f-pink-light" d="M28.2 14.6 27.6 9.6 24.4 12.4Z"/>' +
    S.line("M18 13.6v2.4M20 13.2v2.8M22 13.6v2.4") +
    S.line("M8.4 22.6h4.4M8.6 25.4l4.2-.9M31.6 22.6h-4.4M31.4 25.4l-4.2-.9") +
    '<path class="f-pink" d="M18.9 23.3h2.2L20 24.6Z"/>' +
    S.line("M17.8 25.4q1.1 1.1 2.2 0q1.1 1.1 2.2 0") +
    S.dot(15, 21.4, 1) +
    S.dot(25, 21.4, 1),

  /* ---------- カフェの食べ物 ---------- */
  shortcake:
    S.path("M9 20.5H31V32.5Q31 34 29.5 34H10.5Q9 34 9 32.5Z", "sponge") +
    '<rect class="f-white" x="9.8" y="25.4" width="20.4" height="2.6"/>' +
    S.dot(14, 26.7, 1, "red") +
    S.dot(20, 26.7, 1, "red") +
    S.dot(26, 26.7, 1, "red") +
    S.path("M8.6 18.4Q8.6 15.6 11.4 15.6H28.6Q31.4 15.6 31.4 18.4V21.2H8.6Z", "white") +
    S.path("M20 5.6C16.4 6 15.4 10.2 17 12.8 18 14.6 22 14.6 23 12.8 24.6 10.2 23.6 6 20 5.6Z", "red") +
    S.path("M17.4 6.8 20 8.4 22.6 6.8 20 5.2Z", "leaf") +
    S.face(20, 30.4, 3.2),
  donut:
    S.circle(20, 20, 14, "dough") +
    S.path(wavyCircle(20, 20, 10.8, 1.1, 9), "pink") +
    S.circle(20, 20, 4.2, "white") +
    '<rect class="f-yellow" x="12.6" y="13.4" width="3.2" height="1.4" rx=".7" transform="rotate(-30 14.2 14.1)"/>' +
    '<rect class="f-mint" x="24" y="12.6" width="3.2" height="1.4" rx=".7" transform="rotate(35 25.6 13.3)"/>' +
    '<rect class="f-lilac" x="25.6" y="24.4" width="3.2" height="1.4" rx=".7" transform="rotate(-20 27.2 25.1)"/>' +
    '<rect class="f-white" x="12.4" y="25" width="3.2" height="1.4" rx=".7" transform="rotate(25 14 25.7)"/>' +
    '<rect class="f-yellow" x="19" y="28.4" width="3.2" height="1.4" rx=".7"/>',
  muffin:
    S.path("M10.8 22H29.2L26.6 35.4H13.4Z", "paper") +
    S.line("M15.6 23.4l.8 11M20 23.4v11M24.4 23.4l-.8 11") +
    S.blob('<circle cx="14" cy="19.4" r="5.6"/><circle cx="20" cy="15.4" r="7.2"/><circle cx="26" cy="19.4" r="5.6"/><ellipse cx="20" cy="21" rx="10.6" ry="4"/>', "muffin") +
    S.dot(16.4, 15.8, 0.9) +
    S.dot(22.6, 13, 0.9) +
    S.dot(24.4, 18.6, 0.9) +
    S.dot(13.4, 19.8, 0.9),
  pudding:
    S.ellipse(20, 33.6, 14.4, 3, "white") +
    S.path("M13.6 16.2C13.6 13.6 26.4 13.6 26.4 16.2L28.8 30.6C28.8 33.4 11.2 33.4 11.2 30.6Z", "custard") +
    S.path("M13.6 16.2C13.6 13.6 26.4 13.6 26.4 16.2L27 19.6C24.2 21.4 21.6 19.4 20 21 18.4 19.4 15.8 21.4 13 19.6Z", "caramel") +
    S.line("M20 8.6q.8-3.6 3.8-4.4") +
    S.circle(20, 10.8, 2.6, "red") +
    S.face(20, 25.6, 3.4),

  /* ---------- 飲み物 ---------- */
  latte:
    S.line("M15 11.6q-1.6-2 0-4t0-4M21 11.6q-1.6-2 0-4t0-4") +
    S.ellipse(19.4, 33.2, 15, 3.2, "white") +
    '<path class="ln ln-thick" d="M28.6 19.6C34.8 19.6 34.6 28 28 27.4"/>' +
    S.path("M9 17H29.8V24.6C29.8 30.4 25.6 33 19.4 33 13.2 33 9 30.4 9 24.6Z", "white") +
    S.ellipse(19.4, 17, 10.4, 2.6, "coffee") +
    '<path class="f-white" d="M19.4 18.6C16.6 16.8 17 15.4 18.2 15.4 18.8 15.4 19.2 15.8 19.4 16.2 19.6 15.8 20 15.4 20.6 15.4 21.8 15.4 22.2 16.8 19.4 18.6Z"/>' +
    S.face(19.4, 24.6, 3.6),
  creamSoda:
    '<path class="ln ln-thick ln-straw" d="M25.4 15 30.4 2.8"/>' +
    S.path("M11.6 15H28.4L25.8 35.2H14.2Z", "soda") +
    S.blob('<circle cx="15.6" cy="14.2" r="4.6"/><circle cx="20" cy="11.8" r="5.4"/><circle cx="24.4" cy="14.2" r="4.6"/>', "white") +
    S.line("M23.6 7.2q.4-2.8 2.6-3.6") +
    S.circle(23.4, 8.6, 2.4, "red") +
    '<circle class="f-white" cx="17" cy="23" r="1.1"/><circle class="f-white" cx="22.6" cy="27.4" r="1.4"/><circle class="f-white" cx="18.4" cy="31" r=".9"/>',
  tea:
    S.ellipse(19.4, 33.2, 15, 3.2, "white") +
    '<path class="ln ln-thick" d="M28.4 19.4C34.4 19.4 34 27.4 27.6 26.8"/>' +
    S.path("M9.4 18H29.4C29.4 27 25.6 32.4 19.4 32.4 13.2 32.4 9.4 27 9.4 18Z", "pink") +
    S.ellipse(19.4, 18, 10, 2.2, "tea") +
    S.line("M23.6 18C24.6 13 26.8 10.8 29.8 11.4") +
    S.path("M28.4 10.6H33.6V16.8H28.4Z", "yellow") +
    S.face(19.4, 24.6, 3.6),

  /* ---------- お花（手描きの質感にしたときに足したもの） ---------- */
  twinTulip:
    S.line("M17 21Q17.6 29 20 36M24.6 17.4Q22.6 27 20 36") +
    S.leafL(20, 35.4, 1.25) +
    S.leafR(20, 35.4, 1.25) +
    S.tulipHead(24.6, 12, 0.82, "peach") +
    S.tulipHead(16.4, 16, 0.72, "pink"),
  sprig:
    S.line("M19 36Q19.6 26 16 18M19.4 29Q23 24 25.6 17.4M19.6 24Q21 18 20.6 11M17 21.4 12.6 18.6M23.2 22.4l4.2-1.4") +
    S.leafL(18.8, 32, 0.8) +
    S.leafR(20.2, 30.6, 0.7) +
    S.berries([[16, 16.6, 2.2], [12, 17.4, 1.8], [25.8, 15.2, 2.2], [27.8, 20.6, 1.7], [20.6, 9.2, 2.3], [23.4, 12.6, 1.6], [15.2, 22.8, 1.5]], "sky"),
  starFlower:
    S.line("M18.8 19V36M25 28.6Q23 32 18.8 33.4") +
    S.leafL(18.8, 35.6, 0.95) +
    S.leafR(18.8, 33.4, 0.8) +
    S.star(18.6, 14.4, 8, "lilac") +
    S.star(25.8, 25.4, 5, "pink") +
    S.dot(18.6, 14.4, 1.1, "white") +
    S.dot(25.8, 25.4, 0.8, "white"),
  bellFlower:
    S.line("M14 36Q12.6 20 21 11.4Q27.8 10.6 30.4 16") +
    S.path("M14.6 35.6C8.4 33.6 7.4 26.4 9.8 21.2 13.4 25 15.2 30 14.6 35.6Z", "leaf") +
    S.path("M14.6 35.6C19.4 32.4 20.6 27.4 19 23.2 15.6 26.2 14 30.6 14.6 35.6Z", "leaf") +
    S.bell(17.2, 18.2, 2.6) +
    S.bell(23.8, 15, 2.8) +
    S.bell(30.4, 19.6, 2.5),
  berryBranch:
    S.line("M14 36Q18 24 28 12M17.6 27.2 11.2 22M21.4 21.6l7 2.4M24.6 17l-1.2-6.4") +
    S.leafL(15, 33.2, 0.85) +
    S.leafR(22.6, 23, 0.75) +
    S.berries([[28.6, 10.8, 2], [23.2, 9.6, 1.8], [10.4, 21, 2], [13.4, 18.6, 1.6], [29, 24.6, 2], [26.2, 27.2, 1.6], [31, 14.8, 1.5]], "red"),
};

const StickerArt = {
  ids() {
    return APP_CONFIG.stickers.map((sticker) => sticker.id).filter((id) => STICKER_ART[id]);
  },

  name(id) {
    const found = APP_CONFIG.stickers.find((sticker) => sticker.id === id);
    return found ? found.name : "";
  },

  // おまかせのシール（日付から決まるので、毎回同じシールになる）
  // あとから足したシール（since あり）は、その日から候補に入る。前の日のシールは変わらない
  auto(date) {
    const ids = APP_CONFIG.stickers.filter((sticker) => STICKER_ART[sticker.id] && (!sticker.since || date >= sticker.since)).map((sticker) => sticker.id);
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
    wrapper.innerHTML = `<svg viewBox="0 0 40 40"><g class="st-edge">${art}</g><g class="st-art">${art}</g></svg>`;
    this.addTexture();
    return wrapper;
  },

  // 手描きのゆれとクレヨンのざらつきのフィルター（ページに1つだけ置く）
  // 1. 大きなもやもやで、線と形を少しゆらす  2. 細かいもやもやで、ところどころ薄くする
  addTexture() {
    if (document.getElementById("st-crayon")) return;
    const holder = document.createElement("div");
    holder.innerHTML =
      '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><filter id="st-crayon" x="-15%" y="-15%" width="130%" height="130%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="4" result="warp"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="warp" scale="1.1" xChannelSelector="R" yChannelSelector="G" result="wobble"/>' +
      '<feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="9" result="grain"/>' +
      '<feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.8 3" result="mask"/>' +
      '<feComposite in="wobble" in2="mask" operator="in"/>' +
      "</filter></svg>";
    document.body.append(holder.firstChild);
  },

  // 日付から決まる、少しのかたむき（-10〜10度）
  tilt(date) {
    return (Math.floor(this.seed(date) / 8) % 21) - 10;
  },
};
