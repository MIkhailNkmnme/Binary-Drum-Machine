// Generate the Windows 7 browser styles alongside the published Romb-2 page.
// Only the draft uses these copies. Keep the order and relative URLs of each sheet.
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

const names = ["mayatnik-rhomb-builder", "level-scale", "rhomb-frame-mix", "rhomb-bit-tape", "rhomb-serp-controls"];
const dir = process.argv[2];
for (const name of names) {
  const file = name + ".css";
  let css = fs.readFileSync(path.join(dir, file), "utf8");
  if (name === "rhomb-serp-controls") {
    // These scopes all start at html and have no lower bound. :where keeps the
    // scope selector's specificity at zero and :root stands for explicit :scope.
    css = css.replace(/@scope \((html\.[^\n{]+)\)\s*\{/g, ":where($1) {")
             .replace(/:scope\b/g, "&:root")
             .replaceAll("color-mix(in srgb,var(--tab-edge) 26%,#000)", "#203e50");
  }
  const {code} = esbuild.transformSync(css, {
    loader:"css", sourcefile:file, target:"chrome109", supported:{nesting:false},
    charset:"utf8", minifyWhitespace:true
  });
  fs.writeFileSync(path.join(dir, name + ".flat.css"), code);
}

// Select by capabilities rather than OS. Run after the tablet and offline copies
// are bundled. Their resource lists must stay self-contained.
const draft = path.join(dir, "romb-2.html");
const html = fs.readFileSync(draft, "utf8");
const version = html.match(/mayatnik-rhomb-pendulum\.js\?v=(\d+)/)[1];
const loader = `<script id="romb-flat-css">
  if (!window.CSSScopeRule || !CSS.supports("selector(&)")) {
    const sheets = ${JSON.stringify(names)};
    for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
      const name = link.getAttribute("href").split(".css")[0];
      if (sheets.includes(name)) link.href = name + ".flat.css?v=${version}";
    }
  }
</script>`;
fs.writeFileSync(draft, html.replace("</head>", loader + "\n</head>"));
