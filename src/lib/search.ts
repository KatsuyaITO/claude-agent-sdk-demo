// ============================================================
// Web Search Utility
// ============================================================
// A simple web search function using Brave Search API.
// Falls back to a mock if no API key is set - so the demo
// works out of the box for tutorial purposes.

import type { WebResult } from "./types";

/**
 * Search the web using Brave Search API.
 * Set BRAVE_SEARCH_API_KEY in .env.local to enable real search.
 * Without it, returns mock results so you can still see the flow.
 */
export async function webSearch(query: string): Promise<WebResult[]> {
  const apiKey = process.env.BRAVE_SEARCH_API_KEY;

  if (apiKey) {
    return braveSearch(query, apiKey);
  }

  // Fallback: mock results for demo purposes
  console.log(`[mock search] "${query}"`);
  return mockSearch(query);
}

// ---- Brave Search (real) ----

async function braveSearch(query: string, apiKey: string): Promise<WebResult[]> {
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.searchParams.set("q", query);
  url.searchParams.set("count", "5");

  const res = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "gzip",
      "X-Subscription-Token": apiKey,
    },
  });

  if (!res.ok) {
    throw new Error(`Brave search failed: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  const results: WebResult[] = (data.web?.results ?? [])
    .slice(0, 5)
    .map((r: { title: string; url: string; description: string }) => ({
      title: r.title,
      url: r.url,
      snippet: r.description,
    }));

  return results;
}

// ---- Mock Search (fallback for demo) ----

function mockSearch(query: string): WebResult[] {
  const q = query.toLowerCase();
  return [
    {
      title: `${query} - Overview and Analysis`,
      url: `https://example.com/search?q=${encodeURIComponent(query)}`,
      snippet: `Comprehensive overview of ${query}. This covers the key concepts, recent developments, and expert opinions on the topic. Multiple sources confirm the significance of these findings.`,
    },
    {
      title: `Latest Research on ${query}`,
      url: `https://research.example.com/${q.replace(/\s+/g, "-")}`,
      snippet: `Recent academic and industry research provides new insights into ${query}. Studies from 2025-2026 highlight emerging trends and practical applications.`,
    },
    {
      title: `${query}: Expert Perspectives`,
      url: `https://experts.example.com/topic/${q.replace(/\s+/g, "-")}`,
      snippet: `Leading experts weigh in on ${query}, offering diverse viewpoints and actionable recommendations based on current evidence and real-world experience.`,
    },
  ];
}
