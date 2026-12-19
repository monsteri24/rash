"use strict";
let endpoint = readPref("server", "http://127.0.0.1:4782"),
  session = null;
async function api(route, body = {}) {
  const res = await fetch(endpoint + "/" + route, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (session?.token || ""),
    },
    body: JSON.stringify(body),
    redirect: "error",
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Request failed");
  return data;
}
function action(label, fn, primary = false, parent = panelBody) {
  const b = btn(
    parent,
    label,
    async () => {
      b.disabled = true;
      try {
        await fn();
      } catch (e) {
        if (b.isConnected)
          add(
            parent,
            "p",
            e.message === "Failed to fetch"
              ? "Start Rash Companion or check your server address."
              : e.message,
          );
      } finally {
        b.disabled = false;
      }
    },
    primary ? "primary" : "",
  );
  return b;
}
function signed() {
  if (session) return true;
  hint("Sign in to your Rash server to continue.");
  btn(panelBody, "Open Account", accountTool, "primary");
  return false;
}
function accountTool() {
  tool("Account");
  if (session) {
    const avatar = add(
      panelBody,
      "div",
      session.name[0].toUpperCase(),
      "avatar",
    );
    const saved = readPref("avatar." + session.name, "");
    if (saved.startsWith("data:image/")) {
      const img = add(avatar, "img");
      img.src = saved;
      avatar.firstChild.remove();
    }
    add(panelBody, "h3", session.name);
    hint(activePlan().name + " · " + endpoint);
    const f = field("Local profile picture", "file");
    f.accept = "image/png,image/jpeg,image/webp";
    f.onchange = () => {
      const file = f.files[0];
      if (
        !file ||
        file.size > 300000 ||
        !/^image\/(png|jpeg|webp)$/.test(file.type)
      )
        return hint("Choose an image under 300 KB.");
      const r = new FileReader();
      r.onload = () => {
        storePref("avatar." + session.name, r.result);
        accountTool();
      };
      r.readAsDataURL(file);
    };
    action("Sign out", async () => {
      leaveRoom();
      try {
        await api("logout");
      } finally {
        session = null;
        refreshAccess();
        accountTool();
      }
    });
    return;
  }
  hint(
    "Use your own trusted Rash Companion. Accounts live on the selected server.",
  );
  const server = field("Server", "url", endpoint),
    user = field("Username"),
    pass = field("Password · 10+ characters", "password");
  async function login(mode) {
    const u = new URL(server.value);
    if (u.origin !== "http://127.0.0.1:4782" && u.protocol !== "https:")
      throw Error("Use HTTPS or the default local address");
    endpoint = u.origin;
    storePref("server", endpoint);
    session = await api(mode, { name: user.value, password: pass.value });
    refreshAccess();
    pass.value = "";
    accountTool();
  }
  action("Sign in", () => login("login"), true);
  action("Create account", () => login("signup"));
  btn(panelBody, "Discord Rich Presence", discordTool);
  btn(panelBody, "Updates", updateTool);
}
function syncTool() {
  if (!allowed("sync")) return;
  tool("Cloud Sync");
  if (!signed()) return;
  hint(
    "Upload replaces your remote snapshot. Download opens new, unsaved tabs. The server can read uploaded files.",
  );
  action(
    "Upload open files & preferences",
    async () => {
      if (
        !docs.size ||
        !(await ask(
          "Upload " + docs.size + " files to " + endpoint + "?",
          null,
          "Upload",
        ))
      )
        return;
      await api("upload", {
        files: [...docs.values()].map(({ name, text }) => ({ name, text })),
        settings: { ...editorSettings, theme: readPref("theme", "Midnight") },
      });
      hint("Snapshot saved.");
    },
    true,
  );
  action("Download snapshot", async () => {
    const { files, settings } = await api("download");
    if (!files.length) return hint("No snapshot yet.");
    for (const d of files) makeDoc(d.name, d.text, { original: "" });
    if (
      settings &&
      (await ask("Apply synced editor settings?", null, "Apply"))
    ) {
      if (
        [12, 13, 14, 15, 16, 18, 20].includes(settings.fontSize) &&
        [2, 4, 8].includes(settings.indentSize)
      ) {
        editorSettings = {
          fontSize: settings.fontSize,
          indentSize: settings.indentSize,
          lineNumbers: !!settings.lineNumbers,
        };
        applySettings();
        if (Object.hasOwn(themes, settings.theme)) theme(settings.theme);
      }
    }
  });
}
function assistantTool() {
  if (!allowed("aiAssistant")) return;
  tool("AI Assistant");
  if (!signed()) return;
  const mode = choice(
      "Task",
      ["Explain code", "Fix errors", "Code review", "Agent mode"],
      () => {},
    ),
    model = choice("Model", [], () => {});
  action("Load models", async () => {
    const r = await api("models");
    model.replaceChildren(...r.models.map((m) => new Option(m, m)));
    if (!r.models.length) hint("No Ollama models available.");
  });
  const q = add(panelBody, "textarea");
  q.placeholder = "What should change?";
  q.rows = 4;
  hint(
    "Sends the selection or current file to your server. Agent mode sends all open files. Review each proposed edit before applying.",
  );
  const results = add(panelBody, "div");
  action(
    "Send",
    async () => {
      if (!current() || !model.value)
        throw Error("Open a document and load a model.");
      const agent = mode.value === "Agent mode",
        edit = agent || mode.value === "Fix errors";
      const files = (agent ? [...docs.values()] : [current()]).map(
        ({ id, name, text }) => ({
          id,
          name,
          text: edit
            ? text
            : editor.value.slice(editor.selectionStart, editor.selectionEnd) ||
              text,
        }),
      );
      if (JSON.stringify(files).length > 100000)
        throw Error("Select less code or close large files.");
      if (
        agent &&
        !(await ask(
          "Send " + files.length + " open files to the model?",
          null,
          "Send",
        ))
      )
        return;
      results.replaceChildren();
      const r = await api("ai", {
        model: model.value,
        edit,
        prompt: mode.value + " " + q.value,
        files,
      });
      if (!edit) return add(results, "pre", r.answer);
      let obj;
      try {
        obj = JSON.parse(r.answer.replace(/^```(?:json)?\s*|\s*```$/g, ""));
      } catch {
        return add(results, "pre", r.answer);
      }
      for (const c of obj.changes || []) {
        const old = files.find((d) => d.id === c.id);
        if (!old || typeof c.text !== "string") continue;
        add(results, "h3", old.name);
        add(results, "pre", "Original\n" + old.text);
        add(results, "pre", "Proposed\n" + c.text);
        const apply = btn(
          results,
          "Apply to " + old.name,
          () => {
            const d = docs.get(c.id);
            if (!d || d.text !== old.text)
              return status("Document changed. Review again.");
            replaceDoc(d, c.text);
            apply.disabled = true;
          },
          "primary",
        );
      }
    },
    true,
  );
}
let room;
function leaveRoom() {
  if (room) {
    room.d.shared = false;
    clearInterval(room.timer);
    room.y.destroy();
    room = null;
  }
}
window.leaveIfClosed = (id) => {
  if (room?.d.id === id) leaveRoom();
};
window.broadcastChange = (d) => {
  if (room?.d !== d || room.receiving) return;
  const t = room.t,
    old = t.toString();
  let i = 0,
    end = 0;
  while (i < Math.min(old.length, d.text.length) && old[i] === d.text[i]) i++;
  while (
    end < Math.min(old.length, d.text.length) - i &&
    old.at(-end - 1) === d.text.at(-end - 1)
  )
    end++;
  room.y.transact(() => {
    t.delete(i, old.length - i - end);
    t.insert(i, d.text.slice(i, d.text.length - end));
  });
};
function collaborate() {
  if (!allowed("crosswork")) return;
  tool("CrossWork");
  if (!signed()) return;
  if (room) {
    const code = field("Private invite code", "text", room.code);
    code.readOnly = true;
    code.onclick = () => code.select();
    hint(
      "Sharing " +
        room.d.name +
        " · anyone with this code on the same server can edit.",
    );
    btn(panelBody, "Leave session", () => {
      leaveRoom();
      collaborate();
    });
    return;
  }
  hint(
    "Share one open file for 24 hours. Changes appear in an unsaved tab for guests. Keep the invite code private.",
  );
  const invite = field("Invite code");
  async function connect(host) {
    if (host && !current()) throw Error("Open a file first");
    const d = host ? current() : null;
    const code = host ? (await api("room")).code : invite.value.trim();
    if (!host) await api("exchange", { code, from: 0 });
    if (room) return;
    const y = new libs.Y.Doc(),
      t = y.getText("code"),
      r = (room = {
        code,
        y,
        t,
        d: d || docs.get(makeDoc("shared.txt")),
        queue: [],
        from: 0,
      });
    r.d.shared = true;
    y.on("update", (data, origin) => {
      if (origin !== "remote") r.queue.push(data);
    });
    if (host) t.insert(0, d.text);
    async function poll() {
      if (r.busy || r !== room) return;
      r.busy = true;
      try {
        const queue = r.queue.splice(0);
        let update = "";
        if (queue.length) {
          const bytes = libs.Y.mergeUpdates(queue);
          for (let i = 0; i < bytes.length; i += 16000)
            update += String.fromCharCode(...bytes.slice(i, i + 16000));
          update = btoa(update);
        }
        const data = await api("exchange", { code, from: r.from, update });
        if (r !== room) return;
        for (const v of data.updates) {
          libs.Y.applyUpdate(
            y,
            Uint8Array.from(atob(v), (c) => c.charCodeAt(0)),
            "remote",
          );
          r.from++;
        }
        if (r.d.text !== t.toString()) {
          const pos = editor.selectionStart;
          r.receiving = true;
          replaceDoc(r.d, t.toString());
          r.receiving = false;
          if (current() === r.d) editor.setSelectionRange(pos, pos);
        }
      } catch (e) {
        if (r === room) {
          leaveRoom();
          status("CrossWork disconnected · " + e.message);
        }
      } finally {
        r.busy = false;
      }
    }
    r.timer = setInterval(poll, 750);
    poll();
    collaborate();
  }
  action("Join in a new tab", () => connect(false));
  action("Share current file", () => connect(true), true);
}
function discordTool() {
  tool("Discord Rich Presence");
  if (!signed()) return;
  hint(
    "Local Companion only. Shares your current language with Discord. No file names or code.",
  );
  if (endpoint !== "http://127.0.0.1:4782") return;
  action("Show current language", async () => {
    await api("discord", { language: current()?.lang || "Plain Text" });
    hint("Presence updated.");
  });
  action("Clear presence", async () => {
    await api("discord", { language: "" });
    hint("Presence cleared.");
  });
}
async function checkRelease() {
  const r = await api("release");
  if (!/^\d+\.\d+\.\d+$/.test(r.version)) throw Error("Invalid release");
  const newer =
    r.version.localeCompare("2.0.0", undefined, { numeric: true }) > 0;
  if (newer) status("Rash " + r.version + " available");
  return newer ? r : null;
}
function updateTool() {
  tool("Automatic updates");
  const auto = field("Check for updates at startup", "checkbox");
  auto.checked = readPref("updates", false);
  auto.onchange = () => storePref("updates", auto.checked);
  hint("Checks the configured server. Install releases manually.");
  action("Check now", async () => {
    const r = await checkRelease();
    hint(r ? "Available · " + r.version : "Up to date on this server");
    if (r?.url?.startsWith("https://"))
      field("Release address", "text", r.url).readOnly = true;
  });
}
if (readPref("updates", false)) checkRelease().catch(() => {});
