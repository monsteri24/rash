(function (root) {
  const vocabulary = {
    Rust: "fn let mut pub use mod impl struct enum trait match if else for while loop return break continue const static async await move self Self super crate as in where type dyn ref extern true false println print format vec Option Some None Result Ok Err String Vec",
    Python:
      "def class import from as if elif else for while in return yield try except finally with pass break continue True False None lambda print len range str list dict set",
    JavaScript:
      "const let var function class import export default async await if else for while return break continue new this true false null undefined console document Promise Array Object",
    TypeScript:
      "const let function class interface type enum import export default extends implements keyof typeof readonly async await if else for return string number boolean unknown never void",
    C: "int char float double void struct enum typedef static const if else while for return break continue printf scanf malloc free sizeof",
    "C++":
      "int char float double void bool auto class struct template typename namespace using std vector string const if else while for return break continue",
    "C#": "using namespace class struct interface public private protected internal static async await void int string bool var new if else for foreach while return Console",
    HTML: "html head body div span main section header footer button input label script style title",
    CSS: "color background display flex grid padding margin border font-size width height align-items justify-content",
  };
  let lastText = null,
    lastLanguage = null,
    words;
  function suggestions({
    plan = "free",
    language = "Plain Text",
    text = "",
    prefix = "",
  }) {
    if (
      !root.RashPlans?.hasFeature(plan, "autocomplete") ||
      !/^[_A-Za-z][\w-]{0,40}$/.test(prefix)
    )
      return [];
    const sample = text.slice(0, 200000);
    if (sample !== lastText || language !== lastLanguage) {
      lastText = sample;
      lastLanguage = language;
      words = [
        ...new Set(
          (vocabulary[language] || "")
            .split(" ")
            .concat(sample.match(/[_A-Za-z][\w-]*/g) || []),
        ),
      ].sort();
    }
    let lo = 0,
      hi = words.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (words[mid] < prefix) lo = mid + 1;
      else hi = mid;
    }
    const best = [];
    for (let i = lo; i < words.length && words[i].startsWith(prefix); i++) {
      const w = words[i];
      if (w === prefix) continue;
      best.push(w);
      best.sort((a, b) => a.length - b.length || a.localeCompare(b));
      if (best.length > 8) best.pop();
    }
    return best;
  }
  root.RashCompletion = { suggestions };
  if (typeof module !== "undefined") module.exports = root.RashCompletion;
})(globalThis);
