import { defineErrors } from "../../errors/app-error.ts";

export const ProfileImageError = defineErrors({
  profile_image_not_found: 404,
});
