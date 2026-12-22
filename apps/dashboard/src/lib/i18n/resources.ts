import type { CLIENT_ERROR_CODES } from "@/lib/api/api-error.ts";
import type { AuthErrorCode } from "@/lib/auth/auth-errors.ts";
import type { ApiErrorCode } from "@/lib/api/internal/error-codes.gen.ts";
import deCommon from "@/locales/de/common.json";
import deErrors from "@/locales/de/errors.json";
import enCommon from "@/locales/en/common.json";
import enErrors from "@/locales/en/errors.json";

/** German is written first; every English namespace must have exactly the same keys. */
type SameKeys<T> = { [K in keyof T]: T[K] extends string ? string : SameKeys<T[K]> };

export const resources = {
  de: { common: deCommon, errors: deErrors },
  en: {
    common: enCommon satisfies SameKeys<typeof deCommon>,
    errors: enErrors satisfies SameKeys<typeof deErrors>,
  },
} as const;

// The reverse check: no English key without a German one.
deCommon satisfies SameKeys<typeof enCommon>;
deErrors satisfies SameKeys<typeof enErrors>;

// Every code an ApiError can carry needs a text; the error names the codes without one.
type Untranslated = Exclude<
  ApiErrorCode | AuthErrorCode | (typeof CLIENT_ERROR_CODES)[number],
  keyof typeof deErrors
>;
true satisfies [Untranslated] extends [never]
  ? true
  : `missing in locales/*/errors.json: ${Untranslated}`;
