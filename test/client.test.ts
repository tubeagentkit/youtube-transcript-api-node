import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  GetYouTubeTranscript,
  GetYouTubeTranscriptError,
  signup,
  verifySignup,
} from "../src/index.js";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("GetYouTubeTranscript constructor", () => {
  it("throws if apiKey is missing", () => {
    // @ts-expect-error - intentionally omitting required field
    expect(() => new GetYouTubeTranscript({})).toThrow(/apiKey/);
  });

  it("throws if apiKey is an empty string", () => {
    expect(() => new GetYouTubeTranscript({ apiKey: "" })).toThrow(/apiKey/);
  });
});

describe("GetYouTubeTranscript request construction", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let client: GetYouTubeTranscript;

  beforeEach(() => {
    fetchMock = vi.fn();
    client = new GetYouTubeTranscript({ apiKey: "sk_live_test123", fetch: fetchMock as unknown as typeof fetch });
  });

  it("sends the Authorization bearer header", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { success: true, data: { channel_id: "UC1", title: "T", handle: "@t", resolved_via: "scrape" } }),
    );
    await client.resolveChannel({ handle: "@mkbhd" });

    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk_live_test123");
  });

  it("builds the correct URL and query string for getTranscript", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        success: true,
        data: {
          video_id: "jNQXAC9IVRw",
          language_code: "en",
          title: "Me at the zoo",
          author_name: "jawed",
          author_url: "https://www.youtube.com/channel/UC4",
          thumbnail_url: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
          transcript: "All right...",
          word_count: 2,
        },
      }),
    );

    const result = await client.getTranscript({ v: "jNQXAC9IVRw", language: "es" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://getyoutubetranscript.com/api/v1/transcript?v=jNQXAC9IVRw&language=es");
    expect(init.method).toBe("GET");
    expect(result.video_id).toBe("jNQXAC9IVRw");
    expect(result.word_count).toBe(2);
  });

  it("omits undefined optional query params instead of sending 'undefined'", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { success: true, data: { video_id: "x", language_code: "en", title: "t", author_name: "a", author_url: "u", thumbnail_url: "th", transcript: "tr", word_count: 1 } }),
    );

    await client.getTranscript({ v: "abc123" });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe("https://getyoutubetranscript.com/api/v1/transcript?v=abc123");
  });

  it("sends timestamps=true and returns segments when requested", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        success: true,
        data: {
          video_id: "5e37ZT3SQbk",
          language_code: "en",
          title: "t",
          author_name: "a",
          author_url: "u",
          thumbnail_url: "th",
          transcript: "So, Reed, education",
          word_count: 3,
          segments: [{ start: 3.96, duration: 4.56, text: "So, Reed, education" }],
        },
      }),
    );

    const result = await client.getTranscript({ v: "5e37ZT3SQbk", language: "en", timestamps: true });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe("https://getyoutubetranscript.com/api/v1/transcript?v=5e37ZT3SQbk&language=en&timestamps=true");
    expect(result.segments).toEqual([{ start: 3.96, duration: 4.56, text: "So, Reed, education" }]);
  });

  it("does not send timestamps when false or omitted, and segments is absent", async () => {
    const body = { success: true, data: { video_id: "x", language_code: "en", title: "t", author_name: "a", author_url: "u", thumbnail_url: "th", transcript: "tr", word_count: 1 } };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, body)).mockResolvedValueOnce(jsonResponse(200, body));

    const result = await client.getTranscript({ v: "abc123", timestamps: false });
    await client.getTranscript({ v: "abc123" });

    expect(fetchMock.mock.calls[0][0]).toBe("https://getyoutubetranscript.com/api/v1/transcript?v=abc123");
    expect(fetchMock.mock.calls[1][0]).toBe("https://getyoutubetranscript.com/api/v1/transcript?v=abc123");
    expect(result.segments).toBeUndefined();
  });

  it("sends translate and returns translated_to", async () => {
    const body = { success: true, data: { video_id: "x", language_code: "en", translated_to: "zh-CN", title: "t", author_name: "a", author_url: "u", thumbnail_url: "th", transcript: "tr", word_count: 1 } };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, body)).mockResolvedValueOnce(jsonResponse(200, body));

    const result = await client.getTranscript({ v: "abc123", translate: "zh-CN", timestamps: true });
    await client.startTranscript({ v: "abc123", translate: "es" });

    expect(fetchMock.mock.calls[0][0]).toBe("https://getyoutubetranscript.com/api/v1/transcript?v=abc123&timestamps=true&translate=zh-CN");
    expect(fetchMock.mock.calls[1][0]).toBe("https://getyoutubetranscript.com/api/v1/transcript?v=abc123&translate=es");
    expect(result.translated_to).toBe("zh-CN");
    expect(result.language_code).toBe("en");
  });

  it("maps pageToken to page_token for search()", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { success: true, data: { query: "lofi", video_results: [], continuation_token: "c_next" } }),
    );

    await client.search({ pageToken: "CBkS...", type: "video", limit: 10 });

    const [url] = fetchMock.mock.calls[0];
    const parsed = new URL(url as string);
    expect(parsed.searchParams.get("page_token")).toBe("CBkS...");
    expect(parsed.searchParams.get("type")).toBe("video");
    expect(parsed.searchParams.get("limit")).toBe("10");
    expect(parsed.searchParams.has("q")).toBe(false);
  });

  it("builds correct URLs for playlist, channel/latest, channel/search, channel/videos", async () => {
    fetchMock.mockImplementation(async () => jsonResponse(200, { success: true, data: {} }));

    await client.getPlaylist({ list: "PL123" });
    expect(fetchMock.mock.calls[0][0]).toBe("https://getyoutubetranscript.com/api/v1/playlist?list=PL123");

    await client.getChannelLatest({ channel: "@mkbhd" });
    expect(fetchMock.mock.calls[1][0]).toBe("https://getyoutubetranscript.com/api/v1/channel/latest?channel=%40mkbhd");

    await client.searchChannel({ channel: "@mkbhd", q: "iphone" });
    expect(fetchMock.mock.calls[2][0]).toBe(
      "https://getyoutubetranscript.com/api/v1/channel/search?channel=%40mkbhd&q=iphone",
    );

    await client.listChannelVideos({ channel: "@mkbhd" });
    expect(fetchMock.mock.calls[3][0]).toBe(
      "https://getyoutubetranscript.com/api/v1/channel/videos?channel=%40mkbhd",
    );
  });

  it("builds the correct URL for getCredits with no query params", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        success: true,
        data: { plan_credits_left: 87, topup_credits_left: 0, total_credits_left: 87, plan: "monthly", rate_limit_per_minute: 200 },
      }),
    );

    const result = await client.getCredits();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://getyoutubetranscript.com/api/v1/credits");
    expect(init.method).toBe("GET");
    expect(result.plan).toBe("monthly");
    expect(result.plan_credits_left).toBe(87);
    expect(result.total_credits_left).toBe(87);
  });

  it("honors a custom baseUrl", async () => {
    const localClient = new GetYouTubeTranscript({
      apiKey: "sk_live_test123",
      baseUrl: "http://localhost:3000/api/v1/",
      fetch: fetchMock as unknown as typeof fetch,
    });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data: {} }));

    await localClient.getChannelLatest({ channel: "@mkbhd" });

    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:3000/api/v1/channel/latest?channel=%40mkbhd");
  });
});

