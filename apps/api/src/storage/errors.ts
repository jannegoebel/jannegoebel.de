import { defineErrors } from "../errors/app-error.ts";

export const StorageError = defineErrors({ storage_unavailable: 503 });
