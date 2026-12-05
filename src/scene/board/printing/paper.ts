import type { PaperLink } from "../paper-links";
import type { BoardNotice } from "../notices";
import type { PrintedPaper } from "./protocol";
import { siteFont } from "../../../assets/typography";
import { paintArticle } from "../print/article";
import { paintProfile } from "../print/profile";
import { paintPortfolio } from "../print/portfolio";
import { paintPrivacy } from "../print/privacy";
import { paintLink } from "../print/link";

export function printPaper(
  print: BoardNotice,
  stock: ImageBitmap,
  avatar: ImageBitmap | null,
  language: ImageBitmap | null,
  team: ImageBitmap | null,
  textureSize: number,
): PrintedPaper {
  const [sheetWidth, sheetHeight] = print.size;
  const canvas = new OffscreenCanvas(1, 1);
  const density = textureSize / Math.max(sheetWidth, sheetHeight);
  canvas.width = Math.round(sheetWidth * density);
  canvas.height = Math.round(sheetHeight * density);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("掲示用紙を描画できませんでした。");
  const width = canvas.width;
  const height = canvas.height;
  const margin = width * 0.06;
  const pattern = context.createPattern(stock, "repeat");
  if (!pattern) throw new Error("紙の繊維を描画できませんでした。");
  pattern.setTransform(
    new DOMMatrix().scale(
      (0.3 * width) / (sheetWidth * stock.width),
      (0.3 * height) / (sheetHeight * stock.height),
    ),
  );
  context.fillStyle = pattern;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "multiply";
  context.fillStyle = print.stock;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "source-over";
  let links: PaperLink[] = [];
  if (print.kind === "privacy") {
    links = paintPrivacy(context, width, height);
  } else if (print.kind === "article") {
    paintArticle(context, print, width, height);
  } else {
    if (print.kind === "profile") {
      if (!avatar || !language) throw new Error("プロフィール掲示の画像が揃っていません。");
      paintProfile(context, avatar, language, width);
    }
    if (print.kind === "portfolio") {
      if (!team) throw new Error("活動記録の画像が揃っていません。");
      links = paintPortfolio(context, width, height, team);
    }
    context.fillStyle = print.ink;
    if (print.link) {
      context.fillRect(margin, height - width * 0.085, width - margin * 2, 1);
      context.font = `500 ${width * 0.042}px ${siteFont}`;
      paintLink(context, print.link.label, margin, height - width * 0.028, width * 0.042);
    }
  }
  return { bitmap: canvas.transferToImageBitmap(), links };
}
