import t from "tap";
import {
  type CatalogIcon,
  loadIcons,
  SUGGESTED_ICONS,
} from "../../../src/modules/icons/catalog.ts";
import { FALLBACK_ICONS } from "../../../src/modules/contact/schemas.ts";
import {
  type Icon,
  ICON_SETS,
  type IconSet,
  MAX_ICON_HITS,
  PATH_DATA,
} from "../../../src/modules/icons/schemas.ts";
import { createIconsService } from "../../../src/modules/icons/service.ts";
import { shapeToPath } from "../../../src/modules/icons/shapes.ts";
import { moduleApp } from "../../helpers/module.ts";

t.test("every shape of an icon becomes a path", async (t) => {
  t.equal(shapeToPath(["path", { d: "M1 2h3" }]), "M1 2h3");
  t.equal(shapeToPath(["line", { x1: "1", y1: "2", x2: "3", y2: "4" }]), "M1 2L3 4");
  t.equal(shapeToPath(["polyline", { points: "1 2 3 4" }]), "M1 2 3 4");
  t.equal(shapeToPath(["polygon", { points: "1 2 3 4 5 6" }]), "M1 2 3 4 5 6z");
  t.equal(
    shapeToPath(["circle", { cx: "12", cy: "12", r: "10" }]),
    "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0z",
  );
  t.equal(
    shapeToPath(["circle", { cx: "6.5", cy: "12.5", r: ".5", fill: "currentColor" }]),
    "M6 12.5a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0zM6.5 12.5h.01",
    "a filled dot stays closed",
  );
  t.equal(
    shapeToPath(["ellipse", { cx: "12", cy: "5", rx: "9", ry: "3" }]),
    "M3 5a9 3 0 1 0 18 0a9 3 0 1 0 -18 0z",
  );
  const rounded = "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2z";
  const rect = { x: "2", y: "4", width: "20", height: "16" };
  t.equal(shapeToPath(["rect", { ...rect, rx: "2" }]), rounded, "one radius for both");
  t.equal(shapeToPath(["rect", { ...rect, ry: "2" }]), rounded);
  t.equal(
    shapeToPath(["rect", { width: "4", height: "2", rx: "9" }]),
    "M2 0h0a2 1 0 0 1 2 1v0a2 1 0 0 1 -2 1h0a2 1 0 0 1 -2 -1v0a2 1 0 0 1 2 -1z",
    "no radius beyond half a side",
  );
  t.match(shapeToPath(["rect", rect]), /^M2 4h20a0 0 /, "none at all");
  t.throws(() => shapeToPath(["text", {}]), /Unknown element in an icon: text/);
});

t.test("every icon of the packages is drawable, so an update cannot break one", async (t) => {
  const icons = await loadIcons();
  t.same(
    icons.filter(({ paths }) => !paths.length || !paths.every((path) => PATH_DATA.test(path))),
    [],
  );
  t.same(
    icons.filter(({ name, title, terms }) => !name || !title || !Array.isArray(terms)),
    [],
  );
  const has = ({ set, name }: { set: IconSet; name: string }) =>
    icons.some((icon) => icon.set === set && icon.name === name);
  t.same(
    [...SUGGESTED_ICONS, ...Object.values(FALLBACK_ICONS)].filter((ref) => !has(ref)),
    [],
    "suggested and fallback icons exist",
  );
});

const icon = (set: IconSet, name: string, title = name, terms: string[] = []): CatalogIcon => ({
  set,
  name,
  title,
  style: "line",
  paths: ["M0 0h1"],
  terms,
});

t.test("a search ranks names before words, tags and parts of them", async (t) => {
  let loads = 0;
  const icons = createIconsService(async () => {
    loads += 1;
    return [
      icon("lucide", "voicemail"),
      icon("lucide", "letter", "Letter", ["mailing"]),
      icon("lucide", "open-mail"),
      icon("lucide", "at-sign", "At sign", ["mail"]),
      icon("lucide", "mailbox"),
      icon("lucide", "mail-x"),
      icon("lucide", "mail-a"),
      icon("lucide", "mail"),
      icon("lucide", "sun"),
      icon("simple-icons", "mailgun"),
      icon("simple-icons", "x", "X", ["Twitter"]),
    ];
  });
  const names = async (search: string) => (await icons.search(search)).map(({ name }) => name);
  t.same(await names("mail"), [
    "mailgun",
    "mail",
    "mail-a",
    "mail-x",
    "mailbox",
    "at-sign",
    "open-mail",
    "letter",
    "voicemail",
  ]);
  t.same(await names("  Open  MAIL "), ["open-mail"], "spaces and case do not matter");
  t.same(await names("twitter"), ["x"]);
  t.same(await names("nothing"), []);
  t.same(await names("m"), ["mail", "x"], "too short: only the suggested ones that exist");
  t.equal(loads, 1, "loaded once");
  t.notOk("terms" in (await icons.search("mail"))[0]!);
  t.equal(await icons.find({ set: "lucide", name: "gone" }), null);
});

t.test("no set answers with more than its share", async (t) => {
  const icons = createIconsService(async () =>
    ICON_SETS.flatMap((set) => Array.from({ length: 30 }, (_, index) => icon(set, `mail${index}`))),
  );
  const hits = await icons.search("mail");
  t.same(
    ICON_SETS.map((set) => hits.filter((hit) => hit.set === set).length),
    [MAX_ICON_HITS, MAX_ICON_HITS, MAX_ICON_HITS],
  );
});

t.test("the dashboard searches every set", async (t) => {
  const { data, answer } = await moduleApp(t);
  const found = async (search: string): Promise<string[]> =>
    (await data("GET", `/icons?search=${search}`)).map(({ set, name }: Icon) => `${set}/${name}`);
  t.ok((await found("github")).includes("simple-icons/github"));
  t.ok((await found("phone")).includes("lucide/phone"));
  t.same(await found("linkedin"), ["custom/linkedin"], "no other set has it");
  t.equal((await data("GET", "/icons")).length, SUGGESTED_ICONS.length);
  t.match(await answer("GET", `/icons?search=${"a".repeat(61)}`), { status: 400 });
});
