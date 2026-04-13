#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import {
  COMPANY_FIELD,
} from "../config/company-db-config.mjs";
import { crawlGamejobCompanies } from "./gamejob-company-crawler.mjs";
import { crawlGamejobCompanyJobs } from "./gamejob-company-job-crawler.mjs";
import { uploadFromFile } from "./firebase-agent-company-uploader.mjs";

const VALID_JOB_SCOPES = new Set(["unity-client", "client", "all"]);

function printHelp() {
  process.stdout.write(
    [
      "Usage:",
      "  node scripts/gamejob-sync-to-firebase.mjs [options]",
      "",
      "Options:",
      "  --max-company-pages <num>   Max company-list pages (default: 700)",
      "  --resolve-addresses         Resolve addresses from detail pages",
      "  --skip-jobs                 Skip company-job crawling",
      "  --job-scope <scope>         unity-client | client | all (default: unity-client)",
      "  --max-job-pages <num>       Max job-list pages (default: 25)",
      "  --companies-output <path>   Intermediate company JSON output path",
      "  --jobs-output <path>        Intermediate job JSON output path",
      "  --output <path>             Final merged JSON output path",
      "  --dry-run-upload            Run firebase upload dry-run",
      "  --upload                    Run dry-run then real upload",
      "  --help                      Show help",
      "",
    ].join("\n"),
  );
}

