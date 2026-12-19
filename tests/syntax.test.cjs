const test = require("node:test");
const assert = require("node:assert/strict");
const { highlight, language } = require("../src/syntax.js");
test("language detection", () => {
  assert.equal(language("main.rs"), "Rust");
  assert.equal(language("main.py"), "Python");
  assert.equal(language("README"), "Plain Text");
});
test("keywords and functions", () => {
  const result = highlight('fn main() { println!("hello"); }', "Rust");
  assert.match(result, /<span class="keyword">fn<\/span>/);
  assert.match(result, /<span class="function">main<\/span>/);
  assert.match(result, /<span class="string">"hello"<\/span>/);
});
test("HTML is escaped and never executed", () => {
  const result = highlight("<img src=x onerror=alert(1)>", "HTML");
  assert.ok(!result.includes("<img"));
  assert.ok(result.includes("&lt;img"));
});
test("Python comments", () =>
  assert.match(highlight("# hello", "Python"), /class="comment"/));
test("Plain text is escaped", () =>
  assert.equal(highlight("<&>", "Plain Text"), "&lt;&amp;&gt;"));
