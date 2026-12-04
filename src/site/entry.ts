import { showTextVersion } from "./display";

if (document.documentElement.dataset.view === "room") {
  void import("../bootstrap").catch((error: unknown) => {
    console.error(error);
    showTextVersion();
  });
}
