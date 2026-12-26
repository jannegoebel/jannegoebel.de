import { ObjectId } from "mongodb";
import type { Transaction } from "../../infrastructure/transaction.ts";
import { toPublicImage } from "../../schemas/image.ts";
import type { UploadsService } from "../uploads/service.ts";
import { ProfileImageError } from "./errors.ts";
import type { ProfileImagesRepository } from "./repository.ts";
import {
  type ProfileImage,
  type ProfileImageDocument,
  profileImageRef,
  type PublicProfileImages,
} from "./schemas.ts";

export type ProfileImagesDependencies = {
  transaction: Transaction;
  images: ProfileImagesRepository;
  uploads: Pick<UploadsService, "sync" | "dropRef" | "images">;
};

/** The pictures the contact page and the dashboard's sidebar pick one of by chance. */
export function createProfileImagesService({
  transaction,
  images,
  uploads,
}: ProfileImagesDependencies) {
  async function resolve(documents: ProfileImageDocument[]): Promise<ProfileImage[]> {
    const found = await uploads.images(documents.map(({ _id }) => _id.toHexString()));
    return documents.map(({ _id, createdAt }) => {
      const id = _id.toHexString();
      // `sync` only took ready uploads, and one in use is never deleted.
      return { id, image: found.get(id)!, createdAt: createdAt.toISOString() };
    });
  }

  const list = async () => resolve(await images.list());

  return {
    list,

    /** Makes a ready upload a profile image; the website may pick it from then on. */
    async add(upload: string): Promise<ProfileImage> {
      const _id = new ObjectId(upload);
      const document = await transaction(async (session) => {
        await uploads.sync(profileImageRef(_id), [upload], { session, purpose: "profile-image" });
        return images.add(_id, session);
      });
      return (await resolve([document]))[0]!;
    },

    async delete(id: string): Promise<void> {
      if (!ObjectId.isValid(id)) throw ProfileImageError("profile_image_not_found");
      const _id = new ObjectId(id);
      await transaction(async (session) => {
        if (!(await images.delete(_id, session))) {
          throw ProfileImageError("profile_image_not_found");
        }
        await uploads.dropRef(profileImageRef(_id), { session });
      });
    },

    async public(): Promise<PublicProfileImages> {
      return { images: (await list()).map(({ image }) => toPublicImage(image)) };
    },
  };
}

export type ProfileImagesService = ReturnType<typeof createProfileImagesService>;
