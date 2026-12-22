import { useTranslation } from "react-i18next";
import type { Device } from "@/lib/api/internal/types.gen.ts";

/** "Firefox auf macOS"; what the API could not name is "Unbekannt". */
export function useDeviceName(): (device: Device) => string {
  const { t } = useTranslation();
  return ({ browser, system }) =>
    t("account.device.named", {
      browser: browser ?? t("account.device.unknown"),
      system: system ?? t("account.device.unknown"),
    });
}

/** Phones and tablets get the phone icon, everything else the screen. */
export function isMobile(device: Device): boolean {
  return device.system === "iOS" || device.system === "Android";
}
