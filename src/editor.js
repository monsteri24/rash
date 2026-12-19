"use strict";
const $ = (id) => document.getElementById(id),
  editor = $("editor"),
  highlight = $("highlight"),
  numbers = $("numbers");
const invoke = window.__TAURI__?.core?.invoke;
const docs = new Map(),
  entries = new Map();
let active = null,
  sequence = 0,
  project = "OPEN FILES";
const status = (message) => ($("status").textContent = message);
function makeDoc(name, text = "", extra = {}) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  text = text.replace(/\r\n?/g, "\n");
  const id = "doc-" + ++sequence;
  docs.set(id, {
    id,
    name,
    eol,
    text,
    original: text,
    lang: RashSyntax.language(name),
    selection: [0, 0],
    scroll: [0, 0],
    ...extra,
  });
  activate(id);
  window.recordVersion?.(docs.get(id));
  return id;
}
function current() {
  return docs.get(active);
}
function capture() {
  const d = current();
  if (d) {
    d.selection = [editor.selectionStart, editor.selectionEnd];
    d.scroll = [editor.scrollTop, editor.scrollLeft];
  }
}
function activate(id) {
  if (!docs.has(id)) return;
  capture();
  active = id;
  const d = current();
  $("welcome").hidden = true;
  $("editing").hidden = false;
  editor.value = d.text;
  $("language").value = d.lang;
  $("crumb").textContent = d.path || d.name;
  editor.setSelectionRange(...d.selection);
  render();
  editor.scrollTop = d.scroll[0];
  editor.scrollLeft = d.scroll[1];
  syncScroll();
  updatePosition();
  drawLists();
  editor.focus();
}
function render() {
  const d = current();
  if (!d) return;
  highlight.innerHTML = RashSyntax.highlight(d.text, d.lang) + "\n";
  numbers.textContent = Array.from(
    { length: d.text.split("\n").length },
    (_, i) => i + 1,
  ).join("\n");
  syncScroll();
  window.refreshTools?.();
}
function syncScroll() {
  highlight.scrollTop = editor.scrollTop;
  highlight.scrollLeft = editor.scrollLeft;
  numbers.style.transform = "translateY(" + -editor.scrollTop + "px)";
}
function updatePosition() {
  const before = editor.value.slice(0, editor.selectionStart).split("\n");
  $("position").textContent =
    "Ln " + before.length + ", Col " + (before.at(-1).length + 1);
}
function drawLists() {
  $("find").hidden = $("jump").hidden = !current();
  const tabs = $("tabs"),
    files = $("files");
  tabs.replaceChildren();
  files.replaceChildren();
  $("projectName").textContent = project;
  for (const d of docs.values()) {
    const tab = document.createElement("div");
    tab.className = "tab" + (d.id === active ? " active" : "");
    const name = document.createElement("button");
    name.className = "name";
    name.setAttribute("role", "tab");
    name.setAttribute("aria-selected", String(d.id === active));
    name.textContent = d.name + (d.text !== d.original ? " •" : "");
    name.onclick = () => activate(d.id);
    const close = document.createElement("button");
    close.className = "close";
    close.textContent = "×";
    close.title = "Close " + d.name;
    close.onclick = () => closeDoc(d.id);
    tab.append(name, close);
    tabs.append(tab);
  }
  const row = (name, id, click, selected) => {
    const b = document.createElement("button");
    b.className = "file" + (selected ? " active" : "");
    b.title = name;
    b.hidden = !name.toLowerCase().includes($("filter").value.toLowerCase());
    const icon = document.createElement("span");
    icon.className = "fileicon";
    icon.textContent = "◇";
    const label = document.createElement("span");
    label.textContent = name;
    b.append(icon, label);
    b.onclick = click;
    files.append(b);
  };
  for (const [id, e] of entries)
    row(e.path, id, () => openEntry(id), current()?.entryId === id);
  for (const d of docs.values())
    if (!d.entryId) row(d.name, d.id, () => activate(d.id), d.id === active);
}
async function closeDoc(id) {
  const d = docs.get(id);
  if (d.saving) return;
  if (
    d.text !== d.original &&
    !(await ask("Discard changes to " + d.name + "?", null, "Discard"))
  )
    return;
  docs.delete(id);
  window.closedDoc?.(id);
  releaseUnused([d.nativeId]);
  if (active === id) {
    active = null;
    const next = [...docs.keys()].at(-1);
    if (next) activate(next);
    else {
      $("editing").hidden = true;
      $("welcome").hidden = false;
      $("crumb").textContent = "Welcome";
      $("searchbar").hidden = true;
    }
  }
  drawLists();
}
async function newFile() {
  const name = await ask("New file", "untitled.rs", "Create file", true);
  if (name?.trim()) makeDoc(name.trim());
}
async function openEntry(id) {
  try {
    const existing = [...docs.values()].find(
      (d) =>
        d.entryId === id ||
        (d.nativeId && d.nativeId === entries.get(id)?.nativeId),
    );
    if (existing) {
      activate(existing.id);
      return;
    }
    const e = entries.get(id);
    const text = invoke
      ? await invoke("read_selected", { id: e.nativeId })
      : await e.file.text();
    makeDoc(e.name, text, { path: e.path, entryId: id, nativeId: e.nativeId });
    status("Opened " + e.name);
  } catch (e) {
    status(String(e));
  }
}
async function readFiles(files, folder = false) {
  try {
    if (folder) {
      entries.clear();
      project =
        (files[0]?.webkitRelativePath || "PROJECT").split("/")[0] || "PROJECT";
      workspaceChanged(project);
      for (const d of docs.values()) d.entryId = null;
    }
    for (const file of files) {
      if (file.size > 2 * 1024 * 1024) {
        status("Skipped large file: " + file.name);
        continue;
      }
      if (folder) {
        if (entries.size >= 500) break;
        const id = "entry-" + ++sequence;
        entries.set(id, {
          file,
          name: file.name,
          path: file.webkitRelativePath || file.name,
        });
      } else makeDoc(file.name, await file.text());
    }
    drawLists();
    if (folder) status(entries.size + " files in workspace");
  } catch (e) {
    status(String(e));
  }
}
async function choose(folder = false) {
  try {
    if (!invoke) {
      $(folder ? "folderPick" : "filePick").click();
      return;
    }
    const picked = await invoke(folder ? "choose_folder" : "choose_files");
    if (folder && !picked) return;
    const result = folder ? picked.files : picked;
    const oldIds = [...entries.values()].map((e) => e.nativeId);
    if (folder) {
      entries.clear();
      for (const d of docs.values()) d.entryId = null;
      project = picked.name;
      workspaceChanged(project);
    }
    for (const file of result) {
      if ([...entries.values()].some((e) => e.nativeId === file.id)) {
        await openEntry(
          [...entries.keys()].find(
            (id) => entries.get(id).nativeId === file.id,
          ),
        );
        continue;
      }
      const id = "entry-" + ++sequence;
      entries.set(id, { nativeId: file.id, name: file.name, path: file.path });
      if (!folder) await openEntry(id);
    }
    releaseUnused(oldIds);
    drawLists();
    if (folder) status(entries.size + " files in workspace");
  } catch (e) {
    status(String(e));
  }
}
async function save(as = false, target = current()) {
  const d = target;
  if (!d) return;
  if (d.saving) return;
  d.saving = true;
  const snapshot = d.text,
    outputText = snapshot.replaceAll("\n", d.eol);
  try {
    if (invoke) {
      const result = await invoke("save_selected", {
        id: as ? null : d.nativeId || null,
        name: d.name,
        text: outputText,
      });
      if (!result) return;
      const oldId = d.nativeId;
      d.nativeId = result.id;
      releaseUnused([oldId]);
      d.name = result.name;
      if (as || !d.path) d.path = result.path;
      if (as) d.entryId = null;
      d.lang = RashSyntax.language(d.name);
      if (current() === d) {
        $("language").value = d.lang;
        $("crumb").textContent = d.path;
        render();
      }
    } else {
      const name = as ? await ask("Save file as", d.name, "Save") : d.name;
      if (!name) return;
      const url = URL.createObjectURL(
        new Blob([outputText], { type: "text/plain;charset=utf-8" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      d.name = name;
      d.path = name;
      if (as) d.entryId = null;
      d.lang = RashSyntax.language(name);
      if (current() === d) {
        $("language").value = d.lang;
        $("crumb").textContent = name;
        render();
      }
    }
    d.original = snapshot;
    drawLists();
    status(invoke ? "Saved " + d.name : "Exported " + d.name);
  } catch (e) {
    status(String(e));
  } finally {
    d.saving = false;
  }
}
for (const id of ["new", "sideNew", "welcomeNew"]) $(id).onclick = newFile;
for (const id of ["open", "welcomeOpen"]) $(id).onclick = () => choose();
for (const id of ["folder", "welcomeFolder"])
  $(id).onclick = () => choose(true);
$("save").onclick = () => save();
$("saveAs").onclick = () => save(true);
$("filePick").onchange = (e) => {
  readFiles([...e.target.files]);
  e.target.value = "";
};
$("folderPick").onchange = (e) => {
  readFiles([...e.target.files], true);
  e.target.value = "";
};
editor.addEventListener("input", () => {
  const d = current();
  if (!d) return;
  const dirty = d.text !== d.original;
  d.text = editor.value;
  window.documentChanged?.(d);
  render();
  updatePosition();
  if (dirty !== (d.text !== d.original)) drawLists();
});
editor.addEventListener("scroll", syncScroll);
for (const type of ["click", "keyup", "select"])
  editor.addEventListener(type, updatePosition);
editor.addEventListener("keydown", (e) => {
  if (e.key === "Tab") {
    e.preventDefault();
    editor.setRangeText(
      " ".repeat(editorSettings.indentSize),
      editor.selectionStart,
      editor.selectionEnd,
      "end",
    );
    editor.dispatchEvent(new Event("input"));
  } else if (e.key === "Enter") {
    const line = editor.value
      .slice(0, editor.selectionStart)
      .split("\n")
      .at(-1);
    const indent =
      line.match(/^\s*/)[0] +
      (/[{:[]\s*$/.test(line) ? " ".repeat(editorSettings.indentSize) : "");
    e.preventDefault();
    editor.setRangeText(
      "\n" + indent,
      editor.selectionStart,
      editor.selectionEnd,
      "end",
    );
    editor.dispatchEvent(new Event("input"));
  }
});
$("language").onchange = () => {
  if (current()) {
    current().lang = $("language").value;
    render();
  }
};
function search() {
  if (!current()) return;
  const q = $("query").value;
  if (!q) {
    $("matches").textContent = "";
    return;
  }
  const text = editor.value;
  let pos = text.indexOf(q, editor.selectionEnd);
  if (pos === -1) pos = text.indexOf(q);
  if (pos === -1) {
    $("matches").textContent = "No matches";
    return;
  }
  editor.focus();
  editor.setSelectionRange(pos, pos + q.length);
  const line = text.slice(0, pos).split("\n").length - 1;
  editor.scrollTop = Math.max(
    0,
    line * Math.round(editorSettings.fontSize * 1.65) - editor.clientHeight / 2,
  );
  syncScroll();
  const count = text.split(q).length - 1;
  $("matches").textContent = count + " match" + (count === 1 ? "" : "es");
  updatePosition();
}
$("next").onclick = search;
$("query").onkeydown = (e) => {
  if (e.key === "Enter") search();
};
$("closeSearch").onclick = () => {
  $("searchbar").hidden = true;
  editor.focus();
};
document.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
  if (e.key === "Escape") {
    $("searchbar").hidden = true;
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (!["s", "o", "n", "f"].includes(key)) return;
  e.preventDefault();
  if (key === "s") save(e.shiftKey);
  if (key === "o") choose(e.shiftKey);
  if (key === "n") newFile();
  if (key === "f" && current()) {
    $("searchbar").hidden = false;
    $("query").value = editor.value.slice(
      editor.selectionStart,
      editor.selectionEnd,
    );
    $("query").focus();
    $("query").select();
  }
});
window.addEventListener("beforeunload", (e) => {
  if ([...docs.values()].some((d) => d.text !== d.original)) {
    e.preventDefault();
    e.returnValue = "";
  }
});
drawLists();
