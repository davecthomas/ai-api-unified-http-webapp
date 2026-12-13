// A render error in one screen should cost that screen, not the console. The
// sidebar stays usable and the error is shown where the screen was.
//
// A screen whose code did not load gets its own message. The page asks its
// own server whether it answers. The message can then say which case it is: a
// stopped server to start again, or a stale page to reload.

import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw, RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describe, originAnswers } from "@/lib/errors";
import { retryFailedLoads } from "@/lib/lazy";

interface Props {
  children: ReactNode;
  /** Changing this clears the error, e.g. the open endpoint's id. */
  resetKey?: string;
  label?: string;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[console] ${this.props.label ?? "screen"} crashed`, error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <Failed
        error={error}
        label={this.props.label ?? "screen"}
        retry={() => {
          retryFailedLoads();
          this.setState({ error: null });
        }}
      />
    );
  }
}

function Failed({ error, label, retry }: { error: Error; label: string; retry: () => void }) {
  const failure = describe(error);
  const notLoaded = failure.kind === "load";
  return (
    <div role="alert" className="m-5 space-y-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
        <TriangleAlert className="size-4" />
        {notLoaded ? `This ${label}'s code did not load` : `This ${label} hit an error`}
      </div>
      {notLoaded && <LoadAdvice />}
      <pre className="max-h-40 overflow-auto font-mono text-xs whitespace-pre-wrap text-muted-foreground">{failure.detail}</pre>
      <div className="flex flex-wrap gap-2">
        {notLoaded && (
          <Button size="sm" onClick={() => location.reload()}>
            <RefreshCw />
            Reload page
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={retry}>
          <RotateCcw />
          Try again
        </Button>
      </div>
    </div>
  );
}

/** Says whether the page's server is answering now, which decides what to do. */
function LoadAdvice() {
  const [answers, setAnswers] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void originAnswers().then((ok) => live && setAnswers(ok));
    return () => {
      live = false;
    };
  }, []);

  const origin = location.origin;
  let text: ReactNode;
  if (answers === null) text = `Checking whether ${origin} answers…`;
  else if (answers) text = "Its server answers now, so the page is out of date. Reload the page.";
  else if (import.meta.env.DEV)
    text = (
      <>
        The dev server at {origin} is not answering. Start it with <code className="font-mono">make serve</code>, then reload the page.
      </>
    );
  else text = `${origin} is not answering. Check the connection, then reload the page.`;
  return <p className="text-sm">{text}</p>;
}
