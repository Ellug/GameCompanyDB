export const COMPANY_COLLECTION = "companies";

export const COMPANY_FIELD = {
  NAME: "기업명",
  ADDRESS: "주소",
  ENTRY_SALARY: "신입 연봉",
  CAREER_SALARY: "1~3년차 연봉",
  TIER: "티어",
  EMPLOYEE_COUNT: "사원수",
  REVENUE: "매출액",
  CAPITAL: "자본금",
  TREND: "최신 동향 및 특징",
  RECRUITMENTS: "채용정보",
};

export const RECRUITMENT_FIELD = {
  TITLE: "채용 제목",
  CAREER: "경력",
  PROCESS: "채용절차",
  DEADLINE: "마감일",
  KEYWORDS: "키워드",
  LINK: "링크주소",
};

export const COMPANY_TEXT_FIELDS = [
  COMPANY_FIELD.ADDRESS,
  COMPANY_FIELD.ENTRY_SALARY,
  COMPANY_FIELD.CAREER_SALARY,
  COMPANY_FIELD.TIER,
  COMPANY_FIELD.EMPLOYEE_COUNT,
  COMPANY_FIELD.REVENUE,
  COMPANY_FIELD.CAPITAL,
  COMPANY_FIELD.TREND,
];

export function createEmptyRecruitmentForm() {
  return {
    title: "",
    career: "",
    process: "",
    deadline: "",
    keywords: "",
    link: "",
  };
}

export function createEmptyCompanyForm() {
  return {
    name: "",
    address: "",
    entrySalary: "",
    careerSalary: "",
    tier: "",
    employeeCount: "",
    revenue: "",
    capital: "",
    trend: "",
    recruitments: [createEmptyRecruitmentForm()],
  };
}

