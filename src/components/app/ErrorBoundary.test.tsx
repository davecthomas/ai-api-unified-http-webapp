// A screen whose code did not load: the message says why and what to do, and
// Try again loads it afresh rather than replaying the first failure.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { ErrorBoundary } from "./ErrorBoundary";
import { lazyRetry } from "@/lib/lazy";

const LOAD_ERROR = () => new TypeError("Failed to fetch dynamically imported module: http://localhost:3000/src/screens/x.tsx");

function Screen() {
  return <p>screen loaded</p>;
}

describe("ErrorBoundary", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(Math, "random").mockReturnValue(0);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("names make serve when the dev server is not answering", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    const Broken = lazyRetry(() => Promise.reject(LOAD_ERROR()));
    render(
      <ErrorBoundary label="screen">
        <Suspense fallback={null}>
          <Broken />
        </Suspense>
      </ErrorBoundary>,
    );
    expect(await screen.findByText("This screen's code did not load")).toBeInTheDocument();
    expect(await screen.findByText(/is not answering/)).toHaveTextContent("make serve");
    expect(screen.getByRole("button", { name: /Reload page/ })).toBeInTheDocument();
  });

  it("loads the screen on Try again once the server is back", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("")),
    );
    let up = false;
    const load = vi.fn(() => (up ? Promise.resolve({ default: Screen }) : Promise.reject(LOAD_ERROR())));
    const Lazy = lazyRetry(load);
    render(
      <ErrorBoundary label="screen">
        <Suspense fallback={null}>
          <Lazy />
        </Suspense>
      </ErrorBoundary>,
    );
    expect(await screen.findByText("This screen's code did not load")).toBeInTheDocument();
    up = true;
    fireEvent.click(screen.getByRole("button", { name: /Try again/ }));
    expect(await screen.findByText("screen loaded")).toBeInTheDocument();
  });
});
