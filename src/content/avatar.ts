export async function loadProfileAvatar(): Promise<ImageBitmap> {
  const image = document.getElementById("profile-avatar");
  if (!(image instanceof HTMLImageElement)) throw new Error("プロフィール画像が見つかりません。");
  const timeout = Promise.withResolvers<never>();
  const timer = setTimeout(
    () => timeout.reject(new Error("プロフィール画像の取得が時間切れになりました。")),
    15_000,
  );
  try {
    await Promise.race([image.decode(), timeout.promise]);
    return createImageBitmap(image);
  } finally {
    clearTimeout(timer);
  }
}
