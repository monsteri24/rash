"use strict";
function releaseUnused(ids) {
  if (!invoke) return;
  const live = new Set(
    [...docs.values(), ...entries.values()].map((x) => x.nativeId),
  );
  const unused = ids.filter((id) => id && !live.has(id));
  if (unused.length)
    invoke("release_files", { ids: unused }).catch((e) => status(String(e)));
}
$("sample").onclick = () =>
  makeDoc(
    "main.rs",
    `fn main() {
    let languages = ["Rust", "Python", "TypeScript"];

    for language in languages {
        println!("Hello from {}!", language);
    }
}
`,
    { original: "" },
  );
$("filter").oninput = drawLists;
$("filter").onkeydown = (e) => {
  if (e.key === "Escape") {
    $("filter").value = "";
    drawLists();
    editor.focus();
  }
  if (e.key === "Enter")
    $("files").querySelector("button:not([hidden])")?.click();
};
$("find").onclick = () => {
  if (!current()) return;
  $("searchbar").hidden = false;
  const selection = editor.value.slice(
    editor.selectionStart,
    editor.selectionEnd,
  );
  if (selection && !selection.includes("\n")) $("query").value = selection;
  $("matches").textContent = "";
  $("query").focus();
  $("query").select();
};
$("jump").onclick = async () => {
  if (!current()) return;
  const lines = editor.value.split("\n");
  const raw = await ask(
    "Line number (1–" + lines.length + ")",
    "1",
    "Go to line",
  );
  if (raw === null) return;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > lines.length)
    return status("Invalid line number");
  const pos = lines.slice(0, n - 1).reduce((a, v) => a + v.length + 1, 0);
  editor.focus();
  editor.setSelectionRange(pos, pos);
  editor.scrollTop = Math.max(
    0,
    (n - 1) * Math.round(editorSettings.fontSize * 1.65) -
      editor.clientHeight / 2,
  );
  syncScroll();
  updatePosition();
};
function substitute(all) {
  const q = $("query").value,
    r = $("replacement").value;
  if (!q || !current()) return;
  const t = editor.value,
    count = t.split(q).length - 1;
  if (!count) {
    $("matches").textContent = "No matches";
    return;
  }
  if (!all && t.slice(editor.selectionStart, editor.selectionEnd) !== q)
    search();
  if (all && count * (r.length - q.length) + t.length > 2097152)
    return status("Result exceeds 2 MB");
  const next = all ? t.split(q).join(r) : r;
  if (all) editor.setSelectionRange(0, t.length);
  editor.focus();
  if (!document.execCommand("insertText", false, next)) {
    editor.setRangeText(
      next,
      editor.selectionStart,
      editor.selectionEnd,
      "end",
    );
    editor.dispatchEvent(new Event("input"));
  }
  $("matches").textContent = (all ? count : 1) + " replaced";
}
$("replace").onclick = () => substitute(false);
$("all").onclick = () => substitute(true);
document.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
  if (!(e.ctrlKey || e.metaKey) || $("settingsDialog").open) return;
  const action = {
    p: () => {
      $("filter").focus();
      $("filter").select();
    },
    g: $("jump").onclick,
    h: $("find").onclick,
  }[e.key.toLowerCase()];
  if (action) {
    e.preventDefault();
    action();
  }
});
if (!invoke) {
  $("status").textContent = "Browser • Save downloads a copy";
  $("terminalOutput").textContent = "Open Rash desktop to run local commands.";
  $("gitOutput").textContent = "Open Rash desktop to inspect a Git repository.";
}
