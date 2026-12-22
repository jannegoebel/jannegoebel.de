import { createHash } from "node:crypto";
import type { Db } from "mongodb";

/** How long a device is remembered: as long as its cookie lives. */
export const DEVICE_SECONDS = 365 * 24 * 60 * 60;

type DeviceDocument = { _id: string; userId: string; firstSeenAt: Date; lastSeenAt: Date };

/**
 * The browsers the User has signed in from, by the random ID in their device cookie. Only its
 * hash is stored; IP and browser name change too often to tell devices apart.
 */
export function createDeviceRegistry(database: Db) {
  const devices = database.collection<DeviceDocument>("devices");

  return {
    prepare: async () => {
      // Forgotten a while after the cookie would have run out.
      await devices.createIndexes([{ key: { lastSeenAt: 1 }, expireAfterSeconds: DEVICE_SECONDS }]);
    },

    /**
     * Notes a sign-in from a device. `first` for the User's very first device, which follows the
     * setup and is no news; `new` for every later unknown one.
     */
    remember: async (userId: string, deviceId: string): Promise<"first" | "known" | "new"> => {
      const _id = createHash("sha256").update(deviceId).digest("hex");
      const now = new Date();
      const known = await devices.findOneAndUpdate({ _id, userId }, { $set: { lastSeenAt: now } });
      if (known) return "known";
      const first = (await devices.countDocuments({ userId }, { limit: 1 })) === 0;
      await devices.updateOne(
        { _id },
        { $set: { userId, lastSeenAt: now }, $setOnInsert: { firstSeenAt: now } },
        { upsert: true },
      );
      return first ? "first" : "new";
    },
  };
}

export type DeviceRegistry = ReturnType<typeof createDeviceRegistry>;

/** The device cookie's `Set-Cookie` value. The ID is URL-safe, so it needs no encoding. */
export function deviceCookie(name: string, deviceId: string, secure: boolean) {
  const attributes = [`Max-Age=${DEVICE_SECONDS}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  return [`${name}=${deviceId}`, ...attributes, ...(secure ? ["Secure"] : [])].join("; ");
}
