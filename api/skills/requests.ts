import { cache } from "react";
import { isFullDatabase } from "@notionhq/client";
import { getNotionCopyTable, getPageBlocks, getTitle, notionClient, queryAllPages } from "@/lib/notion";

export interface SkillCategory {
  id: string;
  title: string;
  description: string;
  items: Array<{ id: string; name: string }>;
}

const getSkillsPage = cache(async () => {
  const pageId = process.env.NOTION_SKILLS_PAGE_ID;
  if (!pageId) return null;

  try {
    const blocks = await getPageBlocks(pageId);
    const copy = await getNotionCopyTable(blocks, "스킬 화면 문구");

    return {
      heading: {
        eyebrow: copy.get("상단 라벨") ?? "",
        title: copy.get("제목") ?? "",
        description: copy.get("설명") ?? "",
      },
      databases: blocks.filter((block) => block.type === "child_database"),
    };
  } catch (error) {
    console.error("[skills] Notion 스킬 페이지를 불러오지 못했습니다.", error);
    return null;
  }
});

export async function getSkillsHeading() {
  return (await getSkillsPage())?.heading;
}

export async function getSkillsContent() {
  const page = await getSkillsPage();
  if (!page) return null;

  try {
    const categories = await Promise.all(page.databases.map(async ({ id, child_database }) => {
      const database = await notionClient.databases.retrieve({ database_id: id });
      if (!isFullDatabase(database) || !database.data_sources[0]) {
        throw new Error(`스킬 카테고리 DB를 읽을 수 없습니다. ${child_database.title}`);
      }

      const rows = await queryAllPages(database.data_sources[0].id, [
        { property: "표시 순서", direction: "ascending" },
      ]);

      return {
        id,
        title: child_database.title,
        description: database.description.map((item) => item.plain_text).join(""),
        items: rows.map(({ id, properties }) => ({ id, name: getTitle(properties) })),
      } satisfies SkillCategory;
    }));

    return { ...page.heading, categories };
  } catch (error) {
    console.error("[skills] Notion 스킬 카테고리를 불러오지 못했습니다.", error);
    return null;
  }
}
