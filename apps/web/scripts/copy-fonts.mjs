// Copies the reading fonts (latin and latin-ext subsets: regular, italic, bold) and their OFL licenses from
// the @fontsource packages into public/fonts. Runs on postinstall; the result is committed so
// the app also works when it hasn't run. File names must match src/lib/reader/foliate/styles.ts.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "fonts");
mkdirSync(outDir, { recursive: true });

const FONTS = [
  { pkg: "literata", out: "literata" },
  { pkg: "inter", out: "inter" },
  { pkg: "atkinson-hyperlegible", out: "atkinson-hyperlegible" },
];
const STYLES = [
  ["400-normal", "regular"],
  ["400-italic", "italic"],
  ["700-normal", "bold"],
];

for (const { pkg, out } of FONTS) {
  const pkgDir = path.dirname(require.resolve(`@fontsource/${pkg}/package.json`));
  for (const [src, name] of STYLES) {
    // latin keeps its plain name; latin-ext (Czech diacritics etc.) gets "-ext".
    copyFileSync(path.join(pkgDir, "files", `${pkg}-latin-${src}.woff2`), path.join(outDir, `${out}-${name}.woff2`));
    copyFileSync(path.join(pkgDir, "files", `${pkg}-latin-ext-${src}.woff2`), path.join(outDir, `${out}-ext-${name}.woff2`));
  }
  copyFileSync(path.join(pkgDir, "LICENSE"), path.join(outDir, `${out}-OFL.txt`));
}
console.log("Copied fonts to public/fonts");
