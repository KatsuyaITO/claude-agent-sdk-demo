// ============================================================
// DeepSearch via Claude Agent SDK
// ============================================================
// This implementation uses @anthropic-ai/claude-agent-sdk
// to let Claude autonomously perform web searches and
// synthesize results. Instead of manually orchestrating
// the decompose → search → synthesize loop, we give Claude
// the WebSearch tool and let it decide the strategy.
//
// KEY DIFFERENCE vs. manual orchestration (deepsearch.ts):
//   Manual: You control when/what to search
//   Agent SDK: Claude controls the search strategy autonomously
//
// The Agent SDK spawns a Claude Code subprocess with access
// to built-in tools. We stream SDKMessages back to the UI.

import { query } from "@anthropic-ai/claude-agent-sdk";
import type { SearchEvent } from "./types";

/**
 * Build the env vars for the Agent SDK subprocess.
 * If LiteLLM is configured, route through it via ANTHROPIC_BASE_URL.
 * Otherwise, use the direct Anthropic API key.
 */
function buildAgentEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };

  if (process.env.LITELLM_API_BASE) {
    // Point the Anthropic SDK (inside Claude Code) at the LiteLLM proxy
    env.ANTHROPIC_BASE_URL = process.env.LITELLM_API_BASE;
    env.ANTHROPIC_API_KEY = process.env.LITELLM_API_KEY ?? "sk-1234";
  } else {
    env.ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
  }

  return env;
}

export async function deepSearchWithAgentSDK(
  userQuery: string,
  onEvent: (event: SearchEvent) => void
): Promise<void> {
  const useLiteLLM = !!process.env.LITELLM_API_BASE;
  onEvent({
    type: "status",
    message: useLiteLLM
      ? "Starting Claude Agent SDK (via LiteLLM)..."
      : "Starting Claude Agent SDK...",
  });

  let subqueryIndex = 0;
  let synthesisStarted = false;

  try {
    // query() returns an async generator of SDKMessage objects.
    // Claude will autonomously decide which tools to use
    // and how many searches to perform.
    const agentQuery = query({
      prompt: `You are a deep research assistant. The user asked:

"${userQuery}"

Thoroughly research this using WebSearch. Follow this strategy:
1. Break the question into 2-4 sub-queries
2. Search each sub-query
3. Based on results, identify knowledge gaps
4. Perform 1-2 follow-up searches to fill gaps
5. Synthesize everything into a comprehensive, well-sourced answer with markdown formatting

Be thorough — perform at least 3 searches to cover different angles.
Cite sources using [Title](URL) format in your final answer.`,

      options: {
        // Only allow WebSearch — no file access needed
        allowedTools: ["WebSearch"],
        // Let Claude do up to 10 tool-call turns
        maxTurns: 10,
        // Stream partial messages for real-time UI
        includePartialMessages: true,
        // Use normal permission flow (no dangerous permission bypass)
        permissionMode: "default",
        // Don't persist this session
        persistSession: false,
        // If LiteLLM is configured, override the model
        ...(process.env.LITELLM_MODEL && { model: process.env.LITELLM_MODEL }),
        // Pass environment variables to the subprocess
        // If LITELLM_API_BASE is set, routes through LiteLLM proxy
        env: buildAgentEnv(),
        // Log subprocess stderr for debugging
        stderr: (data: string) => {
          console.error("[agent-sdk stderr]", data);
        },
      },
    });

    for await (const message of agentQuery) {
      switch (message.type) {
        // ---- Streaming text (real-time synthesis) ----
        case "stream_event": {
          const event = message.event;
          if (
            event.type === "content_block_delta" &&
            "delta" in event &&
            event.delta.type === "text_delta"
          ) {
            // Only stream text from the final synthesis
            // (not from intermediate thinking)
            if (!synthesisStarted) {
              synthesisStarted = true;
              onEvent({ type: "status", message: "Synthesizing answer..." });
            }
            onEvent({
              type: "synthesis",
              content: event.delta.text,
              done: false,
            });
          }
          break;
        }

        // ---- Claude's full response (includes tool_use blocks) ----
        case "assistant": {
          const msg = message.message;
          // Reset synthesis flag for each new assistant turn
          synthesisStarted = false;

          for (const block of msg.content) {
            if (block.type === "tool_use" && block.name === "WebSearch") {
              const input = block.input as { query: string };
              onEvent({
                type: "subquery",
                query: input.query,
                index: subqueryIndex++,
              });
              onEvent({
                type: "status",
                message: `Searching: "${input.query}"`,
              });
            }
          }
          break;
        }

        // ---- Final result ----
        case "result": {
          if (message.subtype === "success") {
            // The final result text has already been streamed
            onEvent({ type: "synthesis", content: "", done: true });
          } else {
            const errors = "errors" in message ? message.errors : [];
            onEvent({
              type: "error",
              message: `Agent SDK error: ${errors.join(", ") || message.subtype}`,
            });
          }
          break;
        }
      }
    }

    onEvent({ type: "done" });
  } catch (err) {
    onEvent({
      type: "error",
      message: err instanceof Error ? err.message : "Agent SDK error",
    });
  }
}
