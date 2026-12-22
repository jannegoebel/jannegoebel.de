import t from "tap";
import { createMailTransport } from "../../src/mail/transport.ts";
import { testEnvironment } from "../helpers/environment.ts";

const optionsOf = (transport: unknown) =>
  (transport as { options: Record<string, unknown> }).options;

t.test("connects without credentials, as Mailpit needs", async (t) => {
  const transport = createMailTransport(testEnvironment({ MAIL_PORT: 1126 }));
  t.teardown(() => transport.close?.());

  t.match(optionsOf(transport), { host: "127.0.0.1", port: 1126, secure: false });
  t.notOk("auth" in optionsOf(transport));
  t.notOk("requireTLS" in optionsOf(transport));
});

t.test("sends credentials only over TLS", async (t) => {
  for (const secure of [false, true]) {
    const transport = createMailTransport(
      testEnvironment({
        MAIL_HOST: "smtp.example.test",
        MAIL_PORT: secure ? 465 : 587,
        MAIL_SECURE: secure,
        MAIL_USER: "smtp-user",
        MAIL_PASS: "smtp-pass",
      }),
    );
    t.teardown(() => transport.close?.());

    t.match(optionsOf(transport), {
      secure,
      requireTLS: !secure,
      auth: { user: "smtp-user", pass: "smtp-pass" },
    });
  }
});
