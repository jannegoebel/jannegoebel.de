import type { LightMyRequestResponse } from "fastify";
import t from "tap";
import { LANGUAGES } from "../src/i18n/languages.ts";
import { ALERT_COPY } from "../src/mail/alert-copy.ts";
import { MAIL_COPY } from "../src/mail/messages.ts";
import type { OutgoingMail } from "../src/mail/transport.ts";
import { DASHBOARD_ORIGIN, mergeCookies } from "./helpers/auth.ts";
import { eventually } from "./helpers/eventually.ts";
import { type Stack, startStack } from "./helpers/stack.ts";

const LAPTOP =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0";
const PHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

const PASSWORD = "the first password";
const NEW_PASSWORD = "the second password";
const EMAIL = "janne@example.test";

/** A browser: its own address, its own User-Agent and the cookies it was given. */
function browser(stack: Stack, userAgent: string, ip: string) {
  let cookie = "";
  const send = async (method: "GET" | "POST" | "PATCH", url: string, payload?: object) => {
    const response: LightMyRequestResponse = await stack.api.inject({
      method,
      url,
      remoteAddress: ip,
      headers: { origin: DASHBOARD_ORIGIN, "user-agent": userAgent, ...(cookie && { cookie }) },
      ...(payload && { payload }),
    });
    cookie = mergeCookies(response, cookie);
    return response;
  };
  return {
    get: (url: string) => send("GET", url),
    post: (url: string, payload: object = {}) => send("POST", url, payload),
    auth: (path: string, payload: object = {}) => send("POST", `/internal/v1/auth${path}`, payload),
  };
}

/** Waits for the next mail with the given subject, as the inbox would show it. */
function inbox(stack: Stack) {
  const taken = new Set<OutgoingMail>();
  return async (subject: string | RegExp) => {
    const matches = (mail: OutgoingMail) =>
      !taken.has(mail) &&
      (typeof subject === "string" ? mail.subject === subject : subject.test(mail.subject));
    await eventually(() => stack.mail.sent.some(matches));
    const mail = stack.mail.sent.find(matches)!;
    taken.add(mail);
    return mail;
  };
}

