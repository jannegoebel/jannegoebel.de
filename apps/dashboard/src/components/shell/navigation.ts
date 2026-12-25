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
  to?: "/" | "/account" | "/audit-log" | "/api-keys" | "/navigation" | "/contents" | "/settings";
  /** Further pages the entry stands for, with what lies below them, e.g. `/collections`. */
  also?: string[];
};

export type NavigationGroup = {
  label?: "modules" | "settings";
  entries: NavigationEntry[];
};

/** The first entry of the sidebar; the collections (`ContentGroup`) follow it. */
export const OVERVIEW: NavigationEntry = { label: "overview", icon: House, to: "/" };

/** Sidebar from md, below the overview and the collections. */
export const SIDEBAR: NavigationGroup[] = [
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
      { label: "navigation", icon: PanelLeft, to: "/navigation" },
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
  { label: "content", icon: FileText, to: "/contents", also: ["/collections"] },
  { label: "modules", icon: ListOrdered },
  { label: "settings", icon: PanelLeft, to: "/settings", also: ["/navigation", "/api-keys"] },
  // Below md the audit log is reached from the account page.
  { label: "account", icon: User, to: "/account", also: ["/audit-log"] },
];
