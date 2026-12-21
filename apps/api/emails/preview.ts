// `pnpm --filter api email:preview`: every mail in both languages and themes, on one page.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { LANGUAGES } from "../src/i18n/languages.ts";
import { LOGO_CID } from "../src/mail/layout.tsx";
import { renderMail } from "../src/mail/render.tsx";
import { LOGO_PATH } from "../src/mail/worker.ts";
import { sampleMails } from "./samples.ts";

const PORT = 4114;
const mails = LANGUAGES.flatMap((language) => sampleMails(language));

async function index(): Promise<string> {
  const rows = await Promise.all(
    mails.map(async (mail, id) => {
      const { subject, text } = await renderMail(mail);
      // A frame's own color-scheme decides which theme its content gets.
      const frame = (scheme: string) =>
        `<iframe src="/${id}" title="${scheme}" style="color-scheme:${scheme}"></iframe>`;
      return `<section><h2>${mail.language} · ${mail.template} · ${subject}</h2><div>${frame("light")}${frame("dark")}<pre>${text}</pre></div></section>`;
    }),
  );
  return `<!doctype html><meta charset="utf-8"><title>Mails</title><style>
body { margin: 24px; font: 14px/1.5 system-ui; background: #ddd }
h2 { font-size: 14px }
div { display: flex; flex-wrap: wrap; gap: 16px; align-items: start }
iframe { width: 402px; height: 560px; border: 0 }
pre { width: 402px; margin: 0; padding: 16px; box-sizing: border-box; background: #fff; white-space: pre-wrap; overflow-wrap: anywhere }
</style>${rows.join("")}`;
}

createServer(async (request, response) => {
  if (request.url === "/logo.png") {
    return response.setHeader("content-type", "image/png").end(await readFile(LOGO_PATH));
  }
  const mail = mails[Number(request.url?.slice(1) || Number.NaN)];
  const html = mail
    ? (await renderMail(mail)).html.replace(`cid:${LOGO_CID}`, "/logo.png")
    : await index();
  response.setHeader("content-type", "text/html; charset=utf-8").end(html);
}).listen(PORT, "127.0.0.1", () => console.log(`Mails: http://127.0.0.1:${PORT}`));
