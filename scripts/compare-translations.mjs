import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const enPath = path.join(__dirname, "..", "src", "messages", "en.json");
const bnPath = path.join(__dirname, "..", "src", "messages", "bn.json");
const en = JSON.parse(fs.readFileSync(enPath, "utf8"));
const bn = JSON.parse(fs.readFileSync(bnPath, "utf8"));

function flatten(obj, prefix = "") {
  let res = {};
  for (const k of Object.keys(obj)) {
    const val = obj[k];
    const key = prefix ? `${prefix}.${k}` : k;
    if (val && typeof val === "object" && !Array.isArray(val)) {
      Object.assign(res, flatten(val, key));
    } else {
      res[key] = val;
    }
  }
  return res;
}

const fe = flatten(en);
const fb = flatten(bn);
const keys = new Set([...Object.keys(fe), ...Object.keys(fb)]);
const missingEn = [];
const missingBn = [];

keys.forEach((k) => {
  if (!(k in fe)) missingEn.push(k);
  if (!(k in fb)) missingBn.push(k);
});

// A key counts as used when any dotted tail of it ("a.b.c", "b.c", "c") is a string in the code or matches a
// template there (`feat${key}Title`). That errs towards "used", so what is listed is safe to delete.
const files = fs
  .readdirSync(path.join(__dirname, "..", "src"), { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name))
  .map((e) => fs.readFileSync(path.join(e.parentPath, e.name), "utf8"));
const src = files.join("\n");
const literals = new Set([...src.matchAll(/(["'`])([\w.-]+)\1/g)].map((m) => m[2]));
const templates = [...src.matchAll(/(\bt\w*\(\s*)?`([\w.-]*(?:\$\{[^`{}]*\}[\w.-]*)+)`/g)]
  .map(([, call, text]) => ({ call, parts: text.split(/\$\{[^}]*\}/) }))
  .filter(({ call, parts }) => (call ? parts.join("") !== "" : parts.join("").length > 2))
  .map(({ parts }) => new RegExp(`^${parts.map((x) => x.replaceAll(".", "\\.")).join("[\\w-]+")}$`));
const unused = Object.keys(fe).filter((key) => {
  const parts = key.split(".");
  const tails = parts.map((_, i) => parts.slice(i).join("."));
  return !tails.some((tail) => literals.has(tail) || templates.some((re) => re.test(tail)));
});

for (const [title, list] of [
  ["MISSING_IN_EN", missingEn],
  ["MISSING_IN_BN", missingBn],
  ["UNUSED (no code uses them)", unused],
]) {
  console.log(`${title}\n${list.join("\n")}\n`);
  if (list.length > 0) process.exitCode = 1;
}
