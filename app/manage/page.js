"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { addDoc, collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "../../lib/firebase-client";
import { isAdminEmail } from "../../lib/admin";
import styles from "./page.module.css";

const EMPTY_RECRUITMENT = {
  title: "",
  career: "",
  process: "",
  deadline: "",
  keywords: "",
  link: "",
};

function createEmptyForm() {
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
    recruitments: [{ ...EMPTY_RECRUITMENT }],
  };
}

function pickValue(source, keys, fallback = "") {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }

  return fallback;
}

function normalizeKeywords(rawKeywords) {
  if (Array.isArray(rawKeywords)) {
    return rawKeywords.filter(Boolean).map((keyword) => String(keyword).trim());
  }

  if (typeof rawKeywords === "string") {
    return rawKeywords
      .split(",")
      .map((keyword) => keyword.trim())
      .filter(Boolean);
  }

  return [];
}

function normalizeRecruitments(source) {
  const rawRecruitments =
    source?.채용정보 ?? source?.채용맵 ?? source?.recruitments ?? source?.hiring ?? source?.jobs ?? [];

  if (Array.isArray(rawRecruitments)) {
    return rawRecruitments.map((item) => ({
      title: String(pickValue(item, ["채용 제목", "title", "jobTitle"], "")),
      career: String(pickValue(item, ["경력", "career"], "")),
      process: String(pickValue(item, ["채용절차", "process", "hiringProcess"], "")),
      deadline: String(pickValue(item, ["마감일", "deadline"], "")),
      keywords: normalizeKeywords(pickValue(item, ["키워드", "keywords"], "")).join(", "),
      link: String(pickValue(item, ["링크주소", "link", "url"], "")),
    }));
  }

  if (rawRecruitments && typeof rawRecruitments === "object") {
    return Object.entries(rawRecruitments).map(([fallbackTitle, item]) => {
      const recruitData = typeof item === "object" && item !== null ? item : {};

      return {
        title: String(pickValue(recruitData, ["채용 제목", "title", "jobTitle"], fallbackTitle)),
        career: String(pickValue(recruitData, ["경력", "career"], "")),
        process: String(pickValue(recruitData, ["채용절차", "process", "hiringProcess"], "")),
        deadline: String(pickValue(recruitData, ["마감일", "deadline"], "")),
        keywords: normalizeKeywords(pickValue(recruitData, ["키워드", "keywords"], "")).join(", "),
        link: String(pickValue(recruitData, ["링크주소", "link", "url"], "")),
      };
    });
  }

  return [];
}

function toFormState(companyData) {
  const recruitments = normalizeRecruitments(companyData);

  return {
    name: String(pickValue(companyData, ["기업명", "name", "companyName"], "")),
    address: String(pickValue(companyData, ["주소", "address", "location", "지역"], "")),
    entrySalary: String(pickValue(companyData, ["신입 연봉", "entrySalary", "startingSalary"], "")),
    careerSalary: String(pickValue(companyData, ["1~3년차 연봉", "careerSalary", "salary1to3Years"], "")),
    tier: String(pickValue(companyData, ["티어", "tier"], "")),
    employeeCount: String(pickValue(companyData, ["사원수", "employeeCount", "employees"], "")),
    revenue: String(pickValue(companyData, ["매출액", "revenue"], "")),
    capital: String(pickValue(companyData, ["자본금", "capital"], "")),
    trend: String(pickValue(companyData, ["최신 동향 및 특징", "trend", "latestTrend"], "")),
    recruitments: recruitments.length > 0 ? recruitments : [{ ...EMPTY_RECRUITMENT }],
  };
}

