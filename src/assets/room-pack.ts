import { asset } from "./catalog";
import { fetchStartupResource } from "./startup-fetch";

export const roomPack = asset("room/initial.bin");

export function fetchRoomPack() {
  const controller = new AbortController();
  const response = fetchStartupResource(roomPack.url, {
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]),
    priority: "high",
  });
  void response.catch(() => {});
  return {
    response,
    signal: controller.signal,
    abort: (cause: unknown) => controller.abort(cause),
  };
}
