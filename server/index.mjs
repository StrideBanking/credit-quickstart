import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.join(__dirname, "user_data.json");
const PORT = Number(process.env.SERVER_PORT || 5005);
const BASE_URL = (process.env.STRIDEBANKING_BASE_URL || "http://localhost:5080").replace(/\/+$/, "");
const CLIENT_ID = process.env.STRIDEBANKING_CLIENT_ID || "ob_sbx_demo";
const CLIENT_SECRET = process.env.STRIDEBANKING_CLIENT_SECRET || "sbx_secret_01";

let cachedToken = null;

function loadUserData() {
  if (!fs.existsSync(DATA_PATH)) {
    return { applicant: null, consentIds: [], reports: null, webhookEvents: [] };
  }
  return JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
}

function saveUserData(data) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
}

async function obRequest(apiPath, { method = "GET", body, token } = {}) {
  const res = await fetch(`${BASE_URL}${apiPath}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-fapi-interaction-id": randomUUID(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(json?.detail || json?.title || json?.message || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

async function ensureToken() {
  if (cachedToken) return cachedToken;
  const res = await obRequest("/v1/oauth/token", {
    method: "POST",
    body: { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, grantType: "client_credentials" },
  });
  cachedToken = res.accessToken;
  return cachedToken;
}

async function fetchAllReports(state) {
  if (!state.consentIds.length) return null;
  const token = await ensureToken();
  const consentId = state.consentIds[0];
  const app = state.applicant || {};
  const loanAmount = Number(app.loanAmountEgp || 600000);
  const tenor = Number(app.tenorMonths || 48);

  const [autoDecision, assetDecision, cashFlow, riskFlags, snapshot] = await Promise.all([
    obRequest("/v1/embedded-finance/auto-decision", {
      method: "POST",
      token,
      body: { consentId, vehiclePriceEgp: loanAmount + 250000, downPaymentEgp: 250000, tenorMonths: tenor },
    }).catch((e) => ({ error: e.message })),
    obRequest("/v1/embedded-finance/asset-decision", {
      method: "POST",
      token,
      body: { consentId, assetValueEgp: loanAmount, tenorMonths: tenor },
    }).catch((e) => ({ error: e.message })),
    obRequest(`/v1/analytics/cash-flow-summary?consentId=${consentId}`, { token }).catch(() => null),
    obRequest(`/v1/analytics/risk-flags?consentId=${consentId}`, { token }).catch(() => []),
    obRequest(`/v1/snapshot/${consentId}`, { token }).catch(() => null),
  ]);

  state.reports = {
    generatedAt: new Date().toISOString(),
    autoDecision,
    assetDecision,
    cashFlow,
    riskFlags,
    snapshot,
  };
  saveUserData(state);
  return state.reports;
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
  });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

http
  .createServer(async (req, res) => {
    if (req.method === "OPTIONS") return sendJson(res, 204, {});
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const route = url.pathname;
    const state = loadUserData();

    try {
      if (req.method === "GET" && route === "/api/state") {
        return sendJson(res, 200, { ...state, baseUrl: BASE_URL });
      }

      if (req.method === "POST" && route === "/api/users") {
        const body = await readJson(req);
        state.applicant = {
          id: randomUUID(),
          fullName: body.fullName || "Ahmed Mohamed",
          nationalId: body.nationalId || "29501011234567",
          loanAmountEgp: Number(body.loanAmountEgp || 600000),
          tenorMonths: Number(body.tenorMonths || 48),
          profileKey: body.profileKey || "starter_salaried_egp",
          homeLending: Boolean(body.homeLending),
        };
        saveUserData(state);
        return sendJson(res, 201, { applicant: state.applicant });
      }

      if (req.method === "POST" && route === "/api/tokens/create") {
        const token = await ensureToken();
        const link = await obRequest("/v1/link/tokens", {
          method: "POST",
          token,
          body: {
            clientName: "StrideBanking Credit Underwriting",
            products: ["auth", "transactions", "identity", "balance", "liabilities"],
            language: "en",
            countryCode: "EG",
            enableMultiItemLink: true,
          },
        });
        return sendJson(res, 200, { link_token: link.linkToken, base_url: BASE_URL });
      }

      if (req.method === "POST" && route === "/api/items/exchange") {
        const { consentId } = await readJson(req);
        if (consentId && !state.consentIds.includes(consentId)) {
          state.consentIds.push(consentId);
        }
        const reports = await fetchAllReports(state);
        return sendJson(res, 200, { consentIds: state.consentIds, reports });
      }

      if (req.method === "POST" && route === "/api/sandbox/connect") {
        const token = await ensureToken();
        const profileKey = state.applicant?.profileKey || "starter_salaried_egp";
        const qs = await obRequest("/v1/sandbox/quickstart/run", {
          method: "POST",
          token,
          body: { username: "user_credit_profile", password: "pass_good", bankCode: "NBE", profileKey },
        });
        const ex = await obRequest("/v1/link/public-token/exchange", {
          method: "POST",
          token,
          body: { publicToken: qs.publicToken },
        });
        const cid = ex.consentId || qs.consentId;
        if (cid && !state.consentIds.includes(cid)) state.consentIds.push(cid);
        const reports = await fetchAllReports(state);
        return sendJson(res, 200, { consentIds: state.consentIds, reports });
      }

      if (req.method === "POST" && route === "/api/reports/refresh") {
        const reports = await fetchAllReports(state);
        return sendJson(res, 200, { reports });
      }

      if (req.method === "POST" && route === "/api/internal/webhook") {
        const body = await readJson(req);
        state.webhookEvents.unshift({ id: randomUUID(), receivedAt: new Date().toISOString(), payload: body });
        saveUserData(state);
        return sendJson(res, 200, { recorded: true });
      }

      if (req.method === "POST" && route === "/api/reset") {
        saveUserData({ applicant: null, consentIds: [], reports: null, webhookEvents: [] });
        return sendJson(res, 200, { reset: true });
      }

      sendJson(res, 404, { error: `Unknown route: ${route}` });
    } catch (err) {
      sendJson(res, err.status || 500, { error: err.message || "Server error" });
    }
  })
  .listen(PORT, () => {
    console.log(`StrideBanking Credit Quickstart server listening on http://localhost:${PORT}`);
    console.log(`Target StrideBanking API: ${BASE_URL}`);
  });
