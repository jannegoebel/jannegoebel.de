import { Link, useLocation } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { CollectionIcon } from "@/components/collections/collection-icon.tsx";
import { CreateCollectionProvider } from "@/components/collections/create-collection.tsx";
import { useCreateCollection } from "@/components/collections/create-collection-context.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { useCollections } from "@/lib/content/use-collections.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { BOTTOM_BAR, type NavigationEntry, OVERVIEW, SIDEBAR } from "./navigation.ts";

const FOCUS =
  "outline-none focus-visible:ring-1 focus-visible:ring-ring/50 focus-visible:ring-inset";

/**
 * The dashboard's frame: a sidebar from md, a bottom bar below. Only the content scrolls, so the
 * navigation stays in place.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <CreateCollectionProvider>
      <div className="grid h-dvh w-full grid-rows-[minmax(0,1fr)_auto] overflow-hidden md:grid-cols-[auto_minmax(0,1fr)] md:grid-rows-1">
        <Sidebar />
        {/* `relative`: hidden inputs inside, such as file inputs, must not make the document scroll. */}
        <main className="relative min-h-0 min-w-0 overflow-y-auto">{children}</main>
        <BottomBar />
      </div>
    </CreateCollectionProvider>
  );
}

/** Whether `pathname` is `path` or lies below it. */
const within = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

function Sidebar() {
  const { t } = useTranslation();
  return (
    <aside
      aria-label={t("nav.label")}
      className="hidden min-h-0 w-sidebar flex-col gap-4 overflow-y-auto border-r border-sidebar-border bg-sidebar p-2 text-sidebar-foreground md:flex"
    >
      <Link
        to="/"
        className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 p-2", FOCUS)}
      >
        {/* Phase 5 may pick a random photo from the profile pictures module instead. */}
        <img src="/avatar-mark-mono.png" alt="" className="size-10" />
        <span className="truncate type-app-title text-secondary-foreground">Janne Göbel</span>
      </Link>
      <div className="flex flex-col gap-0.5">
        <SidebarItem entry={OVERVIEW} />
      </div>
      <ContentGroup />
      {SIDEBAR.map((group, index) => (
        <div key={group.label ?? index} className="flex flex-col gap-0.5">
          {group.label && (
            <p className="flex h-8 items-center px-2 text-xs text-sidebar-foreground/70">
              {t(`nav.${group.label}`)}
            </p>
          )}
          {group.entries.map((entry) => (
            <SidebarItem key={entry.label} entry={entry} />
          ))}
        </div>
      ))}
    </aside>
  );
}

const SIDEBAR_ITEM =
  "flex h-8 items-center gap-2 overflow-hidden px-2 text-xs whitespace-nowrap [&_svg]:size-4 [&_svg]:shrink-0";

const SIDEBAR_LINK = cn(
  SIDEBAR_ITEM,
  FOCUS,
  "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground",
);

/** "Content": every collection in the order of the navigation, and (+) to create one. */
function ContentGroup() {
  const { t } = useTranslation();
  const create = useCreateCollection();
  const collections = useCollections();
  const localized = useLocalized();
  const pathname = useLocation({ select: (location) => location.pathname });
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex h-8 items-center justify-between pl-2 text-xs text-sidebar-foreground/70">
        <p>{t("nav.content")}</p>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("collections.create")}
          onClick={create}
        >
          <Plus aria-hidden />
        </Button>
      </div>
      {collections.data?.map((collection) => (
        <Link
          key={collection.id}
          to="/collections/$id"
          params={{ id: collection.id }}
          aria-current={within(pathname, `/collections/${collection.id}`) ? "page" : undefined}
          className={SIDEBAR_LINK}
        >
          <CollectionIcon type={collection.type} />
          <span className="truncate">{localized(collection.label)}</span>
          {collection.type === "multiton" && (
            <Badge
              className="ml-auto"
              aria-label={t("collections.subpages", { count: collection.subpageCount })}
            >
              {collection.subpageCount}
            </Badge>
          )}
        </Link>
      ))}
    </div>
  );
}

function SidebarItem({ entry }: { entry: NavigationEntry }) {
  const { t } = useTranslation();
  const content = (
    <>
      <entry.icon aria-hidden />
      <span className="truncate">{t(`nav.${entry.label}`)}</span>
    </>
  );
  if (!entry.to) return <Placeholder className={SIDEBAR_ITEM}>{content}</Placeholder>;
  return (
    <Link to={entry.to} activeOptions={{ exact: true }} className={SIDEBAR_LINK}>
      {content}
    </Link>
  );
}

function BottomBar() {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("nav.label")}
      data-scroll-x
      className="flex h-bottom-bar items-stretch justify-between gap-1 overflow-x-auto border-t border-sidebar-border bg-sidebar px-1 text-sidebar-foreground [scrollbar-width:none] sm:gap-4 md:hidden"
    >
      {BOTTOM_BAR.map((entry) => (
        <BottomBarItem key={entry.label} entry={entry} />
      ))}
    </nav>
  );
}

const BOTTOM_BAR_ITEM =
  "grid min-w-12 flex-[1_0_auto] place-items-center content-center gap-0.5 px-1.5 text-secondary-foreground [&_svg]:size-6 sm:[&_svg]:size-5";

function BottomBarItem({ entry }: { entry: NavigationEntry }) {
  const { t } = useTranslation();
  const pathname = useLocation({ select: (location) => location.pathname });
  const standsFor = entry.also?.some((path) => within(pathname, path)) ?? false;
  const label = t(`nav.${entry.label}`);
  const content = (
    <>
      <entry.icon aria-hidden />
      {/* Below sm only the icon shows; the label stays for screen readers. */}
      <span className="sr-only type-nav-mobile whitespace-nowrap sm:not-sr-only">{label}</span>
    </>
  );
  if (!entry.to) return <Placeholder className={BOTTOM_BAR_ITEM}>{content}</Placeholder>;
  return (
    <Link
      to={entry.to}
      activeOptions={{ exact: true }}
      aria-current={standsFor ? "page" : undefined}
      className={cn(
        BOTTOM_BAR_ITEM,
        FOCUS,
        "aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground",
      )}
    >
      {content}
    </Link>
  );
}

/** An entry whose page comes in a later phase: visible, but disabled (50 %, no pointer). */
function Placeholder({ className, children }: { className: string; children: ReactNode }) {
  return (
    <a role="link" aria-disabled="true" className={cn(className, "cursor-default opacity-50")}>
      {children}
    </a>
  );
}
