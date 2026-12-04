import { readArtifactResponseBinary } from "unified-asset-loader/application/readArtifactResponseBinary";
import type { ContentArtifactLoadProgress } from "unified-asset-loader/domain/contentArtifactLoadProgress";
import { fetchStartupResource } from "./startup-fetch";

export async function fetchAssetBinary(
  source: { readonly url: string; readonly bytes: number },
  signal: AbortSignal,
  priority: RequestPriority,
  reportProgress?: (progress: ContentArtifactLoadProgress) => void,
): Promise<Uint8Array> {
  signal.throwIfAborted();
  const response = await fetchStartupResource(source.url, { signal, priority });
  return readAssetBinary(response, source.bytes, reportProgress);
}

export function readAssetBinary(
  response: Response,
  size: number,
  reportProgress?: (progress: ContentArtifactLoadProgress) => void,
  receive?: (chunk: Uint8Array) => void,
): Promise<Uint8Array> {
  if (!response.ok) throw new Error(`アセットの取得に失敗しました: HTTP ${response.status}`);
  if (!receive || !response.body) return readArtifactResponseBinary(response, size, reportProgress);
  const observed = response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, stream) {
        receive(chunk);
        stream.enqueue(chunk);
      },
    }),
  );
  return readArtifactResponseBinary(new Response(observed), size, reportProgress);
}
