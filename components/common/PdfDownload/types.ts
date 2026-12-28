import type { PortfolioProject } from "@/api/portfolio/types";

export type PdfDocumentType = "resume" | "career";

export interface PdfPrintJob {
  type: PdfDocumentType;
  projects: PortfolioProject[];
}

export interface PdfDownloadContextValue {
  downloadResume: () => void;
  downloadCareer: () => void;
  /** 현재 준비·인쇄 중인 문서 종류. 데이터 로딩 시작부터 인쇄 완료(afterprint)까지 유지된다. */
  loadingType: PdfDocumentType | null;
}
