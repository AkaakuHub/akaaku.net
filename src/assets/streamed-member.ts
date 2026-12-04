import { packMemberEnd } from "./packing";
import type { PackMember } from "./packing";

export function streamPackMember(packSize: number, member: PackMember) {
  const end = packMemberEnd(packSize, member);
  const buffer = new Uint8Array(member.bytes);
  const result = Promise.withResolvers<Uint8Array>();
  let offset = 0;
  void result.promise.catch(() => {});
  return {
    bytes: result.promise,
    reject: result.reject,
    append(chunk: Uint8Array): void {
      if (offset >= end) return;
      const chunkEnd = offset + chunk.byteLength;
      const startInChunk = Math.max(0, member.offset - offset);
      const endInChunk = Math.min(chunk.byteLength, end - offset);
      if (startInChunk < endInChunk)
        buffer.set(chunk.subarray(startInChunk, endInChunk), Math.max(0, offset - member.offset));
      offset = chunkEnd;
      if (offset >= end) result.resolve(buffer);
    },
  };
}
