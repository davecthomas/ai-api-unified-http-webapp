// A render error in one screen should cost that screen, not the console: the
// sidebar stays usable and the error is shown where the screen was.

import { Component, type ErrorInfo, type ReactNode } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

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
      <div role="alert" className="m-5 space-y-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
          <TriangleAlert className="size-4" />
          This {this.props.label ?? "screen"} hit an error
        </div>
        <pre className="max-h-40 overflow-auto font-mono text-xs whitespace-pre-wrap text-muted-foreground">{error.message}</pre>
        <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
          <RotateCcw />
          Try again
        </Button>
      </div>
    );
  }
}
