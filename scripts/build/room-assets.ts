import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import type { Plugin } from "vite-plus";

const run = promisify(execFile);

export function prepareRoomAssets(): Plugin {
  let root: string;
  return {
    name: "prepare-room-assets",
    apply: "build",
    configResolved(config) {
      root = config.root;
    },
    async buildStart() {
      await run(process.execPath, [resolve(root, "scripts/assets/catalog.mjs")], { cwd: root });
    },
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        if (!bundle) return html;
        const outputs = Object.values(bundle);
        const rooms = outputs.filter(
          (output) =>
            output.type === "chunk" &&
            ["/src/main.ts", "/src/bootstrap.ts"].some((path) =>
              output.facadeModuleId?.endsWith(path),
            ),
        );
        if (rooms.length !== 2) throw new Error("部室の先行取得先が見つかりません。");
        const pack = outputs.find(
          (output) => output.type === "asset" && output.names.includes("initial.bin"),
        );
        if (!pack) throw new Error("部室の初期素材の先行取得先が見つかりません。");
        const preloads = rooms.map(({ fileName }) => `/${fileName}`);
        return html.replace(
          "<!-- room-preloads -->",
          `<script>
            if (document.documentElement.dataset.view === "room") {
              for (const href of ${JSON.stringify(preloads)}) {
                const link = document.createElement("link");
                link.rel = "modulepreload";
                link.href = href;
                document.head.append(link);
              }
              const controller = new AbortController();
              const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]);
              const response = fetch(${JSON.stringify(`/${pack.fileName}`)}, {signal, priority: "high"});
              void response.catch(() => {});
              window.roomPackRequest = {controller, signal, response};
            }
          </script>`,
        );
      },
    },
  };
}
