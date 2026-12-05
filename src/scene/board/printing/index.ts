import teamUrl from "../../../assets/icons/team411.png?url";
import languageUrl from "../../../assets/icons/typescript.png?url";
import type { BoardNotice } from "../notices";
import type { PrintedPaper, PrintRequest, PrintResponse } from "./protocol";

function createPrintWorker(textureSize: number) {
  const worker = new Worker(new URL("./print.worker.ts", import.meta.url), { type: "module" });
  const pending = new Map<
    number,
    {
      resolve: (papers: PrintedPaper[]) => void;
      reject: (error: Error) => void;
    }
  >();
  let nextId = 0;
  let failure: Error | undefined;
  function dispose(cause: unknown): void {
    failure = cause instanceof Error ? cause : new Error(String(cause));
    worker.terminate();
    for (const request of pending.values()) request.reject(failure);
    pending.clear();
  }
  worker.onmessage = (event: MessageEvent<PrintResponse>) => {
    const response = event.data;
    const request = pending.get(response.id);
    if (!request) {
      if (response.ok) for (const { bitmap } of response.papers) bitmap.close();
      return;
    }
    pending.delete(response.id);
    if (response.ok) request.resolve(response.papers);
    else request.reject(new Error(response.message));
  };
  worker.onerror = (event) => dispose(new Error(event.message));
  worker.onmessageerror = () => dispose(new Error("掲示の印刷結果を受け取れませんでした。"));
  return {
    dispose,
    print(
      notices: readonly BoardNotice[],
      stock: Blob,
      avatar: Blob | null,
      language: Blob | null,
      team: Blob | null,
    ): Promise<PrintedPaper[]> {
      if (failure) return Promise.reject(failure);
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        const request: PrintRequest = { id, notices, stock, avatar, language, team, textureSize };
        const transfer = notices.flatMap(({ thumbnail }) => (thumbnail ? [thumbnail] : []));
        try {
          worker.postMessage(request, { transfer });
        } catch (cause) {
          pending.delete(id);
          reject(cause instanceof Error ? cause : new Error(String(cause)));
        }
      });
    },
  };
}

async function loadIcon(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("掲示のアイコンを読み込めませんでした。");
  return response.blob();
}

export function createPaperPrinter(textureSize: number) {
  const workers = [createPrintWorker(textureSize), createPrintWorker(textureSize)];
  const languageReady = loadIcon(languageUrl);
  const teamReady = loadIcon(teamUrl);
  void languageReady.catch(() => {});
  void teamReady.catch(() => {});
  return {
    dispose(cause: unknown): void {
      for (const worker of workers) worker.dispose(cause);
    },
    async print(
      notices: readonly BoardNotice[],
      stock: Blob,
      avatar: Blob | null = null,
    ): Promise<PrintedPaper[]> {
      const size = Math.ceil(notices.length / workers.length);
      if (size === 0) return [];
      const results = await Promise.allSettled(
        workers.map(async (worker, index) => {
          const batch = notices.slice(index * size, (index + 1) * size);
          if (batch.length === 0) return [];
          const needsProfile = batch.some(({ kind }) => kind === "profile");
          const [language, team] = await Promise.all([
            needsProfile ? languageReady : null,
            batch.some(({ kind }) => kind === "portfolio") ? teamReady : null,
          ]);
          return worker.print(batch, stock, needsProfile ? avatar : null, language, team);
        }),
      );
      const papers = results.flatMap((result) =>
        result.status === "fulfilled" ? result.value : [],
      );
      const failure = results.find((result) => result.status === "rejected");
      if (!failure) return papers;
      for (const { bitmap } of papers) bitmap.close();
      throw failure.reason;
    },
  };
}

export type PaperPrinter = ReturnType<typeof createPaperPrinter>;
