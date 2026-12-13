// Where the gateway is and which keys to send. Opened from the gateway
// status in the sidebar, or from the command menu.

import { ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useConnection } from "@/stores/connection";
import { useGateway } from "@/lib/gateway";
import { useUi } from "@/stores/ui";
import { TARGET_GATEWAY } from "@/config/version";

function Field({
  id,
  label,
  hint,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        autoComplete="off"
        className="font-mono text-[13px]"
      />
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

export function ConnectionDialog() {
  const open = useUi((s) => s.connectionOpen);
  const setOpen = useUi((s) => s.setConnectionOpen);
  const c = useConnection();
  const gateway = useGateway();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Connection</DialogTitle>
          <DialogDescription>
            The gateway this console calls. Every field is yours to edit; the console remembers only the URL between visits.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field
            id="base"
            label="API base URL"
            hint="Start the service with make serve in the gateway repo."
            value={c.baseUrl}
            onChange={c.setBaseUrl}
          />
          <Field
            id="key"
            label="API key"
            hint="Sent as Authorization: Bearer. Clear it to see the real 401."
            value={c.apiKey}
            onChange={c.setApiKey}
          />
          <Field id="admin" label="Admin key" hint="Only the /v1/admin routes." value={c.adminKey} onChange={c.setAdminKey} />
          <div className="rounded-lg border bg-muted/40 p-3 font-mono text-xs">
            {gateway.isLoading && <span className="text-muted-foreground">checking…</span>}
            {gateway.isError && (
              <span className="text-rose-600 dark:text-rose-400">
                No answer from /healthz. Is the service running, and does its HTTP_CORS_ORIGINS admit {location.origin}?
              </span>
            )}
            {gateway.data && (
              <span>
                gateway {gateway.data.health.service_version} · library {gateway.data.health.library_version} ·{" "}
                {gateway.data.health.api_version}
                {gateway.data.redis && ` · redis ${gateway.data.redis}`}
                {gateway.data.older && (
                  <span className="block pt-1 text-amber-600 dark:text-amber-400">
                    This console targets {TARGET_GATEWAY}; newer screens may answer 404 or 422.
                  </span>
                )}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            The gateway's <code>make serve</code> uses <code>local-dev-key</code> and <code>local-admin-key</code> unless{" "}
            <code>DEV_API_KEY</code> or <code>DEV_ADMIN_KEY</code> is set.{" "}
            <a
              className="inline-flex items-center gap-0.5 text-primary hover:underline"
              href="https://github.com/davecthomas/ai-api-unified-http"
              target="_blank"
              rel="noreferrer"
            >
              ai-api-unified-http <ExternalLink className="size-3" />
            </a>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
