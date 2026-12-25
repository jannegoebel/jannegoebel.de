import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { configurePublicApi, dataOf, PublicApiError } from "../src/lib/api/public-api.ts";
import { getStatus } from "../src/lib/api/public/sdk.gen.ts";

/** A stand-in for the API; the generated client talks to it over real HTTP. */
async function serve(context: TestContext, listener: RequestListener): Promise<string> {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const answer =
  (status: number, body: unknown, type = "application/json"): RequestListener =>
  (_request, response) => {
    response.writeHead(status, { "content-type": type, "x-request-id": "request-1" });
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  };

const KEY = `jg_${"k".repeat(43)}`;

const status = () => dataOf(getStatus({ throwOnError: true }));

async function failure(): Promise<{ code: string; status?: number; requestId?: string }> {
  const error = await status().then(
    () => assert.fail("the call should fail"),
    (caught: unknown) => caught,
  );
  assert.ok(error instanceof PublicApiError);
  return { code: error.code, status: error.status, requestId: error.requestId };
}

test("calls the public scope and unwraps the envelope", async (context) => {
  let path: string | undefined;
  let key: string | string[] | undefined;
  const url = await serve(context, (request, response) => {
    path = request.url;
    key = request.headers["x-api-key"];
    answer(200, { ok: true, message: "ok", data: { version: "2.1.0" } })(request, response);
  });
  configurePublicApi(`${url}/`, KEY);
  assert.deepEqual(await status(), { version: "2.1.0" });
  assert.equal(path, "/public/v1/status");
  assert.equal(key, KEY, "with the website's key");
});

test("turns the error envelope into its code, status and request ID", async (context) => {
  const body = { ok: false, message: "bad_request", data: null };
  configurePublicApi(await serve(context, answer(400, body)), KEY);
  assert.deepEqual(await failure(), { code: "bad_request", status: 400, requestId: "request-1" });
});

test("recognises answers that are not the API's", async (context) => {
  configurePublicApi(await serve(context, answer(502, "<h1>Bad gateway</h1>", "text/html")), KEY);
  assert.equal((await failure()).code, "service_unavailable");
  configurePublicApi(await serve(context, answer(404, "null")), KEY);
  assert.equal((await failure()).code, "unknown");
});

test("reports an unreachable API as network_error", async () => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  configurePublicApi(`http://127.0.0.1:${port}`, KEY);
  assert.deepEqual(await failure(), {
    code: "network_error",
    status: undefined,
    requestId: undefined,
  });
});

test("gives up on an API that does not answer in time", async (context) => {
  configurePublicApi(await serve(context, () => {}), KEY, 50);
  assert.equal((await failure()).code, "network_error");
});
