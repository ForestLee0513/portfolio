import { cache } from "react";
import { isFullPage, type PageObjectResponse } from "@notionhq/client";

import {
  getDataSourceId,
  getPageBlocks,
  getTitle,
  notionClient,
  pickCheckbox,
  pickDateRange,
  pickLinks,
  pickMultiSelect,
  pickText,
  pickTextLines,
  queryAllPages,
} from "@/lib/notion";
import { normalizeNotionMarkdown } from "@/lib/notion-markdown";
import { NOTION_PORTFOLIO_DATABASE_ID, PORTFOLIO_PROPERTY_NAMES } from "./constants";
import type { PortfolioProject, PortfolioProjectDetail } from "./types";

// requests.ts는 raw async 함수만 둔다 (queries.ts 없음) — 블로그 도메인과 같은 이유로
// 정적 콘텐츠를 서버 컴포넌트 fetch로 렌더링하기 때문에 client-state 레이어가 필요 없다.

// Notion date 속성의 ISO 날짜("2026-04-01")를 화면 표기("2026.04")로 변환한다.
function formatYearMonth(iso: string): string {
  const [year, month] = iso.split("-");
  return `${year}.${month}`;
}

// 종료일이 없으면(=end null) 진행중인 프로젝트로 표기한다.
function formatPeriod(start: string | null, end: string | null): string {
  if (!start) return "";
  return end ? `${formatYearMonth(start)} - ${formatYearMonth(end)}` : `${formatYearMonth(start)} - 진행중`;
}

function isPublished(page: PageObjectResponse): boolean {
  return pickCheckbox(page.properties, PORTFOLIO_PROPERTY_NAMES.published, true);
}

function mapPageToProject(page: PageObjectResponse): PortfolioProject {
  const { start, end } = pickDateRange(page.properties, PORTFOLIO_PROPERTY_NAMES.period);

  const project = {
    id: page.id.replace(/-/g, ""),
    name: getTitle(page.properties),
    category: pickText(page.properties, PORTFOLIO_PROPERTY_NAMES.category),
    org: pickText(page.properties, PORTFOLIO_PROPERTY_NAMES.org),
    role: pickText(page.properties, PORTFOLIO_PROPERTY_NAMES.role),
    period: formatPeriod(start, end),
    summary: pickText(page.properties, PORTFOLIO_PROPERTY_NAMES.summary),
    highlights: pickTextLines(page.properties, PORTFOLIO_PROPERTY_NAMES.highlights),
    outcomes: pickTextLines(page.properties, PORTFOLIO_PROPERTY_NAMES.outcomes),
    flow: pickTextLines(page.properties, PORTFOLIO_PROPERTY_NAMES.flow),
    stack: pickMultiSelect(page.properties, PORTFOLIO_PROPERTY_NAMES.stack),
    links: pickLinks(page.properties, PORTFOLIO_PROPERTY_NAMES.links),
  };

  return project;
}

export async function getPortfolioProjects(): Promise<PortfolioProject[]> {
  try {
    const dataSourceId = await getDataSourceId(NOTION_PORTFOLIO_DATABASE_ID);
    if (!dataSourceId) return [];

    // 별도 순서 속성 없이, Notion 쿼리 자체에 Period(date) 내림차순 정렬을 요청해
    // 최신 프로젝트가 먼저 오는 상태로 받아온다. (Notion 웹 UI의 뷰 정렬은 그 뷰에만
    // 저장되는 값이라 API 조회에는 반영되지 않아, sorts 파라미터로 명시해야 한다.)
    const pages = await queryAllPages(dataSourceId, [
      { property: PORTFOLIO_PROPERTY_NAMES.period[0], direction: "descending" },
    ]);
    return pages.filter(isPublished).map(mapPageToProject);
  } catch (error) {
    console.error("[portfolio] Notion 프로젝트 목록을 불러오지 못했습니다.", error);
    return [];
  }
}

