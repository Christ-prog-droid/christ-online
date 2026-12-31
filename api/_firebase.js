import admin from "firebase-admin";

export const FieldValue = admin.firestore.FieldValue;

function normalizePrivateKey(key) {
  if (!key) return key;
  let k = String(key).trim();
  // Values pasted into the dashboard often keep their surrounding JSON quotes.
  if ((k.startsWith('"') && k.endsWith('"')) || (k.startsWith("'") && k.endsWith("'"))) {
    k = k.slice(1, -1);
  }
  return k.replace(/\\n/g, "\n");
}

function credentialCandidates() {
  const candidates = [];

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    try {
      const sa = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
      candidates.push({
        source: "FIREBASE_SERVICE_ACCOUNT",
        projectId: sa.project_id,
        clientEmail: sa.client_email,
        privateKey: normalizePrivateKey(sa.private_key)
      });
    } catch {
      candidates.push({ source: "FIREBASE_SERVICE_ACCOUNT", invalidJson: true });
    }
  }

  if (process.env.FIREBASE_PRIVATE_KEY) {
    candidates.push({
      source: "FIREBASE_PRIVATE_KEY",
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY)
    });
  }

  return candidates;
}

let cachedDb = null;

export function getDb() {
  if (cachedDb) return cachedDb;

  if (!admin.apps.length) {
    const failures = [];
    for (const c of credentialCandidates()) {
      if (c.invalidJson) {
        failures.push(`${c.source}: not valid JSON`);
        continue;
      }
      try {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId: c.projectId,
            clientEmail: c.clientEmail,
            privateKey: c.privateKey
          })
        });
        break;
      } catch (e) {
        failures.push(`${c.source}: ${e.message}`);
      }
    }
    if (!admin.apps.length) {
      console.error("Firebase Admin init failed:", failures.length ? failures.join(" | ") : "no credentials configured");
      const err = new Error("Server is not configured correctly");
      err.code = "FIREBASE_CONFIG";
      throw err;
    }
  }

  cachedDb = admin.firestore();
  return cachedDb;
}
