import React, { useCallback, useEffect, useState } from "react";
import {
  OpenBankingConnectModal,
  useOpenBankingConnect,
  type OpenBankingSuccessEvent,
} from "@stridebanking/react";

type Tab = "decision" | "cashflow" | "riskflags" | "snapshot";

export default function App() {
  const [applicant, setApplicant] = useState<any>(null);
  const [consentIds, setConsentIds] = useState<string[]>([]);
  const [reports, setReports] = useState<any>(null);
  const [webhookEvents, setWebhookEvents] = useState<any[]>([]);
  const [baseUrl, setBaseUrl] = useState("http://localhost:5080");
  const [linkToken, setLinkToken] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("decision");
  const [showDebug, setShowDebug] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Loan Application Form
  const [fullName, setFullName] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [loanAmountEgp, setLoanAmountEgp] = useState("600000");
  const [tenorMonths, setTenorMonths] = useState("48");
  const [profileKey, setProfileKey] = useState("starter_salaried_egp");
  const [homeLending, setHomeLending] = useState(false);

  const loadState = useCallback(async () => {
    const res = await fetch("/api/state");
    const data = await res.json();
    setApplicant(data.applicant);
    setConsentIds(data.consentIds || []);
    setReports(data.reports);
    setWebhookEvents(data.webhookEvents || []);
    if (data.baseUrl) setBaseUrl(data.baseUrl);
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const fillTestData = () => {
    setFullName("Ahmed Mohamed Hassan");
    setNationalId("29501011234567");
    setLoanAmountEgp("600000");
    setTenorMonths("48");
    setProfileKey("starter_salaried_egp");
    setHomeLending(true);
  };

  const submitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          nationalId,
          loanAmountEgp: Number(loanAmountEgp),
          tenorMonths: Number(tenorMonths),
          profileKey,
          homeLending,
        }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "Failed to save application");
      else setApplicant(data.applicant);
    } finally {
      setLoading(false);
    }
  };

  const onSuccess = useCallback(async (evt: OpenBankingSuccessEvent) => {
    setLoading(true);
    try {
      const res = await fetch("/api/items/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consentId: evt.consentId }),
      });
      const data = await res.json();
      setConsentIds(data.consentIds || []);
      setReports(data.reports);
    } finally {
      setLoading(false);
    }
  }, []);

  const { isOpen, widgetUrl, open, close } = useOpenBankingConnect({
    consentId: linkToken,
    origin: baseUrl,
    locale: "en",
    onSuccess,
  });

  const launchConnect = async () => {
    const res = await fetch("/api/tokens/create", { method: "POST" });
    const data = await res.json();
    setLinkToken(data.link_token);
    setTimeout(() => open(), 50);
  };

  const connectSandbox = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sandbox/connect", { method: "POST" });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "Sandbox connect failed");
      else {
        setConsentIds(data.consentIds || []);
        setReports(data.reports);
      }
    } finally {
      setLoading(false);
    }
  };

  const refreshReports = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/reports/refresh", { method: "POST" });
      const data = await res.json();
      setReports(data.reports);
    } finally {
      setLoading(false);
    }
  };

  const startOver = async () => {
    await fetch("/api/reset", { method: "POST" });
    setApplicant(null);
    setConsentIds([]);
    setReports(null);
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "decision", label: "Auto & Asset Decision" },
    { key: "cashflow", label: "Cash-Flow Insights" },
    { key: "riskflags", label: "Risk Flags" },
    { key: "snapshot", label: "Base Snapshot" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="mx-auto max-w-4xl space-y-6 px-4">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              StrideBanking · Credit &amp; Affordability
            </span>
            <h1 className="mt-1 text-xl font-bold text-slate-900">Consumer &amp; SME Underwriting App</h1>
          </div>
          <div className="flex gap-2">
            {reports && (
              <button
                type="button"
                onClick={refreshReports}
                disabled={loading}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Refresh Data
              </button>
            )}
            <button
              type="button"
              onClick={startOver}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Start Over
            </button>
          </div>
        </header>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Step 1: Loan Application */}
        {!applicant && (
          <form onSubmit={submitApplication} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Apply for a Loan</h2>
              <button
                type="button"
                onClick={fillTestData}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Fill with test data
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Egyptian National ID"
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="number"
                placeholder="Loan Amount (EGP)"
                value={loanAmountEgp}
                onChange={(e) => setLoanAmountEgp(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={profileKey}
                onChange={(e) => setProfileKey(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="starter_salaried_egp">Profile: Salaried EGP</option>
                <option value="sme_merchant_egp">Profile: SME Merchant EGP</option>
                <option value="high_net_worth_egp">Profile: High Net Worth EGP</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={homeLending}
                onChange={(e) => setHomeLending(e.target.checked)}
              />
              Include Asset / Home Lending Verification
            </label>

            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Continue to Bank Verification
            </button>
          </form>
        )}

        {/* Step 2: Connect Bank */}
        {applicant && !reports && (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-bold text-slate-900">Connect Bank Account(s)</h2>
            <p className="text-sm text-slate-600">
              Applicant: <strong>{applicant.fullName}</strong> · Requested:{" "}
              <strong>{Number(applicant.loanAmountEgp).toLocaleString()} EGP</strong> ({applicant.profileKey})
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={launchConnect}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Connect via Widget (Multi-Item)
              </button>
              <button
                type="button"
                onClick={connectSandbox}
                disabled={loading}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {loading ? "Generating Reports..." : "Instant Sandbox Credit Profile"}
              </button>
            </div>
          </section>
        )}

        {/* Step 3: Tabbed Credit Reports */}
        {reports && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    activeTab === t.key
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <pre className="mt-4 max-h-96 overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-emerald-300">
              {JSON.stringify(
                activeTab === "decision"
                  ? { autoDecision: reports.autoDecision, assetDecision: reports.assetDecision }
                  : activeTab === "cashflow"
                  ? reports.cashFlow
                  : activeTab === "riskflags"
                  ? reports.riskFlags
                  : reports.snapshot,
                null,
                2
              )}
            </pre>
          </section>
        )}

        {/* Collapsible Debug Panel */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <button
            type="button"
            onClick={() => setShowDebug((v) => !v)}
            className="text-xs font-bold text-slate-700"
          >
            {showDebug ? "▼ Hide Debug Panel" : "▶ Show Debug Panel"}
          </button>
          {showDebug && (
            <pre className="mt-3 max-h-52 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-300">
              {JSON.stringify({ consentIds, webhookEvents }, null, 2)}
            </pre>
          )}
        </section>

        <OpenBankingConnectModal isOpen={isOpen} widgetUrl={widgetUrl} onClose={close} />
      </div>
    </div>
  );
}
