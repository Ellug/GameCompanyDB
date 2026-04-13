export const GAMEJOB_BASE_URL = "https://gamejob.co.kr";
export const GAMEJOB_COMPANY_LIST_URL = `${GAMEJOB_BASE_URL}/Company/list`;
export const GAMEJOB_JOB_LIST_URL = `${GAMEJOB_BASE_URL}/Recruit/joblist?menucode=searchtot&searchstring=&searchtype=all`;

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const TECH_TERMS = [
  "addressable",
  "ugui",
  "객체지향",
  "oop",
  "unity",
  "유니티",
  "c#",
  "scriptableobject",
  "unirx",
  "unitask",
  "dots",
  "urp",
  "shader",
  "git",
  "jenkins",
  "lua",
  "photon",
  "spine",
  "최적화",
  "메모리",
  "네트워크",
];

export function normalizeWhitespace(text) {
  return String(text ?? "").replace(/\s+/g, " ").trim();
}

export function normalizeCompanyName(name) {
  return String(name ?? "")
    .replace(/\(\s*주\s*\)/g, "")
    .replace(/주식회사/g, "")
    .replace(/㈜/g, "")
    .replace(/\s+/g, "")
    .trim()
    .toLowerCase();
}

export function normalizeCareer(career) {
  return normalizeWhitespace(String(career ?? "").replace(/경력\s*무관/g, "무관"));
}

export function normalizeDeadline(deadline) {
  const raw = normalizeWhitespace(deadline);
  if (!raw) return "";
  if (raw.includes("채용시")) return "채용시";
  if (raw.includes("상시")) return "상시";
  return raw;
}

export function unique(values) {
  const seen = new Set();
  const result = [];
  for (const value of values) {
    const text = normalizeWhitespace(value);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(text);
  }
  return result;
}

