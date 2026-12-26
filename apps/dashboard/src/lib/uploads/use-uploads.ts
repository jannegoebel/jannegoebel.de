import { queryOptions, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { StartUpload } from "@/components/markdown-editor/markdown-editor.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { listUploads } from "@/lib/api/internal/sdk.gen.ts";
import type { Image } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { batched } from "./batched.ts";
import { checkImage, uploadImage, type UploadProgress } from "./upload-image.ts";

export type RunningUpload = {
  key: string;
  file: File;
  step: "uploading" | "processing";
  share: number;
};

/** The API answers for this many uploads at once. */
const LIST_LIMIT = 200;

const loadUpload = batched(async (ids) => {
  const { data } = await listUploads({ query: { ids: ids.join(",") }, throwOnError: true });
  return data.data;
}, LIST_LIMIT);

/** An upload's image, or `null` when it is gone or not ready: asked once, then remembered. */
const imageOptions = (id: string) =>
  queryOptions({
    queryKey: ["uploaded-image", id],
    queryFn: async () => (await loadUpload(id))?.image ?? null,
    staleTime: Number.POSITIVE_INFINITY,
  });

/** The image of an upload id, as pages keep their images. */
export function useUploadedImage(id: string | null) {
  return useQuery({ ...imageOptions(id ?? ""), enabled: id !== null });
}

/** The images of many upload ids, by id. `loading` until the first answer, or that there is none. */
export function useUploadedImages(ids: string[]) {
  return useQueries({
    queries: ids.map(imageOptions),
    combine: (results) => ({
      images: Object.fromEntries(
        results.flatMap(({ data }) => (data ? [[data.id, data] as const] : [])),
      ),
      loading: results.some(
        ({ isPending, fetchStatus, failureCount }) =>
          isPending && fetchStatus === "fetching" && failureCount === 0,
      ),
    }),
  });
}

/** Remembers a new image, so whoever shows it by its id need not ask the API. */
export function useRememberImage() {
  const queryClient = useQueryClient();
  return (image: Image) => queryClient.setQueryData(imageOptions(image.id).queryKey, image);
}

/** Uploads one image and tells how it ended: the image, or why there is none; `null` if aborted. */
function useImageUpload() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const remember = useRememberImage();
  return async (
    file: File,
    options: { signal: AbortSignal; onProgress: (progress: UploadProgress) => void },
  ): Promise<{ image: Image } | { message: string } | null> => {
    const refused = checkImage(file);
    if (refused) return { message: translateError(refused) };
    try {
      const { image, failure } = await uploadImage(file, options);
      if (options.signal.aborted) return null;
      if (!image) return { message: t(`imageField.failure.${failure ?? "processing_failed"}`) };
      remember(image);
      return { image };
    } catch (error) {
      return options.signal.aborted ? null : { message: translateError(errorCode(error)) };
    }
  };
}

/** Image uploads for the Markdown editor, which shows and cancels them itself. */
export function useStartUpload(): StartUpload {
  const upload = useImageUpload();
  return (file, { signal, onProgress, onReady, onFailed }) => {
    void upload(file, { signal, onProgress }).then((result) => {
      if (!result) return;
      if ("image" in result) onReady(result.image.id);
      else onFailed(result.message);
    });
  };
}

/**
 * Several image uploads at once into a gallery, each with its progress. Unmounting cancels those
 * still running; the API deletes what was never completed.
 */
export function useUploads() {
  const upload = useImageUpload();
  const [running, setRunning] = useState<RunningUpload[]>([]);
  const controllers = useRef(new Map<string, AbortController>());

  useEffect(() => {
    const all = controllers.current;
    return () => {
      for (const controller of all.values()) controller.abort();
    };
  }, []);

  function start(
    file: File,
    { onReady, onFailed }: { onReady: (image: Image) => void; onFailed: (message: string) => void },
  ) {
    const key = crypto.randomUUID();
    const controller = new AbortController();
    controllers.current.set(key, controller);
    setRunning((current) => [...current, { key, file, step: "uploading", share: 0 }]);
    void upload(file, {
      signal: controller.signal,
      onProgress: (progress) =>
        setRunning((current) =>
          current.map((each) => (each.key === key ? { ...each, ...progress } : each)),
        ),
    }).then((result) => {
      if (!result) return;
      controllers.current.delete(key);
      setRunning((current) => current.filter((each) => each.key !== key));
      if ("image" in result) onReady(result.image);
      else onFailed(result.message);
    });
  }

  return { running, start };
}
