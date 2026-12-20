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
