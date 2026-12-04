import { showTextVersion } from "./display";

if (document.documentElement.dataset.view === "room") {
  const room = import("../main");
  void room.catch(() => {});
  void import("../bootstrap")
    .then(({ startRoomPage }) => startRoomPage(room))
    .catch((error: unknown) => {
      console.error(error);
      showTextVersion();
    });
}
