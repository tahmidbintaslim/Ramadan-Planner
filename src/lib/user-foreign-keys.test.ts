import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Clerk users are never in Supabase's auth.users, so a public table that points there rejects every insert.
it("no app table points at auth.users", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  const publicModels = [...schema.matchAll(/^model (\w+) \{[\s\S]*?^\}/gm)].filter(([body]) =>
    body.includes('@@schema("public")'),
  );
  expect(publicModels.length).toBeGreaterThan(5);
  expect(publicModels.filter(([body]) => /^\s+\w+\s+users\??\s/m.test(body)).map(([, name]) => name)).toEqual([]);
});
