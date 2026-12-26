import { IconError } from "./errors.ts";
import { type CatalogIcon, SUGGESTED_ICONS } from "./catalog.ts";
import { type Icon, ICON_SETS, type IconRef, MAX_ICON_HITS, MIN_ICON_SEARCH } from "./schemas.ts";

const keyOf = ({ set, name }: IconRef) => `${set}:${name}`;

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** Without spaces and hyphens: `git hub` finds `github`, `gitbranch` finds `git-branch`. */
const compact = (text: string) => words(text).join("");

/** How well an icon fits a search, best first; null when it does not. */
function rank({ name, title, terms }: CatalogIcon, search: string): number | null {
  const names = [compact(name), compact(title)];
  const others = terms.map(compact);
  if (names.includes(search)) return 0;
  if (names.some((each) => each.startsWith(search))) return 1;
  if (others.includes(search)) return 2;
  if ([...words(name), ...words(title)].some((word) => word.startsWith(search))) return 3;
  if (others.some((each) => each.startsWith(search))) return 4;
  if ([...names, ...others].some((each) => each.includes(search))) return 5;
  return null;
}

const toIcon = ({ terms: _terms, ...icon }: CatalogIcon): Icon => icon;

export function createIconsService(load: () => Promise<CatalogIcon[]>) {
  let catalog: Promise<Map<string, CatalogIcon>> | undefined;
  const icons = () => {
    catalog ??= load().then((all) => new Map(all.map((icon) => [keyOf(icon), icon])));
    return catalog;
  };

  /** Null when the set has no such icon, or no longer: an update may drop a brand. */
  async function find(ref: IconRef): Promise<Icon | null> {
    const icon = (await icons()).get(keyOf(ref));
    return icon ? toIcon(icon) : null;
  }

  return {
    find,

    /** Refuses an icon its set does not have; `path` is the field that names it. */
    async require(ref: IconRef, path: string): Promise<void> {
      if (await find(ref)) return;
      throw IconError("icon_not_found", { issues: [{ path, code: "icon_not_found" }] });
    },

    /** The best hits of each set, set by set; without a real search, what contacts usually need. */
    async search(text: string): Promise<Icon[]> {
      const search = compact(text);
      if (search.length < MIN_ICON_SEARCH) {
        const suggested = await Promise.all(SUGGESTED_ICONS.map(find));
        return suggested.filter((icon) => icon !== null);
      }
      const hits = [...(await icons()).values()].flatMap((icon) => {
        const position = rank(icon, search);
        return position === null ? [] : [{ icon, position }];
      });
      hits.sort(
        (a, b) =>
          a.position - b.position ||
          a.icon.name.length - b.icon.name.length ||
          a.icon.name.localeCompare(b.icon.name),
      );
      return ICON_SETS.flatMap((set) =>
        hits
          .filter(({ icon }) => icon.set === set)
          .slice(0, MAX_ICON_HITS)
          .map(({ icon }) => toIcon(icon)),
      );
    },
  };
}

export type IconsService = ReturnType<typeof createIconsService>;
