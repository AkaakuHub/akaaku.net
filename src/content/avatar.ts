import { profile } from "./profile";
import { fetchStartupResource } from "../assets/startup-fetch";

export async function loadProfileAvatar(): Promise<ImageBitmap> {
  const response = await fetchStartupResource(profile.avatar, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok)
    throw new Error(`GitHubのアイコンを取得できませんでした: HTTP ${response.status}`);
  return createImageBitmap(await response.blob());
}
