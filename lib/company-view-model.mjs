import { COMPANY_FIELD, RECRUITMENT_FIELD } from "../config/company-db-config.mjs";

function normalizeKeywords(rawKeywords) {
  if (Array.isArray(rawKeywords)) {
    return rawKeywords.filter(Boolean).map((keyword) => String(keyword));
  }

  if (typeof rawKeywords === "string") {
    return rawKeywords
      .split(",")
      .map((keyword) => keyword.trim())
      .filter(Boolean);
  }

  return [];
}

export function normalizeRecruitments(source) {
  const rawRecruitments = source?.[COMPANY_FIELD.RECRUITMENTS];
  if (rawRecruitments && typeof rawRecruitments === "object" && !Array.isArray(rawRecruitments)) {
    return Object.entries(rawRecruitments).map(([fallbackTitle, item]) => {
      const recruitData = item && typeof item === "object" && !Array.isArray(item) ? item : {};
      const title = String(recruitData?.[RECRUITMENT_FIELD.TITLE] ?? "").trim() || fallbackTitle;
      return {
        title: title || "-",
        career: String(recruitData?.[RECRUITMENT_FIELD.CAREER] ?? "-"),
        process: String(recruitData?.[RECRUITMENT_FIELD.PROCESS] ?? "-"),
        deadline: String(recruitData?.[RECRUITMENT_FIELD.DEADLINE] ?? "-"),
        keywords: normalizeKeywords(recruitData?.[RECRUITMENT_FIELD.KEYWORDS] ?? ""),
        link: String(recruitData?.[RECRUITMENT_FIELD.LINK] ?? ""),
      };
    });
  }

  return [];
}

export function normalizeCompany(id, data) {
  const recruitments = normalizeRecruitments(data);

  return {
    id,
    name: String(data?.[COMPANY_FIELD.NAME] ?? "-"),
    address: String(data?.[COMPANY_FIELD.ADDRESS] ?? "-"),
    entrySalary: String(data?.[COMPANY_FIELD.ENTRY_SALARY] ?? "-"),
    careerSalary: String(data?.[COMPANY_FIELD.CAREER_SALARY] ?? "-"),
    tier: String(data?.[COMPANY_FIELD.TIER] ?? "-"),
    employeeCount: String(data?.[COMPANY_FIELD.EMPLOYEE_COUNT] ?? "-"),
    revenue: String(data?.[COMPANY_FIELD.REVENUE] ?? "-"),
    capital: String(data?.[COMPANY_FIELD.CAPITAL] ?? "-"),
    trend: String(data?.[COMPANY_FIELD.TREND] ?? "정보가 없습니다."),
    recruitments,
    recruitmentCount: recruitments.length,
  };
}

