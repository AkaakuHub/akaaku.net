import { describe, expect, it } from "vite-plus/test";
import { createAssetPack } from "./packing";
import { streamPackMember } from "./streamed-member";

describe("受信中の素材の取り出し", () => {
  it("複数のチャンクにまたがる素材を梱包の受信完了前に取り出す", async () => {
    const paper = Uint8Array.of(1, 2, 3, 4);
    const pack = createAssetPack([
      { id: "before", bytes: Uint8Array.of(5, 6, 7) },
      { id: "paper", bytes: paper },
      { id: "after", bytes: Uint8Array.of(8, 9) },
    ]);
    const member = pack.entries[1];
    if (!member) throw new Error("試験用の素材がありません。");
    const stream = streamPackMember(pack.bytes.length, member);
    stream.append(pack.bytes.subarray(0, 5));
    stream.append(pack.bytes.subarray(5, 10));
    stream.append(pack.bytes.subarray(10, 12));
    expect(await stream.bytes).toEqual(paper);
  });

  it("受信が途中で失敗したときに待機を終了する", async () => {
    const stream = streamPackMember(10, { offset: 3, bytes: 4 });
    stream.append(Uint8Array.of(1, 2, 3, 4));
    const failure = new Error("中断");
    stream.reject(failure);
    await expect(stream.bytes).rejects.toBe(failure);
  });
});
