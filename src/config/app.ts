// What the app calls itself, and where its relatives live. The header, the
// footer, the phone drawer, and the tab title all read these, so the name is
// set once. index.html and public/site.webmanifest repeat it for the browser.

export const APP_NAME = "Sample Web App for ai-api-unified-http";
export const APP_TAGLINE = "Call every gateway endpoint and see the answer, the tokens, and the cost";

export const LINKS = {
  source: "https://github.com/davecthomas/ai-api-unified-http-webapp",
  gateway: "https://github.com/davecthomas/ai-api-unified-http",
  library: "https://github.com/davecthomas/ai-api-unified",
  pypi: "https://pypi.org/project/ai-api-unified/",
  sample: "https://github.com/davecthomas/sample-ai-api-unified",
} as const;
