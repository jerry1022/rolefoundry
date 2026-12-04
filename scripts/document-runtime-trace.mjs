import { createRequire } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
/** The permission-restricted child loads these libraries outside the Next bundle. */
export function documentRuntimeTrace(root = process.cwd()) {
  const seen = new Set(),
    paths = new Set();
  function visit(name, from = root + "/package.json") {
    const require = createRequire(from);
    let manifest;
    try {
      manifest = require.resolve(name + "/package.json");
    } catch {
      try {
        let dir = dirname(require.resolve(name));
        while (dir !== dirname(dir)) {
          const candidate = join(dir, "package.json");
          if (existsSync(candidate) && JSON.parse(readFileSync(candidate, "utf8")).name === name) {
            manifest = candidate;
            break;
          }
          dir = dirname(dir);
        }
      } catch {
        return;
      }
    }
    if (!manifest || seen.has(manifest)) return;
    seen.add(manifest);
    const info = JSON.parse(readFileSync(manifest, "utf8"));
    paths.add("./" + relative(root, dirname(manifest)).replaceAll("\\", "/") + "/**/*");
    for (const dep of Object.keys({ ...info.dependencies, ...info.optionalDependencies }))
      visit(dep, manifest);
  }
  for (const name of ["pdfkit", "fontkit", "pdfjs-dist", "mammoth", "yauzl"]) visit(name);
  return [
    ...paths,
    "./apps/worker/src/resume/**/*.mjs",
    "./src/modules/resume/limits.json",
    "./assets/fonts/**/*",
    "./package.json",
  ];
}
