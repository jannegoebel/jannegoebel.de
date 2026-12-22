import { render } from "@react-email/render";
import type { Language } from "../i18n/languages.ts";
import { ALERT_COPY, isAccountAlert } from "./alert-copy.ts";
import {
  ActionButton,
  CodeBox,
  Facts,
  MailLayout,
  Paragraph,
  PlainLink,
  SmallPrint,
} from "./layout.tsx";
import { type Alert, MAIL_COPY, type MailMessage } from "./messages.ts";

export type RenderedMail = { subject: string; html: string; text: string };

/** The rows of an alert's table: only what its kind knows. */
function alertFacts(alert: Alert, language: Language): [string, string][] {
  const copy = ALERT_COPY[language];
  const rows: [string, string][] = [[copy.facts.time, copy.time(alert.at)]];
  if (alert.device !== undefined) {
    const { browser, system } = alert.device ?? { browser: null, system: null };
    rows.push([copy.facts.device, copy.deviceOn(browser ?? copy.unknown, system ?? copy.unknown)]);
  }
  if (alert.network !== undefined) rows.push([copy.facts.network, alert.network ?? copy.unknown]);
  if (alert.method) rows.push([copy.facts.method, copy.methods[alert.method]]);
  if (alert.queue) rows.push([copy.facts.queue, alert.queue]);
  if (alert.expiresAt) rows.push([copy.facts.expires, copy.date(alert.expiresAt)]);
  return rows;
}

function build(message: MailMessage) {
  const copy = MAIL_COPY[message.language];
  const greeting = copy.hello(message.name.trim().split(/\s+/)[0]!);

  if (message.template === "alert") {
    const { alert, accountUrl, language } = message;
    const alertCopy = ALERT_COPY[language];
    const kind = alertCopy.kinds[alert.kind];
    const subject = kind.subject(alert);
    const intro = kind.intro(alert, alertCopy.date);
    const facts = alertFacts(alert, language);
    const account = isAccountAlert(alert.kind);
    const closing = account
      ? alertCopy.closing
      : alert.kind === "job_failed"
        ? alertCopy.jobClosing
        : alertCopy.graphClosing;
    return {
      subject,
      element: (
        <MailLayout language={language} preview={facts[0]![1]} heading={subject}>
          <Paragraph>
            {greeting}
            <br />
            {intro}
          </Paragraph>
          <Facts rows={facts} />
          {account && <ActionButton href={accountUrl}>{alertCopy.button}</ActionButton>}
          <SmallPrint>{closing}</SmallPrint>
        </MailLayout>
      ),
      text: [
        subject,
        `${greeting}\n${intro}`,
        facts.map(([label, value]) => `${label}: ${value}`).join("\n"),
        ...(account ? [`${alertCopy.button}:\n${accountUrl}`] : []),
        closing,
        copy.footer,
      ],
    };
  }

  if (message.template === "sign-in-code") {
    const { subject, preview, intro, unexpected } = copy.code;
    const heading = copy.code.heading(message.code);
    return {
      subject: subject(message.code),
      element: (
        <MailLayout language={message.language} preview={preview} heading={heading}>
          <Paragraph>
            {greeting}
            <br />
            {intro}
          </Paragraph>
          <CodeBox code={message.code} />
          <SmallPrint>{unexpected}</SmallPrint>
        </MailLayout>
      ),
      text: [heading, `${greeting}\n${intro}`, message.code, unexpected, copy.footer],
    };
  }

  const { subject, preview, intro, button, unexpected } = copy.links[message.template];
  return {
    subject,
    element: (
      <MailLayout language={message.language} preview={preview} heading={subject}>
        <Paragraph>
          {greeting}
          <br />
          {intro}
        </Paragraph>
        <ActionButton href={message.url}>{button}</ActionButton>
        <SmallPrint>
          {copy.fallback}
          <br />
          <PlainLink href={message.url} />
        </SmallPrint>
        <SmallPrint>{unexpected}</SmallPrint>
      </MailLayout>
    ),
    text: [subject, `${greeting}\n${intro}`, `${button}:\n${message.url}`, unexpected, copy.footer],
  };
}

/** Subject, HTML and plain text of a mail, in the recipient's language. */
export async function renderMail(message: MailMessage): Promise<RenderedMail> {
  const { subject, element, text } = build(message);
  // The text part is written, not derived from the HTML: that would repeat the link and the
  // layout's leftovers.
  return { subject, html: await render(element), text: `${text.join("\n\n")}\n` };
}
