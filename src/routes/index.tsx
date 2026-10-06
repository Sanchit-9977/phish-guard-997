import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PhishGuard — Edge AI Phishing URL Scanner" },
      { name: "description", content: "Scan any URL in your browser and get an instant phishing risk score." },
      { property: "og:title", content: "PhishGuard — Edge AI Phishing URL Scanner" },
      { property: "og:description", content: "Scan any URL in your browser and get an instant phishing risk score." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Space+Grotesk:wght@400;600;700&display=swap" },
    ],
  }),
  component: Index,
});

const KEYWORDS = ["login", "secure", "verify", "account", "update", "bank", "signin", "confirm", "password", "wallet"];
const BAD_TLDS = ["zip", "xyz", "top", "tk", "ml", "ga", "cf", "gq", "click", "country", "work"];
const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd"];

type Features = Record<string, number>;

function extract(raw: string): Features | null {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(raw) ? raw : "http://" + raw); } catch { return null; }
  const s = u.href.toLowerCase();
  const host = u.hostname;
  const tld = host.split(".").pop() ?? "";
  return {
    "URL length": s.length,
    "Domain length": host.length,
    "Path length": u.pathname.length,
    "Dots": (s.match(/\./g) || []).length,
    "Hyphens": (host.match(/-/g) || []).length,
    "Digits": (s.match(/\d/g) || []).length,
    "Slashes": (s.match(/\//g) || []).length,
    "Subdomains": Math.max(0, host.split(".").length - 2),
    "Parameters": [...u.searchParams].length,
    "HTTPS": u.protocol === "https:" ? 1 : 0,
    "IP as host": /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ? 1 : 0,
    "@ symbol": s.includes("@") ? 1 : 0,
    "Suspicious keywords": KEYWORDS.filter((k) => s.includes(k)).length,
    "Suspicious TLD": BAD_TLDS.includes(tld) ? 1 : 0,
    "URL shortener": SHORTENERS.includes(host) ? 1 : 0,
    "Punycode": host.includes("xn--") ? 1 : 0,
  };
}

// Demo logistic model (prototype weights — swap for the trained TensorFlow.js model)
const W: Features = {
  "URL length": 0.025, "Domain length": 0.04, "Path length": 0.005, "Dots": 0.25, "Hyphens": 0.55,
  "Digits": 0.06, "Slashes": 0.05, "Subdomains": 0.5, "Parameters": 0.15, "HTTPS": -1.4,
  "IP as host": 2.6, "@ symbol": 2.2, "Suspicious keywords": 1.1, "Suspicious TLD": 1.8,
  "URL shortener": 1.4, "Punycode": 2.2,
};
const BIAS = -3.4;
const predict = (f: Features) => 1 / (1 + Math.exp(-(BIAS + Object.keys(W).reduce((a, k) => a + (W[k] ?? 0) * (f[k] ?? 0), 0))));
const label = (p: number) => (p < 0.35 ? "SAFE" : p < 0.65 ? "SUSPICIOUS" : "PHISHING");
const tone = { SAFE: "text-safe border-safe", SUSPICIOUS: "text-warn border-warn", PHISHING: "text-danger border-danger" } as const;
const bar = { SAFE: "bg-safe", SUSPICIOUS: "bg-warn", PHISHING: "bg-danger" } as const;

type Scan = { url: string; p: number; label: keyof typeof tone; at: number };

function Index() {
  const [url, setUrl] = useState("");
  const [current, setCurrent] = useState<{ scan: Scan; f: Features } | null>(null);
  const [err, setErr] = useState("");
  const [history, setHistory] = useState<Scan[]>([]);

  useEffect(() => { setHistory(JSON.parse(localStorage.getItem("pg-history") || "[]")); }, []);
  useEffect(() => { localStorage.setItem("pg-history", JSON.stringify(history)); }, [history]);

  const scan = (target = url) => {
    const t = target.trim();
    if (!t || t.length > 2048) return setErr("Enter a valid URL (max 2048 chars).");
    const f = extract(t);
    if (!f) return setErr("That doesn't look like a valid URL.");
    setErr("");
    const p = predict(f);
    const s: Scan = { url: t, p, label: label(p), at: Date.now() };
    setCurrent({ scan: s, f });
    setHistory((h) => [s, ...h].slice(0, 50));
  };

  const stats = useMemo(() => {
    const c = { SAFE: 0, SUSPICIOUS: 0, PHISHING: 0 };
    history.forEach((h) => c[h.label]++);
    const avg = history.length ? history.reduce((a, h) => a + h.p, 0) / history.length : 0;
    return { c, avg };
  }, [history]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg border border-primary font-mono text-primary">PG</div>
          <span className="text-xl font-bold">PhishGuard</span>
        </div>
        <span className="font-mono text-xs text-muted-foreground">EDGE INFERENCE · ON-DEVICE</span>
      </header>

      <section className="mt-16 max-w-3xl">
        <h1 className="text-5xl font-bold leading-tight">Know if a link is a trap <span className="text-primary">before</span> you click.</h1>
        <p className="mt-4 text-muted-foreground">Paste a URL. PhishGuard extracts 16 features and runs a neural classifier right in your browser — nothing leaves your device.</p>
        <form onSubmit={(e) => { e.preventDefault(); scan(); }} className="mt-8 flex gap-2">
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://paypal-login-secure.example.com/verify"
            className="flex-1 rounded-lg border border-input bg-card px-4 py-3 font-mono text-sm outline-none focus:border-primary" />
          <button className="rounded-lg bg-primary px-6 font-semibold text-primary-foreground hover:opacity-90">Scan</button>
        </form>
        {err && <p className="mt-2 text-sm text-danger">{err}</p>}
        <div className="mt-3 flex flex-wrap gap-2 font-mono text-xs">
          {["https://www.paypal.com", "http://paypal-login-security-example.xyz/verify?id=1", "http://192.168.4.12/bank/signin"].map((x) => (
            <button key={x} onClick={() => { setUrl(x); scan(x); }} className="rounded border border-border px-2 py-1 text-muted-foreground hover:text-foreground">{x}</button>
          ))}
        </div>
      </section>

      {current && (
        <section className="mt-12 grid gap-6 md:grid-cols-[1fr_1.4fr]">
          <div className={`rounded-xl border-2 bg-card p-6 ${tone[current.scan.label]}`}>
            <p className="font-mono text-xs text-muted-foreground">VERDICT</p>
            <p className="mt-2 text-4xl font-bold">{current.scan.label}</p>
            <p className="mt-6 font-mono text-6xl font-semibold">{Math.round(current.scan.p * 100)}<span className="text-2xl">%</span></p>
            <p className="text-sm text-muted-foreground">phishing probability</p>
            <div className="mt-4 h-2 rounded bg-muted"><div className={`h-2 rounded ${bar[current.scan.label]}`} style={{ width: `${current.scan.p * 100}%` }} /></div>
            <p className="mt-4 break-all font-mono text-xs text-muted-foreground">{current.scan.url}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-6">
            <p className="font-mono text-xs text-muted-foreground">EXTRACTED FEATURES</p>
            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 font-mono text-sm">
              {Object.entries(current.f).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-border/50 py-1">
                  <span className="text-muted-foreground">{k}</span>
                  <span className={(W[k] ?? 0) * v > 0.5 ? "text-danger" : (W[k] ?? 0) * v < 0 ? "text-safe" : ""}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="mt-12">
        <h2 className="text-2xl font-bold">Dashboard</h2>
        <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-5">
          {[["Total scans", history.length, ""], ["Safe", stats.c.SAFE, "text-safe"], ["Suspicious", stats.c.SUSPICIOUS, "text-warn"], ["Phishing", stats.c.PHISHING, "text-danger"], ["Avg risk", Math.round(stats.avg * 100) + "%", "text-primary"]].map(([l, v, c]) => (
            <div key={l as string} className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">{l}</p>
              <p className={`mt-1 font-mono text-3xl font-semibold ${c}`}>{v}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 overflow-hidden rounded-xl border border-border">
          {history.length === 0 ? <p className="p-6 text-sm text-muted-foreground">No scans yet.</p> : history.map((h) => (
            <div key={h.at} className="flex items-center gap-4 border-b border-border bg-card px-4 py-3 font-mono text-sm last:border-0">
              <span className={`w-28 rounded border px-2 text-center text-xs ${tone[h.label]}`}>{h.label}</span>
              <span className="flex-1 truncate">{h.url}</span>
              <span className="text-muted-foreground">{Math.round(h.p * 100)}%</span>
            </div>
          ))}
        </div>
        {history.length > 0 && <button onClick={() => setHistory([])} className="mt-2 text-xs text-muted-foreground hover:text-foreground">Clear history</button>}
      </section>

      <footer className="mt-16 font-mono text-xs text-muted-foreground">Prototype · demo model weights · history stored on this device</footer>
    </main>
  );
}
