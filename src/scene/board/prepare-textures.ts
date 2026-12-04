import type { MeshStandardMaterial } from "three";
import type { RoomRenderer } from "../rendering/room-renderer";

export async function prepareBoardTextures(
  renderer: Pick<RoomRenderer, "initTexture" | "completedFrame">,
  papers: readonly { material: MeshStandardMaterial }[],
  status: () => "waiting" | "ready" | "stopped",
): Promise<void> {
  for (const paper of papers) {
    let current: ReturnType<typeof status>;
    do {
      await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 80)));
      current = status();
    } while (current === "waiting");
    if (current === "stopped") return;
    const texture = paper.material.map;
    if (!texture) throw new Error("掲示の画像がありません。");
    renderer.initTexture(texture);
    await renderer.completedFrame();
  }
}
