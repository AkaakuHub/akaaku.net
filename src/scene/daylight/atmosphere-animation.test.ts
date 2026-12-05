import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createAtmosphereAnimation } from "./atmosphere-animation";

function fixture(skyVisible: boolean, compact: boolean) {
  vi.useFakeTimers();
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  const sky = { moving: true, transmission: 0.8, advance: vi.fn() };
  const requestFrame = vi.fn();
  const invalidate = vi.fn();
  const animation = createAtmosphereAnimation(
    sky,
    { compact, skyVisible, invalidate },
    { setCloudTransmission: () => true },
    requestFrame,
  );
  return { animation, requestFrame, invalidate };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("静止時の天候の描画", () => {
  it("スマホでは雲が画面外なら定期的に描画しない", () => {
    const { animation, requestFrame, invalidate } = fixture(false, true);
    expect(animation.finishFrame(false)).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(requestFrame).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it.each([
    [true, false],
    [false, true],
  ])(
    "スマホでは見える雲や降水だけを描き、部屋のキャッシュを無効にしない",
    (skyVisible, precipitation) => {
      const { animation, requestFrame, invalidate } = fixture(skyVisible, true);
      expect(animation.finishFrame(precipitation)).toBe(false);
      vi.advanceTimersByTime(124);
      expect(requestFrame).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(requestFrame).toHaveBeenCalledOnce();
      expect(invalidate).not.toHaveBeenCalled();
    },
  );

  it("PCでは画面外の雲も遮光が変わった場合に部屋へ反映する", () => {
    const { animation, requestFrame, invalidate } = fixture(false, false);
    animation.finishFrame(false);
    vi.advanceTimersByTime(500);
    expect(invalidate).toHaveBeenCalledOnce();
    expect(requestFrame).toHaveBeenCalledOnce();
  });
});
