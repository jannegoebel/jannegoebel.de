import t from "tap";
import { sampleAlerts, sampleMails } from "../../emails/samples.ts";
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
      } else if (message.template === "alert") {
        t.match(html, `>${subject}</h1>`);
        t.match(text, language === "de" ? "\nZeit: " : "\nTime: ");
        const account = !["job_failed", "graph_secret_expiring"].includes(message.alert.kind);
        t.equal(html.includes(message.accountUrl), account, "only account alerts link the account");
        if (account) {
          t.match(text, language === "de" ? "Das warst du nicht?" : "Was it not you?");
        }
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

t.test("alerts give local time, devices and expiry in words", async (t) => {
  const alerts = sampleAlerts();
  const base = { to: "janne@example.com", name: "Janne", accountUrl: "http://x/account" } as const;
  const render = (language: "de" | "en", alert: (typeof alerts)[number]) =>
    renderMail({ ...base, language, template: "alert", alert });

  const newDevice = await render("de", alerts[0]!);
  t.equal(newDevice.subject, "Anmeldung von einem neuen Gerät");
  t.match(newDevice.text, "Zeit: 20.12.2026, 21:04 Uhr", "Berlin, not UTC");
  t.match(newDevice.text, "Gerät: Safari auf iOS");
  t.match(newDevice.text, "Netz: 198.51.100.0/24");
  t.match(newDevice.text, "Methode: Magic Link");
  t.match((await render("en", alerts[0]!)).text, "Device: Safari on iOS");

  const failed = await render("de", alerts[1]!);
  t.equal(failed.subject, "5 fehlgeschlagene Anmeldungen");
  t.match(failed.text, "Gerät: Unbekannt auf Windows");
  const reset = await render("de", alerts[3]!);
  t.match(reset.text, "Gerät: Unbekannt auf Unbekannt\nNetz: Unbekannt");

  const day = 24 * 60 * 60 * 1000;
  const expiring = (days: number) => ({
    kind: "graph_secret_expiring" as const,
    at: new Date().toISOString(),
    expiresAt: new Date(Date.now() + days * day - 60_000).toISOString(),
  });
  t.match((await render("de", expiring(20))).text, "läuft in 20 Tagen ab");
  t.match((await render("de", expiring(1))).text, "läuft morgen ab");
  t.match((await render("de", expiring(0))).text, "läuft heute ab");
  t.match((await render("de", expiring(-2))).text, "abgelaufen");
  t.match((await render("en", expiring(20))).text, "expires in 20 days");
  t.match((await render("en", expiring(1))).text, "expires tomorrow");
  t.match((await render("en", expiring(0))).text, "expires today");
  t.match((await render("en", expiring(-2))).text, "expired on");
});

t.test("rejects an unknown template", async (t) => {
  const [message] = sampleMails("de");
  await t.rejects(renderMail({ ...message, template: "newsletter" } as unknown as MailMessage));
});
