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
  /** 포트폴리오 PDF의 서비스 흐름 다이어그램에 쓰는 단계별 라벨. */
  flow?: string[];
  /** Notion 페이지 본문(블록)에 첨부된 스크린샷 — 인쇄용 조회에서 채워진다. */
  screenshots?: PortfolioScreenshot[];
}

export interface PortfolioScreenshot {
  url: string;
  caption: string;
}

export interface PortfolioProjectDetail extends PortfolioProject {
  markdown: string;
}