const tokenIn = (mail: OutgoingMail) => mail.text.match(/#token=([\w.-]+)/)![1]!;
const codeIn = (mail: OutgoingMail) => mail.subject.split(" ")[0]!;

for (const language of LANGUAGES) {
  t.test(`from setup to alert, in ${language}`, async (t) => {
    const stack = await startStack(t, { user: false });
    const copy = MAIL_COPY[language];
    const alerts = ALERT_COPY[language].kinds;
    const mail = inbox(stack);
    const laptop = browser(stack, LAPTOP, "198.51.100.10");
    const phone = browser(stack, PHONE, "203.0.113.20");
    /** A link or code a minute later, as a person would ask for it, past the spacing per recipient. */
    const aMinuteLater = async () => {
      const user = await stack.api.mongo.database.collection("user").findOne();
      await stack.api.redis.del(`mail-recipient-limit:${user!._id.toHexString()}:spacing`);
    };

    // Setup with the code from the log.
    const [{ setupCode }] = stack.logged("setup_open") as [{ setupCode: string }];
    t.equal((await laptop.get("/internal/v1/setup")).json().data.open, true);
    t.equal((await laptop.post("/internal/v1/setup/code", { code: setupCode })).statusCode, 200);
    const setup = await laptop.post("/internal/v1/setup", {
      code: setupCode,
      name: "Janne Göbel",
      username: "Janne",
      email: EMAIL,
      password: PASSWORD,
      language,
    });
    t.equal(setup.statusCode, 200, "set up");

    // Confirming the address takes the link and the password.
    const verification = await mail(copy.links["verify-email"].subject);
    const confirmed = await laptop.post("/internal/v1/email-verification", {
      token: tokenIn(verification),
      password: PASSWORD,
    });
    t.equal(confirmed.statusCode, 200, "address confirmed");

    // The first sign-in, on the laptop, is no news.
    const signedIn = await laptop.auth("/sign-in/username", {
      username: "janne",
      password: PASSWORD,
    });
    t.equal(signedIn.statusCode, 200, "signed in on the laptop");

    // The second factor goes on.
    const enabled = await laptop.auth("/two-factor/enable", { password: PASSWORD });
    t.equal(enabled.statusCode, 200);
    await mail(alerts.second_factor_enabled.subject({ kind: "second_factor_enabled", at: "" }));

    // The phone signs in with password and code, and trusts itself.
    const passwordStep = await phone.auth("/sign-in/email", { email: EMAIL, password: PASSWORD });
    t.match(passwordStep.json(), { twoFactorRedirect: true });
    await phone.auth("/two-factor/send-otp");
    const code = codeIn(await mail(new RegExp(`^\\d{6} `)));
    const verified = await phone.auth("/two-factor/verify-otp", { code, trustDevice: true });
    t.equal(verified.statusCode, 200, "signed in on the phone");
    const newDevice = await mail(alerts.new_device.subject({ kind: "new_device", at: "" }));
    t.match(newDevice.text, language === "de" ? "Safari auf iOS" : "Safari on iOS");
    t.match(newDevice.text, "203.0.113.0/24");

    // A magic link on the phone, which it knows by now.
    await aMinuteLater();
    await phone.auth("/sign-in/magic-link", { email: EMAIL });
    const link = await mail(copy.links["magic-link"].subject);
    const viaLink = await phone.get(`/internal/v1/auth/magic-link/verify?token=${tokenIn(link)}`);
    t.equal(viaLink.statusCode, 200, "signed in by link");

    // A new password by mail ends every session.
    await aMinuteLater();
    await laptop.auth("/request-password-reset", { email: EMAIL });
    const reset = await mail(copy.links["reset-password"].subject);
    const changed = await laptop.auth("/reset-password", {
      token: tokenIn(reset),
      newPassword: NEW_PASSWORD,
    });
    t.equal(changed.statusCode, 200, "password reset");
    await mail(alerts.password_reset.subject({ kind: "password_reset", at: "" }));
    t.equal((await phone.get("/internal/v1/me")).statusCode, 401, "the phone is signed out");
    t.equal((await laptop.get("/internal/v1/me")).statusCode, 401, "the laptop, too");

    // The laptop never trusted itself, so it needs a code again.
    await laptop.auth("/sign-in/username", { username: "janne", password: NEW_PASSWORD });
    await laptop.auth("/two-factor/send-otp");
    const again = codeIn(await mail(new RegExp(`^\\d{6} `)));
    t.equal((await laptop.auth("/two-factor/verify-otp", { code: again })).statusCode, 200);

    // The audit log tells the whole story.
    const audit = await laptop.get("/internal/v1/audit-events");
    t.same(
      audit
        .json()
        .data.events.toReversed()
        .map(({ type, method }: { type: string; method: string | null }) =>
          method ? `${type} ${method}` : type,
        ),
      [
        "setup.completed",
        "email.verified",
        "sign_in password",
        "second_factor.enabled",
        "sign_in.new_device password_and_code",
        "link.requested magic_link",
        "sign_in magic_link",
        "password.reset_requested",
        "password.reset",
        "sign_in password_and_code",
      ],
    );

    // Every mail speaks the User's language and greets them by first name.
    for (const sent of stack.mail.sent) {
      t.match(sent.html, `lang="${language}"`, sent.subject);
      t.match(sent.text, language === "de" ? "Hallo Janne," : "Hello Janne,");
    }

    // The logs keep none of it.
    const logged = JSON.stringify(stack.lines);
    for (const secret of [PASSWORD, NEW_PASSWORD, EMAIL, code, again, tokenIn(link)]) {
      t.notMatch(logged, secret);
    }
  });
}
