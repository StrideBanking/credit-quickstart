# StrideBanking — Credit & Affordability Quickstart

Full-stack **Loan Application & Credit Underwriting** reference application inspired by `plaid/credit-quickstart` and powered by StrideBanking (`/v1/embedded-finance/*` & `/v1/analytics/*`).

## Architecture
- **`src/`**: React + TypeScript + Vite + Tailwind CSS v4 + `@stridebanking/react` (port `5174`)
- **`server/index.mjs`**: Zero-dependency Node.js HTTP server (port `5005`) with `user_data.json` persistence
- **`server/webhookServer.mjs`**: Dedicated Webhook Receiver (port `8004` at `/server/receive_webhook`)

## Modules & Tabs
- **Auto & Asset Decision**: `POST /v1/embedded-finance/auto-decision` & `asset-decision`
- **Cash-Flow Insights**: `GET /v1/analytics/cash-flow-summary`
- **Behavioural Risk Flags**: `GET /v1/analytics/risk-flags`
- **Base Snapshot**: `GET /v1/snapshot/{consentId}`

## Run
```bash
cd StrideBanking/credit-quickstart
cp .env.example .env
npm install
npm run server    # Terminal 1 (http://localhost:5005)
npm run client    # Terminal 2 (http://localhost:5174)
npm run webhook   # Terminal 3 (optional, port 8004)
```

### CLI Smoke Test (Optional)
```bash
npm start
```
