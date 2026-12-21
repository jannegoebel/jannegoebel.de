import t from "tap";
import { sampleMails } from "../../emails/samples.ts";
import { LANGUAGES } from "../../src/i18n/languages.ts";
import type { MailMessage } from "../../src/mail/messages.ts";
import { renderMail } from "../../src/mail/render.tsx";

for (const language of LANGUAGES) {
  for (const message of sampleMails(language)) {
    t.test(`${message.template} in ${language}`, async (t) => {
      const { subject, html, text } = await renderMail(message);

      t.match(html, `lang="${language}"`);
      t.match(html, language === "de" ? "Hallo Janne," : "Hello Janne,", "only the first name");
      t.match(html, 'src="cid:logo"');
      t.notMatch(html, /src="http|url\(|<link|@import/, "nothing is loaded from the web");
      t.match(html, "prefers-color-scheme: dark");
      t.notMatch(text, /<[a-z/]|undefined|\[object/, "the text part has no markup");
      t.notMatch(subject + html, /undefined|\[object/);

      if ("url" in message) {
        t.equal(html.split(`href="${message.url}"`).length - 1, 2, "the button and the plain link");
        t.equal(text.split(message.url).length - 1, 1, "the link once as text");
        t.match(html, `>${subject}</h1>`);
      } else {
        t.match(subject, /^482915 /, "the code comes first, for the lock screen");
        t.match(html, ">482915</p>", "plain digits to copy");
        t.match(html, "482 915</h1>");
        t.match(text, "\n482915\n");
      }
    });
  }
}

t.test("escapes what users enter", async (t) => {
  const { html } = await renderMail({
    to: "janne@example.com",
    language: "de",
    name: "<b>Janne</b>",
    template: "sign-in-code",
    code: "482915",
  });
  t.match(html, "Hallo &lt;b&gt;Janne&lt;/b&gt;,");
});

t.test("rejects an unknown template", async (t) => {
  const [message] = sampleMails("de");
  await t.rejects(renderMail({ ...message, template: "newsletter" } as unknown as MailMessage));
});
