import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { MAILPIT_URL } from "../src/environment.ts";
import { deleteMailsTo, mailsTo, waitForMailTo } from "../src/mailpit.ts";

async function send(to: string, subject: string): Promise<void> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/send`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      From: { Email: "sender@example.org" },
      To: [{ Email: to }],
      Subject: subject,
      Text: `Text of ${subject}`,
    }),
  });
  expect(response.ok).toBe(true);
}

test("reads and deletes the mails of one recipient only", async () => {
  const [mine, other] = [`${randomUUID()}@example.org`, `${randomUUID()}@example.org`];
  await Promise.all([send(mine, "Mine"), send(other, "Other")]);

  expect(await waitForMailTo(mine)).toMatchObject({
    from: "sender@example.org",
    to: [mine],
    subject: "Mine",
    text: expect.stringContaining("Text of Mine"),
  });

  await deleteMailsTo(mine);
  expect(await mailsTo(mine)).toEqual([]);
  expect((await waitForMailTo(other)).subject).toBe("Other");
});

test("gives up waiting for a mail that never comes", async () => {
  await expect(waitForMailTo(`${randomUUID()}@example.org`, 300)).rejects.toThrow("a mail to");
});
