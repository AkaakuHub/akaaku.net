import { showTextVersion } from "./display";
import { fetchRoomPack } from "../assets/room-pack";
import { retryRoomModules, roomModuleFailed } from "./room-modules";

if (document.documentElement.dataset.view === "room") {
  const pack = fetchRoomPack();
  const room = import("../main").catch(roomModuleFailed);
  void room.catch(() => {});
  void import("../bootstrap")
    .catch(roomModuleFailed)
    .then(({ startRoomPage }) => startRoomPage(room, pack))
    .catch((error: unknown) => {
      pack.abort(error);
      if (retryRoomModules(error)) return;
      console.error(error);
      showTextVersion();
    });
}