function buildRecruitmentMap(recruitments) {
  const recruitmentMap = {};

  recruitments.forEach((item, index) => {
    const title = item.title.trim();
    const career = item.career.trim();
    const process = item.process.trim();
    const deadline = item.deadline.trim();
    const link = item.link.trim();
    const keywords = normalizeKeywords(item.keywords);

    const hasAnyValue = title || career || process || deadline || link || keywords.length > 0;
    if (!hasAnyValue) {
      return;
    }

    const baseKey = title || `공고-${index + 1}`;
    let key = baseKey;
    let counter = 2;
    while (recruitmentMap[key]) {
      key = `${baseKey}-${counter}`;
      counter += 1;
    }

    recruitmentMap[key] = {
      "채용 제목": title || baseKey,
      경력: career,
      채용절차: process,
      마감일: deadline,
      키워드: keywords,
      링크주소: link,
    };
  });

  return recruitmentMap;
}

function buildPayload(formState) {
  return {
    기업명: formState.name.trim(),
    주소: formState.address.trim(),
    "신입 연봉": formState.entrySalary.trim(),
    "1~3년차 연봉": formState.careerSalary.trim(),
    티어: formState.tier.trim(),
    사원수: formState.employeeCount.trim(),
    매출액: formState.revenue.trim(),
    자본금: formState.capital.trim(),
    "최신 동향 및 특징": formState.trend.trim(),
    채용정보: buildRecruitmentMap(formState.recruitments),
  };
}

