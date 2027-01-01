import { QUIZ_LEVELS } from "@jg/content/quiz";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CircleUserRound, Earth, ListOrdered, Scale, Tag, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LinkList } from "@/components/content/link-list.tsx";
import { useLegalPages, useUnpublished } from "@/components/legal-pages/use-legal-pages.ts";
import { Page } from "@/components/page.tsx";
import { selectData } from "@/lib/api/client.ts";
import {
  getNavigationOptions,
  listContactMethodsOptions,
  listLandmarksOptions,
  listProfileImagesOptions,
  listQuizQuestionsOptions,
  listResumeEntriesOptions,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";

export const Route = createFileRoute("/_app/modules")({ component: ModulesPage });

/** The modules area of the bottom bar; on wide screens the sidebar lists the same pages. */
function ModulesPage() {
  const { t } = useTranslation();
  const navigation = useQuery({ ...getNavigationOptions(), select: selectData });
  const resume = useQuery({ ...listResumeEntriesOptions(), select: selectData });
  const contact = useQuery({ ...listContactMethodsOptions(), select: selectData });
  const images = useQuery({ ...listProfileImagesOptions(), select: selectData });
  const landmarks = useQuery({ ...listLandmarksOptions(), select: selectData });
  // Only how many there are.
  const quiz = useQuery({
    ...listQuizQuestionsOptions({ query: { limit: 1 } }),
    select: (result) => result.data.total,
  });
  const legal = useLegalPages();
  const unpublished = useUnpublished();

  /** How much there is, and whether the website hides the tab. */
  const text = (
    list: UseQueryResult<unknown[], unknown>,
    count: (count: number) => string,
    module?: "resume" | "jannegram",
  ) => {
    const hidden = navigation.data?.entries.some(
      (entry) => entry.kind === "module" && entry.key === module && !entry.visible,
    );
    const amount = list.data ? count(list.data.length) : list.isError ? t("modules.unknown") : "…";
    return hidden ? `${amount} · ${t("modules.hidden")}` : amount;
  };

  /** With too few questions the website has no game. */
  const quizText = () => {
    const { data: count, isError } = quiz;
    if (count === undefined) return { text: isError ? t("modules.unknown") : "…" };
    return count > 0 && count < QUIZ_LEVELS
      ? { text: t("quiz.few", { count, needed: QUIZ_LEVELS }), warning: true }
      : { text: t("quiz.count", { count }) };
  };

  return (
    <Page title={t("nav.modules")}>
      <LinkList
        items={[
          {
            key: "resume",
            link: { to: "/resume" },
            icon: <ListOrdered />,
            title: t("nav.cv"),
            text: text(resume, (count) => t("resume.count", { count }), "resume"),
          },
          {
            key: "contact",
            link: { to: "/contact" },
            icon: <User />,
            title: t("nav.contact"),
            text: text(contact, (count) => t("contact.count", { count })),
          },
          {
            key: "profile-images",
            link: { to: "/profile-images" },
            icon: <CircleUserRound />,
            title: t("nav.profileImages"),
            text: text(images, (count) => t("profileImages.count", { count })),
          },
          {
            key: "jannegram",
            link: { to: "/jannegram" },
            icon: <Earth />,
            title: t("nav.jannegram"),
            text: text(landmarks, (count) => t("jannegram.count", { count }), "jannegram"),
          },
          {
            key: "quiz",
            link: { to: "/quiz" },
            icon: <Tag />,
            title: t("nav.quiz"),
            ...quizText(),
          },
          {
            key: "legal-pages",
            link: { to: "/legal-pages" },
            icon: <Scale />,
            title: t("nav.legal"),
            text: text(legal, () =>
              t(unpublished ? `legalPages.missing.${unpublished}` : "legalPages.complete"),
            ),
            wrap: true,
          },
        ]}
      />
    </Page>
  );
}
