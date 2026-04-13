#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import {
  COMPANY_COLLECTION,
  COMPANY_FIELD,
  COMPANY_TEXT_FIELDS,
  RECRUITMENT_FIELD,
} from "../config/company-db-config.mjs";

const SERVICE_ACCOUNT_PATTERN = /firebase-adminsdk.*\.json$/i;

class UploadError extends Error {
  constructor(code, message, details = undefined) {
    super(message);
    this.name = "UploadError";
    this.code = code;
    this.details = details;
  }
}

function printHelp() {
  process.stdout.write(
    [
      "Usage:",
      "  npm run db:upload -- --file ./companies.json",
      "  npm run db:upload -- --json '{\"companies\":[...]}'",
      "  cat companies.json | npm run db:upload -- --stdin",
      "",
      "Options:",
      "  --file <path>              JSON file path",
      "  --json <json-string>       Raw JSON string input",
      "  --stdin                    Read JSON from stdin",
      "  --service-account <path>   Service account key file path",
      "  --dry-run                  Validate only (DB write skipped)",
      "  --help                     Show help",
      "",
      "Required DB schema keys:",
      `  ${COMPANY_FIELD.NAME}, ${COMPANY_FIELD.RECRUITMENTS}`,
    ].join("\n"),
  );
}

function parseArgs(argv) {
  const options = {
    file: "",
    json: "",
    stdin: false,
    dryRun: false,
    serviceAccountPath: "",
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--stdin") {
      options.stdin = true;
      continue;
    }
    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }
    if (arg === "--file") {
      options.file = argv[index + 1] ?? "";
      index += 1;
      continue;
    }
    if (arg === "--json") {
      options.json = argv[index + 1] ?? "";
      index += 1;
      continue;
    }
    if (arg === "--service-account") {
      options.serviceAccountPath = argv[index + 1] ?? "";
      index += 1;
      continue;
    }

    throw new UploadError("invalid_arg", `Unknown argument: ${arg}`);
  }

  return options;
}

