import type { UploadPurpose } from "../../src/modules/uploads/purposes.ts";
import { consumerHeaders } from "./api-key.ts";
import { buildTestApp } from "./app.ts";
import { auditTrail, DASHBOARD_ORIGIN, signedIn } from "./auth.ts";
import { fakeObjectStore } from "./storage.ts";
import { insertReady, STORAGE_ENVIRONMENT, storedUpload } from "./uploads.ts";

type Method = "GET" | "POST" | "PUT" | "DELETE";

/** An app with the User signed in, and what the tests of the modules ask of it. */
export async function moduleApp(test: Parameters<typeof buildTestApp>[0]) {
  const storage = fakeObjectStore();
  const app = await buildTestApp(test, {
    environment: STORAGE_ENVIRONMENT,
    objectStore: storage.store,
  });
  await app.ready();
  const { cookie } = await signedIn(app);
  const consumer = await consumerHeaders(app);

  let purges = 0;
  app.purgeWebsite = async () => {
    purges += 1;
  };

  const call = (method: Method, url: string, payload?: object) =>
    app.inject({
      method,
      url: `/internal/v1${url}`,
      headers: { cookie, origin: DASHBOARD_ORIGIN },
      ...(payload && { payload }),
    });
  return {
    app,
    storage,
    /** Status, code and issues of an answer, to compare in one go. */
    answer: async (method: Method, url: string, payload?: object) => {
      const response = await call(method, url, payload);
      const { message, issues } = response.json();
      return { status: response.statusCode, message, ...(issues && { issues }) };
    },
    /** The data of an answer that has to succeed. */
    data: async (method: Method, url: string, payload?: object) => {
      const response = await call(method, url, payload);
      if (response.statusCode !== 200) throw new Error(`${method} ${url}: ${response.body}`);
      return response.json().data;
    },
    /** What the website reads. */
    published: async (url: string) =>
      (await app.inject({ url: `/public/v1${url}`, headers: consumer })).json().data,
    upload: async (purpose: UploadPurpose) => (await insertReady(app, storage, { purpose })).id,
    usageOf: async (id: string) => (await storedUpload(app, id))?.usage,
    purges: () => purges,
    /** The types of the audit log, oldest first, without those of signing in. */
    audited: async () =>
      (await auditTrail(app)).map(({ type }) => type).filter((type) => type.endsWith(".deleted")),
  };
}
