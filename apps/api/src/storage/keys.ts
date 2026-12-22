const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * The only way to a full object key: `<prefix>/<segments…>`. Development, e2e, `next.` and
 * production may share a bucket, so a key must never leave its prefix; segments that could are
 * rejected.
 */
export function createKeyBuilder(prefix: string): (key: string) => string {
  return (key) => {
    if (!key.split("/").every((segment) => SEGMENT.test(segment))) {
      throw new Error(`Invalid storage key: ${JSON.stringify(key)}`);
    }
    return `${prefix}/${key}`;
  };
}
