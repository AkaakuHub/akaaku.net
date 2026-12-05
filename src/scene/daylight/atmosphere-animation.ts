import type { createSky } from "./sky";
import type { createRendering } from "../rendering";
import type { illuminate } from "../lighting";

export function createAtmosphereAnimation(
  sky: Pick<Awaited<ReturnType<typeof createSky>>, "advance" | "moving" | "transmission">,
  rendering: Pick<
    Awaited<ReturnType<typeof createRendering>>,
    "compact" | "skyVisible" | "invalidate"
  >,
  lighting: Pick<ReturnType<typeof illuminate>, "setCloudTransmission">,
  requestFrame: () => void,
) {
  const { compact } = rendering;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let previous = performance.now();
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  function cancel(): void {
    clearTimeout(timer);
    timer = undefined;
    previous = performance.now();
  }

  function advance(now: number): boolean {
    const seconds = Math.min(compact ? 60 : 1, Math.max(0, (now - previous) / 1000));
    previous = now;
    if (reducedMotion.matches || !sky.moving) return false;
    sky.advance(seconds);
    // スマホの室内照明は天候の定期更新時だけ雲の遮光を反映する。
    if (compact) return false;
    const changed = lighting.setCloudTransmission(sky.transmission);
    if (changed) rendering.invalidate();
    return changed;
  }

  function schedule(precipitation: boolean): void {
    clearTimeout(timer);
    timer = undefined;
    if (document.hidden) return;
    const rainOrSnow = compact && precipitation;
    const clouds = !reducedMotion.matches && sky.moving;
    const visibleClouds = clouds && rendering.skyVisible;
    if (!rainOrSnow && (!clouds || (compact && !visibleClouds))) return;
    timer = setTimeout(
      () => {
        timer = undefined;
        if (document.hidden) return;
        const changed = advance(performance.now());
        if (rainOrSnow || visibleClouds || changed) requestFrame();
        else schedule(false);
      },
      compact ? 125 : visibleClouds ? 50 : 500,
    );
  }

  document.addEventListener("visibilitychange", cancel);
  window.addEventListener("pagehide", cancel);
  reducedMotion.addEventListener("change", () => {
    cancel();
    requestFrame();
  });
  return {
    advance,
    finishFrame(precipitation: boolean): boolean {
      schedule(precipitation);
      return precipitation && !compact;
    },
  };
}
