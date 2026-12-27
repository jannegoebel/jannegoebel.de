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
import { ArrowLeft, ArrowRight, ImageIcon, LoaderCircle, Trash2 } from "lucide-react";
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { IMAGE_TYPES } from "@/lib/uploads/upload-image.ts";
import { useUploadedImage, useUploads } from "@/lib/uploads/use-uploads.ts";
import { LocalPreview } from "./image-field.tsx";

const ACTION = "h-control-touch md:h-control-sm";

/**
 * Several images in order, each with its texts (design system: ImagesField, and Galerie in
 * BlockForms): a dropzone for several files, the thumbnails, and below the chosen one its fields.
 * Dragging a thumbnail moves it; the buttons below do the same by keyboard.
 */
export function ImageSet<Item extends { image: string }>({
  path,
  label,
  items,
  create,
  onChange,
  children,
  chooseText,
  rules = false,
  marked,
  reveal,
  onBusy,
  invalid = false,
  className,
}: {
  /** Of the list; the dropzone has its `fieldId`. */
  path: string;
  /** Names the thumbnails. */
  label: string;
  /** Each image, by its upload id, is there once. */
  items: Item[];
  /** What a new image starts with. */
  create: (image: string) => Item;
  onChange: (update: (items: Item[]) => Item[]) => void;
  /** The fields of the chosen image. */
  children: (item: Item, index: number, change: (next: Partial<Item>) => void) => ReactNode;
  /** Shown while no image is chosen. */
  chooseText: string;
  /** Says which files it takes; needs more height. */
  rules?: boolean;
  /** Whether an image lacks something, for its dot. */
  marked: (item: Item, index: number) => boolean;
  /** Where "Go to field" leads: an image's fields show once it is chosen. */
  reveal: { path: string } | null;
  /** Whether images are on their way, which leaving would stop. */
  onBusy?: (busy: boolean) => void;
  invalid?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const uploads = useUploads();
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const latest = useRef(items);
  useEffect(() => {
    latest.current = items;
  }, [items]);
  useEffect(() => {
    if (!reveal?.path.startsWith(`${path}.`)) return;
    const image = latest.current[Number.parseInt(reveal.path.slice(path.length + 1), 10)]?.image;
    if (image) setSelected(image);
  }, [reveal, path]);

  const busy = uploads.running.length > 0;
  useEffect(() => {
    onBusy?.(busy);
    return () => onBusy?.(false);
  }, [busy, onBusy]);

  const current = items.findIndex(({ image }) => image === selected);
  const item = items[current];

  function add(files: FileList | null) {
    setFailure(null);
    for (const file of Array.from(files ?? [])) {
      uploads.start(file, {
        onReady: ({ id }) =>
          onChange((all) => (all.some(({ image }) => image === id) ? all : [...all, create(id)])),
        onFailed: (message) => setFailure(`${file.name}: ${message}`),
      });
    }
  }

  const move = (from: number, to: number) => onChange((all) => arrayMove(all, from, to));

  function remove(index: number) {
    const removed = items[index]!;
    onChange((all) => all.filter(({ image }) => image !== removed.image));
    setSelected(null);
    toast(t("imageSet.removed"), {
      action: {
        label: t("imageField.undo"),
        onClick: () =>
          onChange((all) => {
            // Back already, e.g. because the draft was replaced.
            if (all.some(({ image }) => image === removed.image)) return all;
            return all.toSpliced(Math.min(index, all.length), 0, removed);
          }),
      },
    });
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = items.map(({ image }) => image);
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <button
        type="button"
        id={fieldId(path)}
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
        aria-describedby={invalid ? `${fieldId(path)}-error` : undefined}
        className={cn(
          "grid w-full place-items-center content-center border border-dashed border-input text-center text-muted-foreground outline-none",
          "hover:border-ring hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50",
          "data-active:border-ring data-active:bg-muted data-active:text-foreground",
          rules ? "min-h-24 gap-2 p-4 [&_svg]:size-6" : "min-h-16 gap-1 p-3 [&_svg]:size-5",
        )}
      >
        <ImageIcon aria-hidden />
        <span>
          {t("imageSet.drop")}{" "}
          <span className="text-primary-ink underline underline-offset-4">
            {t("imageField.choose")}
          </span>
        </span>
        {rules && <span>{t("imageField.rules")}</span>}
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

      {(items.length > 0 || busy) && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={items.map((each) => each.image)} strategy={rectSortingStrategy}>
            <ul
              aria-label={label}
              className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2"
            >
              {items.map((each, index) => (
                <Thumb
                  key={each.image}
                  image={each.image}
                  number={index + 1}
                  selected={index === current}
                  marked={marked(each, index)}
                  onSelect={() => setSelected(index === current ? null : each.image)}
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

      {item ? (
        <div className="flex flex-col gap-4 border-l-2 border-primary pl-3">
          {children(item, current, (next) =>
            onChange((all) =>
              all.map((each) => (each.image === item.image ? { ...each, ...next } : each)),
            ),
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className={ACTION}
              disabled={current === 0}
              onClick={() => move(current, current - 1)}
            >
              <ArrowLeft aria-hidden />
              {t("imageSet.earlier")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className={ACTION}
              disabled={current === items.length - 1}
              onClick={() => move(current, current + 1)}
            >
              <ArrowRight aria-hidden />
              {t("imageSet.later")}
            </Button>
            <Button variant="ghost" size="sm" className={ACTION} onClick={() => remove(current)}>
              <Trash2 aria-hidden />
              {t("imageSet.remove")}
            </Button>
          </div>
        </div>
      ) : (
        items.length > 0 && <p className="text-muted-foreground">{chooseText}</p>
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
        aria-label={t("imageSet.image", { number })}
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
