import { Group } from "three";
import type { PbrMaps } from "../materials/library";
import type { PropMaterials } from "../materials/props";
import type { PrintedPaper } from "../board/printing/protocol";
import { createPaper } from "../board/paper";
import { addMagnets } from "../board/magnets";
import { privacyNotice } from "../board/notices";
import type { InspectionTarget } from "../view/targets";

export function createPrivacyPoster(maps: PbrMaps, props: PropMaterials, print: PrintedPaper) {
  const [width, height] = privacyNotice.size;
  const paper = createPaper(width, height, maps, print);
  paper.name = "privacy-policy";
  const group = new Group();
  group.position.set(0, 1.65, 2.575);
  group.rotation.y = Math.PI;
  group.add(paper);
  addMagnets(group, width * 0.4, height, "#53634f", props);
  const target: InspectionTarget = {
    object: paper,
    width: width + 0.04,
    height: height + 0.04,
    depth: 0,
    offsetY: 0,
    topAligned: false,
  };
  return { group, target: { ...target, links: print.links } };
}
