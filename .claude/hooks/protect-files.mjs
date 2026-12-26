// PreToolUse hook (Edit|Write): stops edits to secrets, the lock file and SQL migrations that are already on
// origin/main. Exit 2 blocks and shows the reason; anything unexpected lets the edit through (fail open).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

function reasonToBlock({ tool_input, cwd }) {
  const file = path.resolve(cwd ?? ".", tool_input.file_path);
  const name = path.basename(file);

  if (name.startsWith(".env") && name !== ".env.example") {
    return `${name} holds secrets. Ask the founder to change it; document new variables in .env.example.`;
  }
  if (name === "package-lock.json") {
    return "package-lock.json is written by npm. Change package.json and run npm install.";
  }
  if (/[\\/]supabase[\\/]migrations[\\/][^\\/]+\.sql$/.test(file) && existsSync(file)) {
    try {
      // Throws when the file is not on origin/main (or there is no such ref): then it may be edited.
      execFileSync("git", ["cat-file", "-e", `origin/main:./${name}`], { cwd: path.dirname(file), stdio: "ignore", timeout: 5000 });
    } catch {
      return null;
    }
    return `${name} is already on origin/main and may have run in production. Add a new migration instead.`;
  }
  return null;
}

let reason = null;
try {
  reason = reasonToBlock(JSON.parse(readFileSync(0, "utf8")));
} catch {
  // Malformed input: never block work because of the hook itself.
}
if (reason) {
  console.error(reason);
  process.exitCode = 2;
}
