"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { collection, onSnapshot } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import CompanyBoard from "../../components/CompanyBoard";
import CompanySortBar from "../../components/CompanySortBar";
import { auth, db } from "../../lib/firebase-client";
import { isAdminEmail } from "../../lib/admin";
import { COMPANY_COLLECTION } from "../../config/company-db-config.mjs";
import { normalizeCompany } from "../../lib/company-view-model.mjs";
import styles from "./page.module.css";

const TIER_SCORE = {
  "S+": 1000,
  S: 900,
  "A+": 800,
  A: 700,
  "B+": 600,
  B: 500,
  "C+": 400,
  C: 300,
  "D+": 200,
  D: 100,
  E: 50,
};

function parseMaybeNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  const text = String(value ?? "").replaceAll(",", "").trim();
  if (!text || text === "-") {
    return null;
  }

  const jo = /([\d.]+)\s*조/.exec(text);
  const eok = /([\d.]+)\s*억/.exec(text);
  const man = /([\d.]+)\s*만/.exec(text);

  if (jo || eok || man) {
    let total = 0;
    if (jo) {
      total += Number(jo[1]) * 1_000_000_000_000;
    }
    if (eok) {
      total += Number(eok[1]) * 100_000_000;
    }
    if (man) {
      total += Number(man[1]) * 10_000;
    }
    return Number.isFinite(total) ? total : null;
  }

  const numberMatch = /-?\d+(\.\d+)?/.exec(text);
  if (!numberMatch) {
    return null;
  }

  const parsed = Number(numberMatch[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseTierScore(value) {
  const raw = String(value ?? "").trim().toUpperCase();
  if (!raw) {
    return null;
  }

  if (TIER_SCORE[raw] !== undefined) {
    return TIER_SCORE[raw];
  }

  const parsedNumber = parseMaybeNumber(raw);
  if (parsedNumber !== null) {
    return parsedNumber;
  }

  return null;
}

function compareString(a, b) {
  return String(a ?? "").localeCompare(String(b ?? ""), "ko");
}

function compareCompanies(a, b, sortKey, sortDirection) {
  let result = 0;

  if (sortKey === "name") {
    result = compareString(a.name, b.name);
  }

  if (sortKey === "tier") {
    const aTier = parseTierScore(a.tier);
    const bTier = parseTierScore(b.tier);

    if (aTier !== null && bTier !== null) {
      result = aTier - bTier;
    } else {
      result = compareString(a.tier, b.tier);
    }
  }

  if (sortKey === "entrySalary") {
    const aSalary = parseMaybeNumber(a.entrySalary);
    const bSalary = parseMaybeNumber(b.entrySalary);

    if (aSalary !== null && bSalary !== null) {
      result = aSalary - bSalary;
    } else {
      result = compareString(a.entrySalary, b.entrySalary);
    }
  }

  if (sortKey === "careerSalary") {
    const aSalary = parseMaybeNumber(a.careerSalary);
    const bSalary = parseMaybeNumber(b.careerSalary);

    if (aSalary !== null && bSalary !== null) {
      result = aSalary - bSalary;
    } else {
      result = compareString(a.careerSalary, b.careerSalary);
    }
  }

  if (sortKey === "employeeCount") {
    const aValue = parseMaybeNumber(a.employeeCount);
    const bValue = parseMaybeNumber(b.employeeCount);
    result = aValue !== null && bValue !== null ? aValue - bValue : compareString(a.employeeCount, b.employeeCount);
  }

  if (sortKey === "revenue") {
    const aValue = parseMaybeNumber(a.revenue);
    const bValue = parseMaybeNumber(b.revenue);
    result = aValue !== null && bValue !== null ? aValue - bValue : compareString(a.revenue, b.revenue);
  }

  if (sortKey === "capital") {
    const aValue = parseMaybeNumber(a.capital);
    const bValue = parseMaybeNumber(b.capital);
    result = aValue !== null && bValue !== null ? aValue - bValue : compareString(a.capital, b.capital);
  }

  if (result === 0) {
    result = compareString(a.name, b.name);
  }

  return sortDirection === "desc" ? -result : result;
}

export default function ListPage() {
  const router = useRouter();
  const [authState, setAuthState] = useState("checking");
  const [companies, setCompanies] = useState([]);
  const [isLoadingCompanies, setIsLoadingCompanies] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [sortKey, setSortKey] = useState("tier");
  const [sortDirection, setSortDirection] = useState("desc");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);

  const sortedCompanies = useMemo(() => {
    return [...companies].sort((a, b) => compareCompanies(a, b, sortKey, sortDirection));
  }, [companies, sortKey, sortDirection]);

  const filteredCompanies = useMemo(() => {
    const keyword = searchKeyword.trim().toLowerCase();
    if (!keyword) {
      return sortedCompanies;
    }

    return sortedCompanies.filter((company) => String(company.name ?? "").toLowerCase().includes(keyword));
  }, [searchKeyword, sortedCompanies]);

  const handleSort = (targetKey) => {
    if (sortKey === targetKey) {
      setSortDirection((previous) => (previous === "desc" ? "asc" : "desc"));
      return;
    }

    setSortKey(targetKey);
    setSortDirection(targetKey === "name" ? "asc" : "desc");
  };

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAuthState("unauthorized");
        setIsAdmin(false);
        router.replace("/");
        return;
      }

      try {
        await user.getIdToken();
        setIsAdmin(isAdminEmail(user.email));
        setAuthState("authorized");
      } catch (error) {
        setAuthState("unauthorized");
        setIsAdmin(false);
        setErrorMessage("로그인 토큰 확인에 실패했습니다. 다시 로그인해 주세요.");
        router.replace("/");
      }
    });

    return unsubscribeAuth;
  }, [router]);

  useEffect(() => {
    if (authState !== "authorized") {
      return undefined;
    }

    const companyCollection = collection(db, COMPANY_COLLECTION);
    const unsubscribeCompanies = onSnapshot(
      companyCollection,
      (snapshot) => {
        const mappedCompanies = snapshot.docs.map((doc) => normalizeCompany(doc.id, doc.data()));
        setCompanies(mappedCompanies);
        setErrorMessage("");
        setIsLoadingCompanies(false);
      },
      (error) => {
        setErrorMessage("companies 컬렉션을 불러오지 못했습니다. 보안 규칙과 권한을 확인하세요.");
        setIsLoadingCompanies(false);
        console.error(error);
      },
    );

    return unsubscribeCompanies;
  }, [authState]);

  if (authState !== "authorized") {
    return (
      <main className={styles.page}>
        <div className={styles.statusBox}>로그인 상태를 확인하는 중입니다...</div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.heading}>
        <h1 className={styles.title}>Company List</h1>
        <p className={styles.subtitle}>
          Firestore `companies` 컬렉션 기반 목록 ({filteredCompanies.length}/{sortedCompanies.length})
        </p>
      </header>

      <section className={styles.controlArea}>
        <label htmlFor="name-search" className={styles.searchLabel}>
          이름 검색
        </label>
        <div className={styles.searchRow}>
          <input
            id="name-search"
            className={styles.searchInput}
            type="text"
            placeholder="기업명 입력"
            value={searchKeyword}
            onChange={(event) => setSearchKeyword(event.target.value)}
          />
          {searchKeyword ? (
            <button type="button" className={styles.clearButton} onClick={() => setSearchKeyword("")}>
              초기화
            </button>
          ) : null}
        </div>
      </section>

      <CompanySortBar sortKey={sortKey} sortDirection={sortDirection} onSort={handleSort} />
      {errorMessage ? <p className={styles.errorText}>{errorMessage}</p> : null}
      {isLoadingCompanies ? <div className={styles.statusBox}>회사 정보를 불러오는 중입니다...</div> : null}
      {!isLoadingCompanies ? <CompanyBoard companies={filteredCompanies} isAdmin={isAdmin} /> : null}
    </main>
  );
}
