export type DeliveryFailure = {
  /** What went wrong, e.g. `ECONNREFUSED`, `EENVELOPE` or `ErrorAccessDenied`. */
  code?: string;
  /** The SMTP or HTTP status. */
  status?: number;
  /** Whether another attempt can succeed. */
  temporary: boolean;
  /** How long the server asks to wait. */
  retryAfterMs?: number;
};

/**
 * A mail that did not go out. It carries codes only: server messages often repeat the recipient's
 * address, and this error is logged and kept in Redis until the next attempt.
 */
export class MailDeliveryError extends Error {
  override readonly name = "MailDeliveryError";
  readonly code?: string;
  readonly status?: number;
  readonly temporary: boolean;
  readonly retryAfterMs?: number;

  constructor({ code, status, temporary, retryAfterMs }: DeliveryFailure) {
    super("mail_delivery_failed");
    this.code = code;
    this.status = status;
    this.temporary = temporary;
    this.retryAfterMs = retryAfterMs;
  }

  /** Any other transport's error; nodemailer's have a code and the server's status. */
  static from(error: unknown): MailDeliveryError {
    if (error instanceof MailDeliveryError) return error;
    const { code, responseCode } = Object(error) as { code?: string; responseCode?: number };
    // SMTP answers 5xx when it will never take the mail, 4xx when it may later.
    const refused = responseCode !== undefined && responseCode >= 500;
    return new MailDeliveryError({ code, status: responseCode, temporary: !refused });
  }
}
