import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import {
  getUploadOptions,
  getUploadQueryKey,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { GetUploadResponse, Image } from "@/lib/api/internal/types.gen.ts";
import { ImageField } from "./image-field.tsx";

/**
 * An `ImageField` for a value stored as an upload id, as pages keep their images: the image is
 * looked up to show it, and a new one is remembered so it need not be.
 */
export function UploadImageField({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  value: string | null;
  onChange: (uploadId: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const upload = useQuery({
    ...getUploadOptions({ path: { id: value ?? "" } }),
    enabled: value !== null,
    staleTime: Number.POSITIVE_INFINITY,
    select: (result) => result.data.image,
  });

  if (value !== null && upload.isPending) return <Skeleton className="h-24 w-full" />;
  return (
    <ImageField
      label={label}
      description={description}
      // An upload that is gone shows as empty; saving names it.
      value={value === null ? null : (upload.data ?? null)}
      onChange={(image: Image | null) => {
        if (image) {
          queryClient.setQueryData<GetUploadResponse>(
            getUploadQueryKey({ path: { id: image.id } }),
            {
              ok: true,
              message: "",
              data: { id: image.id, purpose: "image", state: "ready", failure: null, image },
            },
          );
        }
        onChange(image?.id ?? null);
      }}
    />
  );
}
