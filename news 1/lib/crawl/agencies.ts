import type { Region } from "../regions";

export type AgencyCategory = "행정" | "의회" | "교육" | "소방·안전" | "경찰·해경" | "법원·검찰·교정" | "노동" | "해양수산" | "선거";

/**
 * 수집 대상 기관. 게시판 주소는 전남포스트(News-1) 수집기에서 실제로 확인한 것을 옮겼다.
 * 게시판 모양은 lib/crawl/adapter.ts의 공용 규칙으로 읽고, 다른 곳만 parser/selector를 적는다.
 */
export interface AgencySource {
  code: string;
  name: string;
  region: Region;
  category: AgencyCategory;
  listUrl: string;
  /** 같은 기관의 다른 게시판(공지 등) */
  extraUrls?: string[];
  /** 제목에 이 정규식이 있는 글만 / 있으면 뺌 */
  includeTitle?: string;
  excludeTitle?: string;
  /** 게시판 모양이 다른 곳 */
  parser?: "mokpo" | "edu";
  /** 자바스크립트 링크(doBbsContentView)를 보기 주소로 바꿀 틀. {id} 자리에 글 번호 */
  viewTemplate?: string;
  verified: boolean;
  enabledByDefault: boolean;
  note?: string;
  rowSelector?: string;
  bodySelector?: string;
  titleSelector?: string;
}

type Opt = Partial<Omit<AgencySource, "code" | "name" | "region" | "category" | "listUrl">>;

/** 전남포스트 수집기에서 접속·구조를 확인한 곳: 기본으로 켠다. */
function src(code: string, name: string, region: Region, category: AgencyCategory, listUrl: string, extra: Opt = {}): AgencySource {
  return { code, name, region, category, listUrl, verified: true, enabledByDefault: true, ...extra };
}

const OVERSEAS_BLOCKED = { note: "해외 서버에서는 접속이 막혀 있어요. 국내 PC·서버에서는 수집돼요." };

