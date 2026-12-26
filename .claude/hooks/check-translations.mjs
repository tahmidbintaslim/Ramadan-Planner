// PostToolUse hook (Edit|Write): runs the translations check after src/messages/bn.json or en.json changes. Exit 2
// tells Claude which keys to fix; it prints key names only, never message text. Anything unexpected is ignored.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

function problem({ tool_input, cwd }) {
  const file = path.resolve(cwd ?? ".", tool_input.file_path);
  if (!/[\\/]src[\\/]messages[\\/](bn|en)\.json$/.test(file)) return null;

  const text = readFileSync(file, "utf8");
  try {
    JSON.parse(text);
  } catch {
    // The parser's own message quotes the file, so it is not repeated here.
    return `${path.basename(file)} is not valid JSON.`;
  }
  // The checkout the file is in, which may be a worktree.
  const root = path.resolve(path.dirname(file), "../..");
  const run = spawnSync(process.execPath, ["scripts/compare-translations.mjs"], { cwd: root, encoding: "utf8", timeout: 30_000 });
  if (run.status !== 1 || !run.stdout) return null;
  return `The translations check fails. Every key belongs in both bn.json and en.json, and in the code:\n${run.stdout.slice(0, 4000)}`;
}

let message = null;
try {
  message = problem(JSON.parse(readFileSync(0, "utf8")));
} catch {
  // Malformed input or a missing file: stay quiet.
}
if (message) {
  console.error(message);
  process.exitCode = 2;
}
