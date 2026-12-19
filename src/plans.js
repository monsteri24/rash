(function (root) {
  const plans = Object.freeze(
    [
      { id: "free", name: "Free", users: 1, cents: 0, level: 0 },
      { id: "pro", name: "Pro", users: 1, cents: 599, level: 1 },
      {
        id: "pro-family",
        name: "Pro Family & Friends",
        users: 5,
        cents: 2299,
        level: 1,
      },
      { id: "premier", name: "Premier", users: 1, cents: 1199, level: 2 },
      {
        id: "premier-family",
        name: "Premier Family & Friends",
        users: 5,
        cents: 4299,
        level: 2,
      },
      {
        id: "company",
        name: "Premier Company",
        users: 75,
        cents: 9499,
        level: 3,
      },
    ].map(Object.freeze),
  );
  const features = Object.freeze({
    editor: 0,
    highlighting: 0,
    terminal: 0,
    git: 0,
    debugger: 0,
    themes: 0,
    extensions: 0,
    presets: 1,
    autocomplete: 1,
    aiAssistant: 1,
    aiCompletion: 1,
    cloud: 1,
    sync: 1,
    remote: 1,
    crosswork: 2,
    voice: 2,
    screenSharing: 2,
    projectChat: 2,
    teams: 2,
    centralManagement: 3,
    companyWorkspace: 3,
    extraSeats: 3,
  });
  function hasFeature(plan, feature) {
    const p = plans.find((p) => p.id === plan);
    return (
      !!p && Object.hasOwn(features, feature) && p.level >= features[feature]
    );
  }
  function companyPrice(extra = 0) {
    if (
      !Number.isSafeInteger(extra) ||
      extra < 0 ||
      extra > Math.floor((Number.MAX_SAFE_INTEGER - 9499) / 125)
    )
      throw new RangeError("Invalid seat count");
    return 9499 + Math.floor(extra / 25) * 3000 + (extra % 25) * 125;
  }
  function euro(cents) {
    return (cents / 100).toFixed(2).replace(".", ",") + " €";
  }
  root.RashPlans = Object.freeze({
    plans,
    features,
    hasFeature,
    companyPrice,
    euro,
  });
  if (typeof module !== "undefined") module.exports = root.RashPlans;
})(globalThis);
