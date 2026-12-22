import { CircleAlert } from "lucide-react";
import { Alert, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";

/** A problem with the whole form, above its main action; nothing when there is none. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden />
      <AlertTitle>{message}</AlertTitle>
    </Alert>
  );
}
