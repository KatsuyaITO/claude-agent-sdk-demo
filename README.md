# DeepSearch Demo

Claude で「深層検索」を体験するデモアプリです。質問を入力すると、自動でサブクエリに分解 → Web検索 → 回答合成を行います。

4つのLLMバックエンド（Agent SDK / Anthropic API / Bedrock / LiteLLM）を切り替えて比較できます。

![DeepSearch Demo Screenshot](docs/screenshot.png)

## セットアップ

```bash
npm install
cp .env.local.example .env.local
# .env.local に ANTHROPIC_API_KEY を設定
npm run dev
```

http://localhost:3000 を開いてください。

## 環境変数

`.env.local.example` を参照。最低限 `ANTHROPIC_API_KEY` があれば動きます。Web検索キー（Brave）がなくてもモックデータで動作します。

## LiteLLM + Bedrock で使う

LiteLLM をプロキシとして立てると、AWS Bedrock 経由で Claude を呼べます。Agent SDK パスも LiteLLM 経由で動作します。

```bash
# 1. LiteLLM をインストール（uv 推奨）
uv tool install "litellm[proxy]"

# 2. 設定ファイルを作成（litellm_config.yaml）
cat <<EOF > litellm_config.yaml
model_list:
  - model_name: claude-sonnet-4-5-20250929
    litellm_params:
      model: bedrock/us.anthropic.claude-sonnet-4-5-20250929-v1:0
      aws_region_name: us-east-1
EOF

# 3. プロキシ起動
litellm --config litellm_config.yaml --port 4000

# 4. .env.local に追記
# LITELLM_API_BASE=http://localhost:4000
# LITELLM_API_KEY=sk-1234
# LITELLM_MODEL=claude-sonnet-4-5-20250929
```

AWS credentials (`~/.aws/credentials`) が設定済みであること。Bedrock の推論プロファイル（`us.` プレフィックス）を使う必要があります。

## デプロイ

**Vercel**: リポジトリをインポート → Environment Variables に API キーを設定 → Deploy

**その他**: 通常の Next.js アプリとしてデプロイ可能です（`npm run build && npm start`）。

## 構成

```
src/app/page.tsx                  ... UI
src/app/api/deepsearch/route.ts   ... SSE ストリーミング API
src/lib/deepsearch.ts             ... 手動オーケストレーション
src/lib/deepsearch-agent-sdk.ts   ... Agent SDK（自律型、LiteLLM対応）
src/lib/providers.ts              ... LLM プロバイダー抽象化
src/lib/search.ts                 ... Web 検索（Brave / mock）
src/lib/types.ts                  ... 型定義
```

## License

MIT
