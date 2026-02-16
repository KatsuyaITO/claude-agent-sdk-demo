// ============================================================
// DeepSearch Engine
// ============================================================
// This is the core orchestrator. It implements an iterative
// "deep search" loop:
//
//   1. Decompose the user's query into sub-questions
//   2. Web-search each sub-question
//   3. Ask the LLM to synthesize findings
//   4. Identify knowledge gaps → new sub-questions
//   5. Repeat for N iterations
//   6. Produce a final comprehensive answer
//
// Each step emits events via a callback so the UI can show
// real-time progress.

import type { Provider, SearchEvent, WebResult } from "./types";
import { callLLM } from "./providers";
import { webSearch } from "./search";

export interface DeepSearchOptions {
  query: string;
  provider: Provider;
  maxIterations: number;
  onEvent: (event: SearchEvent) => void;
}

export async function deepSearch({
  query,
  provider,
  maxIterations,
  onEvent,
}: DeepSearchOptions): Promise<void> {
  const allResults: { query: string; results: WebResult[] }[] = [];

  try {
    // ========== STEP 1: Decompose into sub-questions ==========
    onEvent({ type: "status", message: "Analyzing your question..." });

    const subQueries = await decomposeQuery(query, provider);

    for (let i = 0; i < subQueries.length; i++) {
      onEvent({ type: "subquery", query: subQueries[i], index: i });
    }

    // ========== STEP 2: Initial search round ==========
    onEvent({ type: "status", message: "Searching the web..." });

    for (const sq of subQueries) {
      const results = await webSearch(sq);
      allResults.push({ query: sq, results });
      onEvent({ type: "search_result", query: sq, results });
    }

    // ========== STEP 3: Iterative deepening ==========
    for (let iter = 0; iter < maxIterations; iter++) {
      onEvent({
        type: "status",
        message: `Deep analysis round ${iter + 1}/${maxIterations}...`,
      });

      // Ask LLM to identify gaps
      const gaps = await identifyGaps(query, allResults, provider);

      if (gaps.length === 0) {
        onEvent({
          type: "status",
          message: "No more knowledge gaps found. Synthesizing...",
        });
        break;
      }

      // Search the gaps
      for (let i = 0; i < gaps.length; i++) {
        onEvent({ type: "subquery", query: gaps[i], index: subQueries.length + i });

        const results = await webSearch(gaps[i]);
        allResults.push({ query: gaps[i], results });
        onEvent({ type: "search_result", query: gaps[i], results });
      }
    }

    // ========== STEP 4: Final synthesis ==========
    onEvent({ type: "status", message: "Synthesizing comprehensive answer..." });

    const synthesis = await synthesize(query, allResults, provider);

    // Stream the synthesis in chunks for a nice typing effect
    const chunkSize = 20;
    for (let i = 0; i < synthesis.length; i += chunkSize) {
      const chunk = synthesis.slice(i, i + chunkSize);
      onEvent({
        type: "synthesis",
        content: chunk,
        done: i + chunkSize >= synthesis.length,
      });
    }

    onEvent({ type: "done" });
  } catch (err) {
    onEvent({
      type: "error",
      message: err instanceof Error ? err.message : "Unknown error",
    });
  }
}

// ---- LLM Calls ----

async function decomposeQuery(
  query: string,
  provider: Provider
): Promise<string[]> {
  const system = `You are a research assistant. Given a user's question, decompose it into 2-4 specific web search queries that would help answer it comprehensively. Return ONLY a JSON array of strings, no explanation.`;

  const raw = await callLLM(provider, system, query);

  try {
    // Extract JSON array from the response
    const match = raw.match(/\[[\s\S]*\]/);
    if (match) {
      return JSON.parse(match[0]);
    }
  } catch {
    // fallback
  }

  // If parsing fails, split by newlines
  return raw
    .split("\n")
    .map((l) => l.replace(/^[\d\-.*]+\s*/, "").trim())
    .filter((l) => l.length > 5)
    .slice(0, 4);
}

async function identifyGaps(
  originalQuery: string,
  results: { query: string; results: WebResult[] }[],
  provider: Provider
): Promise<string[]> {
  const system = `You are a research analyst. Given a user's original question and search results collected so far, identify 1-2 knowledge gaps that need further investigation. Return ONLY a JSON array of search query strings. Return an empty array [] if no significant gaps remain.`;

  const context = results
    .map(
      (r) =>
        `Search: "${r.query}"\nResults:\n${r.results.map((w) => `- ${w.title}: ${w.snippet}`).join("\n")}`
    )
    .join("\n\n");

  const raw = await callLLM(
    provider,
    system,
    `Original question: ${originalQuery}\n\nSearch results so far:\n${context}`
  );

  try {
    const match = raw.match(/\[[\s\S]*\]/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      return parsed.slice(0, 2); // max 2 follow-ups
    }
  } catch {
    // no gaps found
  }
  return [];
}

async function synthesize(
  originalQuery: string,
  results: { query: string; results: WebResult[] }[],
  provider: Provider
): Promise<string> {
  const system = `You are an expert research synthesizer. Given a user's question and web search results, write a comprehensive, well-structured answer. Use markdown formatting. Cite sources with [Title](URL) format. Be thorough but concise.`;

  const context = results
    .map(
      (r) =>
        `Search: "${r.query}"\nResults:\n${r.results.map((w) => `- [${w.title}](${w.url}): ${w.snippet}`).join("\n")}`
    )
    .join("\n\n");

  return callLLM(
    provider,
    system,
    `Question: ${originalQuery}\n\nAll search results:\n${context}\n\nPlease synthesize a comprehensive answer.`
  );
}
