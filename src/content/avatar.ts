import { profile } from "./profile";

export async function loadProfileAvatar(): Promise<Blob> {
  const response = await fetch(profile.avatar, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error("プロフィール画像を取得できませんでした。");
  return response.blob();
}
