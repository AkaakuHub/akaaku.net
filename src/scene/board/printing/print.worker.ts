import headingFontUrl from "../../../assets/fonts/yomogi/heading.woff2?url";
import fontUrl from "../../../assets/fonts/zen-maru-gothic/board.woff2?url";
import { materialBitmapOptions } from "../../../assets/images/options";
import { printPaper } from "./paper";
import type { PrintedPaper, PrintRequest, PrintResponse } from "./protocol";

const fontReady = Promise.all([
  new FontFace("Zen Maru Gothic Board", `url(${fontUrl})`, { weight: "500" }).load(),
  new FontFace("Yomogi", `url(${headingFontUrl})`, { weight: "400" }).load(),
])
  .then((fonts) => {
    if (
      !("fonts" in self) ||
      typeof self.fonts !== "object" ||
      self.fonts === null ||
      !("add" in self.fonts) ||
      typeof self.fonts.add !== "function"
    )
      throw new Error("Workerで掲示のフォントを登録できませんでした。");
    for (const font of fonts) self.fonts.add(font);
  })
  .catch((cause: unknown) => (cause instanceof Error ? cause : new Error(String(cause))));

self.addEventListener("message", (event: MessageEvent<PrintRequest>) => {
  const { id, notices, stock, avatar, language, team, textureSize } = event.data;
  void (async () => {
    const papers: PrintedPaper[] = [];
    let stockBitmap: ImageBitmap | undefined;
    let avatarBitmap: ImageBitmap | null = null;
    let languageBitmap: ImageBitmap | null = null;
    let teamBitmap: ImageBitmap | null = null;
    try {
      const failure = await fontReady;
      if (failure instanceof Error) throw failure;
      stockBitmap = await createImageBitmap(stock, materialBitmapOptions);
      if (avatar) avatarBitmap = await createImageBitmap(avatar);
      if (language) languageBitmap = await createImageBitmap(language);
      if (team) teamBitmap = await createImageBitmap(team);
      for (const notice of notices)
        papers.push(
          printPaper(notice, stockBitmap, avatarBitmap, languageBitmap, teamBitmap, textureSize),
        );
      const response: PrintResponse = { id, ok: true, papers };
      self.postMessage(response, { transfer: papers.map((paper) => paper.bitmap) });
    } catch (cause) {
      for (const { bitmap } of papers) bitmap.close();
      const response: PrintResponse = {
        id,
        ok: false,
        message: cause instanceof Error ? cause.message : String(cause),
      };
      self.postMessage(response);
    } finally {
      stockBitmap?.close();
      avatarBitmap?.close();
      languageBitmap?.close();
      teamBitmap?.close();
      for (const notice of notices) notice.thumbnail?.close();
    }
  })();
});
