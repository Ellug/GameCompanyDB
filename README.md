# GameCompanyDB

GameCompanyDB는 게임 회사 정보와 채용 정보를 Firestore에 저장하고,
Next.js UI에서 목록/상세/관리 화면으로 제공하는 데이터 보드 프로젝트입니다.

## 기술 스택

- Next.js 16 (App Router)
- React 19
- Firebase Auth
- Firestore
- Firebase Admin SDK
- Node.js ESM Script (`scripts/*.mjs`)

## 시스템 개요

프로젝트는 크게 세 영역으로 구성됩니다.

1. 프론트엔드 앱
- 로그인 페이지(`/`): [app/page.js](app/page.js)
- 회사 목록 페이지(`/list`): [app/list/page.js](app/list/page.js)
- 회사 상세 페이지(`/list/[id]`): [app/list/[id]/page.js](app/list/[id]/page.js)
- 관리자 페이지(`/manage`): [app/manage/page.js](app/manage/page.js)

2. 관리자 API
- 기업 크롤링 동기화 API: [app/api/admin/sync-gamejob-companies/route.js](app/api/admin/sync-gamejob-companies/route.js)
- 채용 크롤링 동기화 API: [app/api/admin/sync-gamejob-jobs/route.js](app/api/admin/sync-gamejob-jobs/route.js)

3. 데이터 파이프라인
- 공통 크롤링 코어: [scripts/gamejob-crawler-core.mjs](scripts/gamejob-crawler-core.mjs)
- 기업 수집: [scripts/gamejob-company-crawler.mjs](scripts/gamejob-company-crawler.mjs)
- 채용 수집: [scripts/gamejob-company-job-crawler.mjs](scripts/gamejob-company-job-crawler.mjs)
- 동기화: [scripts/gamejob-sync-to-firebase.mjs](scripts/gamejob-sync-to-firebase.mjs)
- Firestore 업로더: [scripts/firebase-agent-company-uploader.mjs](scripts/firebase-agent-company-uploader.mjs)

## 디렉토리 구조

- [app/](app)
  - [app/page.js](app/page.js)
  - [app/list/page.js](app/list/page.js)
  - [app/list/[id]/page.js](app/list/[id]/page.js)
  - [app/manage/page.js](app/manage/page.js)
  - [app/api/admin/sync-gamejob-companies/route.js](app/api/admin/sync-gamejob-companies/route.js)
  - [app/api/admin/sync-gamejob-jobs/route.js](app/api/admin/sync-gamejob-jobs/route.js)
- [components/](components)
  - [components/AppNavbar.js](components/AppNavbar.js)
  - [components/CompanyBoard.js](components/CompanyBoard.js)
  - [components/CompanyCard.js](components/CompanyCard.js)
  - [components/CompanySortBar.js](components/CompanySortBar.js)
- [config/company-db-config.mjs](config/company-db-config.mjs)
- [lib/](lib)
  - [lib/firebase-client.js](lib/firebase-client.js)
  - [lib/firebase-admin-auth.js](lib/firebase-admin-auth.js)
  - [lib/admin.js](lib/admin.js)
  - [lib/company-view-model.mjs](lib/company-view-model.mjs)
- [scripts/](scripts)
  - [scripts/gamejob-crawler-core.mjs](scripts/gamejob-crawler-core.mjs)
  - [scripts/gamejob-company-crawler.mjs](scripts/gamejob-company-crawler.mjs)
  - [scripts/gamejob-company-job-crawler.mjs](scripts/gamejob-company-job-crawler.mjs)
  - [scripts/gamejob-sync-to-firebase.mjs](scripts/gamejob-sync-to-firebase.mjs)
  - [scripts/firebase-agent-company-uploader.mjs](scripts/firebase-agent-company-uploader.mjs)
- [data/](data)

## 인증/권한 모델

- 클라이언트 인증은 [lib/firebase-client.js](lib/firebase-client.js)에서 Firebase Auth를 사용합니다.
- 관리자 계정 식별은 [lib/admin.js](lib/admin.js)의 `admin@admin.com` 고정 규칙을 사용합니다.
- 관리자 API는 [lib/firebase-admin-auth.js](lib/firebase-admin-auth.js) 기반 Bearer ID Token 검증 후 실행됩니다.
- 일반 사용자와 관리자의 접근 기능을 분리합니다.

## 데이터 모델

Firestore 컬렉션은 `companies`를 사용합니다.
필드 정의는 [config/company-db-config.mjs](config/company-db-config.mjs)에 있습니다.

- 회사 정보
  - `기업명`, `주소`, `신입 연봉`, `1~3년차 연봉`, `티어`, `사원수`, `매출액`, `자본금`, `최신 동향 및 특징`
- 채용 정보(map)
  - `채용 제목`, `경력`, `채용절차`, `마감일`, `키워드`, `링크주소`

`채용정보`는 map 구조로 관리되며, 제목 key 충돌 시 suffix를 붙여 유일성을 유지합니다.

## 크롤링 설계

크롤링은 브라우저 자동화가 아니라 `fetch + HTML 파싱` 방식입니다.

- 공통 계층: [scripts/gamejob-crawler-core.mjs](scripts/gamejob-crawler-core.mjs)
  - 쿠키 jar 유지
  - 요청 헤더/user-agent 관리
  - 텍스트 정규화(회사명/경력/마감일)
  - HTML 파싱 유틸

- 기업 수집: [scripts/gamejob-company-crawler.mjs](scripts/gamejob-company-crawler.mjs)
  - 기업 목록 페이지 순회
  - 기업명/사원수/매출액 수집
  - 옵션 기반 주소 보강

- 채용 수집: [scripts/gamejob-company-job-crawler.mjs](scripts/gamejob-company-job-crawler.mjs)
  - 대상 기업명 기준 매칭
  - 공고 상세 파싱
  - scope(`unity-client`, `client`, `all`) 필터링
  - 키워드 추출 및 중복 제거

- 동기화: [scripts/gamejob-sync-to-firebase.mjs](scripts/gamejob-sync-to-firebase.mjs)
  - 기업 데이터 + 채용 데이터 병합
  - 동기화 결과 JSON 산출
  - 업로더 호출

## 업로더 설계

업로더 [scripts/firebase-agent-company-uploader.mjs](scripts/firebase-agent-company-uploader.mjs)는 아래 책임을 가집니다.

- 입력 JSON 검증
- 필드/키워드/링크 정규화
- 회사명 기반 문서 탐색 및 upsert
- 기존 채용 map과 신규 채용 map 병합
- 검증 모드와 반영 모드 분리

## UI 구성

- 레이아웃 엔트리: [app/layout.js](app/layout.js)
- 상단 네비게이션/테마 토글: [components/AppNavbar.js](components/AppNavbar.js)
- 목록 보드/카드: [components/CompanyBoard.js](components/CompanyBoard.js), [components/CompanyCard.js](components/CompanyCard.js)
- 정렬 바: [components/CompanySortBar.js](components/CompanySortBar.js)
- 상세 페이지 채용 드롭다운: [app/list/[id]/page.js](app/list/[id]/page.js)

