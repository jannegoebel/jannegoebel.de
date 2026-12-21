import { render } from "@react-email/render";
import { ActionButton, CodeBox, MailLayout, Paragraph, PlainLink, SmallPrint } from "./layout.tsx";
import { MAIL_COPY, type MailMessage } from "./messages.ts";

export type RenderedMail = { subject: string; html: string; text: string };

function build(message: MailMessage) {
  const copy = MAIL_COPY[message.language];
  const greeting = copy.hello(message.name.trim().split(/\s+/)[0]!);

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
