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
import { createImageDecoder } from "./images/decoder";
import { paperStockAssetId } from "./materials";
import { streamPackMembers } from "./streamed-pack";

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
  const streamed = streamPackMembers(roomPack.bytes, members);
  const paperStock = streamed
    .bytes(paperStockAssetId)
    .then((bytes) => new Blob([bytes], { type: "image/webp" }));
  void paperStock.catch(() => {});
  const images = createImageDecoder();
  let remaining = members.length;
  const packReady = runArtifactLoadStep(descriptor, report, async (reportProgress) => {
    await readAssetBinary(await pack.response, roomPack.bytes, reportProgress, streamed.received);
  });
  function abort(cause: unknown): void {
    if (pack.signal.aborted) return;
    pack.abort(cause);
    streamed.reject(cause);
    images.dispose(cause instanceof Error ? cause : new Error(String(cause)));
  }
  void packReady.catch(abort);
  async function load<Value>(
    id: string,
    decode: (bytes: Uint8Array) => Promise<Value>,
  ): Promise<Value> {
    const asset = streamed.take(id);
    try {
      return await decode(await asset);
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
      if (remaining === 0) images.dispose(new Error("全画像の復号が完了しました。"));
    }
  }
  return {
    abort,
    load,
    paperStock,
    packReady,
    loadImage: (id: string, options: ImageBitmapOptions) =>
      load(id, (bytes) => images.decode(bytes, options)),
  };
}

export type RoomAssetLoader = ReturnType<typeof createRoomAssetLoader>;
