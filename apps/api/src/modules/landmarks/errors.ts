import { defineErrors } from "../../errors/app-error.ts";

export const LandmarkError = defineErrors({
  landmark_not_found: 404,
});
