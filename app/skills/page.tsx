import type { Metadata } from "next";
import { getSkillsContent, getSkillsHeading } from "@/api/skills/requests";
import Skills from "@/components/screens/Skills";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const heading = await getSkillsHeading();
  return { title: heading?.title, description: heading?.description };
}

export default async function Page() {
  const content = await getSkillsContent();

  if (!content) {
    return (
      <p role="status" className="px-5 py-20 text-center text-muted-foreground">
        스킬 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
      </p>
    );
  }

  return <Skills content={content} />;
}
