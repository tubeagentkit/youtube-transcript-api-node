import { afterEach, describe, expect, it, vi } from "vitest";
import pkg from "../package.json" with { type: "json" };
import { GetYouTubeTranscript, signup } from "../src/index.js";

function fakeFetch() {
  return vi.fn(async (_url: unknown, _init?: RequestInit) => new Response(JSON.stringify({ success: true, data: {} }), { status: 200 }));
}
const sent = (fetchImpl: ReturnType<typeof fakeFetch>) => new Headers(fetchImpl.mock.calls[0]![1]?.headers);

describe("User-Agent", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("names the package and its version on every request", async () => {
    const api = fakeFetch();
    await new GetYouTubeTranscript({ apiKey: "sk_live_test", fetch: api as unknown as typeof fetch }).getCredits();
    expect(sent(api).get("user-agent")).toBe(`getyoutubetranscript-node/${pkg.version}`);
    expect(sent(api).get("authorization")).toBe("Bearer sk_live_test");

    const open = fakeFetch();
    await signup("a@example.test", { fetch: open as unknown as typeof fetch });
    expect(sent(open).get("user-agent")).toBe(`getyoutubetranscript-node/${pkg.version}`);
    expect(sent(open).get("content-type")).toBe("application/json");
  });

  it("adds no header in a browser, where it could make a cross-site request fail", async () => {
    vi.stubGlobal("process", undefined);
    const api = fakeFetch();
    await new GetYouTubeTranscript({ apiKey: "sk_live_test", fetch: api as unknown as typeof fetch }).getCredits();
    expect(sent(api).has("user-agent")).toBe(false);
  });
});
