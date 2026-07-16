// Azure AI Foundry client — structured output via JSON Schema. PRD §10.1.
import { z } from "zod";
import type { AzureConfig } from "./config";

const DEFAULT_TIMEOUT_MS = 45_000;

export class AzureError extends Error {
  constructor(
    message: string,
    readonly kind: "timeout" | "http" | "schema" | "network",
  ) {
    super(message);
    this.name = "AzureError";
  }
}

type JsonSchema = Record<string, unknown>;

/** Newer Azure AI Foundry endpoints end in `/openai/v1` and are OpenAI-API
 * compatible: no api-version, deployment passed as `model` in the body. */
function isUnifiedEndpoint(endpoint: string): boolean {
  return /\/openai\/v1\/?$/i.test(endpoint);
}

function buildRequestUrl(cfg: AzureConfig): string {
  if (isUnifiedEndpoint(cfg.endpoint)) {
    const qs = cfg.apiVersion ? `?api-version=${cfg.apiVersion}` : "";
    return `${cfg.endpoint}/chat/completions${qs}`;
  }
  const apiVersion = cfg.apiVersion || "2024-10-21";
  return `${cfg.endpoint}/openai/deployments/${cfg.deployment}/chat/completions?api-version=${apiVersion}`;
}

/**
 * Call Azure chat completions with a strict JSON-schema response format and
 * validate the result with zod. Retries once on schema-invalid output (§10.5).
 */
export async function azureStructured<S extends z.ZodTypeAny>(
  cfg: AzureConfig,
  args: {
    system: string;
    user: string;
    schemaName: string;
    jsonSchema: JsonSchema;
    validator: S;
    timeoutMs?: number;
  },
): Promise<z.infer<S>> {
  const url = buildRequestUrl(cfg);
  const unified = isUnifiedEndpoint(cfg.endpoint);

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      args.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": cfg.apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          ...(unified ? { model: cfg.deployment } : {}),
          messages: [
            { role: "system", content: args.system },
            { role: "user", content: args.user },
          ],
          // Newer reasoning-family models (e.g. gpt-5.x) reject any
          // temperature other than the default (1) — omit it entirely so the
          // client works across both classic and reasoning-model deployments.
          response_format: {
            type: "json_schema",
            json_schema: {
              name: args.schemaName,
              strict: true,
              schema: args.jsonSchema,
            },
          },
        }),
      });
      if (!res.ok) {
        const bodyText = await res.text().catch(() => "");
        const detail = bodyText ? ` — ${bodyText.slice(0, 300)}` : "";
        // 429 / 5xx are transient — allow the retry loop to run.
        if (res.status === 429 || res.status >= 500) {
          lastErr = new AzureError(`Azure HTTP ${res.status}${detail}`, "http");
          continue;
        }
        throw new AzureError(`Azure HTTP ${res.status}${detail}`, "http");
      }
      const data = await res.json();
      const content: string = data?.choices?.[0]?.message?.content ?? "";
      let parsed: unknown;
      try {
        parsed = JSON.parse(content);
      } catch {
        lastErr = new AzureError("Azure output bukan JSON valid", "schema");
        continue;
      }
      const result = args.validator.safeParse(parsed);
      if (!result.success) {
        lastErr = new AzureError("Azure output gagal validasi schema", "schema");
        continue;
      }
      return result.data;
    } catch (err) {
      if (err instanceof AzureError && err.kind === "http") throw err;
      if ((err as Error)?.name === "AbortError") {
        lastErr = new AzureError("Azure timeout", "timeout");
      } else {
        lastErr = new AzureError(
          (err as Error)?.message || "Azure network error",
          "network",
        );
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof AzureError
    ? lastErr
    : new AzureError("Azure gagal", "network");
}
