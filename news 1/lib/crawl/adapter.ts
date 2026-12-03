import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";
import type { AgencySource } from "./agencies";

export interface ListItem {
  title: string;
  url: string;
  date: string | null;
}

export interface Detail {
  title: string | null;
  text: string;
  files: { name: string; url: string }[];
}

const DATE = /(20\d{2})[-.\/년]\s?(\d{1,2})[-.\/월]\s?(\d{1,2})/;
const VOLATILE_PARAMS = ["page", "pageindex", "pageno", "cpage", "pg", "search", "keyword", "searchkeyword", "searchcnd", "searchwrd", "sch", "q"];

export function toDate(s: string): string | null {
  const m = s.match(DATE);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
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

/** 게시판 목록. 행(tr 또는 li) 안에 글 링크와 날짜가 함께 있는 것을 글로 본다. */
export function parseList(src: AgencySource, html: string, baseUrl: string): ListItem[] {
  const $ = cheerio.load(html);
  const rows = $(src.rowSelector ?? "table tbody tr, ul.board_list > li, .board_list li, .bbs_list li");
  const out: ListItem[] = [];
  const seen = new Set<string>();
  rows.each((_, row) => {
    const $row = $(row);
    const links = $row.find("a[href]").toArray().filter((a) => clean($(a).text()).length >= 4);
    if (!links.length) return;
    const a = links.sort((x, y) => clean($(y).text()).length - clean($(x).text()).length)[0];
    const url = abs($(a).attr("href") ?? "", baseUrl);
    if (!url) return;
    const date = toDate($row.text().replace(clean($(a).text()), ""));
    if (!date) return;
    const key = normalizeUrl(url);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ title: clean($(a).attr("title")?.replace(/ ?에 대한 글내용 보기\.?$/, "") || $(a).text()), url, date });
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

const FILE_HREF = /down|file|attach|atch/i;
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
  const bodyEl = (src.bodySelector ? $(src.bodySelector).first().get(0) : null) ?? guessBody($);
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
