import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { type LinkKind, takeTokenFromAddress } from "./links.ts";

/**
 * The token of the link the page was opened with, taken from the address bar. Without one, the
 * link was incomplete, and the page leads on to "link expired".
 */
export function useLinkToken(kind: LinkKind): string | null {
  const navigate = useNavigate();
  const [token] = useState(takeTokenFromAddress);
  useEffect(() => {
    if (!token) void navigate({ to: "/link-expired", search: { for: kind }, replace: true });
  }, [token, kind, navigate]);
  return token;
}
