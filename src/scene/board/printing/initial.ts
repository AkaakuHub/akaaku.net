import { boardNotices, privacyNotice } from "../notices";
import type { createBoardLoader } from "../loading";
import type { PaperPrinter } from ".";

export async function printInitialNotices(
  printer: PaperPrinter,
  paperReady: Promise<ImageBitmap>,
  avatarReady: Promise<ImageBitmap>,
  takeReady: ReturnType<typeof createBoardLoader>["takeReady"],
) {
  const [stock, avatar] = await Promise.all([paperReady, avatarReady]);
  const ready = takeReady();
  performance.mark("room-paper-start");
  try {
    const notices = boardNotices(ready ?? { status: "loading" });
    const papers = await printer.print([...notices, privacyNotice], stock, avatar);
    performance.mark("room-paper-ready");
    const privacy = papers.pop();
    if (!privacy || notices.length !== papers.length)
      throw new Error("初回の掲示をすべて印刷できませんでした。");
    return { notices, papers, privacy, avatar, stock };
  } finally {
    if (ready) for (const bitmap of ready.thumbnails.values()) bitmap.close();
  }
}
