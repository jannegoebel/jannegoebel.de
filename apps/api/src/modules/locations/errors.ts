import { defineErrors } from "../../errors/app-error.ts";

export const LocationError = defineErrors({
  /** Photon is down, slow or busy; name and coordinates can be entered by hand. */
  location_search_unavailable: 503,
});
