import { showTextVersion } from "./site/display";
import { retryRoomModules, roomModulesLoaded } from "./site/room-modules";
import { createLoading } from "./interface/loading";
import { loadTokyoWeather } from "./weather/client";
import { createRoomAssetLoader } from "./assets/loading";
import type { RoomAssetLoader } from "./assets/loading";
import type { fetchRoomPack } from "./assets/room-pack";
import { createWeatherAudio } from "./scene/audio";
import { loadProfileAvatar } from "./content/avatar";
import { prepareBoardFont, prepareBoardHeadingFont } from "./assets/typography";
import { createPaperPrinter, type PaperPrinter } from "./scene/board/printing";
import { renderingDiagnostics, renderingSession } from "./scene/rendering/session";
import { RenderingUnavailableError } from "./scene/rendering/recovery";
import { renderingProfile } from "./scene/quality";

export async function startRoomPage(
  roomReady: Promise<typeof import("./main")>,
  pack: ReturnType<typeof fetchRoomPack>,
): Promise<void> {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("表示先が見つかりません。");
  const loading = createLoading(root);
  const audio = createWeatherAudio();
  window.addEventListener("error", (event) => {
    const error = event.error ? event.error : event.message;
    renderingDiagnostics.record(error, "Window error");
    renderingSession.recover(error);
  });
  window.addEventListener("unhandledrejection", (event) => {
    renderingDiagnostics.record(event.reason, "Unhandled rejection");
    if (renderingSession.recover(event.reason)) event.preventDefault();
  });

  let assets: RoomAssetLoader | undefined;
  let printer: PaperPrinter | undefined;
  try {
    printer = createPaperPrinter(renderingProfile().paperTextureSize);
    const weatherReady = loadTokyoWeather();
    const avatarReady = loadProfileAvatar();
    assets = createRoomAssetLoader(pack, (summary) =>
      loading.progress(summary.progressPercent, 100),
    );
    void import("./assets/fonts/board-text.css")
      .then(() => prepareBoardFont(""))
      .catch((error: unknown) => renderingDiagnostics.record(error, "Interface font"));
    const fontsReady = prepareBoardHeadingFont();
    const room = await roomReady;
    roomModulesLoaded();
    await room.startRoom(
      root,
      loading,
      weatherReady,
      assets,
      audio,
      avatarReady,
      printer,
      fontsReady,
    );
  } catch (error) {
    printer?.dispose(error);
    if (assets) assets.abort(error);
    else pack.abort(error);
    if (retryRoomModules(error)) return;
    if (error instanceof RenderingUnavailableError) {
      renderingDiagnostics.record(error, "Renderer initialization failed");
      showTextVersion();
    }
    if (!renderingSession.recover(error)) loading.fail(error);
  }
}
