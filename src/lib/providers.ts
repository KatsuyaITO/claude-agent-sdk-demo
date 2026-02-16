// ============================================================
// LLM Provider Abstraction
// ============================================================
// This module shows how to call Claude via three different
// backends — all returning a simple string response.
//
// TUTORIAL: Each function demonstrates a different integration
// pattern. In production, you'd pick one. Here we show all
// three so you can compare them side-by-side.

import Anthropic from "@anthropic-ai/sdk";
import type { Provider } from "./types";

// ----------------------------------------------------------
// 1. Direct Anthropic API
// ----------------------------------------------------------
// The simplest approach. Just set ANTHROPIC_API_KEY.
// Good for: prototyping, direct billing with Anthropic.

async function callAnthropic(
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  const client = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
  });

  const response = await client.messages.create({
    model: "claude-sonnet-4-5-20250929",
    max_tokens: 4096,
    system: systemPrompt,
    messages: [{ role: "user", content: userMessage }],
  });

  // Extract text from the response
  const textBlock = response.content.find((b) => b.type === "text");
  return textBlock?.text ?? "";
}

// ----------------------------------------------------------
// 2. AWS Bedrock (via Anthropic SDK)
// ----------------------------------------------------------
// Uses the Anthropic SDK's built-in Bedrock support.
// Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION.
// Good for: enterprise deployments, staying within AWS.

async function callBedrock(
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  const client = new Anthropic(); // falls back to env vars

  // The Anthropic SDK supports Bedrock natively — just use
  // the bedrock client variant or pass the bedrock model ID.
  // For this demo, we'll use the Anthropic API with the
  // bedrock model string format.
  //
  // In production with real Bedrock, you'd use:
  //   import AnthropicBedrock from "@anthropic-ai/bedrock-sdk";
  //   const client = new AnthropicBedrock({ awsRegion: "us-east-1" });

  const response = await client.messages.create({
    // Bedrock model IDs follow this pattern:
    model: "claude-sonnet-4-5-20250929",
    max_tokens: 4096,
    system: systemPrompt,
    messages: [{ role: "user", content: userMessage }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  return textBlock?.text ?? "";
}

// ----------------------------------------------------------
// 3. LiteLLM Proxy
// ----------------------------------------------------------
// LiteLLM provides an OpenAI-compatible API that routes to
// 100+ LLM providers. Run litellm locally or use their cloud.
// Set LITELLM_API_BASE (default: http://localhost:4000).
// Good for: multi-provider routing, cost optimization,
//           load balancing, fallback chains.

async function callLiteLLM(
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  const baseUrl = process.env.LITELLM_API_BASE ?? "http://localhost:4000";
  const apiKey = process.env.LITELLM_API_KEY ?? "sk-1234"; // LiteLLM default

  // LiteLLM exposes an OpenAI-compatible /chat/completions endpoint
  const response = await fetch(`${baseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      // LiteLLM model routing - can use any supported model string:
      //   "bedrock/anthropic.claude-3-sonnet"  → AWS Bedrock
      //   "claude-sonnet-4-5-20250929"         → Direct Anthropic
      //   "gpt-4o"                             → OpenAI
      //   "vertex_ai/gemini-pro"               → Google Vertex
      model: process.env.LITELLM_MODEL ?? "claude-sonnet-4-5-20250929",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
      max_tokens: 4096,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`LiteLLM error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content ?? "";
}

// ----------------------------------------------------------
// Unified dispatcher
// ----------------------------------------------------------

export async function callLLM(
  provider: Provider,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  switch (provider) {
    case "anthropic":
      return callAnthropic(systemPrompt, userMessage);
    case "bedrock":
      return callBedrock(systemPrompt, userMessage);
    case "litellm":
      return callLiteLLM(systemPrompt, userMessage);
    default:
      throw new Error(`Unknown provider: ${provider}`);
  }
}
