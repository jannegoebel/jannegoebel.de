import { ApiError } from "./api-error.ts";
import { client } from "./internal/client.gen.ts";

/** Points the generated client at the API, sends the session cookie and types every error. */
export function configureApiClient(apiUrl: string): void {
  client.setConfig({ baseUrl: apiUrl, credentials: "include" });
  client.interceptors.error.use((error, response) => ApiError.from(error, response));
}

/**
 * Unwraps the response envelope `{ ok, message, data }` for TanStack Query:
 * `useQuery({ ...getStatusOptions(), select: selectData })`.
 */
export function selectData<Result extends { data: unknown }>(result: Result): Result["data"] {
  return result.data;
}
