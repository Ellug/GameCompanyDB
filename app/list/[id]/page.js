"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "../../../lib/firebase-client";
import { isAdminEmail } from "../../../lib/admin";
import { COMPANY_COLLECTION } from "../../../config/company-db-config.mjs";
import { normalizeCompany } from "../../../lib/company-view-model.mjs";
import styles from "./page.module.css";

function toDisplayValue(value) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }
  return String(value);
}

export default function CompanyDetailPage() {
  const router = useRouter();
  const params = useParams();
  const companyId = String(params?.id ?? "");

  const [authState, setAuthState] = useState("checking");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoadingCompany, setIsLoadingCompany] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [company, setCompany] = useState(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAuthState("unauthorized");
        router.replace("/");
        return;
      }

      try {
        await user.getIdToken();
        setIsAdmin(isAdminEmail(user.email));
        setAuthState("authorized");
      } catch {
        setAuthState("unauthorized");
        router.replace("/");
      }
    });

    return unsubscribeAuth;
  }, [router]);

  useEffect(() => {
    if (authState !== "authorized" || !companyId) {
      return undefined;
    }

    const unsubscribe = onSnapshot(
      doc(db, COMPANY_COLLECTION, companyId),
      (snapshot) => {
        if (!snapshot.exists()) {
          setCompany(null);
          setErrorMessage("해당 회사를 찾을 수 없습니다.");
          setIsLoadingCompany(false);
          return;
        }

        const normalized = normalizeCompany(snapshot.id, snapshot.data());
        setCompany(normalized);
        setErrorMessage("");
        setIsLoadingCompany(false);
      },
      () => {
        setErrorMessage("회사 상세 정보를 불러오지 못했습니다.");
        setIsLoadingCompany(false);
      },
    );

    return unsubscribe;
  }, [authState, companyId]);

  if (authState !== "authorized") {
    return (
      <main className={styles.page}>
        <div className={styles.statusBox}>로그인 상태를 확인하는 중입니다...</div>
      </main>
    );
  }

  if (isLoadingCompany) {
    return (
      <main className={styles.page}>
        <div className={styles.statusBox}>회사 상세 정보를 불러오는 중입니다...</div>
      </main>
    );
  }

  if (!company) {
    return (
      <main className={styles.page}>
        <div className={styles.statusBox}>{errorMessage || "회사 정보를 찾을 수 없습니다."}</div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.pathText}>
            <Link href="/list" className={styles.backLink}>
              목록
            </Link>{" "}
            / 상세
          </p>
          <h1 className={styles.title}>{toDisplayValue(company.name)}</h1>
          {company.address && company.address !== "-" ? (
            <a
              className={styles.addressLink}
              href={`https://www.google.com/maps/search/${encodeURIComponent(company.address.replace(/\[.*?\]/g, "").trim())}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {company.address}
            </a>
          ) : (
            <p className={styles.addressLink}>-</p>
          )}
        </div>
        {isAdmin ? (
          <Link
            className={styles.editLink}
            href={`/manage?id=${encodeURIComponent(company.id)}&name=${encodeURIComponent(company.name)}`}
          >
            수정
          </Link>
        ) : null}
      </header>

      {errorMessage ? <p className={styles.errorText}>{errorMessage}</p> : null}

      <section className={styles.summaryGrid}>
        <article className={styles.summaryItem}>
          <span className={styles.summaryLabel}>채용 수</span>
          <span className={styles.summaryValue}>{toDisplayValue(company.recruitmentCount)}</span>
        </article>
        <article className={styles.summaryItem}>
          <span className={styles.summaryLabel}>티어</span>
          <span className={styles.summaryValue}>{toDisplayValue(company.tier)}</span>
        </article>
        <article className={styles.summaryItem}>
          <span className={styles.summaryLabel}>연봉</span>
          <span className={styles.summaryValue}>
            {toDisplayValue(company.entrySalary)} / {toDisplayValue(company.careerSalary)}
          </span>
        </article>
        <article className={styles.summaryItem}>
          <span className={styles.summaryLabel}>사원수</span>
          <span className={styles.summaryValue}>{toDisplayValue(company.employeeCount)}</span>
        </article>
        <article className={styles.summaryItem}>
          <span className={styles.summaryLabel}>매출액</span>
          <span className={styles.summaryValue}>{toDisplayValue(company.revenue)}</span>
        </article>
        <article className={styles.summaryItem}>
          <span className={styles.summaryLabel}>자본금</span>
          <span className={styles.summaryValue}>{toDisplayValue(company.capital)}</span>
        </article>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>최신 동향 및 특징</h2>
        <p className={styles.trendText}>{toDisplayValue(company.trend)}</p>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>채용공고</h2>
        {company.recruitments.length === 0 ? (
          <p className={styles.emptyText}>등록된 채용 정보가 없습니다.</p>
        ) : (
          <div className={styles.recruitList}>
            {company.recruitments.map((recruitment, index) => (
              <article className={styles.recruitItem} key={`${company.id}-recruit-${index}`}>
                <details className={styles.recruitDropdown}>
                  <summary className={styles.recruitSummary}>
                    <span className={styles.recruitSummaryTitle}>{toDisplayValue(recruitment.title)}</span>
                    <span className={styles.recruitSummaryIcon}>⌄</span>
                  </summary>

                  <div className={styles.recruitContent}>
                    <p className={styles.recruitMeta}>
                      경력: {toDisplayValue(recruitment.career)} / 채용절차: {toDisplayValue(recruitment.process)} /
                      마감일: {toDisplayValue(recruitment.deadline)} / 키워드:{" "}
                      {recruitment.keywords.length > 0
                        ? recruitment.keywords.map((keyword) => String(keyword)).join(", ")
                        : "-"}
                    </p>
                    {recruitment.link ? (
                      <p className={styles.recruitLinkLine}>
                        공고 링크:{" "}
                        <a className={styles.recruitHeadingLink} href={recruitment.link} target="_blank" rel="noreferrer">
                          {toDisplayValue(recruitment.title)}
                        </a>
                      </p>
                    ) : null}
                  </div>
                </details>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

