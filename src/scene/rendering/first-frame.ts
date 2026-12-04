export function finishFirstFrame(): void {
  const measurement = performance.measure("room-first-frame", { start: 0 });
  if (import.meta.env.DEV) console.info(`部室の初回描画: ${measurement.duration.toFixed(0)}ms`);
}
