import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { fetchStartupResource } from "./startup-fetch";

afterEach(() => vi.unstubAllGlobals());

describe("初期表示に必要な通信", () => {
  it("通信だけが一時的に切れたら同じリクエストを一度やり直す", async () => {
    const response = new Response("ok");
    const fetchResource = vi
      .fn()
      .mockRejectedValueOnce(new TypeError())
      .mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchResource);
    const options = { signal: new AbortController().signal };
    expect(await fetchStartupResource("/api/weather", options)).toBe(response);
    expect(fetchResource.mock.calls).toEqual([
      ["/api/weather", options],
      ["/api/weather", options],
    ]);
  });

  it("通信が中止されているときは送信し直さない", async () => {
    const error = new TypeError();
    const fetchResource = vi.fn().mockRejectedValue(error);
    vi.stubGlobal("fetch", fetchResource);
    await expect(
      fetchStartupResource("/api/weather", { signal: AbortSignal.abort() }),
    ).rejects.toBe(error);
    expect(fetchResource).toHaveBeenCalledOnce();
  });
});
