import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const here = import.meta.dirname;
let repo;

function hook(script, input) {
  const run = spawnSync(process.execPath, [path.join(here, script)], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    encoding: "utf8",
  });
  return { status: run.status, out: run.stdout + run.stderr };
}
const edit = (script, file) => hook(script, { tool_name: "Edit", cwd: repo, tool_input: { file_path: file } });
const write = (file, text) => {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), text);
};

beforeAll(() => {
  repo = mkdtempSync(path.join(os.tmpdir(), "rp-hooks-"));
  const git = (...args) => execFileSync("git", args, { cwd: repo, stdio: "ignore" });
  write("supabase/migrations/001_old.sql", "select 1;");
  write(".env.local", "SECRET=hunter2");
  write("src/a.ts", 'export const a = "x.y";');
  mkdirSync(path.join(repo, "scripts"));
  copyFileSync(path.join(here, "../../scripts/compare-translations.mjs"), path.join(repo, "scripts/compare-translations.mjs"));
  git("init", "-q");
  git("add", "supabase");
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-qm", "x");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  write("supabase/migrations/002_new.sql", "select 2;");
});
afterAll(() => rmSync(repo, { recursive: true, force: true }));

describe("protect-files", () => {
  it.each([".env", ".env.local", "package-lock.json", "supabase/migrations/001_old.sql"])("blocks %s without printing it", (file) => {
    const { status, out } = edit("protect-files.mjs", file);
    expect(status).toBe(2);
    expect(out).not.toMatch(/hunter2|select 1/);
    expect(edit("protect-files.mjs", path.join(repo, file)).status).toBe(2);
  });

  it.each([".env.example", "package.json", "supabase/migrations/002_new.sql", "supabase/migrations/003_missing.sql", "src/a.ts"])(
    "allows %s",
    (file) => expect(edit("protect-files.mjs", file)).toEqual({ status: 0, out: "" }),
  );
});

describe("check-translations", () => {
  const en = { x: { y: "Hello" } };
  it("passes when both files match, and ignores other files", () => {
    write("src/messages/en.json", JSON.stringify(en));
    write("src/messages/bn.json", JSON.stringify(en));
    expect(edit("check-translations.mjs", "src/messages/bn.json")).toEqual({ status: 0, out: "" });
    expect(edit("check-translations.mjs", "src/a.ts")).toEqual({ status: 0, out: "" });
  });

  it("names a missing key but not its text", () => {
    write("src/messages/en.json", JSON.stringify({ x: { y: "Hello", z: "Private text" } }));
    const { status, out } = edit("check-translations.mjs", "src/messages/en.json");
    expect(status).toBe(2);
    expect(out).toContain("x.z");
    expect(out).not.toContain("Private text");
  });

  it("reports broken JSON without quoting it", () => {
    write("src/messages/en.json", '{ "x": Private text }');
    expect(edit("check-translations.mjs", "src/messages/en.json")).toEqual({ status: 2, out: "en.json is not valid JSON.\n" });
  });
});

it.each(["protect-files.mjs", "check-translations.mjs"])("%s fails open on malformed input", (script) => {
  for (const input of ["", "not json", "null", "{}", '{"tool_input":{}}', '{"tool_input":{"file_path":5}}'])
    expect(hook(script, input), input).toEqual({ status: 0, out: "" });
});
