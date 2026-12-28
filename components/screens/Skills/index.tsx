import PageHeader from "@/components/common/PageHeader";
import type { getSkillsContent } from "@/api/skills/requests";
import SkillCategoryCard from "./parts/SkillCategoryCard";

export default function Skills({ content }: { content: NonNullable<Awaited<ReturnType<typeof getSkillsContent>>> }) {
  return (
    <>
      <PageHeader
        eyebrow={content.eyebrow}
        title={content.title}
        description={content.description}
      />

      <section className="px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {content.categories.map((category, index) => (
            <SkillCategoryCard
              key={category.id}
              category={category}
              index={index}
            />
          ))}
        </div>
      </section>
    </>
  );
}
