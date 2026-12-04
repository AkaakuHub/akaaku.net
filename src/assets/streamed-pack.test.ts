import { describe, expect, it } from "vite-plus/test";
import { readAssetBinary } from "./fetch-binary";
import { createAssetPack } from "./packing";
import { streamPackMembers } from "./streamed-pack";

describe("受信中の素材の取り出し", () => {
  it("複数のチャンクにまたがる素材を梱包の受信完了前に取り出す", async () => {
    const paper = Uint8Array.of(1, 2, 3, 4);
    const pack = createAssetPack([
      { id: "before", bytes: Uint8Array.of(5, 6, 7) },
      { id: "paper", bytes: paper },
      { id: "after", bytes: Uint8Array.of(8, 9) },
    ]);
    const members = streamPackMembers(pack.bytes.length, pack.entries);
    const paperReady = members.take("paper");
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const transfer = readAssetBinary(
      new Response(readable),
      pack.bytes.length,
      undefined,
      members.received,
    );
    const writer = writable.getWriter();
    await writer.write(pack.bytes.subarray(0, 5));
    await writer.write(pack.bytes.subarray(5, 10));
    await writer.write(pack.bytes.subarray(10, 12));
    const received = await paperReady;
    expect(received).toEqual(paper);
    await writer.write(pack.bytes.subarray(12));
    await writer.close();
    expect(received.buffer).toBe((await transfer).buffer);
  });

  it("受信が途中で失敗したときに未受信の素材の待機を終了する", async () => {
    const members = streamPackMembers(10, [{ id: "paper", offset: 3, bytes: 4 }]);
    const bytes = members.take("paper");
    const failure = new Error("中断");
    members.reject(failure);
    await expect(bytes).rejects.toBe(failure);
  });

  it("素材を取り出した後に余分なデータを受信しても梱包を成功にしない", async () => {
    const contents = Uint8Array.of(1, 2, 3, 4);
    const members = streamPackMembers(contents.length, [{ id: "paper", offset: 0, bytes: 4 }]);
    const bytes = members.take("paper");
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const transfer = readAssetBinary(
      new Response(readable),
      contents.length,
      undefined,
      members.received,
    );
    const failed = expect(transfer).rejects.toThrow();
    const writer = writable.getWriter();
    await writer.write(contents);
    expect(await bytes).toEqual(contents);
    await writer.write(Uint8Array.of(5));
    await failed;
  });
});