describe("channel and video endpoints: playlists, posts, banner, related, dislikes", () => {
  const BASE = "https://getyoutubetranscript.com/api/v1";
  let fetchMock: ReturnType<typeof vi.fn>;
  let client: GetYouTubeTranscript;

  const calledUrl = (index = 0) => fetchMock.mock.calls[index][0] as string;

  beforeEach(() => {
    fetchMock = vi.fn();
    client = new GetYouTubeTranscript({ apiKey: "sk_live_test123", fetch: fetchMock as unknown as typeof fetch });
  });

  describe("listChannelVideos tab and sort", () => {
    beforeEach(() => {
      fetchMock.mockImplementation(async () => jsonResponse(200, { success: true, data: { videos: [], has_more: false } }));
    });

    it("sends tab and sort on a first page", async () => {
      await client.listChannelVideos({ channel: "@mkbhd", tab: "shorts", sort: "popular" });
      expect(calledUrl()).toBe(`${BASE}/channel/videos?channel=%40mkbhd&tab=shorts&sort=popular`);
    });

    it("accepts the streams tab and the oldest sort", async () => {
      await client.listChannelVideos({ channel: "@mkbhd", tab: "streams", sort: "oldest" });
      expect(calledUrl()).toBe(`${BASE}/channel/videos?channel=%40mkbhd&tab=streams&sort=oldest`);
    });

    it("sends neither when they are not set", async () => {
      await client.listChannelVideos({ channel: "@mkbhd" });
      expect(calledUrl()).toBe(`${BASE}/channel/videos?channel=%40mkbhd`);
    });

    it("drops tab and sort when a continuation is given", async () => {
      await client.listChannelVideos({ continuation: "c_abc", tab: "shorts", sort: "popular" });
      expect(calledUrl()).toBe(`${BASE}/channel/videos?continuation=c_abc`);
    });
  });

  describe.each([
    ["listChannelPlaylists", "/channel/playlists", "playlists", { id: "PL1", title: "Retro Tech", video_count: 5 }],
    ["listChannelPosts", "/channel/posts", "posts", { id: "Ugk1", text: "hello", links: ["https://example.com"], likes: "12K" }],
  ] as const)("%s", (method, path, listKey, item) => {
    it("builds the URL for a first page and passes the response through", async () => {
      const data = { [listKey]: [item], has_more: true, continuation_token: "c_next" };
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

      const result = await client[method]({ channel: "@mkbhd" });

      expect(calledUrl()).toBe(`${BASE}${path}?channel=%40mkbhd`);
      expect(fetchMock.mock.calls[0][1].method).toBe("GET");
      expect(result).toEqual(data);
    });

    it("builds the URL for a continuation page", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data: { [listKey]: [], has_more: false, continuation_token: null } }));

      const result = await client[method]({ continuation: "c_next" });

      expect(calledUrl()).toBe(`${BASE}${path}?continuation=c_next`);
      expect(result.continuation_token).toBeNull();
    });

    it("surfaces the API's 400 when neither channel nor continuation is given", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(400, { success: false, code: "MISSING_CHANNEL", message: "Provide channel or continuation." }),
      );

      await expect(client[method]({})).rejects.toMatchObject({ statusCode: 400, code: "MISSING_CHANNEL" });
      expect(calledUrl()).toBe(`${BASE}${path}`);
    });
  });

  it("getChannelBanner builds the URL and passes the response through", async () => {
    const data = {
      channel_id: "UC1",
      handle: "@mkbhd",
      title: "MKBHD",
      avatar: "https://example.com/a=s900",
      has_banner: true,
      banner: { original: "o", largest: "l", sizes: [{ url: "u", width: 1060, height: 175 }] },
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.getChannelBanner({ channel: "@mkbhd" });

    expect(calledUrl()).toBe(`${BASE}/channel/banner?channel=%40mkbhd`);
    expect(result).toEqual(data);
  });

  it("getChannelBanner returns has_banner false without a banner object", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data: { channel_id: "UC1", has_banner: false } }));

    const result = await client.getChannelBanner({ channel: "UC1" });

    expect(result.has_banner).toBe(false);
    expect(result.banner).toBeUndefined();
  });

  it("getChannelAbout builds the URL and passes the response through", async () => {
    const data = {
      channel_id: "UCBJycsmduvYEL83R_U4JriQ",
      handle: "@mkbhd",
      subscribers: 21500000,
      total_views: 5953634115,
      videos: 1873,
      joined_date: "2008-03-21",
      joined_text: "Joined Mar 21, 2008",
      country: "United States",
      links: [{ title: "Twitter", url: "twitter.com/MKBHD" }],
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.getChannelAbout({ channel: "@mkbhd" });

    expect(calledUrl()).toBe(`${BASE}/channel/about?channel=%40mkbhd`);
    expect(fetchMock.mock.calls[0][1].method).toBe("GET");
    expect(result).toEqual(data);
  });

  it("getChannelAbout surfaces a 404 for an unknown channel", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(404, { success: false, code: "TRANSCRIPT_NOT_FOUND", message: "Channel not found." }),
    );

    await expect(client.getChannelAbout({ channel: "@nobody" })).rejects.toMatchObject({
      statusCode: 404,
      code: "TRANSCRIPT_NOT_FOUND",
    });
  });

  it("getChannelHistory sends channel and days and passes the points through", async () => {
    const data = {
      channel_id: "UCBJycsmduvYEL83R_U4JriQ",
      tracking_since: "2026-12-12",
      points: [{ date: "2026-12-12", subscribers: 21500000, total_views: 5953634115, videos: 1873 }],
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.getChannelHistory({ channel: "@mkbhd", days: 30 });

    const url = new URL(calledUrl());
    expect(url.pathname).toBe("/api/v1/channel/history");
    expect(url.searchParams.get("channel")).toBe("@mkbhd");
    expect(url.searchParams.get("days")).toBe("30");
    expect(result).toEqual(data);
  });

  it("getChannelHistory leaves days out when not given (first lookup returns today's point)", async () => {
    const point = { date: "2026-12-12", subscribers: 1000, total_views: 50000, videos: 12 };
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { success: true, data: { channel_id: "UC1", tracking_since: "2026-12-12", points: [point] } }),
    );

    const result = await client.getChannelHistory({ channel: "UC1" });

    expect(calledUrl()).toBe(`${BASE}/channel/history?channel=UC1`);
    expect(result.tracking_since).toBe("2026-12-12");
    expect(result.points).toEqual([point]);
  });

  it("getRelatedVideos builds the URL and passes the response through", async () => {
    const data = {
      video_id: "dQw4w9WgXcQ",
      related: [{ position: 1, id: "C6Vwl8bD33s", title: "t", channel: { name: "c" }, views: "1M views", length: "1:01:35" }],
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.getRelatedVideos({ v: "dQw4w9WgXcQ" });

    expect(calledUrl()).toBe(`${BASE}/video/related?v=dQw4w9WgXcQ`);
    expect(result).toEqual(data);
  });

  it("getVideoDislikes URL-encodes a full video URL and passes the response through", async () => {
    const data = { video_id: "dQw4w9WgXcQ", likes: 10, dislikes: 2, rating: 4.7, view_count: 100, deleted: false, estimated: true, source: "s" };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.getVideoDislikes({ v: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });

    expect(calledUrl()).toBe(`${BASE}/video/dislikes?v=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ`);
    expect(result).toEqual(data);
    expect(result.estimated).toBe(true);
  });

  it("getVideoDetails URL-encodes a full video URL and passes the response through", async () => {
    const data = {
      video_id: "dQw4w9WgXcQ",
      title: "Never Gonna Give You Up",
      description: "d",
      channel: { id: "UCuAXFkgsw1L7xaCfnd5JJOw", name: "Rick Astley", subscribers: "4.56M subscribers" },
      views: "1840125263",
      likes: "19M",
      upload_date: "Oct 24, 2009",
      duration: 213,
      duration_formatted: "3:33",
      thumbnails: [{ url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg", width: 1280, height: 720 }],
      is_live: false,
      is_private: false,
      keywords: ["rick astley"],
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.getVideoDetails({ v: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });

    expect(calledUrl()).toBe(`${BASE}/video?v=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ`);
    expect(fetchMock.mock.calls[0][1].method).toBe("GET");
    expect(result).toEqual(data);
    expect(result.views).toBe("1840125263");
  });

  it("getVideoComments builds the first-page URL and passes the response through", async () => {
    const data = {
      video_id: "dQw4w9WgXcQ",
      comments: [
        {
          comment_id: "Ugz1",
          link: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&lc=Ugz1",
          channel: { id: "UC1", handle: "@someone" },
          published_date: "7 years ago (edited)",
          text: "hello",
          likes: "109K",
          replies: 740,
        },
      ],
      has_more: true,
      continuation_token: "c_next",
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.getVideoComments({ v: "dQw4w9WgXcQ" });

    expect(calledUrl()).toBe(`${BASE}/video/comments?v=dQw4w9WgXcQ`);
    expect(result).toEqual(data);
  });

  it("getVideoComments sends both v and continuation on a later page", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { success: true, data: { video_id: "dQw4w9WgXcQ", comments: [], has_more: false, continuation_token: null } }),
    );

    const result = await client.getVideoComments({ v: "dQw4w9WgXcQ", continuation: "c_next" });

    const url = new URL(calledUrl());
    expect(url.pathname).toBe("/api/v1/video/comments");
    expect(url.searchParams.get("v")).toBe("dQw4w9WgXcQ");
    expect(url.searchParams.get("continuation")).toBe("c_next");
    expect(result.has_more).toBe(false);
    expect(result.continuation_token).toBeNull();
  });

  it("getVideoComments surfaces a 404 COMMENTS_DISABLED", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(404, { success: false, code: "COMMENTS_DISABLED", message: "Comments are turned off." }),
    );

    await expect(client.getVideoComments({ v: "aaaaaaaaaaa" })).rejects.toMatchObject({
      statusCode: 404,
      code: "COMMENTS_DISABLED",
    });
  });

  it("getTikTokTranscript sends url as a query param with auth and passes the response through", async () => {
    const tiktokUrl = "https://www.tiktok.com/@thedailybugleofficial/video/7039900146041343278";
    const data = {
      video_id: "7039900146041343278",
      author: "thedailybugleofficial",
      description: "d",
      language: "eng-US",
      auto_generated: true,
      segments: [{ start: 4.525, text: "In your book, you revealed that the name spider man was your idea." }],
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data }));

    const result = await client.getTikTokTranscript({ url: tiktokUrl });

    const url = new URL(calledUrl());
    expect(url.origin + url.pathname).toBe(`${BASE}/tiktok/transcript`);
    expect(url.searchParams.get("url")).toBe(tiktokUrl);
    expect([...url.searchParams.keys()]).toEqual(["url"]);
    const init = fetchMock.mock.calls[0][1];
    expect(init.method).toBe("GET");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk_live_test123");
    expect(result).toEqual(data);
    expect(result.segments[0].start).toBe(4.525);
  });

  it("getTikTokTranscript accepts a numeric video id", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        success: true,
        data: { video_id: "7039900146041343278", author: "a", description: "", language: "eng-US", auto_generated: false, segments: [] },
      }),
    );

    await client.getTikTokTranscript({ url: "7039900146041343278" });

    expect(calledUrl()).toBe(`${BASE}/tiktok/transcript?url=7039900146041343278`);
  });

  it("getTikTokTranscript surfaces a 404 TRANSCRIPT_NOT_FOUND", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(404, { success: false, code: "TRANSCRIPT_NOT_FOUND", message: "No captions found for this TikTok video." }),
    );

    await expect(client.getTikTokTranscript({ url: "7039900146041343278" })).rejects.toMatchObject({
      statusCode: 404,
      code: "TRANSCRIPT_NOT_FOUND",
    });
  });

  it("surfaces a 404 from a video endpoint as GetYouTubeTranscriptError", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { success: false, code: "VIDEO_NOT_FOUND", message: "Video not found." }));

    await expect(client.getRelatedVideos({ v: "aaaaaaaaaaa" })).rejects.toBeInstanceOf(GetYouTubeTranscriptError);
  });
});

