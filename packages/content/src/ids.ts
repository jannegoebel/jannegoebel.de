import { z } from "zod";

/** An upload as content stores it: its id. The API resolves it to an `Image`. */
export const UploadIdSchema = z.string().regex(/^[0-9a-f]{24}$/);

/** Ids of things inside a document (properties, options, blocks), made by whoever adds them. */
export const LocalIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,32}$/);

/** A collection's key: lowercase, unchangeable, used in code and URLs of the API. */
export const CollectionKeySchema = z
  .string()
  .max(40)
  .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);

/** A calendar day without time: `2026-12-19`. */
export const DaySchema = z.iso.date();
