import { expect, it } from "vitest";
import { scrubEvent } from "./instrument.server";

it("a server error report carries no personal text", () => {
  const secret = "আমার ডায়েরি";
  const prisma = `\nInvalid \`prisma.dailyLog.upsert()\` invocation:\n{ journalText: "${secret}" }\n\nCan't reach database server at db.example:5432`;
  expect(scrubEvent({ type: undefined, message: "failed 3f2b8c1e-1111-4222-8333-444455556666 to a.b@example.com, user_2abcDEF" }).message).toBe(
    "failed [id] to [email], [id]",
  );
  const out = scrubEvent({
    type: undefined,
    message: prisma,
    logentry: { message: secret },
    extra: { arguments: [secret] },
    request: { data: secret, headers: { cookie: "x" } },
    user: { id: "user_1" },
    breadcrumbs: [{ message: secret }],
    exception: { values: [{ type: "Error", value: prisma }] },
  });
  expect(JSON.stringify(out)).not.toMatch(/ডায়েরি|cookie|user_1/);
  expect(out.message).toBe("Can't reach database server at db.example:5432");
  expect(out.exception?.values?.[0].value).toBe("Can't reach database server at db.example:5432");
});
