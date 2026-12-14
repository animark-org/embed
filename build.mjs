// Builds dist/: ESM + CJS per entry, one script-tag bundle and .d.ts files. Refuses to ship anything unexpected.
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pkg = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(process.argv[2] ?? path.join(pkg, "dist"));
rmSync(outDir, { recursive: true, force: true });

function fail(reason) {
  rmSync(outDir, { recursive: true, force: true });
  throw new Error(reason);
}

/** react / vue entries import the core entry instead of bundling a second copy (one element registration) */
const sharedCore = (extension) => ({
  name: "shared-core",
  setup(b) {
    b.onResolve({ filter: /^\.\/index\.js$/ }, () => ({ path: `./index${extension}`, external: true }));
  },
});

async function bundle(options) {
  const { metafile } = await build({
    absWorkingDir: pkg,
    bundle: true,
    target: "es2020",
    jsx: "automatic",
    minify: true,
    legalComments: "none",
    logLevel: "warning",
    metafile: true,
    ...options,
  });
  // Only this package's sources: no engine code, no third-party packages
  const foreign = Object.keys(metafile.inputs).filter((f) => !f.startsWith("src/"));
  if (foreign.length) fail(`Bundle pulls in files outside src/:\n  ${foreign.join("\n  ")}`);
}

for (const [format, extension] of [["esm", ".js"], ["cjs", ".cjs"]]) {
  const common = { format, outExtension: { ".js": extension }, outdir: outDir };
  await bundle({ ...common, entryPoints: ["src/index.ts", "src/remark.ts"] });
  for (const [entry, external] of [["src/react.tsx", ["react", "react/jsx-runtime"]], ["src/vue.ts", ["vue"]]]) {
    await bundle({
      ...common,
      entryPoints: [entry],
      external,
      plugins: [sharedCore(extension)],
      // Next.js app router needs the directive on the React entry
      banner: entry.endsWith(".tsx") ? { js: '"use client";' } : undefined,
    });
  }
}
await bundle({ entryPoints: ["src/index.ts"], format: "iife", globalName: "AnimarkEmbed", outfile: path.join(outDir, "animark-embed.global.js") });

const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
execFileSync(process.execPath, [tsc, "-p", path.join(pkg, "tsconfig.build.json"), "--outDir", outDir], { stdio: "inherit" });
for (const file of readdirSync(outDir).filter((f) => f.endsWith(".d.ts"))) {
  const declarations = readFileSync(path.join(outDir, file), "utf8");
  writeFileSync(path.join(outDir, file.replace(/\.d\.ts$/, ".d.cts")), declarations.replace(/(["']\.\/[\w-]+)\.js(["'])/g, "$1.cjs$2"));
}

const FORBIDDEN = [
  ["engine source reference", /src\/(?:core|diagrams)\/|AnimarkEngine/],
  ["e-mail address", /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/],
  ["API or access token", /(?:amk_live_|sk_live_|sk-ant-|ghp_|ghs_|github_pat_|AKIA)[A-Za-z0-9_-]{8,}/],
  ["JWT", /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}/],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["local home path", /\/(?:Users|home)\/[A-Za-z0-9._-]+\//],
];
for (const file of readdirSync(outDir)) {
  const text = readFileSync(path.join(outDir, file), "utf8");
  for (const [label, pattern] of FORBIDDEN) if (pattern.test(text)) fail(`${file} contains a possible ${label}`);
}
console.log(`@animark-org/embed built into ${path.relative(process.cwd(), outDir) || "."}`);
