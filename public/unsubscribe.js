import { showText } from "./page-language.js";

// Read from the URL in the browser: the server never writes link data into this page.
const action = location.pathname === "/unsubscribe-all" ? "unsubscribe-all" : "unsubscribe";
const token = new URLSearchParams(location.search).get("token") ?? "";

fetch(`/api/alerts/${action}?token=${encodeURIComponent(token)}`)
  .then(async (response) => {
    const result = await response.json();
    showText("#title", result.removed ? "unsubscribe.done" : "link.invalid");
    showText("#message", result.removed
      ? action === "unsubscribe-all" ? "unsubscribe.doneAll" : "unsubscribe.doneOne"
      : "link.expired");
  })
  .catch(() => {
    showText("#title", "unsubscribe.failed");
    showText("#message", "page.retry");
  });
