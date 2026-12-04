import { ConvertNode, DirectionalLightNode } from "three/webgpu";
import type NodeBuilder from "three/src/nodes/core/NodeBuilder.js";
import { uniform } from "three/tsl";
import { noticeLightScale } from "./notice-light";

const sunScale = uniform(1).onObjectUpdate(({ material }) =>
  noticeLightScale(material?.name ?? "", "sun"),
);

export class RoomDirectionalLightNode extends DirectionalLightNode {
  override setupDirect(builder: NodeBuilder) {
    const data = super.setupDirect(builder);
    if (!data) return;
    const material = builder.material;
    const scale =
      material.userData.sharedNoticeSun === true
        ? sunScale
        : noticeLightScale(material.name, "sun");
    return {
      ...data,
      lightColor: new ConvertNode<"vec3">(data.lightColor, "vec3").mul(scale),
    };
  }
}
