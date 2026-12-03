#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const [, , inputPath, outputPath] = process.argv;

if (!inputPath || !outputPath) {
  console.error("Usage: node scripts/optimize_glb.mjs <input.glb> <output.glb>");
  process.exit(1);
}

mkdirSync(path.dirname(outputPath), { recursive: true });

function findGltfTransformEntrypoint() {
  const candidates = [
    path.resolve("node_modules/@gltf-transform/cli/bin/cli.js"),
    path.resolve("frontend/node_modules/@gltf-transform/cli/bin/cli.js"),
  ];
  try {
    const npmRoot = execFileSync(
      process.platform === "win32" ? "npm.cmd" : "npm",
      ["root", "-g"],
      { encoding: "utf8", shell: process.platform === "win32" },
    ).trim();
    if (npmRoot) {
      candidates.unshift(path.join(npmRoot, "@gltf-transform", "cli", "bin", "cli.js"));
    }
  } catch {
    // Ignore npm lookup errors and rely on local/npx fallback.
  }
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

const cliEntry = findGltfTransformEntrypoint();

function runCli(args) {
  if (cliEntry) {
    execFileSync(process.execPath, [cliEntry, ...args], { stdio: "inherit" });
  } else {
    const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
    const quoted = args.map((arg) => (arg.includes(" ") ? `"${arg}"` : arg));
    execFileSync(npxBin, ["--yes", "@gltf-transform/cli", ...quoted], {
      stdio: "inherit",
      shell: process.platform === "win32",
    });
  }
}

// Run discrete stages rather than monolithic `optimize`: avoids `dedup` collapsing
// distinct semantic material names (e.g. body1 + tire1 + window1) and skips mesh
// simplification so curved automotive body panels stay free of pinholes/dents.
const tmpDir = mkdtempSync(path.join(os.tmpdir(), "ford-glb-opt-"));
try {
  const pruned = path.join(tmpDir, "01-pruned.glb");
  const textured = path.join(tmpDir, "02-webp.glb");
  runCli(["prune", inputPath, pruned]);
  runCli(["webp", pruned, textured, "--quality", "90"]);
  runCli(["meshopt", textured, outputPath, "--level", "high"]);
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`Optimized GLB written to ${outputPath}`);
