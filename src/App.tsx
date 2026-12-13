// The app's shell follows shadcn/ui's "site header" sidebar layout. The app's
// header runs across the top, the endpoint sidebar and the open endpoint sit
// between, and a status bar runs across the bottom. The sidebar sits between
// the two bars (--header-height and --footer-height, set in index.css).

import { useEffect } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app/AppSidebar";
import { SiteHeader } from "@/components/app/SiteHeader";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusFooter } from "@/components/app/StatusFooter";
import { Workspace } from "@/components/app/Workspace";
import { CommandMenu } from "@/components/app/CommandMenu";
import { ErrorBoundary } from "@/components/app/ErrorBoundary";
import { ConnectionDialog } from "@/components/app/ConnectionDialog";
import { ActingAsDialog } from "@/components/app/ActingAsDialog";
import { ENDPOINTS } from "@/endpoints/registry";
import { title } from "@/endpoints/meta";
import { useUi } from "@/stores/ui";
import { pane } from "@/stores/response";
import { APP_NAME } from "@/config/app";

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
    document.title = `${title(endpoint)} · ${APP_NAME}`;
  }, [endpoint]);

  return (
    <SidebarProvider className="h-svh flex-col overflow-hidden">
      <SiteHeader />
      <div className="flex min-h-0 flex-1">
        <AppSidebar />
        <SidebarInset className="flex min-h-0 min-w-0 flex-col overflow-hidden">
          <PageHeader endpoint={endpoint} />
          <ErrorBoundary resetKey={endpoint.id} label="screen">
            <Workspace endpoint={endpoint} />
          </ErrorBoundary>
        </SidebarInset>
      </div>
      <StatusFooter />
      <ErrorBoundary label="command menu">
        <CommandMenu />
      </ErrorBoundary>
      <ConnectionDialog />
      <ActingAsDialog />
    </SidebarProvider>
  );
}
