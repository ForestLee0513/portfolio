export interface PortfolioLink {
  label: string;
  href: string;
}

// GET (Notion) 포트폴리오 프로젝트
export interface PortfolioProject {
  id: string;
  category: string;
  name: string;
  org: string;
  role: string;
  period: string;
  summary: string;
  highlights: string[];
  stack: string[];
  links: PortfolioLink[];
  /** 인쇄용 조회에서 Notion 본문 섹션의 텍스트로 채운다. */
  challenge?: string;
  implementation?: string[];
  outcomes?: string[];
}

export interface PortfolioProjectDetail extends PortfolioProject {
  markdown: string;
}
