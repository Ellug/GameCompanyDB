import { NextResponse } from "next/server";
import { getFirebaseAdminAuth } from "../../../../lib/firebase-admin-auth";
import { isAdminEmail } from "../../../../lib/admin";
import { crawlGamejobCompanies } from "../../../../scripts/gamejob-company-crawler.mjs";
import { uploadFromFile } from "../../../../scripts/firebase-agent-company-uploader.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  const maxCompanyPagesRaw = Number.parseInt(String(body?.maxCompanyPages ?? "700"), 10);
  const maxCompanyPages = Number.isFinite(maxCompanyPagesRaw) && maxCompanyPagesRaw > 0 ? maxCompanyPagesRaw : 700;
  const resolveAddresses = body?.resolveAddresses === true;

  return {
    mode,
    maxCompanyPages,
    resolveAddresses,
  };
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
    const crawlSummary = await crawlGamejobCompanies({
      maxPages: options.maxCompanyPages,
      resolveAddresses: options.resolveAddresses,
    });

    const summary = {
      ok: true,
      crawlType: "companies",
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
        message: error?.message ?? "기업 크롤링 실행 중 오류가 발생했습니다.",
      },
      { status: 500 },
    );
  }
}

