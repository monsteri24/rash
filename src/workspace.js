"use strict";
const defaults = { fontSize: 14, indentSize: 4, lineNumbers: true };
let editorSettings = { ...defaults };
try {
  const saved = JSON.parse(localStorage.getItem("rash.settings.v2") || "{}");
  if ([12, 13, 14, 15, 16, 18, 20].includes(saved.fontSize))
    editorSettings.fontSize = saved.fontSize;
  if ([2, 4, 8].includes(saved.indentSize))
    editorSettings.indentSize = saved.indentSize;
  if (typeof saved.lineNumbers === "boolean")
    editorSettings.lineNumbers = saved.lineNumbers;
} catch {}
function applySettings() {
  const root = document.documentElement;
  root.style.setProperty("--editor-size", editorSettings.fontSize + "px");
  root.style.setProperty(
    "--line-height",
    Math.round(editorSettings.fontSize * 1.65) + "px",
  );
  root.style.setProperty("--tab-size", editorSettings.indentSize);
  $("gutter").hidden = !editorSettings.lineNumbers;
  $("fontSize").value = editorSettings.fontSize;
  $("indentSize").value = editorSettings.indentSize;
  $("lineNumbers").checked = editorSettings.lineNumbers;
  try {
    localStorage.setItem("rash.settings.v2", JSON.stringify(editorSettings));
  } catch {}
  syncScroll();
}
applySettings();
$("fontSize").onchange = () => {
  editorSettings.fontSize = Number($("fontSize").value);
  applySettings();
};
$("indentSize").onchange = () => {
  editorSettings.indentSize = Number($("indentSize").value);
  applySettings();
};
$("lineNumbers").onchange = () => {
  editorSettings.lineNumbers = $("lineNumbers").checked;
  applySettings();
};
$("settingsToggle").onclick = () => $("settingsDialog").showModal();
$("closeSettings").onclick = $("doneSettings").onclick = () =>
  $("settingsDialog").close();
$("resetSettings").onclick = () => {
  editorSettings = { ...defaults };
  applySettings();
};
let panel = "terminal",
  busy = false,
  gitBusy = false,
  history = [],
  historyPosition = 0;
function selectPanel(name) {
  panel = name;
  $("bottomPanel").hidden = false;
  $("terminalPanel").hidden = name !== "terminal";
  $("gitPanel").hidden = name !== "git";
  $("terminalTab").classList.toggle("selected", name === "terminal");
  $("gitTab").classList.toggle("selected", name === "git");
  $("terminalToggle").setAttribute("aria-pressed", String(name === "terminal"));
  $("gitToggle").setAttribute("aria-pressed", String(name === "git"));
  if (name === "terminal") $("commandInput").focus();
}
function hidePanel() {
  $("bottomPanel").hidden = true;
  $("terminalToggle").setAttribute("aria-pressed", "false");
  $("gitToggle").setAttribute("aria-pressed", "false");
  if (current()) editor.focus();
}
function togglePanel(name) {
  if (!$("bottomPanel").hidden && panel === name) hidePanel();
  else selectPanel(name);
}
$("terminalToggle").onclick = () => togglePanel("terminal");
$("gitToggle").onclick = () => togglePanel("git");
$("terminalTab").onclick = () => selectPanel("terminal");
$("gitTab").onclick = () => selectPanel("git");
$("hidePanel").onclick = hidePanel;
document.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
  if (e.ctrlKey && !e.altKey && !e.shiftKey && (e.key.toLowerCase() === "ö" || (e.code === "Semicolon" && e.key === "Unidentified"))) {
    e.preventDefault();
    if (!e.repeat) togglePanel("terminal");
  }
});
function output(s) {
  const o = $("terminalOutput");
  o.textContent = (o.textContent + "\n" + s).slice(-180000);
  o.scrollTop = o.scrollHeight;
}
$("clearTerminal").onclick = () => ($("terminalOutput").textContent = "");
$("commandForm").onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  const value = $("commandInput").value.trim();
  if (!value) return;
  if (value === "clear" || value === "cls") {
    $("terminalOutput").textContent = "";
    $("commandInput").value = "";
    return;
  }
  if (!invoke) {
    output(
      "Commands require the native Rash desktop app. The browser preview cannot access your operating system.",
    );
    return;
  }
  history.push(value);
  historyPosition = history.length;
  $("commandInput").value = "";
  output("› " + value);
  busy = true;
  $("runCommand").disabled = true;
  $("commandInput").disabled = true;
  try {
    const r = await invoke("run_command", { command: value });
    output(
      (r.stdout || "") +
        (r.stderr ? "\n" + r.stderr : "") +
        "\n[exit " +
        (r.code ?? "unknown") +
        (r.timed_out ? ", timeout" : "") +
        (r.truncated ? ", output truncated" : "") +
        "]",
    );
  } catch (e) {
    output(String(e));
  } finally {
    busy = false;
    $("runCommand").disabled = false;
    $("commandInput").disabled = false;
    $("commandInput").focus();
  }
};
$("commandInput").onkeydown = (e) => {
  if (e.key === "ArrowUp") {
    e.preventDefault();
    historyPosition = Math.max(0, historyPosition - 1);
    $("commandInput").value = history[historyPosition] || "";
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    historyPosition = Math.min(history.length, historyPosition + 1);
    $("commandInput").value = history[historyPosition] || "";
  }
};
for (const b of document.querySelectorAll("[data-git]"))
  b.onclick = async () => {
    if (gitBusy) return;
    if (!invoke) {
      $("gitOutput").textContent = "Git requires the native Rash desktop app.";
      return;
    }
    gitBusy = true;
    for (const x of document.querySelectorAll("[data-git]")) x.disabled = true;
    $("gitOutput").textContent = "Loading…";
    try {
      const r = await invoke("git_view", { view: b.dataset.git });
      $("gitOutput").textContent =
        (r.stdout || "") +
          (r.stderr ? "\n" + r.stderr : "") +
          (r.truncated ? "\n[Output truncated]" : "") || "No changes.";
    } catch (e) {
      $("gitOutput").textContent = String(e);
    } finally {
      gitBusy = false;
      for (const x of document.querySelectorAll("[data-git]"))
        x.disabled = false;
    }
  };
function workspaceChanged(name) {
  $("workspaceLabel").textContent = name;
  $("gitOutput").textContent =
    "Select Status, Changes or History to inspect this workspace.";
  output("Workspace: " + name);
}
