import { type ClientSession, ObjectId } from "mongodb";
import type { Transaction } from "../../infrastructure/transaction.ts";
import { type Image, toPublicImage } from "../../schemas/image.ts";
import type { UploadsService } from "../uploads/service.ts";
import { LandmarkError } from "./errors.ts";
import type { LandmarksRepository } from "./repository.ts";
import {
  type Landmark,
  type LandmarkDocument,
  type LandmarkInput,
  landmarkRef,
  type PublicLandmarks,
} from "./schemas.ts";

export type LandmarksDependencies = {
  transaction: Transaction;
  landmarks: LandmarksRepository;
  uploads: Pick<UploadsService, "sync" | "dropRef" | "images">;
};

function parseId(id: string): ObjectId {
  if (!ObjectId.isValid(id)) throw LandmarkError("landmark_not_found");
  return new ObjectId(id);
}

/** Newest first, those without a date at the end; of the same day the one added last. */
function newestFirst(a: LandmarkDocument, b: LandmarkDocument): number {
  return (
    (b.date ?? "").localeCompare(a.date ?? "") || b.createdAt.getTime() - a.createdAt.getTime()
  );
}

function toLandmark(document: LandmarkDocument, uploaded: Map<string, Image>): Landmark {
  const { _id, images, createdAt, updatedAt, ...landmark } = document;
  return {
    id: _id.toHexString(),
    ...landmark,
    images: images.flatMap(({ image: id, alt }) => {
      const image = uploaded.get(id);
      return image ? [{ image, alt }] : [];
    }),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export function createLandmarksService({ transaction, landmarks, uploads }: LandmarksDependencies) {
  const imagesOf = (documents: LandmarkDocument[]) =>
    uploads.images(documents.flatMap(({ images }) => images.map(({ image }) => image)));

  async function list(): Promise<Landmark[]> {
    const documents = (await landmarks.list()).toSorted(newestFirst);
    const uploaded = await imagesOf(documents);
    return documents.map((document) => toLandmark(document, uploaded));
  }

  const syncImages = (id: ObjectId, { images }: LandmarkInput, session: ClientSession) =>
    uploads.sync(
      landmarkRef(id),
      images.map(({ image }) => image),
      { session, purpose: "image" },
    );

  return {
    list,

    async create(input: LandmarkInput): Promise<Landmark> {
      const now = new Date();
      const document: LandmarkDocument = {
        _id: new ObjectId(),
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      await transaction(async (session) => {
        await landmarks.insert(document, session);
        await syncImages(document._id, input, session);
      });
      return toLandmark(document, await imagesOf([document]));
    },

    /** Replaces a landmark; images it no longer has are released. */
    async update(id: string, input: LandmarkInput): Promise<Landmark> {
      const _id = parseId(id);
      const document = await transaction(async (session) => {
        const updated = await landmarks.update(_id, input, session);
        if (!updated) throw LandmarkError("landmark_not_found");
        await syncImages(_id, input, session);
        return updated;
      });
      return toLandmark(document, await imagesOf([document]));
    },

    async delete(id: string): Promise<void> {
      const _id = parseId(id);
      await transaction(async (session) => {
        if (!(await landmarks.delete(_id, session))) throw LandmarkError("landmark_not_found");
        await uploads.dropRef(landmarkRef(_id), { session });
      });
    },

    /** What the website shows: the same landmarks, without what only the dashboard needs. */
    async public(): Promise<PublicLandmarks> {
      return {
        landmarks: (await list()).map(
          ({
            createdAt: _createdAt,
            updatedAt: _updatedAt,
            location: { providerId: _providerId, ...location },
            images,
            ...landmark
          }) => ({
            ...landmark,
            location,
            images: images.map(({ image, alt }) => ({ image: toPublicImage(image), alt })),
          }),
        ),
      };
    },
  };
}

export type LandmarksService = ReturnType<typeof createLandmarksService>;
