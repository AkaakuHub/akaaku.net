import { boardNotices, privacyNotice } from "../notices";
import type { PaperPrinter } from ".";
import type { Texture } from "three";

export async function printInitialNotices(
  printer: PaperPrinter,
  paper: Texture<ImageBitmap | null>,
  paperReady: Promise<void>,
  avatarReady: Promise<ImageBitmap>,
) {
  const [, avatar] = await Promise.all([paperReady, avatarReady]);
  const stock = paper.image;
  if (!stock) throw new Error("紙の画像が準備されていません。");
  const notices = boardNotices({ status: "loading" });
  performance.mark("room-paper-start");
  const papers = await printer.print([...notices, privacyNotice], stock, avatar);
  performance.mark("room-paper-ready");
  const privacy = papers.pop();
  if (!privacy || notices.length !== papers.length)
    throw new Error("初回の掲示をすべて印刷できませんでした。");
  return { notices, papers, privacy, avatar, stock };
}