export default function ManagePage() {
  const router = useRouter();
  const [authState, setAuthState] = useState("checking");
  const [companyDocs, setCompanyDocs] = useState([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [formState, setFormState] = useState(createEmptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [targetCompanyId, setTargetCompanyId] = useState("");
  const [targetCompanyName, setTargetCompanyName] = useState("");

  const selectedCompany = useMemo(() => {
    return companyDocs.find((item) => item.id === selectedCompanyId) ?? null;
  }, [companyDocs, selectedCompanyId]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    setTargetCompanyId((params.get("id") ?? "").trim());
    setTargetCompanyName((params.get("name") ?? "").trim());
  }, []);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAuthState("unauthorized");
        router.replace("/");
        return;
      }

      try {
        await user.getIdToken();
        if (!isAdminEmail(user.email)) {
          setAuthState("forbidden");
          setErrorMessage("관리 페이지는 admin@admin.com 계정만 접근할 수 있습니다.");
          router.replace("/list");
          return;
        }
        setAuthState("authorized");
      } catch (error) {
        console.error(error);
        setAuthState("unauthorized");
        router.replace("/");
      }
    });

    return unsubscribeAuth;
  }, [router]);

  useEffect(() => {
    if (authState !== "authorized") {
      return undefined;
    }

    const unsubscribeCompanies = onSnapshot(
      collection(db, "companies"),
      (snapshot) => {
        const mapped = snapshot.docs
          .map((snapshotDoc) => {
            const data = snapshotDoc.data();
            return {
              id: snapshotDoc.id,
              name: String(pickValue(data, ["기업명", "name", "companyName"], "이름 없음")),
              data,
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name, "ko"));

        setCompanyDocs(mapped);
      },
      (error) => {
        console.error(error);
        setErrorMessage("회사 목록을 불러오지 못했습니다. Firestore 권한을 확인하세요.");
      },
    );

    return unsubscribeCompanies;
  }, [authState]);

  useEffect(() => {
    if (!selectedCompany) {
      return;
    }

    setFormState(toFormState(selectedCompany.data));
  }, [selectedCompany]);

  useEffect(() => {
    if (!companyDocs.length) {
      return;
    }

    if (targetCompanyId) {
      const matchedById = companyDocs.find((company) => company.id === targetCompanyId);
      if (matchedById) {
        setSelectedCompanyId(matchedById.id);
        return;
      }
    }

    if (targetCompanyName) {
      const normalizedTargetName = targetCompanyName.toLowerCase();
      const matchedByName =
        companyDocs.find((company) => company.name.toLowerCase() === normalizedTargetName) ??
        companyDocs.find((company) => company.name.toLowerCase().includes(normalizedTargetName));

      if (matchedByName) {
        setSelectedCompanyId(matchedByName.id);
      }
    }
  }, [companyDocs, targetCompanyId, targetCompanyName]);

  const handleChangeField = (fieldName, value) => {
    setFormState((previous) => ({
      ...previous,
      [fieldName]: value,
    }));
  };

  const handleChangeRecruitment = (index, fieldName, value) => {
    setFormState((previous) => ({
      ...previous,
      recruitments: previous.recruitments.map((recruitment, recruitmentIndex) => {
        if (recruitmentIndex !== index) {
          return recruitment;
        }

        return {
          ...recruitment,
          [fieldName]: value,
        };
      }),
    }));
  };

  const handleAddRecruitment = () => {
    setFormState((previous) => ({
      ...previous,
      recruitments: [...previous.recruitments, { ...EMPTY_RECRUITMENT }],
    }));
  };

  const handleRemoveRecruitment = (index) => {
    setFormState((previous) => {
      const nextRecruitments = previous.recruitments.filter((_, recruitmentIndex) => recruitmentIndex !== index);
      return {
        ...previous,
        recruitments: nextRecruitments.length > 0 ? nextRecruitments : [{ ...EMPTY_RECRUITMENT }],
      };
    });
  };

  const handleChooseCompany = (companyId) => {
    setStatusMessage("");
    setErrorMessage("");
    setSelectedCompanyId(companyId);

    if (!companyId) {
      setFormState(createEmptyForm());
    }
  };

  const handleCreateNew = () => {
    setSelectedCompanyId("");
    setFormState(createEmptyForm());
    setStatusMessage("");
    setErrorMessage("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatusMessage("");
    setErrorMessage("");

    if (!formState.name.trim()) {
      setErrorMessage("기업명은 필수입니다.");
      return;
    }

    const payload = buildPayload(formState);
    setIsSaving(true);

    try {
      if (selectedCompanyId) {
        await setDoc(doc(db, "companies", selectedCompanyId), payload);
        setStatusMessage("회사 정보를 수정했습니다.");
      } else {
        const docRef = await addDoc(collection(db, "companies"), payload);
        setSelectedCompanyId(docRef.id);
        setStatusMessage("회사 정보를 추가했습니다.");
      }
    } catch (error) {
      console.error(error);
      setErrorMessage("저장 중 오류가 발생했습니다. Firestore 권한을 확인해 주세요.");
    } finally {
      setIsSaving(false);
    }
  };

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
        <h1 className={styles.title}>Company Manage</h1>
        <p className={styles.subtitle}>companies 컬렉션에 회사 정보를 추가/수정합니다.</p>
      </header>

      <section className={styles.selectorCard}>
        <label htmlFor="company-select" className={styles.selectorLabel}>
          수정 대상
        </label>
        <div className={styles.selectorRow}>
          <select
            id="company-select"
            className={styles.selectorInput}
            value={selectedCompanyId}
            onChange={(event) => handleChooseCompany(event.target.value)}
          >
            <option value="">새 회사 작성</option>
            {companyDocs.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>

          <button type="button" className={styles.secondaryButton} onClick={handleCreateNew}>
            새로 작성
          </button>
        </div>
      </section>

      {errorMessage ? <p className={styles.errorText}>{errorMessage}</p> : null}
      {statusMessage ? <p className={styles.successText}>{statusMessage}</p> : null}

      <form className={styles.formCard} onSubmit={handleSubmit}>
        <section className={styles.fieldGrid}>
          <label className={styles.fieldLabel}>
            기업명
            <input
              className={styles.textInput}
              value={formState.name}
              onChange={(event) => handleChangeField("name", event.target.value)}
              required
            />
          </label>

          <label className={styles.fieldLabel}>
            회사 주소지
            <input
              className={styles.textInput}
              value={formState.address}
              onChange={(event) => handleChangeField("address", event.target.value)}
            />
          </label>

          <label className={styles.fieldLabel}>
            티어
            <input
              className={styles.textInput}
              value={formState.tier}
              onChange={(event) => handleChangeField("tier", event.target.value)}
            />
          </label>

          <label className={styles.fieldLabel}>
            신입 연봉
            <input
              className={styles.textInput}
              value={formState.entrySalary}
              onChange={(event) => handleChangeField("entrySalary", event.target.value)}
            />
          </label>

          <label className={styles.fieldLabel}>
            1~3년차 연봉
            <input
              className={styles.textInput}
              value={formState.careerSalary}
              onChange={(event) => handleChangeField("careerSalary", event.target.value)}
            />
          </label>

          <label className={styles.fieldLabel}>
            사원수
            <input
              className={styles.textInput}
              value={formState.employeeCount}
              onChange={(event) => handleChangeField("employeeCount", event.target.value)}
            />
          </label>

          <label className={styles.fieldLabel}>
            매출액
            <input
              className={styles.textInput}
              value={formState.revenue}
              onChange={(event) => handleChangeField("revenue", event.target.value)}
            />
          </label>

          <label className={styles.fieldLabel}>
            자본금
            <input
              className={styles.textInput}
              value={formState.capital}
              onChange={(event) => handleChangeField("capital", event.target.value)}
            />
          </label>
        </section>

        <label className={styles.fieldLabel}>
          최신 동향 및 특징
          <textarea
            className={styles.textarea}
            rows={4}
            value={formState.trend}
            onChange={(event) => handleChangeField("trend", event.target.value)}
          />
        </label>

        <section className={styles.recruitSection}>
          <div className={styles.recruitHeader}>
            <h2 className={styles.recruitTitle}>채용정보(map)</h2>
            <button type="button" className={styles.secondaryButton} onClick={handleAddRecruitment}>
              공고 추가
            </button>
          </div>

          <div className={styles.recruitList}>
            {formState.recruitments.map((recruitment, index) => (
              <article className={styles.recruitCard} key={`recruit-${index}`}>
                <div className={styles.recruitGrid}>
                  <label className={styles.fieldLabel}>
                    채용 제목
                    <input
                      className={styles.textInput}
                      value={recruitment.title}
                      onChange={(event) => handleChangeRecruitment(index, "title", event.target.value)}
                    />
                  </label>

                  <label className={styles.fieldLabel}>
                    경력
                    <input
                      className={styles.textInput}
                      value={recruitment.career}
                      onChange={(event) => handleChangeRecruitment(index, "career", event.target.value)}
                    />
                  </label>

                  <label className={styles.fieldLabel}>
                    채용절차
                    <input
                      className={styles.textInput}
                      value={recruitment.process}
                      onChange={(event) => handleChangeRecruitment(index, "process", event.target.value)}
                    />
                  </label>

                  <label className={styles.fieldLabel}>
                    마감일
                    <input
                      className={styles.textInput}
                      value={recruitment.deadline}
                      onChange={(event) => handleChangeRecruitment(index, "deadline", event.target.value)}
                    />
                  </label>

                  <label className={styles.fieldLabel}>
                    키워드(쉼표 구분)
                    <input
                      className={styles.textInput}
                      value={recruitment.keywords}
                      onChange={(event) => handleChangeRecruitment(index, "keywords", event.target.value)}
                    />
                  </label>
                </div>

                <label className={styles.fieldLabel}>
                  링크주소
                  <input
                    className={styles.textInput}
                    value={recruitment.link}
                    onChange={(event) => handleChangeRecruitment(index, "link", event.target.value)}
                  />
                </label>

                <div className={styles.recruitActions}>
                  <button type="button" className={styles.removeButton} onClick={() => handleRemoveRecruitment(index)}>
                    공고 삭제
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className={styles.submitRow}>
          <button className={styles.primaryButton} type="submit" disabled={isSaving}>
            {isSaving ? "저장 중..." : selectedCompanyId ? "수정 저장" : "신규 저장"}
          </button>
        </div>
      </form>
    </main>
  );
}
