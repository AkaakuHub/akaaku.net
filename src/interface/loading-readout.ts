export function createLoadingReadout(panel: HTMLElement) {
  const progress = panel.querySelector<HTMLProgressElement>("[data-loading-progress]");
  const digits = panel.querySelectorAll<HTMLElement>("[data-loading-digit]");
  const time = panel.querySelector<HTMLElement>("[data-loading-time]");
  if (!progress || digits.length !== 6 || !time)
    throw new Error("読み込み状態の表示先が見つかりません。");

  const started = performance.now();
  const elapsed = window.setInterval(() => {
    time.textContent = `${((performance.now() - started) / 1000).toFixed(2)}s`;
  }, 100);

  return {
    update(value: number): void {
      progress.value = value;
      panel.style.setProperty("--load-progress", String(value));
      const formatted = (value * 100).toFixed(2).padStart(digits.length, " ");
      digits.forEach((digit, index) => {
        const character = formatted.charAt(index);
        digit.hidden = character === " ";
        digit.textContent = character;
      });
    },
    stop(): void {
      window.clearInterval(elapsed);
    },
  };
}
