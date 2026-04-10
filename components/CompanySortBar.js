import styles from "./CompanySortBar.module.css";

const SORT_OPTIONS = [
  { key: "name", label: "이름" },
  { key: "tier", label: "티어" },
  { key: "entrySalary", label: "신입 연봉" },
  { key: "careerSalary", label: "1~3년차 연봉" },
  { key: "employeeCount", label: "사원수" },
  { key: "revenue", label: "매출액" },
  { key: "capital", label: "자본금" },
];

export default function CompanySortBar({ sortKey, sortDirection, onSort }) {
  return (
    <div className={styles.sortBar}>
      <span className={styles.sortLabel}>정렬</span>
      <div className={styles.sortButtons}>
        {SORT_OPTIONS.map((option) => {
          const isActive = sortKey === option.key;
          const arrow = isActive ? (sortDirection === "desc" ? "↓" : "↑") : "";

          return (
            <button
              key={option.key}
              type="button"
              className={`${styles.sortButton} ${isActive ? styles.sortButtonActive : ""}`}
              onClick={() => onSort(option.key)}
            >
              {option.label} {arrow}
            </button>
          );
        })}
      </div>
    </div>
  );
}
