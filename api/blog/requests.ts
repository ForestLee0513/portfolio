import { isFullPage, type PageObjectResponse } from "@notionhq/client";

import {
  getCoverUrl,
  getDataSourceId,
  getTitle,
  notionClient,
  pickCheckbox,
  pickDate,
  pickMultiSelect,
  pickText,
  queryAllPages,
} from "@/lib/notion";
import { normalizeNotionMarkdown } from "@/lib/notion-markdown";
import { BLOG_PROPERTY_NAMES, NOTION_BLOG_DATABASE_ID } from "./constants";
import type { BlogPostDetail, BlogPostSummary } from "./types";

// requests.ts는 raw async 함수만 둔다 (queries.ts 없음).
// 글 목록/본문이 TanStack Query 캐시가 아니라 Next.js의 서버 컴포넌트 fetch로
// 렌더링되는 정적 콘텐츠라서 이 도메인은 client-state 레이어가 필요 없다.

function mapPageToSummary(page: PageObjectResponse): BlogPostSummary | null {
  if (!pickCheckbox(page.properties, BLOG_PROPERTY_NAMES.published, true)) return null;

  return {
    id: page.id.replace(/-/g, ""),
    title: getTitle(page.properties),
    description: pickText(page.properties, BLOG_PROPERTY_NAMES.description),
    date: pickDate(page.properties, BLOG_PROPERTY_NAMES.date),
    tags: pickMultiSelect(page.properties, BLOG_PROPERTY_NAMES.tags),
    cover: getCoverUrl(page),
  };
}

export async function getBlogPosts(): Promise<BlogPostSummary[]> {
  try {
    const dataSourceId = await getDataSourceId(NOTION_BLOG_DATABASE_ID);
    if (!dataSourceId) return [];

    // Notion 웹 UI의 뷰 정렬은 그 뷰에만 저장되는 값이라 API 조회에는 반영되지 않아,
    // 쿼리 시점에 sorts로 명시해 최신 글이 먼저 오는 상태로 받아온다.
    const pages = await queryAllPages(dataSourceId, [
      { property: BLOG_PROPERTY_NAMES.date[0], direction: "descending" },
    ]);
    return pages.map(mapPageToSummary).filter((post): post is BlogPostSummary => Boolean(post));
  } catch (error) {
    // NOTION_API_KEY 미설정, 데이터베이스 미공유 등으로 실패해도 화면은 빈 목록으로 정상 렌더링한다.
    console.error("[blog] Notion 게시글 목록을 불러오지 못했습니다.", error);
    return [];
  }
}

export async function getBlogPost(id: string): Promise<BlogPostDetail | null> {
  try {
    const pageId = id.replace(/-/g, "");

    const page = await notionClient.pages.retrieve({ page_id: pageId }).catch(() => null);
    if (!page || !isFullPage(page)) return null;

    const summary = mapPageToSummary(page);
    if (!summary) return null;

    const { markdown } = await notionClient.pages.retrieveMarkdown({ page_id: pageId });

    return { ...summary, markdown: normalizeNotionMarkdown(markdown) };
  } catch (error) {
    console.error("[blog] Notion 게시글을 불러오지 못했습니다.", error);
    return null;
  }
}