function parseArgs(argv) {
  const options = {
    maxCompanyPages: 700,
    resolveAddresses: false,
    includeJobs: true,
    jobScope: "unity-client",
    maxJobPages: 25,
    companiesOutputPath: "",
    jobsOutputPath: "",
    outputPath: "",
    dryRunUpload: false,
    upload: false,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--resolve-addresses") {
      options.resolveAddresses = true;
      continue;
    }
    if (arg === "--skip-jobs") {
      options.includeJobs = false;
      continue;
    }
    if (arg === "--dry-run-upload") {
      options.dryRunUpload = true;
      continue;
    }
    if (arg === "--upload") {
      options.upload = true;
      continue;
    }
    if (arg === "--max-company-pages") {
      options.maxCompanyPages = Number.parseInt(argv[index + 1] ?? "", 10);
      index += 1;
      continue;
    }
    if (arg === "--job-scope") {
      options.jobScope = String(argv[index + 1] ?? "").trim().toLowerCase();
      index += 1;
      continue;
    }
    if (arg === "--max-job-pages") {
      options.maxJobPages = Number.parseInt(argv[index + 1] ?? "", 10);
      index += 1;
      continue;
    }
    if (arg === "--companies-output") {
      options.companiesOutputPath = path.resolve(process.cwd(), argv[index + 1] ?? "");
      index += 1;
      continue;
    }
    if (arg === "--jobs-output") {
      options.jobsOutputPath = path.resolve(process.cwd(), argv[index + 1] ?? "");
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

  if (!Number.isFinite(options.maxCompanyPages) || options.maxCompanyPages <= 0) {
    throw new Error(`Invalid --max-company-pages: ${options.maxCompanyPages}`);
  }
  if (!VALID_JOB_SCOPES.has(options.jobScope)) {
    throw new Error(`Invalid --job-scope: ${options.jobScope}`);
  }
  if (!Number.isFinite(options.maxJobPages) || options.maxJobPages <= 0) {
    throw new Error(`Invalid --max-job-pages: ${options.maxJobPages}`);
  }

  const date = new Date().toISOString().slice(0, 10);
  if (!options.companiesOutputPath) {
    options.companiesOutputPath = path.resolve(process.cwd(), "data", `gamejob-companies-${date}.json`);
  }
  if (!options.jobsOutputPath) {
    options.jobsOutputPath = path.resolve(process.cwd(), "data", `gamejob-company-jobs-${date}.json`);
  }
  if (!options.outputPath) {
    options.outputPath = path.resolve(process.cwd(), "data", `gamejob-sync-${date}.json`);
  }

  return options;
}

function readJsonWithBom(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  return JSON.parse(text);
}

function mergeCompanyAndJobPayload(companiesPayload, jobsPayload) {
  const companies = Array.isArray(companiesPayload?.companies) ? companiesPayload.companies : [];
  const jobCompanies = Array.isArray(jobsPayload?.companies) ? jobsPayload.companies : [];

  const jobsByName = new Map();
  for (const item of jobCompanies) {
    const companyName = String(item?.[COMPANY_FIELD.NAME] ?? "").trim();
    if (!companyName) continue;
    const recruitments = item?.[COMPANY_FIELD.RECRUITMENTS];
    if (!recruitments || typeof recruitments !== "object" || Array.isArray(recruitments)) {
      continue;
    }
    jobsByName.set(companyName, recruitments);
  }

  const merged = companies.map((company) => {
    const companyName = String(company?.[COMPANY_FIELD.NAME] ?? "").trim();
    return {
      ...company,
      [COMPANY_FIELD.RECRUITMENTS]: jobsByName.get(companyName) ?? {},
    };
  });

  return merged;
}

export async function syncGamejobToFirebase(runOptions = {}) {
  const date = new Date().toISOString().slice(0, 10);
  const options = {
    maxCompanyPages: Number.parseInt(String(runOptions.maxCompanyPages ?? 700), 10),
    resolveAddresses: Boolean(runOptions.resolveAddresses),
    includeJobs: runOptions.includeJobs !== false,
    jobScope: String(runOptions.jobScope ?? "unity-client").trim().toLowerCase(),
    maxJobPages: Number.parseInt(String(runOptions.maxJobPages ?? 25), 10),
    companiesOutputPath: runOptions.companiesOutputPath
      ? path.resolve(process.cwd(), String(runOptions.companiesOutputPath))
      : path.resolve(process.cwd(), "data", `gamejob-companies-${date}.json`),
    jobsOutputPath: runOptions.jobsOutputPath
      ? path.resolve(process.cwd(), String(runOptions.jobsOutputPath))
      : path.resolve(process.cwd(), "data", `gamejob-company-jobs-${date}.json`),
    outputPath: runOptions.outputPath
      ? path.resolve(process.cwd(), String(runOptions.outputPath))
      : path.resolve(process.cwd(), "data", `gamejob-sync-${date}.json`),
    dryRunUpload: Boolean(runOptions.dryRunUpload),
    upload: Boolean(runOptions.upload),
  };

  if (!Number.isFinite(options.maxCompanyPages) || options.maxCompanyPages <= 0) {
    throw new Error(`Invalid maxCompanyPages: ${options.maxCompanyPages}`);
  }
  if (!VALID_JOB_SCOPES.has(options.jobScope)) {
    throw new Error(`Invalid jobScope: ${options.jobScope}`);
  }
  if (!Number.isFinite(options.maxJobPages) || options.maxJobPages <= 0) {
    throw new Error(`Invalid maxJobPages: ${options.maxJobPages}`);
  }

  const companySummary = await crawlGamejobCompanies({
    maxPages: options.maxCompanyPages,
    resolveAddresses: options.resolveAddresses,
    outputPath: options.companiesOutputPath,
  });

  let jobSummary = {
    ok: true,
    targetCompanies: 0,
    jobsScanned: 0,
    jobsMatchedByCompany: 0,
    jobsKept: 0,
    outputPath: "",
  };

  if (options.includeJobs) {
    jobSummary = await crawlGamejobCompanyJobs({
      companiesFilePath: options.companiesOutputPath,
      jobScope: options.jobScope,
      maxPages: options.maxJobPages,
      outputPath: options.jobsOutputPath,
    });
  }

  const companiesPayload = readJsonWithBom(options.companiesOutputPath);
  const jobsPayload = options.includeJobs
    ? readJsonWithBom(options.jobsOutputPath)
    : { companies: [] };
  const mergedCompanies = mergeCompanyAndJobPayload(companiesPayload, jobsPayload);

  const mergedOutput = {
    generatedAt: new Date().toISOString(),
    source: "https://gamejob.co.kr",
    scope: "sync",
    jobScope: options.includeJobs ? options.jobScope : "none",
    companies: mergedCompanies,
  };

  fs.mkdirSync(path.dirname(options.outputPath), { recursive: true });
  fs.writeFileSync(options.outputPath, JSON.stringify(mergedOutput, null, 2), "utf8");

  const summary = {
    ok: true,
    mode: "all-companies",
    companiesCollected: companySummary.companiesCollected,
    companiesOutputPath: options.companiesOutputPath,
    jobsOutputPath: options.includeJobs ? options.jobsOutputPath : "",
    jobsScanned: jobSummary.jobsScanned,
    jobsMatchedByCompany: jobSummary.jobsMatchedByCompany,
    jobsKept: jobSummary.jobsKept,
    outputPath: options.outputPath,
    companyCrawl: companySummary,
    jobCrawl: jobSummary,
    upload: null,
  };

  if (options.dryRunUpload || options.upload) {
    summary.upload = {
      dryRun: await uploadFromFile({
        filePath: options.outputPath,
        dryRun: true,
      }),
    };
  }

  if (options.upload) {
    summary.upload = {
      ...(summary.upload ?? {}),
      apply: await uploadFromFile({
        filePath: options.outputPath,
        dryRun: false,
      }),
    };
  }

  return summary;
}

async function runCli() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  const summary = await syncGamejobToFirebase(options);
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
