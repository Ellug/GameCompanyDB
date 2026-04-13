# GameCompanyDB
Game Company DB for Me

## Agent DB Upload

DB 폼/필드 정의는 [config/company-db-config.mjs](config/company-db-config.mjs) 기준입니다.

Firebase에 에이전트가 직접 업로드하려면:

```bash
npm run db:upload -- --file ./companies.json
```

옵션:
- `--json '<json>'` : JSON 문자열 직접 전달
- `--stdin` : 표준입력으로 전달
- `--dry-run` : 검증/정규화만 수행 (DB 미작성)
- `--service-account <path>` : 서비스 계정 키 경로 직접 지정

서비스 계정 키 우선순위:
1. `FIREBASE_SERVICE_ACCOUNT_JSON`
2. `--service-account` 또는 `FIREBASE_SERVICE_ACCOUNT_PATH`
3. 프로젝트 루트의 `*firebase-adminsdk*.json` 자동 탐색

## Gamejob Crawling

기업 목록만 수집:

```bash
npm run crawl:companies
```

기업별 공고만 수집:

```bash
npm run crawl:jobs
```

특정 회사 파일 기준으로 공고 수집:

```bash
npm run crawl:jobs -- --companies-file ./data/gamejob-companies-YYYY-MM-DD.json
```

기업 + 공고 수집 후 병합:

```bash
npm run crawl:sync
```

수집 후 업로드 dry-run:

```bash
npm run crawl:sync:dry
```

수집 후 실제 업로드:

```bash
npm run crawl:sync:upload
```

```bash
node scripts/gamejob-sync-to-firebase.mjs --job-scope client --max-job-pages 30 --upload
```

주소 상세 수집 포함:

```bash
node scripts/gamejob-sync-to-firebase.mjs --resolve-addresses
```
