// The gateway's own report of itself: /health for versions, /readyz for
// Redis. /health, not /healthz: Google's front end answers /healthz itself on
// Cloud Run with a 404, and every gateway since 1.0.0 serves both. Every screen is written against one gateway version, and an older
// deployment answers some of them with 404 or 422, so the shell shows both.

import { useQuery } from "@tanstack/react-query";
import { compareVersions } from "@/lib/format";
import { TARGET_GATEWAY } from "@/config/version";
import { useConnection } from "@/stores/connection";

export interface Health {
  status: string;
  service_version: string;
  api_version: string;
  library_version: string;
}

export interface Ready {
  status: string;
  checks?: Record<string, string>;
}

export interface GatewayStatus {
  health: Health;
  ready: Ready | null;
  older: boolean;
  redis: string | null;
}

async function probe(base: string): Promise<GatewayStatus> {
  const [health, ready] = await Promise.all([
    // A refusal or a stranger's page is "not answering", never a gateway of
    // version undefined.
    fetch(`${base}/health`).then(async (r) => {
      const body = (await r.json()) as Partial<Health>;
      if (!r.ok || typeof body.service_version !== "string") throw new Error(`health answered ${r.status}`);
      return body as Health;
    }),
    fetch(`${base}/readyz`)
      .then((r) => r.json() as Promise<Ready>)
      .catch(() => null),
  ]);
  return {
    health,
    ready,
    older: compareVersions(health.service_version, TARGET_GATEWAY) < 0,
    redis: ready?.checks?.redis ?? null,
  };
}

export function useGateway() {
  const base = useConnection((s) => s.baseUrl.trim().replace(/\/$/, ""));
  return useQuery({
    queryKey: ["gateway", base],
    queryFn: () => probe(base),
    retry: false,
    refetchInterval: 30_000,
    staleTime: 10_000,
  });
}
