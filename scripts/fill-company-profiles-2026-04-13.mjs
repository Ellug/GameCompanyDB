#!/usr/bin/env node

import { getFirebaseAdminDb } from "../lib/firebase-admin-auth.js";
import { COMPANY_COLLECTION, COMPANY_FIELD } from "../config/company-db-config.mjs";

const PROFILE_PATCHES = [
  {
    companyName: "크래프톤",
    patch: {
      [COMPANY_FIELD.ADDRESS]: "(06142 ) 서울 강남구 테헤란로 231 (역삼동, 센터필드) EAST타워",
      [COMPANY_FIELD.TIER]: "0",
      [COMPANY_FIELD.ENTRY_SALARY]: "5000~6000+",
      [COMPANY_FIELD.CAREER_SALARY]: "6500~8500+",
      [COMPANY_FIELD.EMPLOYEE_COUNT]: "1800",
      [COMPANY_FIELD.REVENUE]: "33266억 (2025 연결, 공시 기준)",
      [COMPANY_FIELD.CAPITAL]: "미공개",
      [COMPANY_FIELD.TREND]:
        "PUBG 중심 글로벌 캐시카우와 신작 라인업 확장으로 2025 연결 매출 3조원대 기록.",
    },
  },
  {
    companyName: "겜프스엔",
    patch: {
      [COMPANY_FIELD.ADDRESS]: "(13487 ) 경기 성남시 분당구 대왕판교로645번길 14 (삼평동, 네오위즈) 네오위즈판교타워",
      [COMPANY_FIELD.TIER]: "2",
      [COMPANY_FIELD.ENTRY_SALARY]: "3800~4300",
      [COMPANY_FIELD.CAREER_SALARY]: "4500~5500+",
      [COMPANY_FIELD.EMPLOYEE_COUNT]: "97",
      [COMPANY_FIELD.REVENUE]: "미공개",
      [COMPANY_FIELD.CAPITAL]: "미공개",
      [COMPANY_FIELD.TREND]:
        "브라운더스트2 개발 스튜디오로 라이브 운영형 클라이언트 채용을 지속하는 중견 규모 조직.",
    },
  },
  {
    companyName: "민들레소프트",
    patch: {
      [COMPANY_FIELD.ADDRESS]: "(06150 ) 서울특별시 강남구 선릉로 511 (역삼동) 4층 401호",
      [COMPANY_FIELD.TIER]: "3",
      [COMPANY_FIELD.ENTRY_SALARY]: "3200~3800",
      [COMPANY_FIELD.CAREER_SALARY]: "3800~5000",
      [COMPANY_FIELD.EMPLOYEE_COUNT]: "미공개",
      [COMPANY_FIELD.REVENUE]: "미공개",
      [COMPANY_FIELD.CAPITAL]: "미공개",
      [COMPANY_FIELD.TREND]:
        "신규 서브컬처 RTS 프로젝트 중심의 소규모 개발 조직으로, 클라이언트 인력 확충 단계.",
    },
  },
];

async function main() {
  const db = getFirebaseAdminDb();
  const results = [];

  for (const item of PROFILE_PATCHES) {
    const snapshot = await db
      .collection(COMPANY_COLLECTION)
      .where(COMPANY_FIELD.NAME, "==", item.companyName)
      .limit(1)
      .get();

    let ref;
    let action;
    if (snapshot.empty) {
      ref = db.collection(COMPANY_COLLECTION).doc(item.companyName);
      action = "create";
      await ref.set({
        [COMPANY_FIELD.NAME]: item.companyName,
        [COMPANY_FIELD.RECRUITMENTS]: {},
        ...item.patch,
      });
    } else {
      ref = snapshot.docs[0].ref;
      action = "update";
      await ref.set(item.patch, { merge: true });
    }

    results.push({
      companyName: item.companyName,
      docId: ref.id,
      action,
    });
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        ok: true,
        count: results.length,
        results,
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

