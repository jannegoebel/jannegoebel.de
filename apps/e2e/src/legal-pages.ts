import { MongoClient } from "mongodb";
import { MONGO_URL } from "./environment.ts";

/**
 * Imprint and privacy policy as before their first version. Versions cannot be deleted through the
 * API, on purpose, so this goes to the database: the tests after it find the texts untouched.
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
}
