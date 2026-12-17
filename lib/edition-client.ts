// In the browser: whether this page came from a self-hosted install (lib/edition.ts). The root layout puts `data-edition="self-hosted"` on
// <html> for one and leaves it off on Cloud, so the browser never has to guess from the address (a Cloud preview or a developer's localhost
// has no socialreins.com in it). Before there is a document, and on the server, it is false.
export const isSelfHostedPage = () => typeof document !== "undefined" && document.documentElement.dataset.edition === "self-hosted";
