# DeepSearch Demo

A demo app that performs iterative "deep search" using Claude. Enter a question and it automatically decomposes it into sub-queries, searches the web, and synthesizes a comprehensive answer.

You can switch between 4 LLM backends (Agent SDK / Anthropic API / Bedrock / LiteLLM) to compare how each works.

![DeepSearch Demo Screenshot](docs/screenshot.png)

## Setup

```bash
npm install
cp .env.local.example .env.local
# Set your ANTHROPIC_API_KEY in .env.local
npm run dev
```

Open http://localhost:3000.

## Environment Variables

See `.env.local.example`. You only need `ANTHROPIC_API_KEY` at minimum. Without a Brave Search API key, the demo still works using mock search results.

## Using LiteLLM + Bedrock

You can run LiteLLM as a proxy to route requests through AWS Bedrock. Both the manual orchestration and Agent SDK paths support LiteLLM.

```bash
# 1. Install LiteLLM (uv recommended)
uv tool install "litellm[proxy]"

# 2. Create config file (litellm_config.yaml)
cat <<EOF > litellm_config.yaml
model_list:
  - model_name: claude-sonnet-4-5-20250929
    litellm_params:
      model: bedrock/us.anthropic.claude-sonnet-4-5-20250929-v1:0
      aws_region_name: us-east-1
EOF

# 3. Start the proxy
litellm --config litellm_config.yaml --port 4000

# 4. Add to .env.local
# LITELLM_API_BASE=http://localhost:4000
# LITELLM_API_KEY=sk-1234
# LITELLM_MODEL=claude-sonnet-4-5-20250929
```

Requires AWS credentials (`~/.aws/credentials`). Use Bedrock inference profiles (`us.` prefix) for newer models.

## Deploy

**Vercel**: Import the repo → Set API keys in Environment Variables → Deploy

**Others**: Deploy as a standard Next.js app (`npm run build && npm start`).

## Project Structure

```
src/app/page.tsx                  ... UI
src/app/api/deepsearch/route.ts   ... SSE streaming API
src/lib/deepsearch.ts             ... Manual orchestration
src/lib/deepsearch-agent-sdk.ts   ... Agent SDK (autonomous, LiteLLM-aware)
src/lib/providers.ts              ... LLM provider abstraction
src/lib/search.ts                 ... Web search (Brave / mock)
src/lib/types.ts                  ... Type definitions
```

## License

MIT
