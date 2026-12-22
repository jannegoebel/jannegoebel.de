import { createFileRoute, notFound } from "@tanstack/react-router";
import { TokenSheet } from "@/components/dev/token-sheet.tsx";
import { Page } from "@/components/page.tsx";

// Development only: the production build answers with the not-found page, and the bundler drops
// the sheet because the component is undefined there.
export const Route = createFileRoute("/_app/dev/tokens")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: import.meta.env.DEV ? TokensPage : undefined,
});

function TokensPage() {
  return (
    <Page title="Tokens" width="wide">
      <TokenSheet />
    </Page>
  );
}
