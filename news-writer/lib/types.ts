export type ArticleKind = "press" | "critique" | "ad" | "people";
export type Length = "short" | "normal" | "long";

export interface Source {
  id: number;
  label: string;
  origin: "mail" | "upload" | "paste";
  mailUid?: number;
  fileName?: string;
  date: string | null;
  text: string;
  truncated: boolean;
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
}

export interface Article {
  id: string;
  kind: ArticleKind;
  agencyId: string | null;
  title: string;
  createdAt: string;
  length: Length;
  sources: Source[];
  photos: Photo[];
  draft: Draft | null;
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