describe("GetYouTubeTranscript error handling", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let client: GetYouTubeTranscript;

  beforeEach(() => {
    fetchMock = vi.fn();
    client = new GetYouTubeTranscript({ apiKey: "sk_live_test123", fetch: fetchMock as unknown as typeof fetch });
  });

  it("throws GetYouTubeTranscriptError with code/message/statusCode on 401", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, {
        success: false,
        code: "INVALID_API_KEY",
        message: "This API key is invalid or has been revoked.",
      }),
    );

    await expect(client.getTranscript({ v: "x" })).rejects.toMatchObject({
      name: "GetYouTubeTranscriptError",
      code: "INVALID_API_KEY",
      statusCode: 401,
      message: "This API key is invalid or has been revoked.",
    });
  });

  it("is a real instanceof GetYouTubeTranscriptError", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, { success: false, code: "MISSING_URL", message: "Provide v." }),
    );

    try {
      await client.getTranscript({ v: "" });
      expect.unreachable("should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(GetYouTubeTranscriptError);
      expect(err).toBeInstanceOf(Error);
    }
  });

  it("captures creditsLeft/topupCreditsLeft on 402", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(402, {
        success: false,
        code: "PAYMENT_REQUIRED",
        message: "You have used all your credits.",
        creditsLeft: 0,
        topupCreditsLeft: 0,
      }),
    );

    await expect(client.getTranscript({ v: "x" })).rejects.toMatchObject({
      code: "PAYMENT_REQUIRED",
      statusCode: 402,
      creditsLeft: 0,
      topupCreditsLeft: 0,
    });
  });

  it("captures requestsThisMinute on 429", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(429, {
        success: false,
        code: "RATE_LIMITED",
        message: "Rate limit exceeded for your plan tier.",
        requestsThisMinute: 61,
      }),
    );

    await expect(client.search({ q: "x" })).rejects.toMatchObject({
      code: "RATE_LIMITED",
      statusCode: 429,
      requestsThisMinute: 61,
    });
  });

  it("falls back gracefully when the error body isn't valid JSON", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("<html>502 Bad Gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } }),
    );

    await expect(client.getTranscript({ v: "x" })).rejects.toMatchObject({
      code: "UNKNOWN_ERROR",
      statusCode: 502,
    });
  });

  it("wraps a network-level fetch rejection", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));

    await expect(client.getTranscript({ v: "x" })).rejects.toMatchObject({
      name: "GetYouTubeTranscriptError",
      statusCode: 0,
    });
  });
});

