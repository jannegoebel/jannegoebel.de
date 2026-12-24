import { ApiError } from "@/lib/api/api-error.ts";
import { completeUpload, createUpload, getUpload } from "@/lib/api/internal/sdk.gen.ts";
import type { Upload } from "@/lib/api/internal/types.gen.ts";

/** What the API accepts for content images (purpose `image`); checked here to save the upload. */
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export const MAX_IMAGE_BYTES = 30 * 1024 * 1024;

/** Why a file is refused before anything is sent, with the API's code for the same. */
export function checkImage(file: File): "upload_type_not_allowed" | "upload_too_large" | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return "upload_type_not_allowed";
  if (file.size > MAX_IMAGE_BYTES) return "upload_too_large";
  return null;
}

/** Sends the file to the presigned URL, reporting progress from 0 to 1. */
function put(
  url: string,
  file: File,
  contentType: string,
  onProgress: (share: number) => void,
  signal: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    // fetch reports no upload progress; XMLHttpRequest does.
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", contentType);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new ApiError("upload_rejected", { status: request.status }));
    request.onerror = () => reject(new ApiError("network_error"));
    request.onabort = () => reject(signal.reason);
    signal.addEventListener("abort", () => request.abort(), { once: true });
    request.send(file);
  });
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

export type UploadProgress = { step: "uploading"; share: number } | { step: "processing" };

/**
 * Uploads an image the way the API wants it: announce, `PUT` to the bucket, complete, then ask
 * until it is `ready` or `failed`, first after 250 ms, then less and less often. Aborting stops
 * at any step; an unfinished upload is deleted by the API after a day.
 */
export async function uploadImage(
  file: File,
  {
    onProgress,
    onCreated,
    signal,
  }: {
    onProgress: (progress: UploadProgress) => void;
    /** The id as soon as the API knows it, e.g. to put it into a text before the file is sent. */
    onCreated?: (id: string) => void;
    signal: AbortSignal;
  },
): Promise<Upload> {
  const { data: announced } = await createUpload({
    body: { purpose: "image", contentType: file.type, size: file.size },
    signal,
    throwOnError: true,
  });
  const { upload, url, contentType } = announced.data;
  onCreated?.(upload.id);

  onProgress({ step: "uploading", share: 0 });
  await put(url, file, contentType, (share) => onProgress({ step: "uploading", share }), signal);

  onProgress({ step: "processing" });
  let current = (await completeUpload({ path: { id: upload.id }, signal, throwOnError: true })).data
    .data;
  let delay = 250;
  while (current.state !== "ready" && current.state !== "failed") {
    await wait(delay, signal);
    delay = Math.min(delay * 1.5, 2_000);
    current = (await getUpload({ path: { id: upload.id }, signal, throwOnError: true })).data.data;
  }
  return current;
}
