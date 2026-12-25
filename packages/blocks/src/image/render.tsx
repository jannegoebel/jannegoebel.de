import { IMAGE_SIZES, Image } from "../image.tsx";
import type { ResolvedImageBlock } from "./schema.ts";

/** Text stays in the column; wide and full break out of it, centered, minus the page padding. */
const WIDTH = {
  text: "w-full",
  wide: "w-[min(100vw-2rem,120ch)] self-center md:w-[min(100vw-4rem,120ch)]",
  full: "w-[calc(100vw-2rem)] self-center md:w-[calc(100vw-4rem)]",
} as const;

export function ImageView({ block, priority }: { block: ResolvedImageBlock; priority: boolean }) {
  return (
    <figure className={`m-0 flex flex-col gap-2 ${WIDTH[block.width]}`}>
      <Image
        image={block.image}
        alt={block.alt}
        sizes={IMAGE_SIZES[block.width]}
        priority={priority}
        className="block h-auto w-full"
      />
      {block.caption && (
        <figcaption className="text-xs text-muted-foreground normal-case">
          {block.caption}
        </figcaption>
      )}
    </figure>
  );
}
