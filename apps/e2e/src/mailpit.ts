import { expect } from "@playwright/test";
import { MAILPIT_URL } from "./environment.ts";

/** The parts of a received mail the tests look at. */
export type Mail = { id: string; from: string; to: string[]; subject: string; text: string };

type Address = { Address: string };
type Message = { ID: string; From: Address; To: Address[]; Subject: string; Text: string };

async function request<Body>(path: string, init?: RequestInit): Promise<Body> {
  const response = await fetch(`${MAILPIT_URL}/api/v1${path}`, init);
  if (!response.ok) throw new Error(`Mailpit answered ${response.status} to ${path}`);
  const body = await response.text();
  return (body.startsWith("{") ? JSON.parse(body) : undefined) as Body;
}

// Tests run in parallel and share one mailbox, so everything goes by recipient: each test uses an
// address of its own and never sees or deletes another test's mail.
const searchFor = (recipient: string) =>
  `/search?${new URLSearchParams({ query: `to:"${recipient}"` })}`;

/** Every mail to this address, newest first. */
export async function mailsTo(recipient: string): Promise<Mail[]> {
  const { messages } = await request<{ messages: { ID: string }[] }>(searchFor(recipient));
  return Promise.all(
    messages.map(async ({ ID }) => {
      const mail = await request<Message>(`/message/${ID}`);
      return {
        id: mail.ID,
        from: mail.From.Address,
        to: mail.To.map((address) => address.Address),
        subject: mail.Subject,
        text: mail.Text,
      };
    }),
  );
}

/** Waits for the newest mail to this address; mails are sent in the background. */
export async function waitForMailTo(recipient: string, timeout = 10_000): Promise<Mail> {
  let newest: Mail | undefined;
  await expect
    .poll(async () => (newest = (await mailsTo(recipient))[0]), {
      message: `a mail to ${recipient}`,
      timeout,
    })
    .toBeDefined();
  return newest!;
}

export async function deleteMailsTo(recipient: string): Promise<void> {
  await request(searchFor(recipient), { method: "DELETE" });
}

/** Waits for a mail to this address that `matches`, e.g. a sign-in code among alerts. */
export async function waitForMailMatching(
  recipient: string,
  matches: (mail: Mail) => boolean,
  timeout = 10_000,
): Promise<Mail> {
  let found: Mail | undefined;
  let seen: string[] = [];
  await expect
    .poll(
      async () => {
        const mails = await mailsTo(recipient);
        seen = mails.map(({ subject }) => subject);
        return (found = mails.find(matches));
      },
      { message: `a matching mail to ${recipient}`, timeout },
    )
    .toBeDefined()
    .catch((error: Error) => {
      throw new Error(`${error.message}\nMails there, newest first: ${seen.join(" | ")}`);
    });
  return found!;
}
