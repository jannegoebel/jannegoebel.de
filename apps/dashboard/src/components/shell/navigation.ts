import {
  CircleUserRound,
  Earth,
  FileText,
  House,
  KeyRound,
  ListOrdered,
  Lock,
  type LucideIcon,
  PanelLeft,
  Scale,
  ScrollText,
  Tag,
  User,
} from "lucide-react";

/** A module appears here once it has a page; the others follow with their slices. */
export type NavigationEntry = {
  label:
    | "overview"
    | "content"
    | "modules"
    | "settings"
    | "account"
    | "cv"
    | "contact"
    | "profileImages"
    | "jannegram"
    | "quiz"
    | "legal"
    | "navigation"
    | "apiKeys"
    | "auditLog";
  icon: LucideIcon;
  to:
    | "/"
    | "/account"
    | "/audit-log"
    | "/api-keys"
    | "/navigation"
    | "/contents"
    | "/settings"
    | "/modules"
    | "/resume"
    | "/contact"
    | "/profile-images"
    | "/jannegram"
    | "/quiz"
    | "/legal-pages";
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
      { label: "cv", icon: ListOrdered, to: "/resume" },
      { label: "contact", icon: User, to: "/contact" },
      { label: "profileImages", icon: CircleUserRound, to: "/profile-images" },
      { label: "jannegram", icon: Earth, to: "/jannegram" },
      { label: "quiz", icon: Tag, to: "/quiz" },
      { label: "legal", icon: Scale, to: "/legal-pages" },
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
  {
    label: "modules",
    icon: ListOrdered,
    to: "/modules",
    also: ["/resume", "/contact", "/profile-images", "/jannegram", "/quiz", "/legal-pages"],
  },
  { label: "settings", icon: PanelLeft, to: "/settings", also: ["/navigation", "/api-keys"] },
  // Below md the audit log is reached from the account page.
  { label: "account", icon: User, to: "/account", also: ["/audit-log"] },
];
