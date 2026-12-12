// The console's shell: the endpoint sidebar, the open endpoint's top bar,
// and its request and response side by side.

import { useEffect } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app/AppSidebar";
import { Topbar } from "@/components/app/Topbar";
import { Workspace } from "@/components/app/Workspace";
import { CommandMenu } from "@/components/app/CommandMenu";
import { ErrorBoundary } from "@/components/app/ErrorBoundary";
import { ConnectionDialog } from "@/components/app/ConnectionDialog";
import { ActingAsDialog } from "@/components/app/ActingAsDialog";
import { ENDPOINTS } from "@/endpoints/registry";
import { title } from "@/endpoints/meta";
import { useUi } from "@/stores/ui";
import { pane } from "@/stores/response";
import { APP_VERSION } from "@/config/version";

const byId = new Map(ENDPOINTS.map((e) => [e.id, e]));

export default function App() {
  const active = useUi((s) => s.active);
  const theme = useUi((s) => s.theme);
  const endpoint = byId.get(active) ?? ENDPOINTS[0];

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // A new endpoint starts with an empty response pane.
  useEffect(() => {
    pane.clear();
    document.title = `${title(endpoint)} · ai-api-unified console ${APP_VERSION}`;
  }, [endpoint]);

  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <AppSidebar />
      <SidebarInset className="flex min-h-0 min-w-0 flex-col overflow-hidden">
        <Topbar endpoint={endpoint} />
        <ErrorBoundary resetKey={endpoint.id} label="screen">
          <Workspace endpoint={endpoint} />
        </ErrorBoundary>
      </SidebarInset>
      <ErrorBoundary label="command menu">
        <CommandMenu />
      </ErrorBoundary>
      <ConnectionDialog />
      <ActingAsDialog />
    </SidebarProvider>
  );
}
