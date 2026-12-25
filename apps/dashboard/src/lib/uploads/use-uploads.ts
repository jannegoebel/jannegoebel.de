import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  getUploadOptions,
  getUploadQueryKey,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { GetUploadResponse, Image } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { checkImage, uploadImage } from "./upload-image.ts";

export type RunningUpload = {
  key: string;
  file: File;
  step: "uploading" | "processing";
  share: number;
};

type Callbacks = {
  /** The id, before the file is sent. */
  onCreated?: (id: string) => void;
  onReady?: (image: Image) => void;
  /** Refused, failed or cancelled; `message` is null when cancelled. */
  onEnd?: (message: string | null, id: string | null) => void;
};

/** The image of an upload id, as pages keep their images: asked once, then remembered. */
export function useUploadedImage(id: string | null) {
  return useQuery({
    ...getUploadOptions({ path: { id: id ?? "" } }),
    enabled: id !== null,
    staleTime: Number.POSITIVE_INFINITY,
    select: (result) => result.data.image,
  });
}

/** Remembers a new image, so whoever shows it by its id need not ask the API. */
export function useRememberImage() {
  const queryClient = useQueryClient();
  return (image: Image) =>
    queryClient.setQueryData<GetUploadResponse>(getUploadQueryKey({ path: { id: image.id } }), {
      ok: true,
      message: "",
      data: { id: image.id, purpose: "image", state: "ready", failure: null, image },
    });
}

/**
 * Several image uploads at once, e.g. into a gallery or a Markdown text, each with its progress.
 * Unmounting cancels those still running; the API deletes what was never completed.
 */
export function useUploads() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const remember = useRememberImage();
  const [running, setRunning] = useState<RunningUpload[]>([]);
  const controllers = useRef(new Map<string, AbortController>());
  const ends = useRef(new Map<string, () => void>());

  useEffect(() => {
    const all = controllers.current;
    const endAll = ends.current;
    return () => {
      for (const end of endAll.values()) end();
      for (const controller of all.values()) controller.abort();
    };
  }, []);

  const update = (key: string, change: Partial<RunningUpload>) =>
    setRunning((current) =>
      current.map((each) => (each.key === key ? { ...each, ...change } : each)),
    );

  /** Starts an upload; a refused file ends at once with its message. */
  function start(file: File, { onCreated, onReady, onEnd }: Callbacks = {}) {
    const refused = checkImage(file);
    if (refused) {
      onEnd?.(translateError(refused), null);
      return;
    }
    const key = crypto.randomUUID();
    const controller = new AbortController();
    let id: string | null = null;
    controllers.current.set(key, controller);
    // A cancel, also by unmounting, ends it as cancelled.
    ends.current.set(key, () => onEnd?.(null, id));
    setRunning((current) => [...current, { key, file, step: "uploading", share: 0 }]);
    const finish = () => {
      controllers.current.delete(key);
      ends.current.delete(key);
      setRunning((current) => current.filter((each) => each.key !== key));
    };
    void uploadImage(file, {
      signal: controller.signal,
      onCreated: (created) => {
        id = created;
        onCreated?.(created);
      },
      onProgress: (progress) =>
        update(
          key,
          progress.step === "uploading"
            ? { step: "uploading", share: progress.share }
            : { step: "processing" },
        ),
    })
      .then((upload) => {
        finish();
        if (upload.image) {
          remember(upload.image);
          onReady?.(upload.image);
        } else {
          onEnd?.(t(`imageField.failure.${upload.failure ?? "processing_failed"}`), id);
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        finish();
        onEnd?.(translateError(errorCode(error)), id);
      });
  }

  function cancel(key: string) {
    ends.current.get(key)?.();
    ends.current.delete(key);
    controllers.current.get(key)?.abort();
    controllers.current.delete(key);
    setRunning((current) => current.filter((each) => each.key !== key));
  }

  return { running, start, cancel };
}
