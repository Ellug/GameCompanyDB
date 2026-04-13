import fs from "node:fs";
import path from "node:path";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const SERVICE_ACCOUNT_PATTERN = /firebase-adminsdk.*\.json$/i;

function resolveServiceAccountPath() {
  const fromEnv = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim() ?? "";
  if (fromEnv) {
    return path.isAbsolute(fromEnv) ? fromEnv : path.resolve(process.cwd(), fromEnv);
  }

  const cwd = process.cwd();
  const fromCwd = fs.readdirSync(cwd).find((filename) => SERVICE_ACCOUNT_PATTERN.test(filename));
  if (fromCwd) {
    return path.resolve(cwd, fromCwd);
  }

  return "";
}

function loadServiceAccount() {
  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (inlineJson) {
    return JSON.parse(inlineJson);
  }

  const keyPath = resolveServiceAccountPath();
  if (!keyPath) {
    throw new Error("Firebase service account key not found.");
  }

  if (!fs.existsSync(keyPath)) {
    throw new Error(`Firebase service account file not found: ${keyPath}`);
  }

  const raw = fs.readFileSync(keyPath, "utf8");
  return JSON.parse(raw);
}

export function getFirebaseAdminAuth() {
  if (!getApps().length) {
    const serviceAccount = loadServiceAccount();
    initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.project_id,
    });
  }

  return getAuth();
}

export function getFirebaseAdminDb() {
  if (!getApps().length) {
    const serviceAccount = loadServiceAccount();
    initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.project_id,
    });
  }

  return getFirestore();
}
