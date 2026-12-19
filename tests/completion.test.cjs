const test = require("node:test");
const assert = require("node:assert/strict");
require("../src/plans.js");
const { suggestions } = require("../src/completion.js");
test("Free autocomplete remains disabled", () =>
  assert.deepEqual(
    suggestions({ plan: "free", language: "Rust", prefix: "pri" }),
    [],
  ));
test("Paid completion engine finds vocabulary and local words", () => {
  let r = suggestions({
    plan: "pro",
    language: "Rust",
    text: "let privateName = 1;",
    prefix: "pri",
  });
  assert.ok(r.includes("println"));
  assert.ok(r.includes("privateName"));
  assert.ok(
    suggestions({ plan: "premier", language: "Python", prefix: "pr" }).includes(
      "print",
    ),
  );
});
test("Reject empty prefix", () =>
  assert.deepEqual(suggestions({ plan: "pro", prefix: "" }), []));
test("Suggestions update after edits and stay within eight items", () => {
  const base = { plan: "pro", prefix: "rash" };
  assert.equal(
    suggestions({
      ...base,
      text: Array.from({ length: 50 }, (_, i) => "rash" + i).join(" "),
    }).length,
    8,
  );
  assert.deepEqual(suggestions({ ...base, text: "rashBeta rashBeta rash" }), [
    "rashBeta",
  ]);
  assert.deepEqual(suggestions({ ...base, text: "rashNew" }), ["rashNew"]);
});
