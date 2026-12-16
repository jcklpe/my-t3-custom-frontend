// Add Fleet (github.com/Lxvi101/t3-grid) to a finished My T3 Frontend build.
// Usage: node integrations/fleet/add-fleet.cjs <build folder> <patched Fleet folder>
// Fleet's own build.cjs reads the client bundled inside the T3 app and publishes to its own folder. This does the same injection on the build in place, using Fleet's bridge.cjs to find T3's internals, so our source patches and Fleet live in one frontend.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const [build, fleet] = process.argv.slice(2).map((p) => path.resolve(p));
if (!build || !fleet) throw Error("Usage: node integrations/fleet/add-fleet.cjs <build folder> <Fleet folder>");

const htmlFile = path.join(build, "index.html");
const html = fs.readFileSync(htmlFile, "utf8");
if (!html.includes("<head>") || !html.includes("</head>") || !html.includes('id="root"'))
  throw Error("Unexpected T3 client layout");

const revision = Date.now().toString(36);
// An empty version keeps Fleet from offering updates; the submodule pin decides the version.
const { chatFiles, importMap, entry, revisedEntry, revisedMain } = require(path.join(fleet, "bridge.cjs"))(build, revision, html, "");

// Every local module Fleet imports, as in Fleet's build.cjs.
const modules = ["inlineChat", "graph", "canvas", "panels", "resources", "usage", "screens", "shell", "update", "lod", "theme"];
for (const id of ["fleet", ...modules]) {
  const code = fs.readFileSync(path.join(fleet, id + ".js"), "utf8");
  for (const [, dep] of code.matchAll(/from "\.\/([\w-]+)\.js"/g))
    if (!modules.includes(dep)) throw Error(id + ".js imports ./" + dep + ".js, which the build omits");
}
const local = new RegExp('"\\./(' + modules.join("|") + ')\\.js"', "g");
for (const [file, name] of [
  ["fleet.js", "board-" + revision + ".js"],
  ["fleet.css", "board-" + revision + ".css"],
  ...modules.map((id) => [id + ".js", id + "-" + revision + ".js"]),
]) {
  const content = fs.readFileSync(path.join(fleet, file), "utf8");
  fs.writeFileSync(path.join(build, name), content.replace(local, '"./$1-' + revision + '.js"'));
}

fs.writeFileSync(
  htmlFile,
  html
    .replaceAll(entry, revisedEntry)
    .replace(/<head>/, `<head>\n    <script type="importmap">${importMap}</script>`)
    .replace("</head>", `    <link rel="stylesheet" href="/board-${revision}.css">\n  </head>`),
);

// Parse every generated module without running the app.
for (const name of [
  "assets/" + revisedEntry,
  "assets/" + revisedMain,
  ...chatFiles.map((name) => "assets/" + name),
  "board-" + revision + ".js",
  ...modules.map((id) => id + "-" + revision + ".js"),
]) {
  execFileSync(process.execPath, ["--input-type=module", "--check"], {
    input: fs.readFileSync(path.join(build, name)),
    stdio: ["pipe", "ignore", "inherit"],
  });
}
console.log("  Fleet added (revision " + revision + ")");