function toTrimmedString(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function normalizeKeywords(value) {
  if (Array.isArray(value)) {
    const set = new Set();
    const normalized = [];
    for (const item of value) {
      const keyword = toTrimmedString(item);
      if (!keyword) continue;
      const key = keyword.toLowerCase();
      if (set.has(key)) continue;
      set.add(key);
      normalized.push(keyword);
    }
    return normalized;
  }

  const text = toTrimmedString(value);
  if (!text) return [];
  return normalizeKeywords(
    text
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

function isHttpUrl(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function toUniqueKey(baseKey, existingMap) {
  let candidate = baseKey;
  let suffix = 2;
  while (Object.prototype.hasOwnProperty.call(existingMap, candidate)) {
    candidate = `${baseKey}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

function normalizeRecruitments(rawRecruitments) {
  if (!rawRecruitments || typeof rawRecruitments !== "object" || Array.isArray(rawRecruitments)) {
    throw new UploadError(
      "invalid_recruitments",
      `${COMPANY_FIELD.RECRUITMENTS} must be an object(map).`,
    );
  }

  const normalized = {};

  Object.entries(rawRecruitments).forEach(([mapKey, rawValue], index) => {
    const item = rawValue && typeof rawValue === "object" && !Array.isArray(rawValue) ? rawValue : {};
    const title = toTrimmedString(item[RECRUITMENT_FIELD.TITLE] || mapKey || `공고-${index + 1}`);
    const career = toTrimmedString(item[RECRUITMENT_FIELD.CAREER]);
    const process = toTrimmedString(item[RECRUITMENT_FIELD.PROCESS]);
    const deadline = toTrimmedString(item[RECRUITMENT_FIELD.DEADLINE]);
    const keywords = normalizeKeywords(item[RECRUITMENT_FIELD.KEYWORDS]);
    const link = toTrimmedString(item[RECRUITMENT_FIELD.LINK]);

    if (!isHttpUrl(link)) {
      throw new UploadError("invalid_recruitment_link", `Invalid link for recruitment: ${title}`, { link });
    }

    const hasContent = title || career || process || deadline || keywords.length > 0 || link;
    if (!hasContent) {
      return;
    }

    const uniqueKey = toUniqueKey(title || `공고-${index + 1}`, normalized);
    normalized[uniqueKey] = {
      [RECRUITMENT_FIELD.TITLE]: title || uniqueKey,
      [RECRUITMENT_FIELD.CAREER]: career,
      [RECRUITMENT_FIELD.PROCESS]: process,
      [RECRUITMENT_FIELD.DEADLINE]: deadline,
      [RECRUITMENT_FIELD.KEYWORDS]: keywords,
      [RECRUITMENT_FIELD.LINK]: link,
    };
  });

  return normalized;
}

function normalizeCompany(rawCompany) {
  if (!rawCompany || typeof rawCompany !== "object" || Array.isArray(rawCompany)) {
    throw new UploadError("invalid_company", "Each company must be an object.");
  }

  const companyName = toTrimmedString(rawCompany[COMPANY_FIELD.NAME]);
  if (!companyName) {
    throw new UploadError("missing_company_name", `${COMPANY_FIELD.NAME} is required.`);
  }

  const docIdCandidate = toTrimmedString(rawCompany.문서ID);
  if (docIdCandidate.includes("/")) {
    throw new UploadError("invalid_doc_id", "문서ID cannot include '/'.");
  }

  const data = {
    [COMPANY_FIELD.NAME]: companyName,
    [COMPANY_FIELD.RECRUITMENTS]: normalizeRecruitments(rawCompany[COMPANY_FIELD.RECRUITMENTS] ?? {}),
  };

  for (const field of COMPANY_TEXT_FIELDS) {
    data[field] = toTrimmedString(rawCompany[field]);
  }

  return {
    meta: {
      docId: docIdCandidate,
    },
    data,
  };
}

function slugifyCompanyName(companyName) {
  const base = companyName
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}-]/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  return base || "company";
}

function mergeCompanyData(existingData, incomingData) {
  const existing = existingData && typeof existingData === "object" ? existingData : {};
  const merged = { ...existing };

  merged[COMPANY_FIELD.NAME] = incomingData[COMPANY_FIELD.NAME];

  for (const field of COMPANY_TEXT_FIELDS) {
    const incoming = toTrimmedString(incomingData[field]);
    if (incoming) {
      merged[field] = incoming;
    } else if (merged[field] === undefined || merged[field] === null) {
      merged[field] = "";
    }
  }

  const existingRecruitments =
    existing[COMPANY_FIELD.RECRUITMENTS] &&
      typeof existing[COMPANY_FIELD.RECRUITMENTS] === "object" &&
      !Array.isArray(existing[COMPANY_FIELD.RECRUITMENTS])
      ? existing[COMPANY_FIELD.RECRUITMENTS]
      : {};

  const incomingRecruitments = incomingData[COMPANY_FIELD.RECRUITMENTS];
  merged[COMPANY_FIELD.RECRUITMENTS] = {
    ...existingRecruitments,
    ...incomingRecruitments,
  };

  return merged;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parseInputPayload(rawText) {
  const sanitized =
    typeof rawText === "string" && rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1) : rawText;

  let parsed;
  try {
    parsed = JSON.parse(sanitized);
  } catch (error) {
    throw new UploadError("invalid_json", "Input is not valid JSON.", { message: error.message });
  }

  if (Array.isArray(parsed)) {
    return parsed;
  }
  if (parsed && typeof parsed === "object" && Array.isArray(parsed.companies)) {
    return parsed.companies;
  }
  throw new UploadError("invalid_payload", "Input JSON must be an array or { companies: [] }.");
}

function resolveServiceAccountPath(cliPath) {
  const fromEnvPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim() ?? "";
  const target = cliPath || fromEnvPath;

  if (target) {
    return path.isAbsolute(target) ? target : path.resolve(process.cwd(), target);
  }

  const cwd = process.cwd();
  const fallback = fs.readdirSync(cwd).find((filename) => SERVICE_ACCOUNT_PATTERN.test(filename));
  if (fallback) {
    return path.resolve(cwd, fallback);
  }

  return "";
}

function loadServiceAccount(cliPath) {
  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (inlineJson) {
    try {
      return JSON.parse(inlineJson);
    } catch (error) {
      throw new UploadError("invalid_service_account", "FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.", {
        message: error.message,
      });
    }
  }

  const keyPath = resolveServiceAccountPath(cliPath);
  if (!keyPath) {
    throw new UploadError(
      "missing_service_account",
      "Service account key not found. Use --service-account or FIREBASE_SERVICE_ACCOUNT_PATH.",
    );
  }
  if (!fs.existsSync(keyPath)) {
    throw new UploadError("missing_service_account", `Service account file not found: ${keyPath}`);
  }

  try {
    return JSON.parse(fs.readFileSync(keyPath, "utf8"));
  } catch (error) {
    throw new UploadError("invalid_service_account", `Failed to parse service account: ${keyPath}`, {
      message: error.message,
    });
  }
}

function getDb(serviceAccount) {
  if (!getApps().length) {
    initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.project_id,
    });
  }
  return getFirestore();
}

async function findDocRef(collectionRef, companyName, preferredDocId) {
  if (preferredDocId) {
    const docRef = collectionRef.doc(preferredDocId);
    const snapshot = await docRef.get();
    return {
      docRef,
      existingData: snapshot.exists ? snapshot.data() : null,
      action: snapshot.exists ? "update" : "create",
    };
  }

  const byName = await collectionRef.where(COMPANY_FIELD.NAME, "==", companyName).limit(1).get();
  if (!byName.empty) {
    const matched = byName.docs[0];
    return {
      docRef: matched.ref,
      existingData: matched.data(),
      action: "update",
    };
  }

  const baseId = slugifyCompanyName(companyName);
  let nextId = baseId;
  let suffix = 2;

  while (true) {
    const candidateRef = collectionRef.doc(nextId);
    const candidateSnap = await candidateRef.get();
    if (!candidateSnap.exists) {
      return {
        docRef: candidateRef,
        existingData: null,
        action: "create",
      };
    }

    if (toTrimmedString(candidateSnap.get(COMPANY_FIELD.NAME)) === companyName) {
      return {
        docRef: candidateRef,
        existingData: candidateSnap.data(),
        action: "update",
      };
    }

    nextId = `${baseId}-${suffix}`;
    suffix += 1;
  }
}

export async function uploadFromRawText(rawText, options = {}) {
  const dryRun = Boolean(options.dryRun);
  const serviceAccountPath = String(options.serviceAccountPath ?? "");
  const companies = parseInputPayload(rawText);

  if (companies.length === 0) {
    throw new UploadError("empty_payload", "No company data.");
  }

  const normalizedCompanies = companies.map(normalizeCompany);
  const results = [];

  if (dryRun) {
    for (const company of normalizedCompanies) {
      const companyName = company.data[COMPANY_FIELD.NAME];
      results.push({
        companyName,
        companyId: company.meta.docId || slugifyCompanyName(companyName),
        action: "validate_only",
        dryRun: true,
      });
    }

    return {
      ok: true,
      count: results.length,
      dryRun: true,
      results,
    };
  }

  const serviceAccount = loadServiceAccount(serviceAccountPath);
  const db = getDb(serviceAccount);
  const collectionRef = db.collection(COMPANY_COLLECTION);

  for (const company of normalizedCompanies) {
    const companyName = company.data[COMPANY_FIELD.NAME];
    const resolved = await findDocRef(collectionRef, companyName, company.meta.docId);
    const merged = mergeCompanyData(resolved.existingData, company.data);
    await resolved.docRef.set(merged);

    results.push({
      companyName,
      companyId: resolved.docRef.id,
      action: resolved.action,
      dryRun: false,
    });
  }

  return {
    ok: true,
    count: results.length,
    dryRun: false,
    results,
  };
}

export async function uploadFromFile(options = {}) {
  const filePath = String(options.filePath ?? "").trim();
  if (!filePath) {
    throw new UploadError("missing_file_path", "filePath is required.");
  }

  const resolvedFile = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolvedFile)) {
    throw new UploadError("missing_input_file", `Input file not found: ${resolvedFile}`);
  }

  const rawText = fs.readFileSync(resolvedFile, "utf8");
  return uploadFromRawText(rawText, {
    dryRun: Boolean(options.dryRun),
    serviceAccountPath: String(options.serviceAccountPath ?? ""),
  });
}

async function runCli() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  const selectedInputs = [Boolean(options.file), Boolean(options.json), Boolean(options.stdin)].filter(Boolean).length;
  if (selectedInputs === 0) {
    throw new UploadError("missing_input", "Use one of --file, --json, --stdin.");
  }
  if (selectedInputs > 1) {
    throw new UploadError("invalid_input", "Use only one input source.");
  }

  let rawText = "";
  if (options.file) {
    const resolvedFile = path.isAbsolute(options.file) ? options.file : path.resolve(process.cwd(), options.file);
    if (!fs.existsSync(resolvedFile)) {
      throw new UploadError("missing_input_file", `Input file not found: ${resolvedFile}`);
    }
    rawText = fs.readFileSync(resolvedFile, "utf8");
  } else if (options.json) {
    rawText = options.json;
  } else {
    rawText = await readStdin();
  }

  const result = await uploadFromRawText(rawText, {
    dryRun: options.dryRun,
    serviceAccountPath: options.serviceAccountPath,
  });

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  const entryHref = pathToFileURL(path.resolve(process.argv[1])).href;
  return import.meta.url === entryHref;
}

if (isDirectExecution()) {
  runCli().catch((error) => {
    if (error instanceof UploadError) {
      process.stderr.write(
        `${JSON.stringify(
          {
            ok: false,
            code: error.code,
            message: error.message,
            details: error.details,
          },
          null,
          2,
        )}\n`,
      );
      process.exitCode = 1;
      return;
    }

    process.stderr.write(
      `${JSON.stringify(
        {
          ok: false,
          code: "unknown_error",
          message: error?.message ?? "Unknown error",
        },
        null,
        2,
      )}\n`,
    );
    process.exitCode = 1;
  });
}
