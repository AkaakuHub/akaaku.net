import { boardText } from "../content/board-text";
import headingFontUrl from "./fonts/yomogi/heading.woff2?url";
import { fetchStartupResource } from "./startup-fetch";

export const siteFont = '"Zen Maru Gothic Board", "Zen Maru Gothic", sans-serif';
const boardCharacters = new Set(boardText);

export async function prepareBoardFont(content: string): Promise<void> {
  const additional = [...new Set(content)].filter((character) => !boardCharacters.has(character));
  const [faces] = await Promise.all([
    document.fonts.load('500 32px "Zen Maru Gothic Board"', boardText),
    additional.length === 0
      ? Promise.resolve()
      : import("./fonts/zen-maru-gothic.css").then(() =>
          document.fonts.load('500 32px "Zen Maru Gothic"', additional.join("")),
        ),
  ]);
  if (faces.length === 0) throw new Error("掲示のフォントが読み込まれていません。");
}

export async function prepareBoardHeadingFont(): Promise<void> {
  const response = await fetchStartupResource(headingFontUrl, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok)
    throw new Error(`見出しのフォントを取得できませんでした: HTTP ${response.status}`);
  const face = new FontFace("Yomogi", await response.arrayBuffer(), { weight: "400" });
  document.fonts.add(await face.load());
}
