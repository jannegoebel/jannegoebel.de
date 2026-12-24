import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import type { Image } from "@/lib/api/internal/types.gen.ts";
import { useRememberImage, useUploadedImage } from "@/lib/uploads/use-uploads.ts";
import { ImageField } from "./image-field.tsx";

/**
 * An `ImageField` for a value stored as an upload id, as pages keep their images: the image is
 * looked up to show it, and a new one is remembered so it need not be.
 */
export function UploadImageField({
  id,
  label,
  description,
  error,
  value,
  onChange,
}: {
  id?: string;
  label: string;
  description?: string;
  error?: string;
  value: string | null;
  onChange: (uploadId: string | null) => void;
}) {
  const remember = useRememberImage();
  const upload = useUploadedImage(value);

  if (value !== null && upload.isPending) return <Skeleton className="h-24 w-full" />;
  return (
    <ImageField
      id={id}
      label={label}
      description={description}
      error={error}
      // An upload that is gone shows as empty; saving names it.
      value={value === null ? null : (upload.data ?? null)}
      onChange={(image: Image | null) => {
        if (image) remember(image);
        onChange(image?.id ?? null);
      }}
    />
  );
}
