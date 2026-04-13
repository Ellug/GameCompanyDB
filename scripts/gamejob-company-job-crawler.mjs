#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import {
  COMPANY_FIELD,
  RECRUITMENT_FIELD,
} from "../config/company-db-config.mjs";
import {
  GAMEJOB_BASE_URL,
  GAMEJOB_JOB_LIST_URL,
  GamejobClient,
  normalizeCareer,
  normalizeCompanyName,
  normalizeDeadline,
  normalizeWhitespace,
  parseJobRows,
  parseKeywordsFromJobDetail,
  shouldIncludeJob,
  stripTags,
  toUniqueJobKey,
} from "./gamejob-crawler-core.mjs";

const DEFAULT_MAX_PAGES = 25;
const VALID_SCOPES = new Set(["unity-client", "client", "all"]);

function printHelp() {
  process.stdout.write(
    [
      "Usage:",
      "  node scripts/gamejob-company-job-crawler.mjs --companies-file <path> [options]",
      "",
      "Options:",
      "  --companies-file <path>   Source company JSON path (default: data/gamejob-companies-YYYY-MM-DD.json)",
      "  --job-scope <scope>       unity-client | client | all (default: unity-client)",
      "  --max-pages <number>      Max job-list pages to scan (default: 25)",
      "  --output <path>           Output JSON path",
      "  --help                    Show help",
      "",
    ].join("\n"),
  );
}

function parseArgs(argv) {
  const date = new Date().toISOString().slice(0, 10);
  const options = {
    companiesFilePath: path.resolve(process.cwd(), "data", `gamejob-companies-${date}.json`),
    jobScope: "unity-client",
    maxPages: DEFAULT_MAX_PAGES,
    outputPath: "",
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--companies-file") {
      options.companiesFilePath = path.resolve(process.cwd(), argv[index + 1] ?? "");
      index += 1;
      continue;
    }
    if (arg === "--job-scope") {
      options.jobScope = String(argv[index + 1] ?? "").trim().toLowerCase();
      index += 1;
      continue;
    }
    if (arg === "--max-pages") {
      options.maxPages = Number.parseInt(argv[index + 1] ?? "", 10);
      index += 1;
      continue;
    }
    if (arg === "--output") {
      options.outputPath = path.resolve(process.cwd(), argv[index + 1] ?? "");
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!VALID_SCOPES.has(options.jobScope)) {
    throw new Error(`Invalid --job-scope: ${options.jobScope}`);
  }
  if (!Number.isFinite(options.maxPages) || options.maxPages <= 0) {
    throw new Error(`Invalid --max-pages: ${options.maxPages}`);
  }
  if (!options.outputPath) {
    const date = new Date().toISOString().slice(0, 10);
    options.outputPath = path.resolve(process.cwd(), "data", `gamejob-company-jobs-${date}.json`);
  }

  return options;
}

function readJsonWithBom(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  return JSON.parse(text);
}

function loadTargetCompanyNames(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`companies-file not found: ${filePath}`);
  }

  const payload = readJsonWithBom(filePath);
  const companies = Array.isArray(payload?.companies) ? payload.companies : [];
  const names = companies
    .map((item) => normalizeWhitespace(item?.[COMPANY_FIELD.NAME]))
    .filter(Boolean);

  if (names.length === 0) {
    throw new Error(`No ${COMPANY_FIELD.NAME} values in companies-file: ${filePath}`);
  }

  const byNormalized = new Map();
  for (const name of names) {
    const key = normalizeCompanyName(name);
    if (!key || byNormalized.has(key)) continue;
    byNormalized.set(key, name);
  }

  return byNormalized;
}

function loadTargetCompanyNamesFromArray(names) {
  const byNormalized = new Map();
  const list = Array.isArray(names) ? names : [];

  for (const name of list) {
    const normalizedName = normalizeWhitespace(name);
    if (!normalizedName) continue;
    const key = normalizeCompanyName(normalizedName);
    if (!key || byNormalized.has(key)) continue;
    byNormalized.set(key, normalizedName);
  }

  if (byNormalized.size === 0) {
    throw new Error("No target company names provided.");
  }

  return byNormalized;
}

