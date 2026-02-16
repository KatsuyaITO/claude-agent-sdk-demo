// ============================================================
// DeepSearch Types
// ============================================================
// Shared types for the DeepSearch demo. These define the
// streaming protocol between the API routes and the frontend.

/** Which LLM provider backend to use */
export type Provider =
  | "agent-sdk"   // Claude Agent SDK (autonomous, recommended)
  | "anthropic"   // Direct Anthropic API (claude-sonnet)
  | "bedrock"     // AWS Bedrock via Anthropic SDK
  | "litellm";    // LiteLLM proxy (supports 100+ models)

/** A single streaming event sent from the API to the UI */
export type SearchEvent =
  | { type: "status"; message: string }
  | { type: "subquery"; query: string; index: number }
  | { type: "search_result"; query: string; results: WebResult[] }
  | { type: "thinking"; content: string }
  | { type: "synthesis"; content: string; done: boolean }
  | { type: "error"; message: string }
  | { type: "done" };

/** A single web search result */
export interface WebResult {
  title: string;
  url: string;
  snippet: string;
}

/** Request body for the /api/deepsearch endpoint */
export interface DeepSearchRequest {
  query: string;
  provider: Provider;
  maxIterations?: number; // default 2
}
