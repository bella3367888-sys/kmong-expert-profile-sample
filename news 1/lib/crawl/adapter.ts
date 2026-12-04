import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";
import type { AgencySource } from "./agencies";

export interface ListItem {
  title: string;
  url: string;
  date: string | null;
  dept?: string;
}

export interface Detail {
  title: string | null;
  text: string;
  files: { name: string; url: string }[];
}

const DATE = /(20\d{2})\s*[-.\/년]\s*(\d{1,2})\s*[-.\/월]\s*(\d{1,2})/;
const DATE_SHORT = /(?<!\d)(\d{2})\.(\d{2})\.(\d{2})(?!\d)/;
const DATE_MD_TIME = /(?<!\d)(\d{2})-(\d{2}) \d{2}:\d{2}/;
const VOLATILE_PARAMS = ["page", "pageindex", "pageno", "cpage", "pg", "search", "keyword", "searchkeyword", "searchcnd", "searchwrd", "sch", "q"];

const ymd = (y: number, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null);

/** 2026-12-04, 2026.12.4, 2026년 12월 4일, 26.12.04, 12-04 10:30(올해) */
export function toDate(s: string, now = new Date()): string | null {
  let m = s.match(DATE);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = s.match(DATE_SHORT);
  if (m) return ymd(2000 + +m[1], +m[2], +m[3]);
  m = s.match(DATE_MD_TIME);
  if (m) return ymd(new Date(now.getTime() + 9 * 3600_000).getUTCFullYear(), +m[1], +m[2]);
  return null;
}

/** 같은 글인지 비교하려고 페이지·검색 관련 주소 조각을 뺀다. */
export function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (VOLATILE_PARAMS.includes(k.toLowerCase())) u.searchParams.delete(k);
    u.hash = "";
    return u.toString().replace(/\?$/, "");
  } catch {
    return url;
  }
}

