const retryKey = "akaakuhub:room-module-retried";
let restarting = false;

class RoomModuleLoadError extends Error {}

export function roomModuleFailed(cause: unknown): never {
  throw new RoomModuleLoadError("3Dのプログラムを読み込めませんでした。", { cause });
}

export function retryRoomModules(error: unknown): boolean {
  if (!(error instanceof RoomModuleLoadError)) return false;
  if (restarting) return true;
  if (sessionStorage.getItem(retryKey)) return false;
  sessionStorage.setItem(retryKey, "true");
  restarting = true;
  // 読み込みに失敗したモジュールは同じ文書内では読み直せない。
  setTimeout(() => location.reload(), 1000);
  return true;
}

export function roomModulesLoaded(): void {
  sessionStorage.removeItem(retryKey);
}
