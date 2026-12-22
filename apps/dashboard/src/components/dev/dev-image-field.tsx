import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { ImageField } from "@/components/form/image-field.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { selectData } from "@/lib/api/client.ts";
import {
  getDevImageOptions,
  getDevImageQueryKey,
  setDevImageMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Image } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

// A developer's page: plain English, no translations.

/** The field, saved like a form would, and what the API made of the saved image. */
export function DevImageField() {
  const saved = useQuery({ ...getDevImageOptions(), select: selectData });
  if (!saved.data) return <Skeleton className="h-40 w-full" />;
  return <Editor saved={saved.data.image} />;
}

function Editor({ saved }: { saved: Image | null }) {
  const queryClient = useQueryClient();
  const translateError = useTranslateError();
  const [image, setImage] = useState(saved);
  const save = useMutation(setDevImageMutation());
  const changed = (image?.id ?? null) !== (saved?.id ?? null);

  async function submit() {
    try {
      const result = await save.mutateAsync({ body: { uploadId: image?.id ?? null } });
      queryClient.setQueryData(getDevImageQueryKey(), result);
      toast.success("Saved");
    } catch (error) {
      toast.error(translateError(errorCode(error)));
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Image</CardTitle>
          <CardDescription>
            Saved as the dev image, which the website shows on /dev/image. Unsaved uploads are
            deleted after a day.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ImageField label="Cover image" value={image} onChange={setImage} />
        </CardContent>
        <CardFooter>
          <Button onClick={() => void submit()} disabled={!changed || save.isPending}>
            Save
          </Button>
        </CardFooter>
      </Card>
      {saved && <Variants image={saved} />}
    </>
  );
}

function Variants({ image }: { image: Image }) {
  return (
    <Card data-testid="dev-image-variants">
      <CardHeader>
        <CardTitle>Saved</CardTitle>
        <CardDescription>
          {image.width} × {image.height}, color {image.color ?? "none (transparent)"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2">
          {image.variants.map((variant) => (
            <li
              key={variant.width}
              className="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-3"
            >
              <img
                src={variant.url}
                alt=""
                className="size-12 object-cover ring-1 ring-card-ring"
                style={{ backgroundColor: image.color ?? undefined }}
              />
              <a
                href={variant.url}
                className="break-all text-primary-ink underline underline-offset-4"
              >
                {variant.width} × {variant.height}
              </a>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
