// Package only license and version information from the locked Apple Silicon build.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const dest = process.argv[2];
const read = (file) => readFileSync(file, "utf8").trim();
const { packages } = JSON.parse(execFileSync("cargo", [
  "metadata", "--format-version", "1", "--locked", "--offline",
  "--filter-platform", "aarch64-apple-darwin",
], { maxBuffer: 32 * 1024 * 1024 }));
const notices = new Map();
function register(text) {
  if (!text || text.includes("\0")) throw Error("Invalid notice");
  if (!notices.has(text)) notices.set(text, notices.size + 1);
  return notices.get(text);
}
const shared = new Map([
  ["alloc-stdlib", "alloc-stdlib"], ["tauri-plugin", "tauri-plugin"],
  ["include_dir", "include_dir"], ["include_dir_macros", "include_dir"],
]);
const css = packages.find((p) => p.name === "cssparser");
const index = [
  "Move Studio · Apple Silicon · macOS",
  "This software is based in part on the work of the Independent JPEG Group.",
  "The full Cargo graph includes build tools. Crate links identify the corresponding source for each version, including MPL components.",
  "PS Move API 4.0.12, HIDAPI 38681c7 (BSD), VQF 2.1.2, Three.js r188 and frontend licenses are included alongside this file.",
  "HIDAPI is built for non-exclusive access. PS Move API is built for arm64.",
];
for (const name of ["react", "react-dom", "scheduler"]) {
  const pkg = JSON.parse(read("frontend/node_modules/" + name + "/package.json"));
  index.push(name + " " + pkg.version + " " + pkg.license);
}
for (const { name, source, license, manifest_path, version, repository } of packages) {
  if (!source) continue;
  if (!source.startsWith("registry+") || !license) throw Error("Review " + name);
  const dir = dirname(manifest_path);
  const texts = readdirSync(dir).filter((f) =>
    /^(notice|license|copying|licence|unlicense)/i.test(f) && statSync(join(dir, f)).isFile()
  ).map((f) => read(join(dir, f)));
  if (!texts.length && shared.has(name)) texts.push(read("notices/" + shared.get(name) + ".txt"));
  if (!texts.length && name === "selectors" && license === "MPL-2.0")
    texts.push(read(join(dirname(css.manifest_path), "LICENSE")));
  if (!texts.length && repository === "https://github.com/madsmtm/objc2" && license.includes("MIT")) {
    const permission = read("notices/tauri-plugin.txt").split("Permission is hereby granted");
    if (permission.length !== 2) throw Error("Missing MIT terms");
    texts.push(read("notices/objc2.md") + "\n\nMIT license · objc2 contributors\nPermission is hereby granted" + permission[1]);
  }
  if (!texts.length) throw Error("Missing notices for " + name);
  index.push([name, version, license, "[" + texts.map(register).join(", ") + "]",
    "https://crates.io/crates/" + name + "/" + version].join(" "));
}
for (const [text, id] of notices) index.push("\n[" + id + "]", text);
writeFileSync(join(dest, "ThirdParty-Notices.txt"), index.join("\n") + "\n");
console.log(packages.length, "Cargo entries,", notices.size, "distinct notice texts");
