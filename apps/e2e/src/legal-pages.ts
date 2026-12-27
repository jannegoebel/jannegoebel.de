import { createHmac } from "node:crypto";
import { MongoClient } from "mongodb";
import { E2E_PURGE_SECRET, MONGO_URL, WEBSITE_URL } from "./environment.ts";

/**
 * Imprint and privacy policy as before their first version. Versions cannot be deleted through the
 * API, on purpose, so this goes to the database: the tests after it find the texts untouched. No
 * worker hears of it, so the website is told here; its footer links to the published texts.
 */
export async function resetLegalPages(): Promise<void> {
  const client = new MongoClient(MONGO_URL);
  try {
    const database = client.db("jannegoebel-e2e");
    await database.collection("legal-page-versions").deleteMany({});
    await database
      .collection("legal-pages")
      .updateMany({}, { $set: { draft: { de: "", en: "" }, revision: 0, updatedAt: new Date() } });
  } finally {
    await client.close();
  }
  const timestamp = String(Date.now());
  const response = await fetch(`${WEBSITE_URL}/purge`, {
    method: "POST",
    headers: {
      "x-purge-timestamp": timestamp,
      "x-purge-signature": createHmac("sha256", E2E_PURGE_SECRET).update(timestamp).digest("hex"),
    },
  });
  if (!response.ok) throw new Error(`website_purge_failed status=${response.status}`);
}
