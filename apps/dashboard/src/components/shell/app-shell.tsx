import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/_shadcn/utils.ts";
import { BOTTOM_BAR, SIDEBAR, type NavigationEntry } from "./navigation.ts";

const FOCUS =
  "outline-none focus-visible:ring-1 focus-visible:ring-ring/50 focus-visible:ring-inset";

/**
 * The dashboard's frame: a sidebar from md, a bottom bar below. Only the content scrolls, so the
 * navigation stays in place.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid h-dvh w-full grid-rows-[minmax(0,1fr)_auto] overflow-hidden md:grid-cols-[auto_minmax(0,1fr)] md:grid-rows-1">
      <Sidebar />
      <main className="min-h-0 min-w-0 overflow-y-auto">{children}</main>
      <BottomBar />
    </div>
  );
}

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
    <Link
      to={entry.to}
      activeOptions={{ exact: true }}
      className={cn(
        SIDEBAR_ITEM,
        FOCUS,
        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground",
      )}
    >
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
  const standsFor = entry.also?.some((path) => path === pathname) ?? false;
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
