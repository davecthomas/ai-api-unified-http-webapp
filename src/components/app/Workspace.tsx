// Request and response side by side, resizable, remembered between visits;
// stacked on a narrow screen.

import { useDefaultLayout } from "react-resizable-panels";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { useIsMobile } from "@/hooks/use-mobile";
import { RequestPane } from "@/components/request/RequestPane";
import { ResponsePanel } from "@/components/response/ResponsePanel";
import type { EndpointSpec } from "@/endpoints/types";

export function Workspace({ endpoint }: { endpoint: EndpointSpec }) {
  const mobile = useIsMobile();
  const layout = useDefaultLayout({ id: mobile ? "workspace-v" : "workspace-h", storage: localStorage });
  return (
    <ResizablePanelGroup
      orientation={mobile ? "vertical" : "horizontal"}
      defaultLayout={layout.defaultLayout}
      onLayoutChanged={layout.onLayoutChanged}
      className="min-h-0 flex-1"
    >
      <ResizablePanel id="request" defaultSize="56%" minSize="30%">
        <RequestPane key={endpoint.id} endpoint={endpoint} />
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel id="response" defaultSize="44%" minSize="24%">
        <ResponsePanel />
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
