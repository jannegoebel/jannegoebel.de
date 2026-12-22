import {
  Earth,
  FileText,
  Folder,
  House,
  ListOrdered,
  Lock,
  type LucideIcon,
  Music,
  PanelLeft,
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
    | "media";
  icon: LucideIcon;
  to?: "/" | "/account";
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
      { label: "media", icon: Folder },
      { label: "account", icon: Lock, to: "/account" },
    ],
  },
];

/** The five areas of the bottom bar below md. */
export const BOTTOM_BAR: NavigationEntry[] = [
  { label: "overview", icon: House, to: "/" },
  { label: "content", icon: FileText },
  { label: "modules", icon: ListOrdered },
  { label: "settings", icon: PanelLeft },
  { label: "account", icon: User, to: "/account" },
];
