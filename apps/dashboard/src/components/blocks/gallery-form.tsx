import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { GalleryBlock } from "@jg/blocks/schema";
import { ArrowLeft, ArrowRight, ImageIcon, LoaderCircle, Trash2 } from "lucide-react";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { LocalPreview } from "@/components/form/image-field.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { SegmentedControl } from "@/components/form/segmented-control.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { IMAGE_TYPES } from "@/lib/uploads/upload-image.ts";
import { useUploadedImage, useUploads } from "@/lib/uploads/use-uploads.ts";
import { useBlockContext, useFieldProblems } from "./block-context.ts";
import type { FormProps } from "./form-props.ts";

const ACTION = "h-control-touch md:h-control-sm";
const EMPTY = { de: "", en: "" };

/**
 * Images as a grid or a carousel (design system: BlockForms, Galerie): a dropzone for several
 * files, the thumbnails in order, and below the chosen one its alt text and caption. Dragging a
 * thumbnail moves it; the buttons below do the same by keyboard.
 */
export function GalleryForm({ block, path, onChange }: FormProps<GalleryBlock>) {
  const { t } = useTranslation();
  const { checked, reveal } = useBlockContext();
  const problems = useFieldProblems();
  const uploads = useUploads();
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const layoutId = fieldId(`${path}.layout`);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  // "Go to field" for an image's alt text chooses that image first.
  useEffect(() => {
    const match = reveal?.path.match(
      new RegExp(String.raw`^${path.replaceAll(".", "\\.")}\.items\.(\d+)`),
    );
    if (match) setSelected(Number(match[1]));
  }, [reveal, path]);

  const current = selected !== null && selected < block.items.length ? selected : null;
  const item = current === null ? null : block.items[current]!;
  const itemPath = `${path}.items.${current}`;

  function add(files: FileList | null) {
    setFailure(null);
    for (const file of Array.from(files ?? [])) {
      uploads.start(file, {
        onReady: (image) =>
          onChange((gallery) =>
            gallery.items.some((each) => each.image === image.id)
              ? gallery
              : {
                  ...gallery,
                  items: [...gallery.items, { image: image.id, alt: EMPTY, caption: EMPTY }],
                },
          ),
        onFailed: (message) => setFailure(`${file.name}: ${message}`),
      });
    }
  }

  const move = (from: number, to: number) => {
    onChange((gallery) => ({ ...gallery, items: arrayMove(gallery.items, from, to) }));
    if (current === from) setSelected(to);
  };

  function remove(index: number) {
    const removed = block.items[index]!;
    onChange((gallery) => ({
      ...gallery,
      items: gallery.items.filter((_, each) => each !== index),
    }));
    setSelected(null);
    toast(t("blocks.gallery.removed"), {
      action: {
        label: t("imageField.undo"),
        onClick: () =>
          onChange((gallery) => {
            // Back already, e.g. because the draft was replaced.
            if (gallery.items.some(({ image }) => image === removed.image)) return gallery;
            const items = [...gallery.items];
            items.splice(Math.min(index, items.length), 0, removed);
            return { ...gallery, items };
          }),
      },
    });
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = block.items.map((each) => each.image);
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  return (
    <div className="flex flex-col gap-4">
      <PlainField id={layoutId} label={t("blocks.fields.layout")}>
        <SegmentedControl
          id={layoutId}
          labelledBy={`${layoutId}-label`}
          fill={false}
          value={block.layout}
          options={(["grid", "carousel"] as const).map((layout) => ({
            value: layout,
            label: t(`blocks.layouts.${layout}`),
          }))}
          onChange={(layout) => onChange((gallery) => ({ ...gallery, layout }))}
        />
      </PlainField>

      <button
        type="button"
        id={fieldId(`${path}.items`)}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event: DragEvent) => {
          event.preventDefault();
          setDragging(false);
          add(event.dataTransfer.files);
        }}
        data-active={dragging || undefined}
        className={cn(
          "grid min-h-16 w-full place-items-center content-center gap-1 border border-dashed border-input p-3 text-center text-muted-foreground outline-none",
          "hover:border-ring hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50",
          "data-active:border-ring data-active:bg-muted data-active:text-foreground [&_svg]:size-5",
        )}
      >
        <ImageIcon aria-hidden />
        <span>
          {t("blocks.gallery.drop")}{" "}
          <span className="text-primary-ink underline underline-offset-4">
            {t("imageField.choose")}
          </span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={IMAGE_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          add(event.target.files);
          event.target.value = "";
        }}
      />
      {failure && (
        <p role="alert" className="text-destructive">
          {failure}
        </p>
      )}

      {(block.items.length > 0 || uploads.running.length > 0) && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext
            items={block.items.map((each) => each.image)}
            strategy={rectSortingStrategy}
          >
            <ul
              aria-label={t("blocks.gallery.images")}
              className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2"
            >
              {block.items.map((each, index) => (
                <Thumb
                  key={each.image}
                  image={each.image}
                  number={index + 1}
                  selected={index === current}
                  marked={problems.marked(`${path}.items.${index}`)}
                  onSelect={() => setSelected(index === current ? null : index)}
                />
              ))}
              {uploads.running.map((upload) => (
                <li
                  key={upload.key}
                  className="relative aspect-square overflow-hidden bg-muted ring-1 ring-card-ring"
                >
                  <LocalPreview file={upload.file} />
                  {upload.step === "uploading" ? (
                    <span
                      role="progressbar"
                      aria-label={t("imageField.uploading")}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(upload.share * 100)}
                      className="absolute inset-x-0 bottom-0 h-0.75 bg-muted"
                    >
                      <span
                        className="block h-full bg-primary"
                        style={{ width: `${upload.share * 100}%` }}
                      />
                    </span>
                  ) : (
                    <span className="absolute inset-0 grid place-items-center bg-background/60">
                      <LoaderCircle
                        aria-hidden
                        className="size-5 animate-spin motion-reduce:animate-none"
                      />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {item && current !== null ? (
        <div className="flex flex-col gap-4 border-l-2 border-primary pl-3">
          <div className="grid gap-4 @min-[30rem]:grid-cols-2">
            <LocalizedField
              id={fieldId(`${itemPath}.alt`)}
              label={t("blocks.gallery.alt", { number: current + 1 })}
              value={item.alt}
              onChange={(alt) =>
                onChange((gallery) => ({
                  ...gallery,
                  items: gallery.items.map((each, index) =>
                    index === current ? { ...each, alt } : each,
                  ),
                }))
              }
              required
              checked={checked}
              maxLength={200}
              errors={problems.errors(`${itemPath}.alt`)}
            />
            <LocalizedField
              id={fieldId(`${itemPath}.caption`)}
              label={t("blocks.gallery.caption", { number: current + 1 })}
              value={item.caption}
              onChange={(caption) =>
                onChange((gallery) => ({
                  ...gallery,
                  items: gallery.items.map((each, index) =>
                    index === current ? { ...each, caption } : each,
                  ),
                }))
              }
              maxLength={300}
              errors={problems.errors(`${itemPath}.caption`)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className={ACTION}
              disabled={current === 0}
              onClick={() => move(current, current - 1)}
            >
              <ArrowLeft aria-hidden />
              {t("blocks.gallery.earlier")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className={ACTION}
              disabled={current === block.items.length - 1}
              onClick={() => move(current, current + 1)}
            >
              <ArrowRight aria-hidden />
              {t("blocks.gallery.later")}
            </Button>
            <Button variant="ghost" size="sm" className={ACTION} onClick={() => remove(current)}>
              <Trash2 aria-hidden />
              {t("blocks.gallery.remove")}
            </Button>
          </div>
        </div>
      ) : (
        block.items.length > 0 && (
          <p className="text-muted-foreground">{t("blocks.gallery.chooseText")}</p>
        )
      )}
    </div>
  );
}

function Thumb({
  image,
  number,
  selected,
  marked,
  onSelect,
}: {
  image: string;
  number: number;
  selected: boolean;
  marked: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const upload = useUploadedImage(image);
  // Only the pointer drags; the keyboard chooses, and moves with the buttons below.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: image,
  });
  const smallest = upload.data ? (upload.data.variants[0] ?? upload.data) : null;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative", isDragging && "z-10 opacity-80")}
    >
      <button
        type="button"
        {...listeners}
        aria-describedby={attributes["aria-describedby"]}
        aria-pressed={selected}
        aria-label={t("blocks.gallery.image", { number })}
        onClick={onSelect}
        data-selected={selected || undefined}
        className="relative block aspect-square w-full touch-manipulation overflow-hidden bg-muted ring-1 ring-card-ring outline-none focus-visible:ring-2 focus-visible:ring-ring data-selected:ring-2 data-selected:ring-primary"
      >
        {smallest ? (
          <img
            src={smallest.url}
            alt=""
            draggable={false}
            className="size-full object-cover"
            style={{ backgroundColor: upload.data?.color ?? undefined }}
          />
        ) : upload.isPending ? (
          <Skeleton className="size-full" />
        ) : (
          <span className="grid size-full place-items-center text-muted-foreground">
            <ImageIcon aria-hidden className="size-5" />
          </span>
        )}
        {marked && (
          <>
            <span
              aria-hidden
              className="absolute top-1 right-1 size-2 rounded-full bg-warning ring-2 ring-background"
            />
            <span className="sr-only">{t("localized.missingMark")}</span>
          </>
        )}
      </button>
    </li>
  );
}
