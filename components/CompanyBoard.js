import CompanyCard from "./CompanyCard";
import styles from "./CompanyBoard.module.css";

export default function CompanyBoard({ companies, isAdmin = false }) {
  if (companies.length === 0) {
    return <div className={styles.empty}>companies 컬렉션에 등록된 회사 정보가 아직 없습니다.</div>;
  }

  return (
    <section className={styles.board}>
      {companies.map((company) => (
        <CompanyCard key={company.id} company={company} isAdmin={isAdmin} />
      ))}
    </section>
  );
}
