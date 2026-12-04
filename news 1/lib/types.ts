export type ArticleKind = "press" | "critique" | "ad" | "people";
export type Length = "short" | "normal" | "long";

export interface Source {
  id: number;
  label: string;
  origin: "mail" | "upload" | "paste" | "web";
  mailUid?: number;
  fileName?: string;
  date: string | null;
  text: string;
  truncated: boolean;
  /** 원문 주소 (기관 홈페이지 글, 지적기사의 공식 기록) */
  url?: string;
}

export interface Photo {
  id: string;
  fileName: string;
  mime: string;
  path: string;
  caption?: string;
}

export type SentenceStatus = "ok" | "partial" | "unsupported";

export interface Sentence {
  text: string;
  sourceIds: number[];
  status?: SentenceStatus;
  note?: string;
}

export interface Draft {
  headline: string;
  subhead: string;
  lead: Sentence;
  body: Sentence[];
  checkItems: string[];
  /** 지적기사: 기관 질의서 */
  agencyQuestions?: string[];
  /** 지적기사: 추가 취재 목록 */
  followUps?: string[];
}

export interface Article {
  id: string;
  userId: string;
  kind: ArticleKind;
  agencyId: string | null;
  title: string;
  createdAt: string;
  length: Length;
  sources: Source[];
  photos: Photo[];
  draft: Draft | null;
  /** 무료 사용자의 "내 문체로 비교" 결과 */
  styleDraft?: Draft | null;
  /** 홍보기사 표시 문구 */
  label?: string;
  /** 보도자료 목록에서 만든 경우 그 항목 id */
  pressId?: string;
}

export type AgencyCategory = "행정" | "소방·안전" | "경찰·법조" | "금융" | "의료" | "노동" | "수산·해양" | "기타";

export interface Agency {
  id: string;
  name: string;
  category: AgencyCategory;
  senders: string[];
  aliases: string[];
}

export interface Settings {
  mailAddress: string;
  mailPassword: string;
  naverClientId: string;
  naverClientSecret: string;
  anthropicApiKey: string;
  byline: string;
  styleExamples: string[];
  inboxDays: number;
}
