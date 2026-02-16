// ============================================================
// API Route: /api/deepsearch
// ============================================================
// This endpoint orchestrates the DeepSearch process and streams
// results back to the client via Server-Sent Events (SSE).
//
// TUTORIAL: SSE is perfect for this use case because:
// - We need server → client streaming (one direction)
// - It's simpler than WebSockets
// - It works with Next.js App Router out of the box
// - The client can use the native EventSource API
//
// Two execution paths:
// 1. "agent-sdk" provider → Claude Agent SDK handles everything
// 2. Other providers → Manual orchestration loop

import { NextRequest } from "next/server";
import { deepSearch } from "@/lib/deepsearch";
import { deepSearchWithAgentSDK } from "@/lib/deepsearch-agent-sdk";
import type { DeepSearchRequest, SearchEvent } from "@/lib/types";

export async function POST(request: NextRequest) {
  const body: DeepSearchRequest = await request.json();

  // Validate
  if (!body.query?.trim()) {
    return new Response(JSON.stringify({ error: "Query is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Create a TransformStream for SSE
  const encoder = new TextEncoder();
  const stream = new TransformStream();
  const writer = stream.writable.getWriter();

  // Helper to send an SSE event
  const sendEvent = async (event: SearchEvent) => {
    const data = `data: ${JSON.stringify(event)}\n\n`;
    await writer.write(encoder.encode(data));
  };

  const provider = body.provider ?? "agent-sdk";

  // Choose execution path based on provider
  let searchPromise: Promise<void>;

  if (provider === "agent-sdk") {
    // ---- Claude Agent SDK path ----
    // Claude autonomously decides search strategy.
    // No manual orchestration needed.
    searchPromise = deepSearchWithAgentSDK(body.query, sendEvent);
  } else {
    // ---- Manual orchestration path ----
    // We control the decompose → search → synthesize flow.
    searchPromise = deepSearch({
      query: body.query,
      provider: provider,
      maxIterations: body.maxIterations ?? 2,
      onEvent: sendEvent,
    });
  }

  // Run in background, close stream when done
  void searchPromise.finally(() => {
    writer.close();
  });

  return new Response(stream.readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
