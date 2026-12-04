import { showTextVersion } from "./display";
import { fetchRoomPack } from "../assets/room-pack";

if (document.documentElement.dataset.view === "room") {
  const pack = fetchRoomPack();
  const room = import("../main");
  void room.catch(() => {});
  void import("../bootstrap")
    .then(({ startRoomPage }) => startRoomPage(room, pack))
    .catch((error: unknown) => {
      pack.abort(error);
      console.error(error);
      showTextVersion();
    });
}
