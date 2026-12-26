import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { selectData } from "@/lib/api/client.ts";
import { listProfileImagesOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { ProfileImage } from "@/lib/api/internal/types.gen.ts";

const randomOf = (images: ProfileImage[]) => images[Math.floor(Math.random() * images.length)]!.id;

/**
 * The image at the top of the sidebar: one of the profile images, chosen anew each time the
 * dashboard loads, not while it is used. Without any it is the logo.
 */
export function SidebarImage() {
  const images = useQuery({ ...listProfileImagesOptions(), select: selectData });
  const [chosen, setChosen] = useState<string | null>(null);
  const shown = images.data?.find(({ id }) => id === chosen);
  // Also when the chosen one was deleted.
  if (!shown && images.data?.length) setChosen(randomOf(images.data));

  // Nothing for a moment, rather than the logo and then a photo.
  if (images.isPending) return <span className="size-10" />;
  if (!shown) return <img src="/avatar-mark-mono.png" alt="" className="size-10" />;
  return (
    <img
      src={shown.image.variants[0]?.url ?? shown.image.url}
      alt=""
      // The sidebar is hidden below md; so is the image, and it need not load.
      loading="lazy"
      data-slot="sidebar-photo"
      className="size-10 rounded-full object-cover"
      style={{ backgroundColor: shown.image.color ?? undefined }}
    />
  );
}
