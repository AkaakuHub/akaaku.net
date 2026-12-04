import { asset } from "./catalog";
import { fetchStartupResource } from "./startup-fetch";

export const roomPack = asset("room/initial.bin");

declare global {
  interface Window {
    roomPackRequest?: {
      controller: AbortController;
      signal: AbortSignal;
      response: Promise<Response>;
    };
  }
}

export function fetchRoomPack() {
  const request = window.roomPackRequest;
  delete window.roomPackRequest;
  const controller = request?.controller ?? new AbortController();
  const signal =
    request?.signal ?? AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]);
  const response = fetchStartupResource(
    roomPack.url,
    { signal, priority: "high" },
    request?.response,
  );
  void response.catch(() => {});
  return {
    response,
    signal: controller.signal,
    abort: (cause: unknown) => controller.abort(cause),
  };
}
