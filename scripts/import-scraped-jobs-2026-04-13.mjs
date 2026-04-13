#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { getFirebaseAdminDb } from "../lib/firebase-admin-auth.js";
import { uploadFromRawText } from "./firebase-agent-company-uploader.mjs";
import { COMPANY_COLLECTION, COMPANY_FIELD, RECRUITMENT_FIELD } from "../config/company-db-config.mjs";

const SCRAPED_ROWS = [
  { companyName: "(주)크래프톤", title: "[Flyway Games] Client Programmer - Waltz and Jam (3년 이상)", career: "3년", deadline: "상시채용", keywords: ["게임개발(클라이언트)"] },
  { companyName: "㈜겜프스엔", title: "[브라운더스트2] 유니티 클라이언트 프로그래머 모집", career: "5년", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "게임듀오", title: "[신입/경력] 신규프로젝트 유니티클라이언트 모집", career: "경력 무관", deadline: "상시채용", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "민들레소프트", title: "[신규 서브컬쳐 RTS] 클라이언트 프로그래머 모집", career: "2년", deadline: "2026-04-14", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "㈜넥슨게임즈", title: "[블루아카이브] 서버 컨텐츠 프로그래머", career: "1년", deadline: "채용시마감", keywords: ["게임개발(모바일)"] },
  { companyName: "㈜퍼피띵게임즈", title: "Unity 개발자 모집", career: "경력 무관", deadline: "2026-05-05", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "111퍼센트㈜", title: "[111퍼센트] 멀티플레이 엔진 클라이언트 개발자", career: "3년", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "플랫폼 개발"] },
  { companyName: "㈜콩스튜디오코리아", title: "[Project OTPS] 클라이언트 프로그래머 모집 (경력 3년 이상)", career: "3년", deadline: "채용시마감", keywords: ["게임개발(클라이언트)"] },
  { companyName: "㈜코드네임봄", title: "[신작 PC/콘솔] 아키타입 블루 프로그래머 모집", career: "경력 무관", deadline: "상시채용", keywords: ["게임개발(클라이언트)"] },
  { companyName: "퍼즐원스튜디오", title: "[퍼즐원스튜디오] 모바일캐주얼 퍼즐게임 Client Programmer", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "라인게임즈㈜", title: "[라인게임즈] 신규 런처 클라이언트 개발자 모집", career: "3년", deadline: "2026-04-17", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "㈜미어캣게임즈", title: "[창세기전 모바일] 클라이언트 프로그래머 채용 (정규직 / 경력 1-5년차)", career: "1년", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "㈜슈퍼캣", title: "[슈퍼캣 / 돌 키우기] 프로그래머 모집 (신입/경력)", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)", "서버"] },
  { companyName: "게임듀오", title: "[경력] DEV팀 라이브파트 클라이언트", career: "2년", deadline: "상시채용", keywords: ["게임개발(클라이언트)", "게임개발(모바일)", "플랫폼 개발", "서버", "엔진"] },
  { companyName: "소프트닉스", title: "[킹덤스토리] 클라이언트 프로그래머 모집", career: "3년", deadline: "마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "㈜드림모션", title: "[PC 신작 프로젝트] 프로그래머 인재 채용 (신입/경력)", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "플랫폼 개발", "서버"] },
  { companyName: "하이킥", title: "[재택] 올라운더 개발자 모집", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)", "게임AI 개발", "게임기획"] },
  { companyName: "그라비티", title: "[그라비티/판교] 스코프 히어로 - 클라이언트 프로그래머 채용", career: "3년", deadline: "마감", keywords: ["게임개발(클라이언트)"] },
  { companyName: "㈜나인헥타르", title: "클라이언트 개발자 / QA 테스터 / 게임 기획자 모집", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)", "게임기획", "QA·테스터"] },
  { companyName: "카피바라㈜", title: "2D 모바일 게임 클라이언트 개발자 모집(3년차 이상)", career: "3년", deadline: "채용시마감", keywords: ["게임개발(클라이언트)"] },
  { companyName: "㈜엑소게임즈", title: "[경력] 파파딜로 고! - 유니티 클라이언트 개발자 채용", career: "2년", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "글로리아파트리에", title: "클라개발자 구합니다", career: "3년", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "게임듀오", title: "[경력] p.머머리퀘스트 유니티클라이언트 모집", career: "1년", deadline: "상시채용", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "실로폰㈜", title: "[The IRONY] 유니티 게임 클라이언트 프로그래머 (PC/콘솔)", career: "1년", deadline: "채용시마감", keywords: ["게임개발(클라이언트)"] },
  { companyName: "아웃사이더키즈", title: "[Waste Force] 게임 프로그래머 채용", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)"] },
  { companyName: "데브캣", title: "[마비노기 모바일] 전투 로직 프로그래머", career: "3년", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "데브캣", title: "[마비노기 모바일] 게임플레이 프로그래머", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "데브캣", title: "[마비노기 모바일] 연구 개발 프로그래머", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "데브캣", title: "[마비노기모바일] 게임 프레임워크 프로그래머 모집", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "시즈닝게임즈(Seasoning Gam", title: "[시즈닝게임즈] Unity 클라이언트 프로그래머 채용중 -재택근무", career: "3년", deadline: "마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "㈜아이랩게임즈", title: "유니티 게임 클라이언트 개발자", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "슈퍼센트", title: "[메타옵스] 클라이언트 개발자 (전환형 인턴)", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)", "게임기획", "엔진"] },
  { companyName: "폰드", title: "개발자(프로그래머) 신입 사원 모집", career: "신입", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)"] },
  { companyName: "그라비티", title: "[그라비티/판교] 체스 럼블 - 클라이언트 프로그래머", career: "3년", deadline: "마감", keywords: ["게임개발(클라이언트)"] },
  { companyName: "그라비티", title: "[그라비티/판교] 스코프 히어로 - 클라이언트 프로그래머 채용", career: "3년", deadline: "마감", keywords: ["게임개발(클라이언트)"] },
  { companyName: "㈜이스트게임즈", title: "[신입] 모바일 RTS 클라이언트 프로그래머", career: "신입", deadline: "채용시마감", keywords: ["게임개발(클라이언트)", "게임개발(모바일)", "네트워크"] },
  { companyName: "에이블게임즈", title: "[메이플키우기] 클라이언트 프로그래머 모집 (산업기능요원 현역/보충역 가능)", career: "경력 무관", deadline: "채용시마감", keywords: ["게임개발(클라이언트)"] },
];

