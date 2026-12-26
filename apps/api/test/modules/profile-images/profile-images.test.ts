import t from "tap";
import { moduleApp } from "../../helpers/module.ts";
import { insertReady } from "../../helpers/uploads.ts";

t.test("a ready upload becomes a profile image, newest first, and is released", async (t) => {
  const { data, answer, published, upload, usageOf, purges, audited } = await moduleApp(t);
  const first = await upload("profile-image");
  const second = await upload("profile-image");
  const added = await data("POST", "/profile-images", { upload: first });
  t.match(added, { id: first, image: { id: first, width: 960 } });
  await data("POST", "/profile-images", { upload: second });

  t.same(await data("POST", "/profile-images", { upload: first }), added, "again changes nothing");
  t.match(await data("GET", "/profile-images"), [{ id: second }, { id: first }]);
  t.equal(await usageOf(first), "attached");
  const { images } = await published("/profile-images");
  t.match(images, [{ width: 960 }, { width: 960 }]);
  t.notOk("id" in images[0]);

  await data("DELETE", `/profile-images/${first}`);
  t.equal(await usageOf(first), "released");
  t.match(await data("GET", "/profile-images"), [{ id: second }]);
  t.equal(purges(), 4);
  t.same(await audited(), ["profile_image.deleted"]);

  for (const id of [first, "nonsense"]) {
    t.same(await answer("DELETE", `/profile-images/${id}`), {
      status: 404,
      message: "profile_image_not_found",
    });
  }
});

t.test("only a ready upload for profile images will do", async (t) => {
  const { app, storage, data, answer, upload } = await moduleApp(t);
  const processing = await insertReady(app, storage, {
    purpose: "profile-image",
    state: "processing",
  });
  const add = (id: string) => answer("POST", "/profile-images", { upload: id });
  t.match(await add(processing.id), { status: 409, message: "upload_not_ready" });
  t.match(await add(await upload("image")), { status: 404, message: "upload_not_found" });
  t.match(await add("0".repeat(24)), { status: 404, message: "upload_not_found" });
  t.match(await add("x"), { status: 400, issues: [{ path: "upload" }] });
  t.same(await data("GET", "/profile-images"), []);
});
