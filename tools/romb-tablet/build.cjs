// Generate the old-WebKit copy next to the staged draft so scene links, images and workers
// retain the same origin and relative paths. The normal page never downloads these assets.
const fs = require("node:fs");
const path = require("node:path");
const {parse} = require("parse5");
const babel = require("@babel/core");
const esbuild = require("esbuild");

const [, , source, destination] = process.argv;
if (!source || !destination) throw Error("Usage: node build.cjs <romb-2.html> <output directory>");
const input = path.resolve(source);
const sourceDir = path.dirname(input);
const outputDir = path.resolve(destination);
const html = fs.readFileSync(input, "utf8");
const version = html.match(/src="mayatnik-rhomb-pendulum\.js\?v=(\d+)"/)[1];
const prefix = "romb-tablet-" + version;
const runtimeName = prefix + ".js";
const scripts = [];
const edits = [];

// Preserve the original markup, IDs, script attributes and classic-script evaluation order.
function visit(node) {
  if (node.tagName === "script") scripts.push(node);
  for (const child of node.childNodes || []) visit(child);
}
visit(parse(html, {sourceCodeLocationInfo:true}));
function attr(node, name) {
  return node.attrs.find(entry => entry.name === name)?.value;
}
function replace(start, end, value) { edits.push({start, end, value}); }
function write(name, content) { fs.writeFileSync(path.join(outputDir, name), content); }
function assetName(url) {
  return prefix + "-" + path.basename(url.split("?")[0]);
}

// Safari 10 lacks the WebCodecs primitives required by the video muxer. The site's video
// controls perform capability checks; the separate GIF encoder and all field scripts are kept.
const muxer = "vendor/mediabunny-1.65.0.min.js";
const workerDependencies = ["mayatnik-variants.js", "mayatnik-large-search.js", "mayatnik-ochki-v-route.js"];
const relatives = new Set(scripts.map(node => attr(node,"src")).filter(Boolean).map(url => url.split("?")[0]));
relatives.delete(muxer);
for (const dep of workerDependencies) relatives.add(dep);

// The sequence search script opens itself as a worker and imports its search engines by URL.
// Repoint those literal paths to the transpiled files as well (including the file:// path).
function rewriteScriptUrls() {
  return {visitor:{StringLiteral(p) {
    const relative = p.node.value.split("?")[0];
    if (relatives.has(relative)) p.node.value = assetName(relative);
  }}};
}
function transform(js, name) {
  // Classic scripts share their original globals (e.g. MAYATNIK) across files.
  // Helpers introduced by Babel must remain private to the script that uses them.
  let shared;
  function rememberGlobals() {
    return {visitor:{Program(program) { shared = Object.keys(program.scope.bindings); }}};
  }
  const {code} = babel.transformSync(js, {
    filename:name, sourceType:"script", babelrc:false, configFile:false, compact:true,
    comments:false, presets:[[require.resolve("@babel/preset-env"),{targets:{ios:"10"},modules:false,bugfixes:true}]],
    plugins:[rememberGlobals, rewriteScriptUrls]
  });
  const publish = shared.map(key => "self." + key + "=" + key + ";").join("");
  return "(function(){\n" + code + "\n" + publish + "\n}).call(self);";
}

fs.mkdirSync(outputDir, {recursive:true});
const vendors = esbuild.buildSync({
  entryPoints:[path.join(__dirname,"runtime.cjs")], bundle:true, write:false, target:"es2015",
  platform:"browser", mainFields:["main"], format:"iife", minify:true, legalComments:"inline"
}).outputFiles[0].text;
// Load the browser distribution as a classic script; the CommonJS entry embeds all
// legacy encoding tables. Scene links only use UTF-8, including fatal decoding.
const encodingSource = fs.readFileSync(require.resolve("text-encoding/lib/encoding.js"), "utf8");
const encoding = esbuild.transformSync(encodingSource, {target:"es5", minify:true}).code;
const licenseName = prefix + "-licenses.txt";
const packages = ["core-js","@babel/helpers","dialog-polyfill","pepjs","wicg-inert","sizzle",
  "resize-observer-polyfill","intersection-observer","text-encoding","jsbi"];
const notices = packages.map(pkg => {
  const dir = path.join(__dirname, "node_modules", pkg);
  const name = fs.readdirSync(dir).find(file => /^LICENSE(?:\.|$)/i.test(file));
  // The Intersection Observer package carries its license notice in the script header.
  const notice = name ? fs.readFileSync(path.join(dir,name), "utf8") :
    fs.readFileSync(require.resolve(pkg), "utf8").match(/^\/\*[^]*?\*\//)[0];
  return pkg + "\n" + notice;
});
write(licenseName, notices.join("\n\n"));
write(runtimeName, "/*! Third-party notices: " + licenseName + " */\n" + encoding + "\n" + vendors);
const dialogStyle = prefix + "-dialog.css";
fs.copyFileSync(require.resolve("dialog-polyfill/dist/dialog-polyfill.css"),path.join(outputDir, dialogStyle));

for (const relative of relatives) {
  const sourceFile = path.resolve(sourceDir, relative);
  const js = transform(fs.readFileSync(sourceFile, "utf8"), sourceFile);
  const workerBoot = relative === "mayatnik-rhomb-sequence-search.js"
    ? 'if(typeof document==="undefined")importScripts(' + JSON.stringify(runtimeName) + ');\n' : "";
  write(assetName(relative),workerBoot + js);
}
for (const script of scripts) {
  const location = script.sourceCodeLocation;
  const url = attr(script, "src");
  if (attr(script, "id") === "romb-tablet-entry") continue;
  if (url?.split("?")[0] === muxer) {
    replace(location.startOffset, location.endOffset, "");
  } else if (url) {
    const src = location.attrs.src;
    replace(src.startOffset, src.endOffset, 'src="' + assetName(url) + '"');
  } else {
    const body = html.slice(location.startTag.endOffset, location.endTag.startOffset);
    replace(location.startTag.endOffset, location.endTag.startOffset, transform(body,input));
  }
}
// Select the entry point using native capabilities, before installing polyfills.
const entry = scripts.find(node => attr(node, "id") === "romb-tablet-entry");
const afterEntry = entry.sourceCodeLocation.endOffset;
replace(afterEntry, afterEntry, '\n  <link rel="stylesheet" href="' + dialogStyle + '">\n  ' +
  '<script src="' + runtimeName + '"></script>\n  <script src="romb-tablet-dom.js?v=' + version + '"></script>\n  ');
for (const [pattern, value] of [
  [/<html lang="ru" class="romb-draft-two">/, '<html lang="ru" class="romb-draft-two romb-tablet-compat">'],
  [/<\/head>/, '<link rel="stylesheet" href="romb-tablet-compat.css?v=' + version + '">\n</head>']
]) {
  const match = pattern.exec(html);
  if (!match) throw Error("Unexpected Rhomb draft template: " + pattern);
  replace(match.index, match.index + match[0].length, value);
}
let tabletHtml = html;
for (const {start,end,value} of edits.sort((a,b) => b.start - a.start || b.end - a.end)) {
  tabletHtml = tabletHtml.slice(0,start) + value + tabletHtml.slice(end);
}
// Safari 10 resolves SVG <use> symbols through the older XLink attribute.
tabletHtml = tabletHtml.replace(/(<use\b[^>]*?\s)href="(#[^"]+)"/g, '$1href="$2" xlink:href="$2"');
write("romb-2-tablet.html", tabletHtml);
