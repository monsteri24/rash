(function (root) {
  const escapeHtml = (s) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const keywords = new Set(
    "thor Write Wn Wnot Loop fnc Roll Connect tm x fn let mut pub use mod impl struct enum trait match if else for while loop return break continue const static async await move unsafe self Self super crate as in where type dyn ref extern true false null nil none None Some def class import from pass yield with try except finally raise lambda elif and or not is global nonlocal var function export default new this extends interface private public protected readonly switch case throw catch void int char float double bool string namespace using package include auto template typename sizeof virtual override sealed record".split(
      " ",
    ),
  );
  const extensions = {
    thr:"Thor",rs: "Rust",
    py: "Python",
    js: "JavaScript",
    mjs: "JavaScript",
    jsx: "JavaScript",
    ts: "TypeScript",
    tsx: "TypeScript",
    c: "C",
    h: "C",
    cpp: "C++",
    hpp: "C++",
    cs: "C#",
    html: "HTML",
    htm: "HTML",
    css: "CSS",
    json: "JSON",
    md: "Markdown",
  };
  function language(name) {
    return extensions[name.split(".").pop().toLowerCase()] || "Plain Text";
  }
  function highlight(source, lang) {
    if (lang === "Plain Text" || lang === "Markdown") return escapeHtml(source);
    const pattern =
      lang === "Python"
        ? /#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b/g
        : lang === "HTML"
          ? /<!--[\s\S]*?-->|<\/?[\w:-]+|\/?>|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b/g
          : /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*!?/g;
    let cursor = 0,
      out = "";
    for (const m of source.matchAll(pattern)) {
      const token = m[0];
      let kind = "";
      out += escapeHtml(source.slice(cursor, m.index));
      if (
        token.startsWith("//") ||
        token.startsWith("/*") ||
        token.startsWith("<!--") ||
        (lang === "Python" && token.startsWith("#"))
      )
        kind = "comment";
      else if (/^["'`]/.test(token)) kind = "string";
      else if (/^\d/.test(token)) kind = "number";
      else if (lang === "HTML" && /^[<>/]/.test(token)) kind = "tag";
      else if (keywords.has(token)) kind = "keyword";
      else if (
        /^\s*\(/.test(source.slice(m.index + token.length)) ||
        token.endsWith("!")
      )
        kind = "function";
      out += kind
        ? '<span class="' + kind + '">' + escapeHtml(token) + "</span>"
        : escapeHtml(token);
      cursor = m.index + token.length;
    }
    return out + escapeHtml(source.slice(cursor));
  }
  root.RashSyntax = { highlight, language };
  if (typeof module !== "undefined") module.exports = root.RashSyntax;
})(globalThis);
