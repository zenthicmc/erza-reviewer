// Server config — PRD §10.2. Secrets stay server-side and are never logged.
//
// Azure AI Foundry's newer unified endpoint (AZURE_AI_ENDPOINT ending in
// `/openai/v1`) is OpenAI-API-compatible: no api-version, and the deployment
// is passed as `model` in the request body rather than in the URL path. We
// read AZURE_AI_MODEL for that (falling back to the older AZURE_AI_DEPLOYMENT
// name for compatibility with the classic `{endpoint}/openai/deployments/...`
// surface, which still works if AZURE_AI_API_VERSION is also set).
export type AzureConfig = {
  endpoint: string;
  apiKey: string;
  deployment: string;
  apiVersion?: string;
};

export function getAzureConfig(): AzureConfig | null {
  const endpoint = process.env.AZURE_AI_ENDPOINT?.trim();
  const apiKey = process.env.AZURE_AI_API_KEY?.trim();
  const deployment =
    process.env.AZURE_AI_MODEL?.trim() || process.env.AZURE_AI_DEPLOYMENT?.trim();
  if (!endpoint || !apiKey || !deployment) return null;
  return {
    endpoint: endpoint.replace(/\/$/, ""),
    apiKey,
    deployment,
    apiVersion: process.env.AZURE_AI_API_VERSION?.trim() || undefined,
  };
}

export function getTavilyKey(): string | null {
  return process.env.TAVILY_API_KEY?.trim() || null;
}

/** Demo mode = no Azure credentials → local heuristic analyzer, no web fact-check. */
export function isDemoMode(): boolean {
  return getAzureConfig() === null;
}
