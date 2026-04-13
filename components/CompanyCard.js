import Link from "next/link";
import styles from "./CompanyBoard.module.css";

function toDisplayValue(value) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  return String(value);
}

function getTierTone(value) {
  const raw = String(value ?? "").trim().toUpperCase();
  const numeric = Number(raw);

  if (Number.isFinite(numeric)) {
    if (numeric <= 0) {
      return "elite";
    }
    if (numeric === 1) {
      return "high";
    }
    if (numeric === 2) {
      return "mid";
    }
    return "low";
  }

  if (["S+", "S", "A+", "A"].includes(raw)) {
    return "elite";
  }
  if (["B+", "B"].includes(raw)) {
    return "high";
  }
  if (["C+", "C"].includes(raw)) {
    return "mid";
  }
  if (["D+", "D", "E"].includes(raw)) {
    return "low";
  }

  return "unknown";
}

export default function CompanyCard({ company, isAdmin = false }) {
  const salarySummary = `${toDisplayValue(company.entrySalary)} / ${toDisplayValue(company.careerSalary)}`;
  const tierValue = toDisplayValue(company.tier);
  const tierTone = getTierTone(company.tier);
  const summaryItems = [
    { label: "연봉", value: salarySummary },
    { label: "사원", value: toDisplayValue(company.employeeCount) },
    { label: "매출", value: toDisplayValue(company.revenue) },
    { label: "자본금", value: toDisplayValue(company.capital) },
  ];

  return (
    <article className={styles.card}>
      <div className={styles.cardHead}>
        <h2 className={styles.companyName}>
          <span
            className={`${styles.tierIndicator} ${styles[`tierTone${tierTone}`]}`}
            title={`티어 ${tierValue}`}
            aria-label={`티어 ${tierValue}`}
          >
            {tierValue}
          </span>
          <Link className={styles.companyNameLink} href={`/list/${encodeURIComponent(company.id)}`}>
            {toDisplayValue(company.name)}
          </Link>
          {company.address ? (
            <a
              className={styles.companyAddress}
              href={`https://www.google.com/maps/search/${encodeURIComponent(company.address.replace(/\[.*?\]/g, "").trim())}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {company.address}
            </a>
          ) : (
            <span className={styles.companyAddress}>-</span>
          )}
        </h2>
        <div className={styles.headRight}>
          <span className={styles.recruitCountBadge} title="채용 공고 수">
            {toDisplayValue(company.recruitmentCount ?? 0)}
          </span>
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

      <div className={styles.metaRow}>
        {summaryItems.map((item) => (
          <span className={styles.metaItem} key={`${company.id}-summary-${item.label}`}>
            <span className={styles.metaLabel}>{item.label}</span>
            <span className={styles.metaValue}>{item.value}</span>
          </span>
        ))}
      </div>
    </article>
  );
}