export function decodeHtml(value) {
  return String(value ?? "")
    .replace(/&nbsp;/g, " ")
    .replace(/&#183;/g, "·")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10)));
}

export function stripTags(html) {
  return decodeHtml(String(html ?? "").replace(/<[^>]*>/g, " "));
}

export class GamejobClient {
  constructor() {
    this.cookieJar = "";
  }

  mergeCookieJar(setCookieValues) {
    const cookieMap = new Map();

    if (this.cookieJar) {
      for (const token of this.cookieJar.split(";")) {
        const [rawName, ...rest] = token.trim().split("=");
        if (!rawName || rest.length === 0) continue;
        cookieMap.set(rawName, `${rawName}=${rest.join("=")}`);
      }
    }

    for (const entry of setCookieValues) {
      const first = String(entry ?? "").split(";")[0].trim();
      if (!first || !first.includes("=")) continue;
      const name = first.split("=")[0];
      cookieMap.set(name, first);
    }

    this.cookieJar = [...cookieMap.values()].join("; ");
  }

  async requestText(url, options = {}) {
    const { method = "GET", data = null, ajax = false, referer = "" } = options;
    const headers = {
      "user-agent": USER_AGENT,
    };

    if (this.cookieJar) {
      headers.cookie = this.cookieJar;
    }
    if (ajax) {
      headers["x-requested-with"] = "XMLHttpRequest";
    }
    if (referer) {
      headers.referer = referer;
    }

    let body = undefined;
    if (method.toUpperCase() === "POST" && data && typeof data === "object") {
      headers["content-type"] = "application/x-www-form-urlencoded; charset=UTF-8";
      body = new URLSearchParams(data).toString();
    }

    const response = await fetch(url, {
      method,
      headers,
      body,
    });

    const setCookieValues = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    if (setCookieValues.length > 0) {
      this.mergeCookieJar(setCookieValues);
    }

    if (!response.ok) {
      throw new Error(`Request failed: ${method} ${url} (${response.status})`);
    }

    return response.text();
  }
}

export function parseCompanyListCandidates(html) {
  const listItems = [...String(html ?? "").matchAll(/<li class="item">([\s\S]*?)<\/li>/gi)];
  const candidates = [];
  const seenIds = new Set();

  for (const item of listItems) {
    const block = item[1];
    const idMatch = block.match(/\/Company\/Detail\?M=(\d+)/i);
    const nameMatch = block.match(/<strong class="company">([\s\S]*?)<\/strong>/i);
    if (!idMatch || !nameMatch) continue;

    const companyId = idMatch[1];
    if (seenIds.has(companyId)) continue;
    seenIds.add(companyId);

    const rawName = normalizeWhitespace(stripTags(nameMatch[1]));
    const descBlock = block.match(/<div class="desc">([\s\S]*?)<\/div>/i)?.[1] ?? "";
    const descPairs = [...descBlock.matchAll(/<span>\s*([^<]+?)\s*<em>([\s\S]*?)<\/em>\s*<\/span>/gi)];

    let employeeCount = "";
    let revenue = "";
    for (const pair of descPairs) {
      const label = normalizeWhitespace(stripTags(pair[1]));
      const value = normalizeWhitespace(stripTags(pair[2]));
      if (label.includes("사원수")) employeeCount = value;
      if (label.includes("매출액")) revenue = value;
    }

    candidates.push({
      companyId,
      companyName: rawName,
      normalizedName: normalizeCompanyName(rawName),
      employeeCount,
      revenue,
    });
  }

  return candidates;
}

export function parseCompanyAddress(detailHtml) {
  const match = String(detailHtml ?? "").match(
    /<dt class="tit">\s*회사위치\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/i,
  );
  if (!match) return "";

  const addressHtml = match[1].replace(/<span class="homepage">[\s\S]*$/i, "");
  return normalizeWhitespace(stripTags(addressHtml)).replace(/\s*\.\s*$/, "");
}

export function parseJobRows(html) {
  const rows = [];
  const rowRegex = /<tr>([\s\S]*?)<\/tr>/gi;
  let rowMatch;

  while ((rowMatch = rowRegex.exec(String(html ?? ""))) !== null) {
    const rowHtml = rowMatch[1];
    if (!rowHtml.includes("/Recruit/GI_Read/View?GI_No=")) continue;

    const companyMatch = rowHtml.match(/<div class="company[\s\S]*?<strong>([\s\S]*?)<\/strong>/i);
    const linkMatch = rowHtml.match(
      /<a href="(\/Recruit\/GI_Read\/View\?GI_No=\d+)[^"]*"[^>]*>\s*<strong>([\s\S]*?)<\/strong>/i,
    );
    const dateMatch = rowHtml.match(/<span class="date">([\s\S]*?)<\/span>/i);
    const infoBlockMatch = rowHtml.match(/<p class="info">([\s\S]*?)<\/p>/i);

    if (!companyMatch || !linkMatch) continue;

    const infoSpans = infoBlockMatch
      ? [...infoBlockMatch[1].matchAll(/<span>([\s\S]*?)<\/span>/gi)].map((item) =>
          normalizeWhitespace(stripTags(item[1])),
        )
      : [];

    rows.push({
      companyName: normalizeWhitespace(stripTags(companyMatch[1])),
      title: normalizeWhitespace(stripTags(linkMatch[2])),
      link: `${GAMEJOB_BASE_URL}${linkMatch[1]}`,
      career: infoSpans[0] ?? "",
      deadline: normalizeWhitespace(stripTags(dateMatch?.[1] ?? "")),
    });
  }

  return rows;
}

export function parseKeywordsFromJobDetail(html) {
  const keywordMatch = String(html ?? "").match(
    /<dt[^>]*>\s*키워드\s*<\/dt>[\s\S]*?<dd[^>]*class="recruit-data-text"[^>]*>([\s\S]*?)<\/dd>/i,
  );

  const fromKeywordField = keywordMatch
    ? normalizeWhitespace(stripTags(keywordMatch[1]))
        .split(",")
        .map((item) => normalizeWhitespace(item))
        .filter(Boolean)
    : [];

  const plain = normalizeWhitespace(stripTags(html)).toLowerCase();
  const fromTerms = [];
  for (const term of TECH_TERMS) {
    if (!plain.includes(term.toLowerCase())) continue;

    if (term === "unity") fromTerms.push("Unity");
    else if (term === "ugui") fromTerms.push("uGUI");
    else if (term === "oop") fromTerms.push("객체지향");
    else if (term === "c#") fromTerms.push("C#");
    else fromTerms.push(term);
  }

  return unique([...fromKeywordField, ...fromTerms]).filter((value) => value.length <= 30).slice(0, 12);
}

export function shouldIncludeJob(jobScope, row, detailPlainText) {
  const title = String(row?.title ?? "");
  const plain = String(detailPlainText ?? "");
  const hasClient = /(클라이언트|client)/i.test(title) || /(클라이언트|client)/i.test(plain);
  const hasUnity = /(유니티|unity)/i.test(title) || /(유니티|unity)/i.test(plain);

  if (jobScope === "all") return true;
  if (jobScope === "client") return hasClient;
  return hasClient && hasUnity;
}

export function toUniqueJobKey(baseTitle, recruitmentMap) {
  const title = normalizeWhitespace(baseTitle) || "채용공고";
  if (!Object.prototype.hasOwnProperty.call(recruitmentMap, title)) {
    return title;
  }

  let suffix = 2;
  let candidate = `${title} (${suffix})`;
  while (Object.prototype.hasOwnProperty.call(recruitmentMap, candidate)) {
    suffix += 1;
    candidate = `${title} (${suffix})`;
  }
  return candidate;
}
