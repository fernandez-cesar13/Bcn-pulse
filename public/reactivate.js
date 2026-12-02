import { showText } from "./page-language.js";

// The link alone changes nothing: mail scanners that open it cannot reactivate the Alerta.
const token = new URLSearchParams(location.search).get("token") ?? "";
const button = document.querySelector("#confirm");
const show = (titleKey, messageKey) => {
  showText("#title", titleKey);
  showText("#message", messageKey);
};

button.addEventListener("click", async () => {
  button.disabled = true;
  try {
    const response = await fetch("/api/alerts/reactivate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token })
    });
    const result = await response.json();
    if (result.reactivated) {
      button.hidden = true;
      show("reactivate.done", "reactivate.doneMessage");
    } else {
      show("link.invalid", "reactivate.expired");
    }
  } catch {
    button.disabled = false;
    show("reactivate.failed", "page.retry");
  }
});