async function getPortfolioPrintContent(pageId: string) {
  const blocks = await getPageBlocks(pageId);
  const sections = {
    "해결 과제": [] as string[],
    "담당 업무 · 구현": [] as string[],
  };
  const screenshots: NonNullable<PortfolioProject["screenshots"]> = [];
  let section: string[] | undefined;

  for (const block of blocks) {
    if (block.type === "image") {
      const { image } = block;
      screenshots.push({
        url: image.type === "external" ? image.external.url : image.file.url,
        caption: image.caption.map((item) => item.plain_text).join(""),
      });
      continue;
    }

    if (block.type === "heading_1" || block.type === "heading_2") {
      const heading = block.type === "heading_1" ? block.heading_1 : block.heading_2;
      const title = heading.rich_text.map((item) => item.plain_text).join("").trim();
      section = title === "해결 과제" || title === "담당 업무 · 구현" ? sections[title] : undefined;
      continue;
    }
    if (!section) continue;

    const textBlock =
      block.type === "paragraph" ? block.paragraph :
      block.type === "bulleted_list_item" ? block.bulleted_list_item :
      block.type === "numbered_list_item" ? block.numbered_list_item :
      block.type === "heading_3" ? block.heading_3 :
      block.type === "quote" ? block.quote : undefined;
    const text = textBlock?.rich_text.map((item) => item.plain_text).join("").trim();
    if (text) section.push(text);
  }

  return {
    challenge: sections["해결 과제"].join("\n\n"),
    implementation: sections["담당 업무 · 구현"],
    screenshots,
  };
}

// 목록은 속성만 읽고, 인쇄 요청에서만 두 섹션과 스크린샷을 본문에서 가져온다.
export async function getPortfolioProjectsForPrint(): Promise<PortfolioProject[]> {
  const projects = await getPortfolioProjects();
  return Promise.all(
    projects.map(async (project) => {
      try {
        return { ...project, ...await getPortfolioPrintContent(project.id) };
      } catch (error) {
        console.error("[portfolio] 인쇄용 Notion 본문을 불러오지 못했습니다.", project.id, error);
        return project;
      }
    })
  );
}

const getReferenceTitle = cache(async (id: string) => {
  try {
    const page = await notionClient.pages.retrieve({ page_id: id });
    if (isFullPage(page)) return getTitle(page.properties);
  } catch {
    return undefined;
  }
});

async function resolvePageMentions(markdown: string): Promise<string> {
  const pattern = /<mention-page url="([^"]+)"\s*\/>/g;
  const urls = [...new Set(Array.from(markdown.matchAll(pattern), ([, url]) => url))];
  const titles = new Map(await Promise.all(urls.map(async (url) => {
    const id = url.split(/[/?#]/).map((part) => part.replace(/-/g, "")).find((part) => /^[a-f0-9]{32}$/i.test(part));
    return [url, id ? await getReferenceTitle(id.toLowerCase()) : undefined] as const;
  })));

  return markdown.replace(pattern, (tag, url: string) => {
    const title = titles.get(url);
    if (!title) return tag;
    const text = title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `<mention-page url="${url}">${text}</mention-page>`;
  });
}

export const getPortfolioProject = cache(async (id: string): Promise<PortfolioProjectDetail | null> => {
  try {
    const pageId = id.replace(/-/g, "");
    if (!/^[a-f0-9]{32}$/i.test(pageId)) return null;

    const page = await notionClient.pages.retrieve({ page_id: pageId });
    if (!isFullPage(page)) return null;

    if (!isPublished(page)) return null;

    const project = mapPageToProject(page);
    const { markdown } = await notionClient.pages.retrieveMarkdown({ page_id: page.id });
    return { ...project, markdown: normalizeNotionMarkdown(await resolvePageMentions(markdown)) };
  } catch (error) {
    console.error("[portfolio] Notion 프로젝트를 불러오지 못했습니다.", error);
    return null;
  }
});
