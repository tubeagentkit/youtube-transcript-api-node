import { beforeEach, describe, expect, it, vi } from "vitest";
import { GetYouTubeTranscript, GetYouTubeTranscriptError } from "../src/index.js";
import type { FileTranscript } from "../src/index.js";

const BASE = "https://getyoutubetranscript.com/api/v1";
const TRANSCRIPT_ID = "0826c6a6-e526-4480-b5db-bea7e60b8c6c";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function record(extra: Partial<FileTranscript> = {}): FileTranscript {
  return {
    transcript_id: TRANSCRIPT_ID,
    status: "done",
    status_text: null,
    source: "link",
    title: "Episode 12",
    language: "en",
    duration_seconds: 1820,
    credits_charged: 93,
    created_at: "2026-12-23T06:56:54.626Z",
    finished_at: "2026-12-23T06:58:11.579Z",
    error: null,
    text: "Welcome back to the show...",
    ...extra,
  };
}

describe("file transcript methods", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let client: GetYouTubeTranscript;

  beforeEach(() => {
    fetchMock = vi.fn();
    client = new GetYouTubeTranscript({ apiKey: "sk_live_test123", fetch: fetchMock as unknown as typeof fetch });
  });

  it("transcribeFile POSTs a JSON body with callback_url in snake case and returns the 202 data", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(202, { success: true, data: { transcript_id: TRANSCRIPT_ID, status: "queued" } }));

    const result = await client.transcribeFile({
      url: "https://example.com/podcast/episode-12.mp3",
      title: "Episode 12",
      language: "en",
      callbackUrl: "https://hooks.zapier.com/hooks/standard/1/abc",
    });

    expect(result).toEqual({ transcript_id: TRANSCRIPT_ID, status: "queued" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/files/transcribe`);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ Authorization: "Bearer sk_live_test123", "Content-Type": "application/json" });
    expect(JSON.parse(init.body)).toEqual({
      url: "https://example.com/podcast/episode-12.mp3",
      title: "Episode 12",
      language: "en",
      callback_url: "https://hooks.zapier.com/hooks/standard/1/abc",
    });
  });

  it("transcribeFile omits unset options", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(202, { success: true, data: { transcript_id: TRANSCRIPT_ID, status: "queued" } }));
    await client.transcribeFile({ url: "https://example.com/a.mp3" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ url: "https://example.com/a.mp3" });
  });

  it("transcribeFile rejects a missing url without calling the API", async () => {
    // @ts-expect-error - intentionally omitting required field
    await expect(client.transcribeFile({})).rejects.toThrow(/url/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("transcribeFile surfaces a 400 BAD_LINK", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, { success: false, code: "BAD_LINK", message: "This is a YouTube link. Use GET /transcript for YouTube." }),
    );
    const error = await client.transcribeFile({ url: "https://www.youtube.com/watch?v=jNQXAC9IVRw" }).catch((e) => e);
    expect(error).toBeInstanceOf(GetYouTubeTranscriptError);
    expect(error).toMatchObject({ statusCode: 400, code: "BAD_LINK" });
  });

  it("transcribeFile surfaces a 402 PAYMENT_REQUIRED", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(402, { success: false, code: "PAYMENT_REQUIRED", message: "out of credits", creditsLeft: 0 }));
    await expect(client.transcribeFile({ url: "https://example.com/a.mp3" })).rejects.toMatchObject({
      statusCode: 402,
      code: "PAYMENT_REQUIRED",
    });
  });

  it("getFileTranscript sends id and format and returns the record", async () => {
    const data = record({ text: "1\n00:00:00,000 --> 00:00:02,000\nWelcome back\n" });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.getFileTranscript({ id: TRANSCRIPT_ID, format: "srt" });

    expect(result).toEqual(data);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/files/transcript?id=${TRANSCRIPT_ID}&format=srt`);
    expect(init.method).toBe("GET");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk_live_test123");
  });

  it("getFileTranscript leaves format out when unset", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data: record() }));
    await client.getFileTranscript({ id: TRANSCRIPT_ID });
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/files/transcript?id=${TRANSCRIPT_ID}`);
  });

  it("getFileTranscript returns an unfinished job with null text", async () => {
    const data = record({ status: "running", status_text: "being transcribed", finished_at: null, credits_charged: 0, text: null });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));
    const result = await client.getFileTranscript({ id: TRANSCRIPT_ID });
    expect(result.status).toBe("running");
    expect(result.text).toBeNull();
  });

  it("getFileTranscript returns a failed job (HTTP 200) instead of throwing", async () => {
    const data = record({
      status: "failed",
      credits_charged: 0,
      duration_seconds: null,
      language: null,
      text: null,
      error: { code: "NO_SPEECH", message: "No speech was found in this file." },
    });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.getFileTranscript({ id: TRANSCRIPT_ID });

    expect(result.status).toBe("failed");
    expect(result.error).toEqual({ code: "NO_SPEECH", message: "No speech was found in this file." });
    expect(result.credits_charged).toBe(0);
  });

  it("getFileTranscript surfaces a 404 NOT_FOUND", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { success: false, code: "NOT_FOUND", message: "No transcript with this id on this account." }));
    await expect(client.getFileTranscript({ id: TRANSCRIPT_ID })).rejects.toMatchObject({ statusCode: 404, code: "NOT_FOUND" });
  });

  it("listFileTranscripts with no params sends no query string", async () => {
    const data = { transcripts: [record({ text: null })] };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.listFileTranscripts();

    expect(result).toEqual(data);
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/files`);
    expect(fetchMock.mock.calls[0][1].method).toBe("GET");
  });

  it("listFileTranscripts sends status, limit and include_text", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data: { transcripts: [record()] } }));

    const result = await client.listFileTranscripts({ status: "done", limit: 10, includeText: true });

    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe(`${BASE}/files`);
    expect(url.searchParams.get("status")).toBe("done");
    expect(url.searchParams.get("limit")).toBe("10");
    expect(url.searchParams.get("include_text")).toBe("true");
    expect(url.search).toBe("?status=done&limit=10&include_text=true");
    expect(result.transcripts[0].text).toBe("Welcome back to the show...");
  });

  it("listFileTranscripts leaves include_text out when false", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data: { transcripts: [] } }));
    await client.listFileTranscripts({ limit: 50, includeText: false });
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/files?limit=50`);
  });

  it("listFileTranscripts surfaces a 400 when include_text breaks the limit", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, { success: false, code: "BAD_REQUEST", message: "With include_text, limit can be at most 10." }),
    );
    await expect(client.listFileTranscripts({ status: "done", limit: 50, includeText: true })).rejects.toMatchObject({
      statusCode: 400,
      code: "BAD_REQUEST",
    });
  });
});
