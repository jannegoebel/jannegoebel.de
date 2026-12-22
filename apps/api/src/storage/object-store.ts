export type ObjectInfo = { contentType: string | undefined; size: number };

export type UploadUrl = {
  url: string;
  /** The browser must send exactly these; they are part of the signature. */
  headers: { "content-type": string };
};

/** What the storage plugin needs from S3, by full key; tests pass an in-memory fake. */
export type ObjectStore = {
  /** A URL for one `PUT` of exactly this type and size. */
  presignPut: (
    key: string,
    upload: { contentType: string; size: number; expiresIn: number },
  ) => Promise<UploadUrl>;
  /** The object's type and size, or null when it does not exist. */
  head: (key: string) => Promise<ObjectInfo | null>;
  /** The object's content, or null when it does not exist. */
  get: (key: string) => Promise<Uint8Array | null>;
  /**
   * Writes an object that may be cached forever. Whether anyone can read it is the bucket's
   * policy: keys ending in `.webp` are public, all others private.
   */
  put: (key: string, object: { body: Uint8Array; contentType: string }) => Promise<void>;
  /** Deletes the object; one that does not exist counts as deleted. */
  delete: (key: string) => Promise<void>;
  close?: () => void;
};
