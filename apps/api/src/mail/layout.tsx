import type { CSSProperties, ReactNode } from "react";
import type { Language } from "../i18n/languages.ts";
import { MAIL_COPY } from "./messages.ts";

/*
 * The mail design from the dashboard's design system (MailLink, MailCode). Mail clients know
 * neither CSS variables nor oklch, so these are the hex values of the dashboard's tokens. Light is
 * inline; clients that honour prefers-color-scheme (Apple Mail, iOS) get dark from the style block.
 */
const LIGHT = {
  page: "#ffffff",
  text: "#0a0a0a",
  muted: "#6f6f6f",
  line: "#e5e5e5",
  box: "#f5f5f5",
  button: "#ca3500",
  onButton: "#fff7ed",
  link: "#ca3500",
};

// `!important` beats the inline values.
const DARK_CSS = `
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .m-page { background-color: #0a0a0a !important; }
  .m-text { color: #fafafa !important; }
  .m-muted { color: #a1a1a1 !important; }
  .m-box { background-color: #171717 !important; color: #fafafa !important; }
  .m-button { background-color: #9f2d00 !important; }
  .m-link { color: #ff6900 !important; }
  .m-line { border-color: #2e2e2e !important; }
}`;

const FONT = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

/** The logo's content ID: it is attached to every mail, so nothing is loaded from the web. */
export const LOGO_CID = "logo";

const small: CSSProperties = { fontSize: 12, lineHeight: "18px", color: LIGHT.muted };

export function Paragraph({ children }: { children: ReactNode }) {
  return (
    <p
      className="m-text"
      style={{ margin: "0 0 24px", fontSize: 14, lineHeight: "22px", color: LIGHT.text }}
    >
      {children}
    </p>
  );
}

export function SmallPrint({ children }: { children: ReactNode }) {
  return (
    <p className="m-muted" style={{ ...small, margin: "0 0 24px" }}>
      {children}
    </p>
  );
}

/** The one main action. The colour sits on a table cell, because Outlook ignores it on links. */
export function ActionButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <table role="presentation" cellPadding={0} cellSpacing={0} style={{ margin: "0 0 24px" }}>
      <tbody>
        <tr>
          <td className="m-button" style={{ backgroundColor: LIGHT.button }}>
            <a
              href={href}
              style={{
                display: "inline-block",
                padding: "12px 20px",
                fontSize: 14,
                lineHeight: "22px",
                fontWeight: 500,
                color: LIGHT.onButton,
                textDecoration: "none",
              }}
            >
              {children}
            </a>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** The address behind the button, for clients that do not show it. */
export function PlainLink({ href }: { href: string }) {
  return (
    <a href={href} className="m-link" style={{ color: LIGHT.link, wordBreak: "break-all" }}>
      {href}
    </a>
  );
}

/** Label and value per row, as in the design's alert (`m-facts`). */
export function Facts({ rows }: { rows: [label: string, value: string][] }) {
  const cell: CSSProperties = {
    padding: "8px 0",
    borderTop: `1px solid ${LIGHT.line}`,
    verticalAlign: "top",
    fontSize: 14,
    lineHeight: "22px",
  };
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      style={{ borderCollapse: "collapse", margin: "0 0 24px" }}
    >
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label}>
            <td
              className="m-muted m-line"
              style={{ ...cell, width: 96, paddingRight: 12, color: LIGHT.muted }}
            >
              {label}
            </td>
            <td className="m-text m-line" style={{ ...cell, color: LIGHT.text }}>
              {value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Digits only, without spaces, so the code can be copied. */
export function CodeBox({ code }: { code: string }) {
  return (
    <p
      className="m-box"
      style={{
        margin: "0 0 24px",
        padding: 16,
        backgroundColor: LIGHT.box,
        color: LIGHT.text,
        fontSize: 32,
        lineHeight: "40px",
        fontWeight: 500,
        letterSpacing: 8,
        textAlign: "center",
      }}
    >
      {code}
    </p>
  );
}

/** The frame of every mail: logo and domain, heading, content, footer. */
export function MailLayout({
  language,
  preview,
  heading,
  children,
}: {
  language: Language;
  preview: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <html lang={language}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <title>{heading}</title>
        <style>{DARK_CSS}</style>
      </head>
      <body className="m-page" style={{ margin: 0, padding: 0, backgroundColor: LIGHT.page }}>
        <div style={{ display: "none", maxHeight: 0, overflow: "hidden" }}>{preview}</div>
        <table
          role="presentation"
          className="m-page"
          width="100%"
          cellPadding={0}
          cellSpacing={0}
          style={{ backgroundColor: LIGHT.page, fontFamily: FONT }}
        >
          <tbody>
            <tr>
              <td align="center" style={{ padding: "32px 24px" }}>
                <table
                  role="presentation"
                  width="100%"
                  cellPadding={0}
                  cellSpacing={0}
                  style={{ maxWidth: 512, textAlign: "left" }}
                >
                  <tbody>
                    <tr>
                      <td style={{ paddingBottom: 32 }}>
                        <table role="presentation" cellPadding={0} cellSpacing={0}>
                          <tbody>
                            <tr>
                              <td>
                                <img
                                  src={`cid:${LOGO_CID}`}
                                  alt=""
                                  width={40}
                                  height={40}
                                  style={{ display: "block" }}
                                />
                              </td>
                              <td
                                className="m-muted"
                                style={{ paddingLeft: 12, fontSize: 14, color: LIGHT.muted }}
                              >
                                jannegoebel.de
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <h1
                          className="m-text"
                          style={{
                            margin: "0 0 12px",
                            fontSize: 20,
                            lineHeight: "28px",
                            fontWeight: 500,
                            color: LIGHT.text,
                          }}
                        >
                          {heading}
                        </h1>
                        {children}
                      </td>
                    </tr>
                    <tr>
                      <td
                        className="m-muted m-line"
                        style={{
                          ...small,
                          paddingTop: 16,
                          borderTop: `1px solid ${LIGHT.line}`,
                        }}
                      >
                        {MAIL_COPY[language].footer}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}
