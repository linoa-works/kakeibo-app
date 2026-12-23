/* =========================================
   バックアップ画面（書き出し・読み込み）
   ========================================= */

document.addEventListener("DOMContentLoaded", () => {
  const fileInput = document.getElementById("import-file");
  const errorBox = document.getElementById("import-error");
  const preview = document.getElementById("import-preview");
  let pending = null; // 読み込む前の確認中のバックアップ

  // 中身の概要（件数と期間）
  function describe(data) {
    const dates = data.records.map((r) => r.date).filter(DateUtil.isValid).sort();
    const period = dates.length > 0 ? `（${DateUtil.full(dates[0])}〜${DateUtil.full(dates[dates.length - 1])}）` : "";
    return [
      `支出・収入の記録：${data.records.length}件${period}`,
      `固定費：${data.fixedCosts.length}件`,
      `貯金の記録：${data.savings.length}件`,
      `貯金の目標：${data.savingsGoal ? Money.format(data.savingsGoal) : "未設定"}`,
      `自分で選んだシール：${Object.keys(data.stickers || {}).length}日`,
    ];
  }

  function formatDateTime(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "不明";
    return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }

  function renderCurrent() {
    const lines = describe(Backup.create().data);
    document.getElementById("current-summary").textContent = "今のデータ：" + lines.join("、");
    const last = Backup.lastExportedAt();
    document.getElementById("last-exported").textContent = last ? `前回書き出した日時：${formatDateTime(last)}` : "まだ一度も書き出していません。";
  }

  /* ---------- 書き出す ---------- */
  document.getElementById("export-button").addEventListener("click", () => {
    const backup = Backup.create();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const stamp = DateUtil.today().replaceAll("-", "");
    const link = h("a", { href: URL.createObjectURL(blob), download: `kakeibo-backup-${stamp}.json` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    Backup.markExported(backup.exportedAt);
    renderCurrent();
    toast("バックアップを書き出しました");
  });

  /* ---------- 読み込む（まず中身を見せる） ---------- */
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    errorBox.hidden = true;
    preview.hidden = true;
    pending = null;
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = Backup.parse(String(reader.result));
      if (result.error) {
        errorBox.textContent = result.error;
        errorBox.hidden = false;
        return;
      }
      pending = result.backup;
      document.getElementById("import-summary").replaceChildren(
        h("li", { class: "line-row" }, `書き出した日時：${formatDateTime(pending.exportedAt)}`),
        ...describe(pending.data).map((line) => h("li", { class: "line-row" }, line))
      );
      preview.hidden = false;
      preview.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    reader.onerror = () => {
      errorBox.textContent = "ファイルを読み込めませんでした。";
      errorBox.hidden = false;
    };
    reader.readAsText(file);
  });

  document.getElementById("import-button").addEventListener("click", async () => {
    if (!pending) return;
    const ok = await askConfirm({
      title: "データを置き換えますか？",
      message: "今のデータはすべて消えて、このバックアップの中身に置き換わります。元に戻せません。",
      okLabel: "置き換える",
      danger: true,
    });
    if (!ok || !pending) return;
    if (!Backup.restore(pending)) {
      notify("読み込めませんでした", "ブラウザの保存できる量がいっぱいの可能性があります。");
      return;
    }
    pending = null;
    preview.hidden = true;
    fileInput.value = "";
    renderCurrent();
    renderSnapshots();
    toast("バックアップを読み込みました");
  });

  document.getElementById("import-cancel").addEventListener("click", () => {
    pending = null;
    preview.hidden = true;
    fileInput.value = "";
  });

  /* ---------- 自動の控え ---------- */
  function renderSnapshots() {
    const list = [...Snapshots.all()].reverse();
    const box = document.getElementById("snapshot-list");
    if (list.length === 0) {
      box.replaceChildren(h("li", { class: "note is-tight" }, "まだ控えはありません。"));
      return;
    }
    box.replaceChildren(
      ...list.map((item) =>
        h(
          "li",
          { class: "snapshot-row" },
          h(
            "div",
            { class: "line-text" },
            h("span", { class: "snapshot-time" }, formatDateTime(item.takenAt)),
            h("span", { class: "line-sub" }, item.reason),
            h("span", { class: "line-sub" }, `記録${item.data.records.length}・固定費${item.data.fixedCosts.length}・貯金${item.data.savings.length}件`)
          ),
          h(
            "button",
            {
              type: "button",
              class: "chip-button is-small",
              onclick: async () => {
                const ok = await askConfirm({
                  title: "この時点のデータに戻しますか？",
                  message: `${formatDateTime(item.takenAt)}（${item.reason}）\n今のデータは、戻す前に控えに取っておくので、あとからまた戻せます。`,
                  okLabel: "戻す",
                });
                if (!ok) return;
                if (!Snapshots.restore(item.id)) {
                  notify("戻せませんでした");
                  return;
                }
                renderCurrent();
                renderSnapshots();
                renderUsage();
                toast("控えの時点のデータに戻しました");
              },
            },
            "この時点に戻す"
          )
        )
      )
    );
  }

  /* ---------- 端末の中の整理 ---------- */
  function renderUsage() {
    const usage = StorageInfo.usage();
    const percent = Math.max(1, Math.round((usage.total / StorageInfo.LIMIT) * 100));
    const row = (label, value) => h("li", { class: "line-row" }, h("span", {}, label), h("span", { class: "line-value" }, value));
    document.getElementById("storage-usage").replaceChildren(
      row("使っている量", `約${StorageInfo.format(usage.total)}（上限の${percent}%）`),
      row("そのうち自動の控え", `約${StorageInfo.format(usage.snapshots)}・${usage.snapshotCount}個`),
      usage.leftovers.length > 0 ? row("前の版の残り", `${usage.leftovers.length}個`) : null
    );
    // 消すものがないときは押せない
    document.getElementById("storage-clean").disabled = usage.snapshotCount <= 1 && usage.leftovers.length === 0;
  }

  document.getElementById("storage-clean").addEventListener("click", async () => {
    const before = StorageInfo.usage();
    const ok = await askConfirm({
      title: "古い控えを消しますか？",
      message:
        `いちばん新しい控え1つだけを残して、ほかの${Math.max(0, before.snapshotCount - 1)}個を消します。` +
        (before.leftovers.length > 0 ? `前の版の残り（${before.leftovers.length}個）も消します。` : "") +
        "\n記録・固定費・貯金・シールは消えません。消した控えの時点には戻せなくなります。",
      okLabel: "消して軽くする",
      danger: true,
    });
    if (!ok) return;
    Snapshots.clearOld();
    StorageInfo.removeLeftovers();
    const after = StorageInfo.usage();
    renderSnapshots();
    renderUsage();
    toast(`整理しました（約${StorageInfo.format(Math.max(0, before.total - after.total))}軽くなりました）`);
  });

  renderCurrent();
  renderSnapshots();
  renderUsage();
});