export async function crawlGamejobCompanyJobs(runOptions = {}) {
  const date = new Date().toISOString().slice(0, 10);
  const options = {
    companiesFilePath: runOptions.companiesFilePath
      ? path.resolve(process.cwd(), String(runOptions.companiesFilePath))
      : path.resolve(process.cwd(), "data", `gamejob-companies-${date}.json`),
    jobScope: String(runOptions.jobScope ?? "unity-client").trim().toLowerCase(),
    maxPages: Number.parseInt(String(runOptions.maxPages ?? DEFAULT_MAX_PAGES), 10),
    outputPath: runOptions.outputPath
      ? path.resolve(process.cwd(), String(runOptions.outputPath))
      : path.resolve(process.cwd(), "data", `gamejob-company-jobs-${date}.json`),
  };

  if (!VALID_SCOPES.has(options.jobScope)) {
    throw new Error(`Invalid jobScope: ${options.jobScope}`);
  }
  if (!Number.isFinite(options.maxPages) || options.maxPages <= 0) {
    throw new Error(`Invalid maxPages: ${options.maxPages}`);
  }

  const targetCompanyByNormalized = Array.isArray(runOptions.targetCompanyNames)
    ? loadTargetCompanyNamesFromArray(runOptions.targetCompanyNames)
    : loadTargetCompanyNames(options.companiesFilePath);
  const client = new GamejobClient();

  const allRows = [];
  const firstPageHtml = await client.requestText(GAMEJOB_JOB_LIST_URL, { referer: GAMEJOB_BASE_URL });
  allRows.push(...parseJobRows(firstPageHtml));

  for (let page = 2; page <= options.maxPages; page += 1) {
    const html = await client.requestText(`${GAMEJOB_BASE_URL}/recruit/_GI_Job_List?Page=${page}`, {
      ajax: true,
      referer: GAMEJOB_JOB_LIST_URL,
    });
    const rows = parseJobRows(html);
    if (rows.length === 0) break;
    allRows.push(...rows);
  }

  const matchedRows = allRows.filter((row) => targetCompanyByNormalized.has(normalizeCompanyName(row.companyName)));
  const uniqueRowsByLink = new Map();
  for (const row of matchedRows) {
    if (!uniqueRowsByLink.has(row.link)) {
      uniqueRowsByLink.set(row.link, row);
    }
  }

  const recruitmentMapByCompany = new Map();
  let keptRows = 0;

  for (const row of uniqueRowsByLink.values()) {
    const canonicalCompanyName = targetCompanyByNormalized.get(normalizeCompanyName(row.companyName));
    if (!canonicalCompanyName) continue;

    const detailHtml = await client.requestText(row.link, { referer: GAMEJOB_JOB_LIST_URL });
    const detailPlainText = normalizeWhitespace(stripTags(detailHtml));
    if (!shouldIncludeJob(options.jobScope, row, detailPlainText)) {
      continue;
    }

    const keywords = parseKeywordsFromJobDetail(detailHtml);
    const existingMap = recruitmentMapByCompany.get(canonicalCompanyName) ?? {};
    const key = toUniqueJobKey(row.title, existingMap);

    existingMap[key] = {
      [RECRUITMENT_FIELD.TITLE]: row.title,
      [RECRUITMENT_FIELD.CAREER]: normalizeCareer(row.career),
      [RECRUITMENT_FIELD.PROCESS]: "",
      [RECRUITMENT_FIELD.DEADLINE]: normalizeDeadline(row.deadline),
      [RECRUITMENT_FIELD.KEYWORDS]: keywords,
      [RECRUITMENT_FIELD.LINK]: row.link,
    };
    recruitmentMapByCompany.set(canonicalCompanyName, existingMap);
    keptRows += 1;
  }

  const companies = [...targetCompanyByNormalized.values()].map((companyName) => ({
    [COMPANY_FIELD.NAME]: companyName,
    [COMPANY_FIELD.RECRUITMENTS]: recruitmentMapByCompany.get(companyName) ?? {},
  }));

  const output = {
    generatedAt: new Date().toISOString(),
    source: GAMEJOB_BASE_URL,
    scope: "company-jobs",
    jobScope: options.jobScope,
    companies,
  };

  fs.mkdirSync(path.dirname(options.outputPath), { recursive: true });
  fs.writeFileSync(options.outputPath, JSON.stringify(output, null, 2), "utf8");

  return {
    ok: true,
    targetCompanies: targetCompanyByNormalized.size,
    jobsScanned: allRows.length,
    jobsMatchedByCompany: matchedRows.length,
    jobsKept: keptRows,
    outputPath: options.outputPath,
  };
}

async function runCli() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  const summary = await crawlGamejobCompanyJobs(options);
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  const entryHref = pathToFileURL(path.resolve(process.argv[1])).href;
  return import.meta.url === entryHref;
}

if (isDirectExecution()) {
  runCli().catch((error) => {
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
}
