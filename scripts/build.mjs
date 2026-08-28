import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = join(root, "src");
const distDir = join(root, "dist");

// Shared esbuild options: bundle + minify all JS, drop console.log
const jsOptions = {
  bundle: true,
  minify: true,
  sourcemap: false,
  target: ["chrome110"],
  logLevel: "info",
  drop: ["console"],
};

async function clean() {
  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });
}

async function copyStatic() {
  // Copy HTML and CSS; JS is emitted by esbuild bundles
  for (const file of ["popup.html", "settings.html", "privacy.html"]) {
    await cp(join(srcDir, file), join(distDir, file));
  }
  await cp(join(srcDir, "popup.css"), join(distDir, "popup.css"));
}

async function main() {
  const watch = process.argv.includes("--watch");

  await clean();
  await copyStatic();

  const shared = { ...jsOptions, watch };

  await Promise.all([
    build({ ...shared, entryPoints: [join(srcDir, "popup.js")], outfile: join(distDir, "popup.js") }),
    build({ ...shared, entryPoints: [join(srcDir, "settings.js")], outfile: join(distDir, "settings.js") }),
    build({ ...shared, entryPoints: [join(srcDir, "background.js")], outfile: join(distDir, "background.js") }),
  ]);

  console.log("Build complete → dist/");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
