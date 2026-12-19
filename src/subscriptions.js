"use strict";
const subscriptionDialog = $("subscriptions");
const descriptions = {
  free: "Start building.",
  pro: "Tools for your daily development.",
  premier: "A workspace for collaboration.",
  "pro-family": "Share Pro with friends and family.",
  "premier-family": "Build together, wherever you are.",
  company: "Centralize your development team.",
};
const featureLists = [
  [
    ["Code editor & syntax highlighting", false],
    ["Integrated terminal", false],
    ["Git integration", false],
    ["Themes & snippet extensions", false],
  ],
  [
    ["Smart autocomplete", false],
    ["AI Assistant · own model", false],
    ["Server sync · self-hosted", false],
    ["Remote development", true],
  ],
  [
    ["CrossWork · self-hosted", false],
    ["Voice & project chat", true],
    ["Screen sharing", true],
    ["Team management", true],
  ],
  [
    ["Central user management", true],
    ["Company workspaces", true],
    ["Flexible additional seats", true],
  ],
];
function node(tag, className, value) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (value !== undefined) el.textContent = value;
  return el;
}
function renderSubscriptions(groups = false) {
  $("individualPlans").setAttribute("aria-pressed", String(!groups));
  $("groupPlans").setAttribute("aria-pressed", String(groups));
  const grid = $("planCards");
  grid.replaceChildren();
  const ids = groups
    ? ["pro-family", "premier-family", "company"]
    : ["free", "pro", "premier"];
  for (const id of ids) {
    const plan = RashPlans.plans.find((p) => p.id === id);
    const card = node("article", "plan-card tier-" + plan.level);
    const top = node("div", "plan-card-top");
    const title = node("h2", "plan-name", plan.name);
    const seat = node(
      "span",
      "plan-seats",
      plan.users === 1
        ? "1 user"
        : plan.users === 5
          ? "Up to 5 users"
          : "75 users included",
    );
    top.append(title, seat);
    const summary = node("p", "plan-summary", descriptions[id]);
    const price = node("div", "plan-price");
    const amount = node("strong", "plan-amount", RashPlans.euro(plan.cents));
    price.append(amount, node("span", "plan-period", "/ month"));
    const action = node(
      "button",
      "plan-action",
      id === activePlan().id ? "Current plan" : id === "free" ? "Free tier" : "Preview checkout",
    );
    action.disabled = id === "free" || id === activePlan().id;
    if (id !== "free") action.onclick = () => checkoutPreview(plan);
    const divider = node("div", "plan-divider");
    const includes = node(
      "h3",
      "plan-includes",
      [
        "Included with Free",
        "Everything in Free, plus",
        "Everything in Pro, plus",
        "Everything in Premier, plus",
      ][plan.level],
    );
    const list = node("ul", "plan-features");
    for (const [label, planned] of featureLists[plan.level]) {
      const item = node("li", "plan-feature");
      item.append(
        node("span", "plan-check", planned ? "○" : "✓"),
        node("span", "", label),
      );
      if (planned) item.append(node("span", "planned-tag", "Planned"));
      list.append(item);
    }
    card.append(top, summary, price, action, divider, includes, list);
    if (id === "company") {
      const calc = node("div", "seat-calculator");
      const label = node("label", "", "Additional seats");
      const input = node("input", "seat-input");
      input.type = "number";
      input.min = "0";
      input.max = "10000";
      input.step = "1";
      input.value = "0";
      label.htmlFor = input.id = "extraSeats";
      const seatRow = node("div", "seat-row");
      seatRow.append(label, input);
      const total = node("span", "seat-total", "75 users total");
      const note = node(
        "small",
        "",
        "1,25 € per extra seat · 30 € per 25 seats",
      );
      input.addEventListener("input", () => {
        const n = input.valueAsNumber;
        if (
          !input.checkValidity() ||
          !Number.isSafeInteger(n) ||
          n < 0 ||
          n > 10000
        ) {
          total.textContent = "Enter a whole number from 0 to 10,000";
          amount.textContent = "—";
          action.disabled = true;
          return;
        }
        action.disabled = id === activePlan().id;
        total.textContent = String(75 + n) + " users total";
        amount.textContent = RashPlans.euro(RashPlans.companyPrice(n));
      });
      calc.append(seatRow, total, note);
      card.append(calc);
    } else if (groups) {
      card.append(
        node("p", "plan-fixed", "Fixed monthly price for the group."),
      );
    }
    if (requiredFeature && plan.level === RashPlans.features[requiredFeature]) {
      card.classList.add("recommended");
      summary.textContent = "Includes " + featureLabel[requiredFeature];
    }
    grid.append(card);
  }
}
const featureLabel = { aiAssistant: "AI Assistant", sync: "Cloud Sync",
  crosswork: "CrossWork", autocomplete: "Autocomplete" };
