import { NextResponse } from "next/server";
import { getFirebaseAdminAuth, getFirebaseAdminDb } from "../../../../lib/firebase-admin-auth";
import { isAdminEmail } from "../../../../lib/admin";
import { COMPANY_COLLECTION, COMPANY_FIELD } from "../../../../config/company-db-config.mjs";
import { crawlGamejobCompanyJobs } from "../../../../scripts/gamejob-company-job-crawler.mjs";
import { uploadFromFile } from "../../../../scripts/firebase-agent-company-uploader.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_JOB_SCOPES = new Set(["unity-client", "client", "all"]);

function extractBearerToken(request) {
  const authHeader = request.headers.get("authorization") ?? request.headers.get("Authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

async function verifyAdminRequest(request) {
  const token = extractBearerToken(request);
  if (!token) {
    return { ok: false, status: 401, message: "인증 토큰이 필요합니다." };
  }

  try {
    const adminAuth = getFirebaseAdminAuth();
    const decoded = await adminAuth.verifyIdToken(token);
    const email = String(decoded.email ?? "").trim().toLowerCase();

    if (!isAdminEmail(email)) {
      return { ok: false, status: 403, message: "admin@admin.com 계정만 실행할 수 있습니다." };
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      status: 401,
      message: "유효한 인증 토큰이 아닙니다.",
      details: error?.message ?? "",
    };
  }
}

function parseBody(body) {
  const mode = body?.mode === "upload" ? "upload" : "dry-run";
  const jobScopeRaw = String(body?.jobScope ?? "all").trim().toLowerCase();
  const jobScope = VALID_JOB_SCOPES.has(jobScopeRaw) ? jobScopeRaw : "all";
  const maxJobPagesRaw = Number.parseInt(String(body?.maxJobPages ?? "25"), 10);
  const maxJobPages = Number.isFinite(maxJobPagesRaw) && maxJobPagesRaw > 0 ? maxJobPagesRaw : 25;

  return {
    mode,
    jobScope,
    maxJobPages,
  };
}

async function loadDbCompanyNames() {
  const db = getFirebaseAdminDb();
  const snapshot = await db.collection(COMPANY_COLLECTION).get();

  const names = [];
  for (const doc of snapshot.docs) {
    const companyName = String(doc.get(COMPANY_FIELD.NAME) ?? "").trim();
    if (!companyName) continue;
    names.push(companyName);
  }

  return [...new Set(names)];
}

export async function POST(request) {
  const authCheck = await verifyAdminRequest(request);
  if (!authCheck.ok) {
    return NextResponse.json(
      {
        ok: false,
        message: authCheck.message,
        details: authCheck.details ?? "",
      },
      { status: authCheck.status },
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const options = parseBody(body);

  try {
    const targetCompanyNames = await loadDbCompanyNames();
    if (targetCompanyNames.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          message: "DB companies 컬렉션에 기업명이 없습니다.",
        },
        { status: 400 },
      );
    }

    const crawlSummary = await crawlGamejobCompanyJobs({
      targetCompanyNames,
      jobScope: options.jobScope,
      maxPages: options.maxJobPages,
    });

    const summary = {
      ok: true,
      crawlType: "jobs",
      targetCompaniesFromDb: targetCompanyNames.length,
      crawl: crawlSummary,
      upload: null,
    };

    if (options.mode === "dry-run" || options.mode === "upload") {
      summary.upload = {
        dryRun: await uploadFromFile({
          filePath: crawlSummary.outputPath,
          dryRun: true,
        }),
      };
    }

    if (options.mode === "upload") {
      summary.upload = {
        ...(summary.upload ?? {}),
        apply: await uploadFromFile({
          filePath: crawlSummary.outputPath,
          dryRun: false,
        }),
      };
    }

    return NextResponse.json({
      ok: true,
      mode: options.mode,
      summary,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: error?.message ?? "채용 크롤링 실행 중 오류가 발생했습니다.",
      },
      { status: 500 },
    );
  }
}

