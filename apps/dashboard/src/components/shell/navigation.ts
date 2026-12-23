import {
  Earth,
  FileText,
  House,
  KeyRound,
  ListOrdered,
  Lock,
  type LucideIcon,
  Music,
  PanelLeft,
  ScrollText,
  Tag,
  User,
} from "lucide-react";

/** A navigation entry; without `to` it is a placeholder for a later phase. */
export type NavigationEntry = {
  label:
    | "overview"
    | "content"
    | "modules"
    | "settings"
    | "account"
    | "cv"
    | "contact"
    | "jannegram"
    | "songOfTheDay"
    | "quiz"
    | "legal"
    | "navigation"
    | "apiKeys"
    | "auditLog";
  icon: LucideIcon;
  to?: "/" | "/account" | "/audit-log" | "/api-keys";
  /** Further pages the entry stands for, e.g. pages reached only from its own. */
  also?: "/audit-log"[];
};

export type NavigationGroup = {
  label?: "modules" | "settings";
  entries: NavigationEntry[];
};

/** Sidebar from md. Collections get their own group "content" once they exist (phase 2). */
export const SIDEBAR: NavigationGroup[] = [
  { entries: [{ label: "overview", icon: House, to: "/" }] },
  {
    label: "modules",
    entries: [
      { label: "cv", icon: ListOrdered },
      { label: "contact", icon: User },
      { label: "jannegram", icon: Earth },
      { label: "songOfTheDay", icon: Music },
      { label: "quiz", icon: Tag },
      { label: "legal", icon: FileText },
    ],
  },
  {
    label: "settings",
    entries: [
      { label: "navigation", icon: PanelLeft },
      // "Media" of the design is gone: there is no media library (phase 2).
      { label: "apiKeys", icon: KeyRound, to: "/api-keys" },
      { label: "account", icon: Lock, to: "/account" },
      { label: "auditLog", icon: ScrollText, to: "/audit-log" },
    ],
  },
];

/** The five areas of the bottom bar below md. */
export const BOTTOM_BAR: NavigationEntry[] = [
  { label: "overview", icon: House, to: "/" },
  { label: "content", icon: FileText },
  { label: "modules", icon: ListOrdered },
  // Until the navigation settings come (D2), the area has one page.
  { label: "settings", icon: PanelLeft, to: "/api-keys" },
  // Below md the audit log is reached from the account page.
  { label: "account", icon: User, to: "/account", also: ["/audit-log"] },
];