function abs(href: string, base: string): string | null {
  if (!href || href.startsWith("#") || /^javascript:/i.test(href)) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

const TITLE_NOISE = /\s*(에 대한 글내용 보기\.?|새로운글|새글|새창열림)\s*$/;

function linkUrl(src: AgencySource, href: string, onclick: string, baseUrl: string): string | null {
  const js = (href + " " + onclick).match(/doBbsContentView\('(\d+)'/);
  if (js && src.viewTemplate) return src.viewTemplate.replace("{id}", js[1]);
  return abs(href, baseUrl);
}

function listMokpo($: cheerio.CheerioAPI, baseUrl: string): ListItem[] {
  return $("div.item").toArray().flatMap((it) => {
    const a = $(it).find("a.item_cont[href]").first();
    const h = $(it).find("h3").first();
    const d = $(it).find("dd.date").first();
    const url = abs(a.attr("href") ?? "", baseUrl);
    const date = toDate(d.text());
    if (!a.length || !h.length || !url || !date) return [];
    return [{ title: clean(h.text().replace("새로운글", "")), url, date }];
  });
}

function listEdu($: cheerio.CheerioAPI, baseUrl: string): ListItem[] {
  const out: ListItem[] = [];
  const seen = new Set<string>();
  $("a[href*='articleView.html?idxno=']").each((_, a) => {
    const url = abs($(a).attr("href") ?? "", baseUrl);
    const title = clean($(a).text());
    if (!url || seen.has(url) || title.length < 5) return;
    let box = $(a);
    let text = "";
    let date: string | null = null;
    for (let i = 0; i < 4; i++) {
      box = box.parent();
      if (!box.length) break;
      text = clean(box.text());
      if (text.length > 600) break;
      date = toDate(text);
      if (date) break;
    }
    if (!date) return;
    seen.add(url);
    const dept = text.slice(text.indexOf(title) + title.length).trim().split(/\s+/)[0] ?? "";
    out.push({ title, url, date, dept });
  });
  return out;
}

/** 게시판 목록. 안쪽 행(tr·li) 중 글 링크와 날짜가 함께 있는 것을 글로 본다. */
export function parseList(src: AgencySource, html: string, baseUrl: string): ListItem[] {
  const $ = cheerio.load(html);
  if (src.parser === "mokpo") return listMokpo($, baseUrl);
  if (src.parser === "edu") return listEdu($, baseUrl);
  const out: ListItem[] = [];
  const seen = new Set<string>();
  const rows = src.rowSelector ? $(src.rowSelector) : $("tr, li").filter((_, el) => $(el).find("tr, li").length === 0);
  rows.each((_, row) => {
    const $row = $(row);
    const text = clean($row.text());
    if (text.length > 500) return;
    const a = $row.find("a").toArray().find((x) => clean($(x).text()).length >= 4);
    if (!a) return;
    const linkText = clean($(a).text());
    const date = toDate(text.replace(linkText, ""));
    if (!date) return;
    const url = linkUrl(src, $(a).attr("href") ?? "", $(a).attr("onclick") ?? "", baseUrl);
    if (!url) return;
    const key = normalizeUrl(url);
    if (seen.has(key)) return;
    seen.add(key);
    const title = clean(($(a).attr("title") || linkText).replace(TITLE_NOISE, "")).replace(/^\[(기타|공고|안내|공지사항)\]\s*/, "");
    out.push({ title, url, date });
  });
  return out;
}

const DROP = "script, style, noscript, iframe, form, nav, header, footer, button, select, .open_type_box, .kogl, .file_attach, .board_button_list, .btn_area";

function textOf($: cheerio.CheerioAPI, el: AnyNode): string {
  const c = $(el).clone();
  c.find(DROP).remove();
  c.find("br").replaceWith("\n");
  c.find("p, div, li, tr").each((_, e) => {
    $(e).append("\n");
  });
  return c
    .text()
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter((l, i, arr) => l !== "" || (i > 0 && arr[i - 1] !== ""))
    .join("\n")
    .trim();
}

/** 본문이 들어 있을 가장 깊은 블록: 글자가 충분히 많고, 자식 하나가 대부분을 차지하지 않는 요소. */
function guessBody($: cheerio.CheerioAPI): Element | null {
  let best: Element | null = null;
  let bestLen = 0;
  $("#content, main, body").first().find("div, td, article, section").each((_, el) => {
    const $el = $(el);
    if ($el.is(DROP) || $el.closest(DROP).length) return;
    const len = clean($el.text()).length;
    if (len < 200) return;
    const kids = $el.children("div, td, article, section, table, tbody, tr").toArray();
    const dominated = kids.some((k) => clean($(k).text()).length >= len * 0.8);
    if (!dominated && len > bestLen) {
      best = el;
      bestLen = len;
    }
  });
  return best;
}

/** 여러 관공서 게시판에서 본문을 담는 칸 (전남포스트 수집기에서 확인) */
const BODY_SELECTORS = [".board_cont", "td.content", ".text_viewbox", "table.boardview", ".b_cont_description", ".b_content", ".BD_table table", ".board_view table",
  ".brdView .bbsCont", ".brdView", "#article-view-content-div", ".view_cont", ".bbs_view", ".board_view", ".view-content", ".viewCont", ".bd_view", ".tb_contents"];

const FILE_HREF = /down|file|attach|atch|getFile|fileView/i;
const FILE_NAME = /\.(hwp|hwpx|pdf|docx?|jpe?g|png|gif|zip|xlsx?)\b/i;

export function parseDetail(src: AgencySource, html: string, pageUrl: string): Detail {
  const $ = cheerio.load(html);
  let title: string | null = null;
  if (src.titleSelector) title = clean($(src.titleSelector).first().text()) || null;
  if (!title) {
    $("th").each((_, th) => {
      if (!title && clean($(th).text()) === "제목") title = clean($(th).next("td").text()) || null;
    });
  }
  if (!title) title = clean($("meta[property='og:title']").attr("content") ?? "") || clean(($("title").first().text() || "").split(/\s[<|>-]\s/)[0]) || null;
  const known = [src.bodySelector, ...BODY_SELECTORS].filter((x): x is string => Boolean(x))
    .map((sel) => $(sel).first().get(0))
    .find((el) => el && clean($(el).text()).length > 40);
  const bodyEl = known ?? guessBody($);
  const text = bodyEl ? textOf($, bodyEl) : "";
  const files: Detail["files"] = [];
  const seen = new Set<string>();
  $("a[href]").each((_, a) => {
    const href = $(a).attr("href") ?? "";
    if (!FILE_HREF.test(href)) return;
    const name = clean(($(a).attr("title") ?? "").replace(/\(새창(열림)?\)/g, "")) || clean($(a).text());
    const fileName = FILE_NAME.test(name) ? name : null;
    const url = abs(href, pageUrl);
    if (!url || !fileName || seen.has(url)) return;
    seen.add(url);
    files.push({ name: fileName.replace(/^(이미지|첨부파일|파일)\s+/, ""), url });
  });
  return { title, text, files };
}
