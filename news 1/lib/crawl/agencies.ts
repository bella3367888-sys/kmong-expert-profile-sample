import type { Region } from "../regions";

export type AgencyCategory = "행정" | "의회" | "교육" | "소방·안전" | "경찰·해경" | "법원·검찰·교정" | "노동" | "해양수산" | "선거";

/**
 * 수집 대상 기관. 게시판 구조는 lib/crawl/adapter.ts의 공용 규칙으로 읽고,
 * 규칙으로 안 되는 곳만 selector를 따로 적는다.
 * verified: 실제 게시판 HTML로 확인함(테스트 견본 있음). false인 곳은 국내 서버에서 주소·구조를 확인한 뒤 켠다.
 */
export interface AgencySource {
  code: string;
  name: string;
  region: Region;
  category: AgencyCategory;
  listUrl: string;
  verified: boolean;
  enabledByDefault: boolean;
  note?: string;
  /** 공용 규칙이 안 맞을 때만 */
  rowSelector?: string;
  bodySelector?: string;
  titleSelector?: string;
}

const CHECK = "국내 서버에서 게시판 주소·구조 확인 필요 (해외 접속 차단으로 미확인)";

function src(code: string, name: string, region: Region, category: AgencyCategory, listUrl: string, verified = false, extra: Partial<AgencySource> = {}): AgencySource {
  return { code, name, region, category, listUrl, verified, enabledByDefault: verified, ...(verified ? {} : { note: CHECK }), ...extra };
}

export const AGENCY_SOURCES: AgencySource[] = [
  // 확인 완료
  src("muan", "무안군청", "무안", "행정", "https://www.muan.go.kr/www/openmuan/new/report", true, { bodySelector: ".board_cont", titleSelector: ".news_tit h3" }),
  src("shinan", "신안군청", "신안", "행정", "https://www.shinan.go.kr/home/www/openinfo/participation_07/participation_07_03/page.wscms", true, { bodySelector: "td.content" }),

  // 광역
  src("jeonnam", "전남광주통합특별시청", "전남(광역)", "행정", "https://www.jeonnam.go.kr/M7124/boardList.do?menuId=jeonnam0201000000"),
  src("jnassembly", "전남도의회", "전남(광역)", "의회", "https://www.jnassembly.go.kr/board/list.do?boardId=press"),
  src("jne", "전남광주교육청", "전남(광역)", "교육", "https://www.jne.go.kr/main/na/ntt/selectNttList.do?mi=265&bbsId=117"),
  src("jnfire", "소방본부", "전남(광역)", "소방·안전", "https://fire.jeonnam.go.kr/"),
  src("jnpolice", "전남경찰청", "전남(광역)", "경찰·해경", "https://www.jnpolice.go.kr/"),
  src("wrcg", "서해지방해양경찰청", "전남(광역)", "경찰·해경", "https://www.kcg.go.kr/wrcg/main.do"),
  src("kcgdepot", "해양경찰정비창", "목포", "경찰·해경", "https://www.kcg.go.kr/kcgdepot/main.do"),
  src("nec-jn", "선거관리위원회(전남)", "전남(광역)", "선거", "https://jn.nec.go.kr/"),

  // 목포
  src("mokpo", "목포시청", "목포", "행정", "https://www.mokpo.go.kr/www/mokpo_news/press_release"),
  src("mokpo-police", "목포경찰서", "목포", "경찰·해경", "https://www.jnpolice.go.kr/mokpo/"),
  src("mokpo-cg", "목포해양경찰서", "목포", "경찰·해경", "https://www.kcg.go.kr/mokpocgs/main.do"),
  src("mokpo-fire", "목포소방서", "목포", "소방·안전", "https://fire.jeonnam.go.kr/mokpo/"),
  src("mokpo-pros", "목포지청(공소청)", "목포", "법원·검찰·교정", "https://www.spo.go.kr/site/mokpo/main.do"),
  src("mokpo-court", "광주지방법원 목포지원", "목포", "법원·검찰·교정", "https://gwangju.scourt.go.kr/mokpo/"),
  src("mokpo-prison", "목포교도소", "목포", "법원·검찰·교정", "https://www.corrections.go.kr/mokpo/"),
  src("moel-mokpo", "광주지방고용노동청 목포지청", "목포", "노동", "https://www.moel.go.kr/local/mokpo/"),
  src("mof-mokpo", "목포지방해양수산청", "목포", "해양수산", "https://mokpo.mof.go.kr/"),

  // 무안·신안 치안
  src("muan-police", "무안경찰서", "무안", "경찰·해경", "https://www.jnpolice.go.kr/muan/"),
  src("shinan-police", "신안경찰서", "신안", "경찰·해경", "https://www.jnpolice.go.kr/shinan/"),

  // 서남부권 시·군
  src("yeongam", "영암군청", "영암", "행정", "https://www.yeongam.go.kr/"),
  src("haenam", "해남군청", "해남", "행정", "https://www.haenam.go.kr/"),
  src("gangjin", "강진군청", "강진", "행정", "https://www.gangjin.go.kr/"),
  src("jangheung", "장흥군청", "장흥", "행정", "https://www.jangheung.go.kr/"),
  src("jindo", "진도군청", "진도", "행정", "https://www.jindo.go.kr/"),
  src("wando", "완도군청", "완도", "행정", "https://www.wando.go.kr/"),
  src("hampyeong", "함평군청", "함평", "행정", "https://www.hampyeong.go.kr/"),
  src("yeonggwang", "영광군청", "영광", "행정", "https://www.yeonggwang.go.kr/"),
];

export function sourceByCode(code: string): AgencySource | undefined {
  return AGENCY_SOURCES.find((a) => a.code === code);
}
