import {
  contentArtifactLoadProgress,
  type ContentArtifactLoadProgress,
} from "unified-asset-loader/domain/contentArtifactLoadProgress";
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

export async function readAssetBinary(
  response: Response,
  size: number,
  reportProgress?: (progress: ContentArtifactLoadProgress) => void,
  received?: (buffer: Uint8Array<ArrayBuffer>, length: number) => void,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.ok) throw new Error(`アセットの取得に失敗しました: HTTP ${response.status}`);
  if (!Number.isSafeInteger(size) || size < 0 || !response.body)
    throw new Error("アセットの受信サイズまたは本文が不正です。");

  const buffer = new Uint8Array(size);
  const reader = response.body.getReader();
  let length = 0;
  let reported = 0;
  function report(): void {
    reportProgress?.(
      contentArtifactLoadProgress({
        stage: "transfer",
        stageCompleted: false,
        networkReceivedBytes: length,
        totalBytes: size,
      }),
    );
    reported = length;
  }

  try {
    report();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > size)
        throw new Error("受信したアセットが予定のサイズを超えています。");
      buffer.set(value, length);
      length += value.byteLength;
      received?.(buffer, length);
      if (length === size || length - reported >= 256 * 1024) report();
    }
    if (length !== size) throw new Error("受信したアセットのサイズが一致しません。");
    return buffer;
  } catch (error) {
    await reader.cancel(error).catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