let requiredFeature = null;
function activePlan() {
  return RashPlans.plans.find(p => p.id === session?.plan) || RashPlans.plans[0];
}
function refreshAccess() {
  const plan = activePlan();
  $("activePlan").textContent = plan.name + " plan";
  $("completeButton").textContent = plan.level ? "Try now" : "Pro / Premier";
}
function openPlans(feature = null) {
  requiredFeature = feature;
  const plan = activePlan();
  const group = plan.users > 1;
  $("settingsDialog").close();
  const minimum = feature && RashPlans.plans.find(p =>
    p.level === RashPlans.features[feature] && (p.users > 1) === group);
  document.querySelector(".subscription-heading p").textContent = feature
    ? featureLabel[feature] + " requires " + minimum.name + " or higher. Your plan is " + plan.name + "."
    : "Find the right workspace for your projects.";
  renderSubscriptions(group);
  if (!subscriptionDialog.open) subscriptionDialog.showModal();
  subscriptionDialog.scrollTop = 0;
  document.querySelector(".subscription-content").scrollTop = 0;
}
function allowed(feature) {
  if (RashPlans.hasFeature(activePlan().id, feature)) return true;
  openPlans(feature);
  return false;
}
$("showPlans").onclick = () => openPlans();
function autocompleteNow() {
  if (!allowed("autocomplete")) return;
  $("settingsDialog").close();
  if (!current()) return status("Open a file to use autocomplete.");
  editor.focus();
  const end = editor.selectionStart;
  const prefix = editor.value.slice(0, end).match(/[_A-Za-z][\w-]*$/)?.[0] || "";
  const matches = RashCompletion.suggestions({ plan: activePlan().id,
    language: current().lang, text: editor.value, prefix });
  if (!matches.length) return status("No completions. Type the start of a word.");
  const pop = document.createElement("dialog");
  pop.className = "checkout";
  document.body.append(pop);
  add(pop,"h2","Autocomplete");
  for (const word of matches) btn(pop, word, () => {
    pop.close();
    editor.focus();
    editor.setRangeText(word, end-prefix.length, end, "end");
    editor.dispatchEvent(new Event("input", {bubbles:true}));
  });
  btn(pop,"Cancel", () => pop.close());
  pop.onclose = () => pop.remove();
  pop.showModal();
}
$("completeButton").closest(".setting-row").onclick = autocompleteNow;
editor.addEventListener("keydown", e => {
  if (e.ctrlKey && e.code === "Space") {
    e.preventDefault();
    autocompleteNow();
  }
});
$("backSettings").onclick = () => {
  subscriptionDialog.close();
  $("settingsDialog").showModal();
};
$("closeSubscriptions").onclick = () => subscriptionDialog.close();
$("individualPlans").onclick = () => renderSubscriptions(false);
$("groupPlans").onclick = () => renderSubscriptions(true);
subscriptionDialog.addEventListener("close", () => {
  if (!$("settingsDialog").open) $("settingsToggle").focus();
});
function checkoutPreview(plan) {
  const dialog = document.createElement("dialog");
  dialog.className = "checkout";
  document.body.append(dialog);
  add(dialog, "h2", plan.name);
  add(
    dialog,
    "p",
    plan.id === "company"
      ? document.querySelector(".tier-3 .plan-amount").textContent + " / month"
      : RashPlans.euro(plan.cents) + " / month",
  );
  add(dialog, "p", "Payment preview · no purchase or charge");
  const info = add(
    dialog,
    "p",
    "Select a payment method to preview the next step.",
  );
  btn(dialog, "PayPal", () => {
    info.textContent =
      "PayPal checkout would open in the browser. No merchant is connected.";
  });
  btn(dialog, "Card", () => {
    info.textContent =
      "Card details would be entered on the payment provider’s page. No card data is collected here.";
  });
  btn(dialog, "Back to plans", () => dialog.close(), "primary");
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
}
