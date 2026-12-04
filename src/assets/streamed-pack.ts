import { packMemberEnd } from "./packing";
import type { PackMember } from "./packing";

export function streamPackMembers(size: number, members: readonly (PackMember & { id: string })[]) {
  const pending = members
    .map((member) => {
      const end = packMemberEnd(size, member);
      const ready = Promise.withResolvers<Uint8Array<ArrayBuffer>>();
      void ready.promise.catch(() => {});
      return { member, end, ready };
    })
    .sort((a, b) => b.end - a.end);
  const assets = new Map(pending.map(({ member, ready }) => [member.id, ready.promise]));

  function bytes(id: string) {
    const result = assets.get(id);
    if (!result) throw new Error(`読み込み対象が登録されていません: ${id}`);
    return result;
  }

  return {
    bytes,
    take(id: string) {
      const result = bytes(id);
      assets.delete(id);
      return result;
    },
    received(buffer: Uint8Array<ArrayBuffer>, length: number): void {
      let entry = pending.at(-1);
      while (entry && entry.end <= length) {
        pending.pop();
        entry.ready.resolve(buffer.subarray(entry.member.offset, entry.end));
        entry = pending.at(-1);
      }
    },
    reject(cause: unknown): void {
      for (const entry of pending) entry.ready.reject(cause);
      pending.length = 0;
    },
  };
}
