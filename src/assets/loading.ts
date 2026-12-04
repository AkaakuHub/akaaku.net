import { runArtifactLoadStep } from "unified-asset-loader/application/artifactLoadWorkflow";
import { reduceArtifactLoadEntryEvent } from "unified-asset-loader/domain/artifactLoadEntryState";
import type {
  ArtifactLoadEntryEvent,
  ArtifactLoadEntryState,
} from "unified-asset-loader/domain/artifactLoadEntryState";
import { resolveArtifactLoadSummary } from "unified-asset-loader/domain/artifactLoadSummary";
import type { ArtifactLoadSummary } from "unified-asset-loader/domain/artifactLoadSummary";
import { readAssetBinary } from "./fetch-binary";
import { roomPack } from "./room-pack";
import type { fetchRoomPack } from "./room-pack";
import members from "./room-manifest.json";
import { unpackAsset } from "./packing";
import { createImageDecoder } from "./images/decoder";
import { paperStockAssetId } from "./materials";
import { streamPackMember } from "./streamed-member";

export function createRoomAssetLoader(
  pack: ReturnType<typeof fetchRoomPack>,
  progress: (summary: ArtifactLoadSummary) => void,
) {
  let state: ArtifactLoadEntryState = new Map();
  const descriptor = {
    identity: `akaakuhub:${roomPack.id}`,
    assetType: "binary",
    label: roomPack.id,
  };
  function report(event: ArtifactLoadEntryEvent): void {
    state = reduceArtifactLoadEntryEvent(state, event);
    progress(resolveArtifactLoadSummary([...state.values()]));
  }
  if (members.some((member) => member.pack !== roomPack.id))
    throw new Error("部室の素材の梱包が一致しません。");
  report({ type: "started", ...descriptor });
  const entries = new Map(members.map((member) => [member.id, member]));
  const paper = entries.get(paperStockAssetId);
  if (!paper) throw new Error("紙の画像が登録されていません。");
  const streamed = streamPackMember(roomPack.bytes, paper);
  const paperStock = streamed.bytes.then(
    (bytes) => new Blob([bytes.slice()], { type: "image/webp" }),
  );
  void paperStock.catch(() => {});
  const images = createImageDecoder();
  let remaining = entries.size;
  let packed: Promise<Uint8Array> | undefined = runArtifactLoadStep(
    descriptor,
    report,
    async (reportProgress) =>
      readAssetBinary(await pack.response, roomPack.bytes, reportProgress, streamed.append),
  );
  function abort(cause: unknown): void {
    if (pack.signal.aborted) return;
    pack.abort(cause);
    streamed.reject(cause);
    images.dispose(cause instanceof Error ? cause : new Error(String(cause)));
  }
  void packed.catch(abort);
  async function load<Value>(
    id: string,
    decode: (bytes: Uint8Array) => Promise<Value>,
  ): Promise<Value> {
    const entry = entries.get(id);
    if (!entry || !packed) throw new Error(`読み込み対象が登録されていません: ${id}`);
    entries.delete(id);
    try {
      const bytes = entry === paper ? await streamed.bytes : unpackAsset(await packed, entry);
      return await decode(bytes);
    } catch (cause) {
      report({
        type: "failed",
        ...descriptor,
        error: cause instanceof Error ? cause.message : String(cause),
      });
      abort(cause);
      throw cause;
    } finally {
      remaining--;
      if (remaining === 0) {
        packed = undefined;
        images.dispose(new Error("全画像の復号が完了しました。"));
      }
    }
  }
  return {
    abort,
    load,
    paperStock,
    loadImage: (id: string, options: ImageBitmapOptions) =>
      load(id, (bytes) => images.decode(bytes, options)),
  };
}

export type RoomAssetLoader = ReturnType<typeof createRoomAssetLoader>;
