import Link from "next/link";
import styles from "./CompanyBoard.module.css";

function toDisplayValue(value) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  return String(value);
}

export default function CompanyCard({ company, isAdmin = false }) {
  const salarySummary = `${toDisplayValue(company.entrySalary)} / ${toDisplayValue(company.careerSalary)}`;
  const summaryItems = [
    { label: "티어", value: toDisplayValue(company.tier) },
    { label: "연봉", value: salarySummary },
    { label: "사원수", value: toDisplayValue(company.employeeCount) },
    { label: "매출액", value: toDisplayValue(company.revenue) },
    { label: "자본금", value: toDisplayValue(company.capital) },
  ];

  return (
    <article className={styles.card}>
      <div className={styles.cardHead}>
        <h2 className={styles.companyName}>{toDisplayValue(company.name)}</h2>
        <div className={styles.headRight}>
          <span className={styles.tier}>{toDisplayValue(company.tier)}</span>
          {isAdmin ? (
            <Link
              className={styles.editLink}
              href={`/manage?id=${encodeURIComponent(company.id)}&name=${encodeURIComponent(toDisplayValue(company.name))}`}
            >
              수정
            </Link>
          ) : null}
        </div>
      </div>

      <div className={styles.summaryRow}>
        {summaryItems.map((item) => (
          <div className={styles.summaryItem} key={`${company.id}-summary-${item.label}`}>
            <span className={styles.summaryLabel}>{item.label}</span>
            <span className={styles.summaryValue}>{item.value}</span>
          </div>
        ))}
      </div>

      <section className={styles.trendSection}>
        <h3 className={styles.trendTitle}>최신 동향 및 특징</h3>
        <p className={styles.trendText}>{toDisplayValue(company.trend)}</p>
      </section>

      <section className={styles.addressSection}>
        <h3 className={styles.addressTitle}>회사 주소지</h3>
        <p className={styles.addressText}>{toDisplayValue(company.address)}</p>
      </section>

      <section className={styles.recruitSection}>
        <h3 className={styles.recruitTitle}>채용 공고</h3>

        {company.recruitments.length === 0 ? (
          <p className={styles.recruitEmpty}>등록된 채용 정보가 없습니다.</p>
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
                        <a
                          className={styles.recruitHeadingLink}
                          href={recruitment.link}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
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
    </article>
  );
}
