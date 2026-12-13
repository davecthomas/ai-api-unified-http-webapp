// Code that loads the first time it is needed. React.lazy alone keeps a
// failed import for the life of the page, so a "Try again" after a dropped
// connection fails the same way forever. This retries the import on the
// shared policy, which rides out a dev server restarting; and once someone
// asks to try again, code that failed loads afresh on its next render.

import { createElement, lazy, type ComponentProps, type ComponentType } from "react";
import { withRetry } from "@/lib/retry";

// Bumped by retryFailedLoads. A failure is replaced only once this moves on,
// never while React is still handling it, or the failure would never reach
// the error boundary.
let epoch = 0;

/** Code that failed to load is asked for again on its next render. The error boundary's Try again calls it. */
export function retryFailedLoads() {
  epoch += 1;
}

// React.lazy's own signature, `any` included, so a call site changes only
// the name it calls.
export function lazyRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>): ComponentType<ComponentProps<T>> {
  let failedAt: number | null = null;
  const make = () =>
    lazy(() =>
      withRetry(load).catch((error: unknown) => {
        failedAt = epoch;
        throw error;
      }),
    );
  let current = make();
  return function Lazy(props: ComponentProps<T>) {
    if (failedAt !== null && failedAt !== epoch) {
      failedAt = null;
      current = make();
    }
    return createElement(current as ComponentType<ComponentProps<T>>, props);
  };
}
