import { authClient } from "./auth-client.ts";
import { authRequest } from "./auth-errors.ts";
import type { LinkKind } from "./links.ts";

/** Asks for the mail of one kind; the API answers the same whether the address has an account. */
export async function sendLink(kind: LinkKind, email: string): Promise<void> {
  await authRequest((fetchOptions) => {
    switch (kind) {
      case "magic":
        return authClient.signIn.magicLink({ email, fetchOptions });
      case "reset":
        return authClient.requestPasswordReset({ email, fetchOptions });
      case "verify":
        return authClient.sendVerificationEmail({ email, fetchOptions });
    }
  });
}
