const test = require("node:test");
const assert = require("node:assert/strict");
const { plans, hasFeature, companyPrice, euro } = require("../src/plans.js");
test("Free has terminal and Git but not autocomplete", () => {
  assert.equal(hasFeature("free", "terminal"), true);
  assert.equal(hasFeature("free", "git"), true);
  assert.equal(hasFeature("free", "autocomplete"), false);
});
test("Pro has autocomplete and no CrossWork", () => {
  for (const id of ["pro", "pro-family"]) {
    assert.ok(hasFeature(id, "autocomplete"));
    assert.ok(!hasFeature(id, "crosswork"));
  }
});
test("Premier and Company include CrossWork", () => {
  for (const id of ["premier", "premier-family", "company"])
    assert.ok(hasFeature(id, "crosswork"));
  assert.ok(!hasFeature("premier", "centralManagement"));
  assert.ok(hasFeature("company", "extraSeats"));
});
test("fixed prices and seat counts", () => {
  assert.deepEqual(
    plans.map((p) => [p.users, p.cents]),
    [
      [1, 0],
      [1, 599],
      [5, 2299],
      [1, 1199],
      [5, 4299],
      [75, 9499],
    ],
  );
});
test("Company bulk seats", () => {
  assert.equal(companyPrice(), 9499);
  assert.equal(companyPrice(1), 9624);
  assert.equal(companyPrice(24), 12499);
  assert.equal(companyPrice(25), 12499);
  assert.equal(companyPrice(26), 12624);
  assert.equal(companyPrice(50), 15499);
  assert.throws(() => companyPrice(-1));
  assert.equal(euro(9499), "94,99 €");
});
test("Presets start at Pro and chat starts at Premier",()=>{
  for (const plan of plans) {
    assert.equal(hasFeature(plan.id,"presets"),plan.level>=1);
    for(const feature of ["voice","projectChat"])assert.equal(hasFeature(plan.id,feature),plan.level>=2);
  }
});
