import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { PREVIEW_DEVICES, type PreviewDevice } from "./preview-devices.ts";
import { PreviewDocument } from "./preview-document.tsx";

/**
 * A device as wide and high as the real one, scaled into the space there is, never enlarged. Its
 * document keeps the device's size, so media queries answer as they do there.
 */
export function PreviewFrame({
  device,
  children,
}: {
  device: PreviewDevice;
  /** Gets the scale, for lines that should stay as thick as they are on the outside. */
  children: (scale: number) => ReactNode;
}) {
  const { t } = useTranslation();
  const { language } = useEditLanguage();
  const stage = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState<{ width: number; height: number } | null>(null);
  const { name, width, height } = PREVIEW_DEVICES[device];

  useLayoutEffect(() => {
    const element = stage.current!;
    // Without the padding, which leaves room for the frame's line.
    const measure = () =>
      setSpace({ width: element.clientWidth - 2, height: element.clientHeight - 2 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scale = space ? Math.min(1, space.width / width, space.height / height) : 1;
  return (
    <div ref={stage} className="flex min-h-48 flex-1 justify-center overflow-hidden p-px">
      {/* Clipped, not hidden: that would scroll by what the scale takes away. */}
      <div
        data-slot="preview-device"
        className="shrink-0 self-start overflow-clip bg-background ring-1 ring-card-ring"
        style={{ width: width * scale, height: height * scale }}
      >
        <PreviewDocument
          title={t("pages.preview.frame", { device: name })}
          language={language}
          className="block origin-top-left"
          style={{ width, height, transform: `scale(${scale})` }}
        >
          {children(scale)}
        </PreviewDocument>
      </div>
    </div>
  );
}
