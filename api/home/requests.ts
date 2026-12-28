import { isFullDatabase, type PageObjectResponse } from "@notionhq/client";
import { getPortfolioProjects } from "@/api/portfolio/requests";
import { getNotionCopyTable, getPageBlocks, getTitle, notionClient, pickDateRange, pickText, queryAllPages } from "@/lib/notion";

type HomeLink = { label: string; href: string };
type HomeCareerProject = { id: string; name: string; period: string; summary: string };

export interface HomeContent {
  intro?: {
    title: string;
    name: string;
    byline: string;
    summary: string;
    links: Array<HomeLink & { kind: "portfolio" | "contact" }>;
  };
  stats: Array<{ id: string; value: string; label: string; detail: string }>;
  highlights: Array<{ id: string; title: string; description: string }>;
  highlightsTitle: string;
  careerTitle: string;
  projectLinkLabel: string;
  career: Array<{
    id: string;
    company: string;
    period: string;
    employment: string;
    role: string;
    status: string;
    projects: HomeCareerProject[];
  }>;
  education?: { school: string; major: string; period: string; status: string; description: string };
  educationTitle: string;
  militaryTitle: string;
  militaryService: string;
  contact?: { title: string; description: string; link?: HomeLink };
}

const HOME_DATABASES = {
  intro: "소개",
  stats: "하이라이트",
  highlights: "주요 개발 경험",
  career: "경력",
  education: "학력",
  military: "병역 여부",
} as const;

function localLink(label: string, href: string): HomeLink | undefined {
  if (!label || !href.startsWith("/")) return undefined;
  const base = "https://home.invalid";
  try {
    if (new URL(href, base).origin === base) return { label, href };
  } catch {
    return undefined;
  }
}

function employmentInfo(properties: PageObjectResponse["properties"]) {
  const { start, end } = pickDateRange(properties, ["재직기간"]);
  const month = (date: string) => date.slice(0, 7).replace("-", ".");
  const status = properties["재직 상태"];

  return {
    period: start ? [month(start), end ? month(end) : ""].filter(Boolean).join(" - ") : "",
    status: start && !end && status?.type === "formula" && status.formula.type === "string"
      ? status.formula.string ?? ""
      : "",
  };
}

export async function getHomeContent(): Promise<HomeContent | null> {
  const pageId = process.env.NOTION_HOME_PAGE_ID;
  if (!pageId) return null;

  try {
    const blocks = await getPageBlocks(pageId);
    const databases = new Map(
      blocks.filter((block) => block.type === "child_database").map((block) => [block.child_database.title, block.id])
    );

    const copy = await getNotionCopyTable(blocks, "홈 화면 문구");
    const label = (key: string) => copy.get(key) ?? "";

    async function load(name: keyof typeof HOME_DATABASES) {
      const id = databases.get(HOME_DATABASES[name]);
      if (!id) return [];
      try {
        const database = await notionClient.databases.retrieve({ database_id: id });
        if (!isFullDatabase(database) || !database.data_sources[0]) return [];
        const sorts = name === "stats" || name === "highlights"
          ? [{ property: "표시 순서", direction: "ascending" as const }]
          : name === "career" ? [{ property: "재직기간", direction: "descending" as const }] : undefined;
        return await queryAllPages(database.data_sources[0].id, sorts);
      } catch (error) {
        console.error("[home] Notion DB를 불러오지 못했습니다.", HOME_DATABASES[name], error);
        return [];
      }
    }

    const [[intro], stats, highlights, jobs, [education], [military], projects] = await Promise.all([
      load("intro"), load("stats"), load("highlights"), load("career"), load("education"), load("military"),
      getPortfolioProjects(),
    ]);
    const projectsById = new Map(projects.map((project) => [project.id, project]));
    const career = jobs.map((job) => {
      const { properties } = job;
      const relation = properties["포트폴리오 연결"];
      const relatedProjects = relation?.type === "relation" ? relation.relation : [];
      return {
        id: job.id,
        company: getTitle(properties),
        ...employmentInfo(properties),
        employment: pickText(properties, ["고용 형태"]),
        role: pickText(properties, ["역할"]),
        projects: relatedProjects.flatMap(({ id }) => {
          const project = projectsById.get(id.replace(/-/g, ""));
          return project ? [{ id: project.id, name: project.name, period: project.period, summary: project.summary }] : [];
        }),
      };
    });

    const portfolioLink = localLink(label("포트폴리오 버튼"), label("포트폴리오 경로"));
    const coffeeChatLink = localLink(label("커피챗 버튼"), label("커피챗 경로"));
    const contactTitle = label("연락 제목");

    return {
      intro: intro ? {
        title: getTitle(intro.properties),
        name: label("이름"),
        byline: label("경력 소개"),
        summary: pickText(intro.properties, ["자기소개"]),
        links: [
          ...(portfolioLink ? [{ ...portfolioLink, kind: "portfolio" as const }] : []),
          ...(coffeeChatLink ? [{ ...coffeeChatLink, kind: "contact" as const }] : []),
        ],
      } : undefined,
      stats: stats.map(({ id, properties }) => ({
        id,
        value: getTitle(properties),
        label: pickText(properties, ["작업내용"]),
        detail: pickText(properties, ["처리과정"]),
      })),
      highlights: highlights.map(({ id, properties }) => ({
        id,
        title: getTitle(properties),
        description: pickText(properties, ["본문"]),
      })),
      highlightsTitle: label("주요 개발 경험 제목"),
      careerTitle: label("경력 제목"),
      projectLinkLabel: label("프로젝트 상세 링크"),
      career,
      education: education ? {
        school: getTitle(education.properties),
        major: pickText(education.properties, ["과"]),
        period: pickText(education.properties, ["재학기간"]),
        status: pickText(education.properties, ["졸업여부"]),
        description: pickText(education.properties, ["특이사항"]),
      } : undefined,
      educationTitle: label("학력 제목"),
      militaryTitle: label("병역 제목"),
      militaryService: military ? getTitle(military.properties) : "",
      contact: contactTitle ? {
        title: contactTitle,
        description: label("연락 본문"),
        link: localLink(label("연락 버튼"), label("연락 경로")),
      } : undefined,
    };
  } catch (error) {
    console.error("[home] Notion 홈 콘텐츠를 불러오지 못했습니다.", error);
    return null;
  }
}