function normalizeCompanyNameForMatch(name) {
  return String(name ?? "")
    .replace(/\(\s*주\s*\)/g, "")
    .replace(/주식회사/g, "")
    .replace(/㈜/g, "")
    .replace(/\(.*$/g, "")
    .replace(/\s+/g, "")
    .trim()
    .toLowerCase();
}

function cleanCompanyName(name) {
  const text = String(name ?? "").trim();
  if (text.startsWith("시즈닝게임즈(")) {
    return "시즈닝게임즈";
  }

  return text
    .replace(/\(\s*주\s*\)/g, "")
    .replace(/주식회사/g, "")
    .replace(/㈜/g, "")
    .trim();
}

function normalizeCareer(value) {
  return String(value ?? "").replace(/경력\s*무관/g, "무관").trim();
}

function normalizeDeadline(value) {
  return String(value ?? "")
    .replace(/채용시\s*마감/g, "채용시")
    .replace(/채용시마감/g, "채용시")
    .replace(/상시채용/g, "상시")
    .trim();
}

async function loadExistingCompanyNames() {
  const db = getFirebaseAdminDb();
  const snapshot = await db.collection(COMPANY_COLLECTION).get();
  const names = [];

  for (const doc of snapshot.docs) {
    const companyName = String(doc.get(COMPANY_FIELD.NAME) ?? "").trim();
    if (companyName) names.push(companyName);
  }

  return names;
}

function resolveCompanyName(rawName, existingNames) {
  const cleaned = cleanCompanyName(rawName);
  const target = normalizeCompanyNameForMatch(cleaned);
  if (!target) return cleaned;

  const indexed = existingNames.map((name) => ({
    name,
    key: normalizeCompanyNameForMatch(name),
  }));

  const exact = indexed.find((item) => item.key === target);
  if (exact) return exact.name;

  const fuzzy = indexed.filter((item) => item.key.includes(target) || target.includes(item.key));
  if (fuzzy.length > 0) {
    fuzzy.sort((a, b) => Math.abs(a.key.length - target.length) - Math.abs(b.key.length - target.length));
    return fuzzy[0].name;
  }

  return cleaned;
}

function buildCompaniesPayload(existingNames) {
  return SCRAPED_ROWS.map((row) => {
    const resolvedCompanyName = resolveCompanyName(row.companyName, existingNames);
    const title = String(row.title ?? "").trim();

    return {
      [COMPANY_FIELD.NAME]: resolvedCompanyName,
      [COMPANY_FIELD.RECRUITMENTS]: {
        [title]: {
          [RECRUITMENT_FIELD.TITLE]: title,
          [RECRUITMENT_FIELD.CAREER]: normalizeCareer(row.career),
          [RECRUITMENT_FIELD.PROCESS]: "",
          [RECRUITMENT_FIELD.DEADLINE]: normalizeDeadline(row.deadline),
          [RECRUITMENT_FIELD.KEYWORDS]: Array.isArray(row.keywords) ? row.keywords : [],
          [RECRUITMENT_FIELD.LINK]: "",
        },
      },
    };
  });
}

async function main() {
  const doUpload = process.argv.includes("--upload");
  const existingNames = await loadExistingCompanyNames();
  const companies = buildCompaniesPayload(existingNames);

  const outputPath = path.resolve(process.cwd(), "data", "manual-scraped-jobs-2026-04-13.json");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(
    outputPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        source: "manual-scraped-list-2026-04-13",
        companies,
      },
      null,
      2,
    ),
    "utf8",
  );

  const rawText = fs.readFileSync(outputPath, "utf8");
  const dryRunResult = await uploadFromRawText(rawText, { dryRun: true });

  let uploadResult = null;
  if (doUpload) {
    uploadResult = await uploadFromRawText(rawText, { dryRun: false });
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        ok: true,
        rows: SCRAPED_ROWS.length,
        outputPath,
        dryRun: dryRunResult,
        upload: uploadResult,
      },
      null,
      2,
    )}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(
    `${JSON.stringify(
      {
        ok: false,
        message: error?.message ?? "unknown_error",
      },
      null,
      2,
    )}\n`,
  );
  process.exitCode = 1;
});

