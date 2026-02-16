"use client";

import { useState, useRef, useCallback } from "react";
import type { Provider, SearchEvent, WebResult } from "@/lib/types";

// ============================================================
// DeepSearch UI
// ============================================================
// A clean, real-time interface that shows every step of the
// deep search process: decomposition → search → synthesis.

type Step =
  | { kind: "status"; message: string }
  | { kind: "subquery"; query: string; index: number }
  | { kind: "result"; query: string; results: WebResult[] }
  | { kind: "synthesis"; text: string };

export default function Home() {
  const [query, setQuery] = useState("");
  const [provider, setProvider] = useState<Provider>("agent-sdk");
  const [steps, setSteps] = useState<Step[]>([]);
  const [synthesis, setSynthesis] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const startSearch = useCallback(async () => {
    if (!query.trim() || isSearching) return;

    // Reset state
    setSteps([]);
    setSynthesis("");
    setError(null);
    setIsSearching(true);

    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const res = await fetch("/api/deepsearch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, provider, maxIterations: 2 }),
        signal: abort.signal,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      // Read SSE stream
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const event: SearchEvent = JSON.parse(line.slice(6));

          switch (event.type) {
            case "status":
              setSteps((s) => [...s, { kind: "status", message: event.message }]);
              break;
            case "subquery":
              setSteps((s) => [
                ...s,
                { kind: "subquery", query: event.query, index: event.index },
              ]);
              break;
            case "search_result":
              setSteps((s) => [
                ...s,
                { kind: "result", query: event.query, results: event.results },
              ]);
              break;
            case "synthesis":
              setSynthesis((prev) => prev + event.content);
              break;
            case "error":
              setError(event.message);
              break;
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError((err as Error).message);
      }
    } finally {
      setIsSearching(false);
      abortRef.current = null;
    }
  }, [query, provider, isSearching]);

  const stopSearch = () => {
    abortRef.current?.abort();
    setIsSearching(false);
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-[#ededed] font-[family-name:var(--font-geist-sans)]">
      {/* Header */}
      <header className="border-b border-white/[0.06] bg-[#0a0a0a]/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-blue-500 flex items-center justify-center text-white text-sm font-bold">
            D
          </div>
          <h1 className="text-lg font-semibold tracking-tight">DeepSearch</h1>
          <span className="text-xs text-zinc-500 ml-1">
            AI-Powered Research Demo
          </span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        {/* Search Box */}
        <div className="mb-8">
          <div className="relative">
            <textarea
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  startSearch();
                }
              }}
              placeholder="Ask anything — I'll search the web deeply to find answers..."
              className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-5 py-4 pr-28 text-base placeholder:text-zinc-600 focus:outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20 resize-none min-h-[60px] max-h-[200px] transition-all"
              rows={2}
              disabled={isSearching}
            />
            <div className="absolute right-3 bottom-3 flex items-center gap-2">
              {isSearching ? (
                <button
                  onClick={stopSearch}
                  className="px-4 py-1.5 rounded-lg bg-red-500/20 text-red-400 text-sm font-medium hover:bg-red-500/30 transition-colors"
                >
                  Stop
                </button>
              ) : (
                <button
                  onClick={startSearch}
                  disabled={!query.trim()}
                  className="px-4 py-1.5 rounded-lg bg-violet-600 text-white text-sm font-medium hover:bg-violet-500 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  Search
                </button>
              )}
            </div>
          </div>

          {/* Provider Selector */}
          <div className="mt-3 flex items-center gap-2 text-sm">
            <span className="text-zinc-500">Provider:</span>
            {(
              [
                ["agent-sdk", "Agent SDK"],
                ["anthropic", "Anthropic API"],
                ["bedrock", "AWS Bedrock"],
                ["litellm", "LiteLLM Proxy"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setProvider(value)}
                className={`px-3 py-1 rounded-md transition-all ${
                  provider === value
                    ? "bg-violet-600/20 text-violet-300 border border-violet-500/30"
                    : "text-zinc-500 hover:text-zinc-300 border border-transparent hover:border-white/[0.08]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm animate-fade-in">
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* Steps Timeline */}
        {steps.length > 0 && (
          <div className="mb-8 space-y-3">
            {steps.map((step, i) => (
              <div
                key={i}
                className="animate-fade-in"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                {step.kind === "status" && <StatusStep message={step.message} />}
                {step.kind === "subquery" && (
                  <SubqueryStep query={step.query} index={step.index} />
                )}
                {step.kind === "result" && (
                  <ResultStep query={step.query} results={step.results} />
                )}
              </div>
            ))}

            {isSearching && !synthesis && (
              <div className="flex items-center gap-2 text-zinc-500 text-sm pl-4">
                <span className="animate-pulse-dot">●</span>
                <span className="animate-pulse-dot" style={{ animationDelay: "0.2s" }}>
                  ●
                </span>
                <span className="animate-pulse-dot" style={{ animationDelay: "0.4s" }}>
                  ●
                </span>
              </div>
            )}
          </div>
        )}

        {/* Synthesis */}
        {synthesis && (
          <div className="animate-fade-in">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-5 h-5 rounded-full bg-gradient-to-br from-violet-500 to-blue-500 flex items-center justify-center">
                <svg
                  className="w-3 h-3 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 10V3L4 14h7v7l9-11h-7z"
                  />
                </svg>
              </div>
              <h2 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider">
                Synthesis
              </h2>
            </div>
            <div className="bg-white/[0.03] border border-white/[0.06] rounded-xl p-6">
              <div className="prose prose-invert prose-sm max-w-none text-zinc-300 leading-relaxed whitespace-pre-wrap">
                {synthesis}
              </div>
            </div>
          </div>
        )}

        {/* Empty state */}
        {steps.length === 0 && !isSearching && (
          <div className="text-center py-20">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/[0.04] border border-white/[0.06] mb-6">
              <svg
                className="w-8 h-8 text-zinc-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
                />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-zinc-400 mb-2">
              Deep research, made simple
            </h2>
            <p className="text-sm text-zinc-600 max-w-md mx-auto mb-8">
              Ask a complex question. DeepSearch will decompose it, search the
              web iteratively, and synthesize a comprehensive answer.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {[
                "What are the latest advances in quantum computing?",
                "Compare React Server Components vs Astro Islands",
                "How does mRNA vaccine technology work?",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => setQuery(suggestion)}
                  className="px-3 py-1.5 text-xs text-zinc-500 bg-white/[0.03] border border-white/[0.06] rounded-lg hover:border-white/[0.12] hover:text-zinc-400 transition-all"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.04] mt-16">
        <div className="max-w-4xl mx-auto px-6 py-6 flex items-center justify-between text-xs text-zinc-600">
          <span>
            DeepSearch Demo — Claude Agent SDK + LiteLLM + Bedrock
          </span>
          <span>Tutorial / Reference Implementation</span>
        </div>
      </footer>
    </div>
  );
}

// ---- Step Components ----

function StatusStep({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-zinc-500 pl-2">
      <div className="w-1.5 h-1.5 rounded-full bg-violet-500/60" />
      {message}
    </div>
  );
}

function SubqueryStep({ query, index }: { query: string; index: number }) {
  return (
    <div className="flex items-start gap-3 pl-2">
      <div className="mt-1.5 w-5 h-5 rounded-md bg-blue-500/10 border border-blue-500/20 flex items-center justify-center flex-shrink-0">
        <span className="text-[10px] font-bold text-blue-400">
          {index + 1}
        </span>
      </div>
      <div>
        <div className="text-xs text-zinc-600 mb-0.5">Sub-query</div>
        <div className="text-sm text-zinc-300">{query}</div>
      </div>
    </div>
  );
}

function ResultStep({
  query,
  results,
}: {
  query: string;
  results: WebResult[];
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="pl-2">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-300 transition-colors"
      >
        <svg
          className={`w-3 h-3 transition-transform ${expanded ? "rotate-90" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 5l7 7-7 7"
          />
        </svg>
        <span className="text-emerald-400/80 text-xs font-medium">
          {results.length} results
        </span>
        <span className="text-zinc-600 text-xs truncate max-w-md">
          for &quot;{query}&quot;
        </span>
      </button>

      {expanded && (
        <div className="mt-2 ml-5 space-y-2">
          {results.map((r, i) => (
            <div
              key={i}
              className="p-3 bg-white/[0.02] border border-white/[0.05] rounded-lg"
            >
              <div className="text-sm font-medium text-zinc-300 mb-1">
                {r.title}
              </div>
              <div className="text-xs text-zinc-600 mb-1 truncate">{r.url}</div>
              <div className="text-xs text-zinc-500 line-clamp-2">
                {r.snippet}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