export const AGENCY_SOURCES: AgencySource[] = [
  // ── 출입처 19곳 ──
  src("mokpo", "목포시청", "목포", "행정", "https://www.mokpo.go.kr/www/mokpo_news/press_release/report_material", { parser: "mokpo" }),
  src("muan", "무안군청", "무안", "행정", "https://www.muan.go.kr/www/openmuan/new/report", { bodySelector: ".board_cont", titleSelector: ".news_tit h3" }),
  src("shinan", "신안군청", "신안", "행정", "https://www.shinan.go.kr/home/www/openinfo/participation_07/participation_07_03/page.wscms", { bodySelector: "td.content" }),
  src("jeonnam", "전남광주통합특별시청", "전남(광역)", "행정", "https://www.jeonnam-gwangju.go.kr/boardList.do?pageId=jngj22&boardId=JG_0000000003", { excludeTitle: "소방" }),
  src("jnfire", "전남소방본부", "전남(광역)", "소방·안전", "https://www.jeonnam-gwangju.go.kr/boardList.do?pageId=jngj22&boardId=JG_0000000003", { includeTitle: "소방" }),
  src("jne", "전남광주교육청", "전남(광역)", "교육", "https://www.jngjedu.kr/news/articleList.html?view_type=sm", {
    parser: "edu", extraUrls: ["https://www.jngjedu.kr/news/articleList.html?page=2&view_type=sm"],
  }),
  src("mokpo-police", "목포경찰서", "목포", "경찰·해경", "https://www.jnpolice.go.kr/?pid=MKP0302", { extraUrls: ["https://www.jnpolice.go.kr/?pid=MKP0301"] }),
  src("muan-police", "무안경찰서", "무안", "경찰·해경", "https://www.jnpolice.go.kr/?pid=MAP0302", { extraUrls: ["https://www.jnpolice.go.kr/?pid=MAP0301"] }),
  src("shinan-police", "신안경찰서", "신안", "경찰·해경", "https://www.jnpolice.go.kr/?pid=SAP0302", { extraUrls: ["https://www.jnpolice.go.kr/?pid=SAP0301"] }),
  src("jnpolice", "전남경찰청", "전남(광역)", "경찰·해경", "https://www.jnpolice.go.kr/?pid=AP0302", { extraUrls: ["https://www.jnpolice.go.kr/?pid=AP0301"] }),
  src("mokpo-cg", "목포해양경찰서", "목포", "경찰·해경", "https://kcg.go.kr/mokpocgs/na/ntt/selectNttList.do?mi=2162&bbsId=195", {
    extraUrls: ["https://kcg.go.kr/mokpocgs/na/ntt/selectNttList.do?mi=2159&bbsId=192"],
  }),
  src("wrcg", "서해지방해양경찰청", "전남(광역)", "경찰·해경", "https://www.kcg.go.kr/seohaecgh/na/ntt/selectNttList.do?mi=2766&bbsId=304", {
    extraUrls: ["https://www.kcg.go.kr/seohaecgh/na/ntt/selectNttList.do?mi=2763&bbsId=301"],
  }),
  src("kcgdepot", "서해정비창(해경정비창)", "목포", "경찰·해경", "https://www.kcg.go.kr/mcmkcg/na/ntt/selectNttList.do?mi=5246&bbsId=1107", {
    extraUrls: ["https://www.kcg.go.kr/mcmkcg/na/ntt/selectNttList.do?mi=2544&bbsId=205"],
  }),
  src("mokpo-pros", "목포지청(공소청)", "목포", "법원·검찰·교정", "https://www.spo.go.kr/site/mokpo/ex/board/List.do?cbIdx=1401", {
    viewTemplate: "https://www.spo.go.kr/site/mokpo/ex/board/View.do?cbIdx=1401&bcIdx={id}",
  }),
  src("mokpo-court", "광주지법 목포지원", "목포", "법원·검찰·교정", "https://gwangju.scourt.go.kr/dcboard/new/DcNewsListAction.work?gubun=41", {
    extraUrls: ["https://gwangju.scourt.go.kr/dcboard/new/DcNewsListAction.work?gubun=44"],
  }),
  src("mokpo-prison", "목포교도소", "목포", "법원·검찰·교정", "https://www.moj.go.kr/bbs/corrections/39/artclList.do", { includeTitle: "목포" }),
  src("nec-jn", "선관위(전남광주·목포·무안·신안)", "전남(광역)", "선거", "https://jg.nec.go.kr/jg/bbs/B0000268/list.do?menuNo=2000642"),
  src("moel-mokpo", "고용노동부 목포지청", "목포", "노동", "https://moel.go.kr/local/mokpo/news/reportexplan/list.do", {
    extraUrls: ["https://moel.go.kr/local/mokpo/news/notice/noticeList.do"],
  }),
  src("mof-mokpo", "목포지방해양수산청", "목포", "해양수산", "https://mokpo.mof.go.kr/ko/board.do?menuIdx=1316"),

  // ── 서남부권 시·군 ──
  src("yeongam", "영암군청", "영암", "행정", "https://www.yeongam.go.kr/home/www/open_information/yeongam_news/bodo"),
  src("haenam", "해남군청", "해남", "행정", "https://www.haenam.go.kr/planweb/board/list.9is?pBoardId=BBSMSTR_000000000131"),
  src("gangjin", "강진군청", "강진", "행정", "https://www.gangjin.go.kr/www/government/press", OVERSEAS_BLOCKED),
  src("jangheung", "장흥군청", "장흥", "행정", "https://www.jangheung.go.kr/www/organization/news/jh_news"),
  src("jindo", "진도군청", "진도", "행정", "https://www.jindo.go.kr/home/board/B0016.cs?m=626"),
  src("wando", "완도군청", "완도", "행정", "https://www.wando.go.kr/wando/sub.cs?m=1023&pBoardId=BBSMSTR_000000000036"),
  src("hampyeong", "함평군청", "함평", "행정", "https://www.hampyeong.go.kr/boardList.do?pageId=www275&boardId=NEWS"),
  src("yeonggwang", "영광군청", "영광", "행정", "https://www.yeonggwang.go.kr/bbs/?b_id=news_data&site=headquarter_new&mn=9056"),

  // ── 전남 그 밖의 시·군 ──
  src("naju", "나주시청", "나주", "행정", "https://www.naju.go.kr/www/administration/reporting/coverage"),
  src("hwasun", "화순군청", "화순", "행정", "https://www.hwasun.go.kr/gallery.do?S=S01&M=020101000000&b_code=0000000001", OVERSEAS_BLOCKED),
  src("jangseong", "장성군청", "장성", "행정", "https://www.jangseong.go.kr/home/www/news/jangseong/bodo", OVERSEAS_BLOCKED),
  src("damyang", "담양군청", "담양", "행정", "https://www.damyang.go.kr/board/list?boardId=BBS_0000007&domainId=DOM_0000001&contentsSid=12&menuCd=DOM_000000190001005001"),
  src("gokseong", "곡성군청", "곡성", "행정", "https://www.gokseong.go.kr/kr/board/list.do?bbsId=BBS_000000000000151&menuNo=102001002000"),
  src("gurye", "구례군청", "구례", "행정", "https://www.gurye.go.kr/board/list.do?bbsId=BBS_0000000000000300&menuNo=115004006000"),
  src("boseong", "보성군청", "보성", "행정", "https://www.boseong.go.kr/www/open_administration/city_news/press_release"),
  src("goheung", "고흥군청", "고흥", "행정", "https://www.goheung.go.kr/boardList.do?pageId=www102&boardId=BD_00025"),
  src("suncheon", "순천시청", "순천", "행정", "https://www.suncheon.go.kr/kr/news/0006/0001/"),
  src("yeosu", "여수시청", "여수", "행정", "https://www.yeosu.go.kr/www/govt/news/release/press"),
  src("gwangyang", "광양시청", "광양", "행정", "https://gwangyang.go.kr/board.es?bid=0057&mid=a11007000000"),
];

export function sourceByCode(code: string): AgencySource | undefined {
  return AGENCY_SOURCES.find((a) => a.code === code);
}
