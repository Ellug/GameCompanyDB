#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import {
  COMPANY_FIELD,
} from "../config/company-db-config.mjs";
import {
  GAMEJOB_BASE_URL,
  GAMEJOB_COMPANY_LIST_URL,
  GamejobClient,
  normalizeWhitespace,
  parseCompanyAddress,
  parseCompanyListCandidates,
} from "./gamejob-crawler-core.mjs";

const DEFAULT_MAX_PAGES = 700;

function parseArgs(argv) {
  const options = {
    maxPages: DEFAULT_MAX_PAGES,
    resolveAddresses: false,
    outputPath: "",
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

  if (!Number.isFinite(options.maxPages) || options.maxPages <= 0) {
    throw new Error(`Invalid --max-pages: ${options.maxPages}`);
  }

  if (!options.outputPath) {
    const date = new Date().toISOString().slice(0, 10);
    options.outputPath = path.resolve(process.cwd(), "data", `gamejob-companies-${date}.json`);
  }

  return options;
}

function printHelp() {
  process.stdout.write(
    [
      "Usage:",
      "  node scripts/gamejob-company-crawler.mjs [options]",
      "",
      "Options:",
      "  --max-pages <number>     Max company-list pages to scan (default: 700)",
      "  --resolve-addresses      Fetch address from company detail pages",
      "  --output <path>          Output JSON path",
      "  --help                   Show help",
      "",
    ].join("\n"),
  );
}

function createCompanyPayload(candidate) {
  return {
    [COMPANY_FIELD.NAME]: candidate.companyName,
    [COMPANY_FIELD.ADDRESS]: "",
    [COMPANY_FIELD.ENTRY_SALARY]: "",
    [COMPANY_FIELD.CAREER_SALARY]: "",
    [COMPANY_FIELD.TIER]: "",
    [COMPANY_FIELD.EMPLOYEE_COUNT]: normalizeWhitespace(candidate.employeeCount),
    [COMPANY_FIELD.REVENUE]: normalizeWhitespace(candidate.revenue),
    [COMPANY_FIELD.CAPITAL]: "",
    [COMPANY_FIELD.TREND]: "",
    [COMPANY_FIELD.RECRUITMENTS]: {},
    _rawSource: {
      gamejobCompanyId: candidate.companyId,
      gamejobCompanyName: candidate.companyName,
      gamejobCompanyDetailUrl: `${GAMEJOB_BASE_URL}/Company/Detail?tabcode=1&M=${encodeURIComponent(candidate.companyId)}`,
    },
  };
}

export async function crawlGamejobCompanies(runOptions = {}) {
  const options = {
    maxPages: Number.parseInt(String(runOptions.maxPages ?? DEFAULT_MAX_PAGES), 10),
    resolveAddresses: Boolean(runOptions.resolveAddresses),
    outputPath: runOptions.outputPath
      ? path.resolve(process.cwd(), String(runOptions.outputPath))
      : path.resolve(process.cwd(), "data", `gamejob-companies-${new Date().toISOString().slice(0, 10)}.json`),
  };

  if (!Number.isFinite(options.maxPages) || options.maxPages <= 0) {
    throw new Error(`Invalid maxPages: ${options.maxPages}`);
  }

  const client = new GamejobClient();
  await client.requestText(GAMEJOB_COMPANY_LIST_URL, { referer: GAMEJOB_BASE_URL });

  const byCompanyId = new Map();
  let pagesScanned = 0;

  for (let page = 1; page <= options.maxPages; page += 1) {
    const html = await client.requestText(`${GAMEJOB_BASE_URL}/Company/Company_List`, {
      method: "POST",
      ajax: true,
      referer: GAMEJOB_COMPANY_LIST_URL,
      data: {
        page: String(page),
        menucode: "search",
        ctype: "",
        local: "",
        cname: "",
      },
    });

    pagesScanned = page;
    const candidates = parseCompanyListCandidates(html);
    if (candidates.length === 0) {
      break;
    }

    for (const candidate of candidates) {
      if (!byCompanyId.has(candidate.companyId)) {
        byCompanyId.set(candidate.companyId, candidate);
      }
    }
  }

  const companies = [...byCompanyId.values()].map(createCompanyPayload);

  let resolvedAddresses = 0;
  let missingAddresses = 0;
  const addressErrors = [];

  if (options.resolveAddresses) {
    for (const company of companies) {
      const companyId = company._rawSource?.gamejobCompanyId ?? "";
      if (!companyId) {
        missingAddresses += 1;
        continue;
      }

      try {
        const detailHtml = await client.requestText(
          `${GAMEJOB_BASE_URL}/Company/Detail?tabcode=1&M=${encodeURIComponent(companyId)}`,
          { referer: GAMEJOB_COMPANY_LIST_URL },
        );
        const address = parseCompanyAddress(detailHtml);
        company[COMPANY_FIELD.ADDRESS] = address;
        if (address) resolvedAddresses += 1;
        else missingAddresses += 1;
      } catch (error) {
        missingAddresses += 1;
        addressErrors.push({
          companyId,
          companyName: company[COMPANY_FIELD.NAME],
          message: error?.message ?? "unknown_error",
        });
      }
    }
  }

  const output = {
    generatedAt: new Date().toISOString(),
    source: GAMEJOB_BASE_URL,
    scope: "companies",
    companies,
  };

  fs.mkdirSync(path.dirname(options.outputPath), { recursive: true });
  fs.writeFileSync(options.outputPath, JSON.stringify(output, null, 2), "utf8");

  return {
    ok: true,
    pagesScanned,
    companiesCollected: companies.length,
    resolveAddresses: options.resolveAddresses,
    resolvedAddresses,
    missingAddresses,
    addressErrors,
    outputPath: options.outputPath,
  };
}

async function runCli() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  const summary = await crawlGamejobCompanies(options);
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