describe("signup / verifySignup standalone helpers", () => {
  it("signup() posts email with no auth header", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse(200, { success: true, message: "A 6-digit code was sent to this email." }),
    );

    const result = await signup("dev@example.com", { fetch: fetchMock as unknown as typeof fetch });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://getyoutubetranscript.com/api/v1/signup");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "Content-Type": "application/json" });
    expect(init.headers).not.toHaveProperty("Authorization");
    expect(JSON.parse(init.body as string)).toEqual({ email: "dev@example.com" });
    expect(result.message).toContain("6-digit code");
  });

  it("verifySignup() posts email + otp and returns api_key", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse(200, { success: true, api_key: "sk_live_abc123" }),
    );

    const result = await verifySignup("dev@example.com", "123456", {
      fetch: fetchMock as unknown as typeof fetch,
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://getyoutubetranscript.com/api/v1/signup/verify");
    expect(JSON.parse(init.body as string)).toEqual({ email: "dev@example.com", otp: "123456" });
    expect(result.api_key).toBe("sk_live_abc123");
  });

  it("throws GetYouTubeTranscriptError when the OTP is wrong", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse(400, { success: false, code: "INVALID_OTP", message: "Incorrect or expired code." }),
    );

    await expect(
      verifySignup("dev@example.com", "000000", { fetch: fetchMock as unknown as typeof fetch }),
    ).rejects.toMatchObject({ code: "INVALID_OTP", statusCode: 400 });
  });
});

describe("search pagination", () => {
  it("returns continuation_token for the next page (README loop)", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { video_results: [{ title: "a" }], continuation_token: "c_2" } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { video_results: [{ title: "b" }], continuation_token: null } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const c = new GetYouTubeTranscript({ apiKey: "k" });
    let page = await c.search({ q: "lofi beats" });
    const titles = [page.video_results?.[0]?.title];
    while (page.continuation_token) {
      page = await c.search({ pageToken: page.continuation_token });
      titles.push(page.video_results?.[0]?.title);
    }
    expect(titles).toEqual(["a", "b"]);
    expect(new URL(fetchMock.mock.calls[1][0] as string).searchParams.get("page_token")).toBe("c_2");
    vi.unstubAllGlobals();
  });
});
