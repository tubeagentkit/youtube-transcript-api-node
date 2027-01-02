# YouTube Transcript API: Node.js / TypeScript SDK

[![License](https://img.shields.io/badge/License-MIT-4CAF50?style=for-the-badge)](./LICENSE)
[![Website](https://img.shields.io/badge/Website-getyoutubetranscript.com-FF3B00?style=for-the-badge)](https://getyoutubetranscript.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-typed-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)

The official Node.js / TypeScript SDK (`@tubeagentkit/getyoutubetranscript`) for the [GetYouTubeTranscript](https://getyoutubetranscript.com) YouTube Transcript API. Get YouTube video transcripts, captions and subtitles (optionally with per-line timestamps) in JavaScript without a Google API key, yt-dlp, or a headless browser, plus YouTube search, channel, and playlist data over a simple REST API.

- Fully typed, Promise-based client
- Zero dependencies - built on native `fetch` (Node 18+)
- ESM and CommonJS builds, with `.d.ts` types included
- Typed errors: every failed request throws a `GetYouTubeTranscriptError` with a `code`, `message`, and `statusCode`

[![npm](https://img.shields.io/npm/v/%40tubeagentkit%2Fgetyoutubetranscript)](https://www.npmjs.com/package/@tubeagentkit/getyoutubetranscript)

```bash
npm install @tubeagentkit/getyoutubetranscript
```

Works the same on a laptop, a VPS, a serverless function or a CI job: the API fetches transcripts on its own servers, so YouTube never sees (or blocks) your server's IP and there are no proxies to manage.

## Quickstart

```ts
import { GetYouTubeTranscript } from "@tubeagentkit/getyoutubetranscript";

const client = new GetYouTubeTranscript({ apiKey: process.env.GYT_API_KEY! });

const { title, transcript, word_count } = await client.getTranscript({
  v: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
});

console.log(title, word_count, transcript.slice(0, 200));
```

### Timestamps

Pass `timestamps: true` to also get one entry per caption line in `segments` (same 1 credit). Without it, the response has no `segments` key.

```ts
const { transcript, segments } = await client.getTranscript({
  v: "5e37ZT3SQbk",
  timestamps: true,
});

console.log(segments?.[0]); // { start: 3.96, duration: 4.56, text: "So, Reed, education, which a lot of" }
```

Each segment is `{ start, duration, text }` with `start` and `duration` in seconds (exported as the `Segment` type).

### Translation

Pass `translate` to machine-translate the transcript into another language (same 1 credit). Each caption line is translated in place, so `segments` timings stay aligned. The result adds `translated_to`; `language_code` stays the source track. It can't be combined with `mode: "generate"` or `mode: "auto"`.

```ts
const result = await client.getTranscript({ v: "jNQXAC9IVRw", translate: "es", timestamps: true });

console.log(result.translated_to, result.language_code); // "es" "en"
```

### The language spoken in the video

The default is English, so a Spanish talk with English captions comes back as the English translation, and a dubbed video as the dub. Pass `"original"` to get the speaker's own words without knowing the language:

```ts
const talk = await client.getTranscript({ v: "NPE7i8wuupk", language: "original" });
console.log(talk.language_code); // "es"; without `language` it is "en"
```

It works in batches too. If the spoken language has no captions, you get the best track there is, so check `language_code`.

### Where a transcript came from

| Field | Meaning |
| --- | --- |
| `language_code` | The caption track actually returned |
| `requested_language` | What you asked for. If it differs from `language_code`, YouTube didn't have that language |
| `original_language` | The language spoken in the video. If it differs from `language_code`, the text is a dub or a translation. Absent when YouTube doesn't say, or when the choice of captions didn't depend on it |
| `automatic_caption_languages` | Present only when the text is automatic captions and the video has them in several languages, so it is probably dubbed |
| `translated_to` | The language you passed in `translate`. Present only when you used it |
| `caption_type` | `"manual"` (uploaded by the creator), `"auto"` (YouTube speech recognition), `"ai"` (an AI transcript, see below), or `null` if unknown |
| `cached` | `true` when served from the stored copy rather than fetched from YouTube just now. Absent on AI transcripts |
| `fetched_at` | ISO 8601 time it was fetched from YouTube |

Not sure which languages a video has? `getTranscriptLanguages` lists them (1 credit per call) before you fetch a transcript:

```ts
const { default_language_code, languages } = await client.getTranscriptLanguages({ v: "kJQP7kiw5Fk" });
for (const lang of languages) console.log(lang.language_code, lang.caption_type, lang.name); // "es manual Spanish"
```

An empty `languages` list means the video has captions turned off.

### AI transcripts for videos without captions

Pass `mode` to get an AI speech-to-text transcript when a video has no captions:

- `"native"` (default): captions only, 1 credit.
- `"auto"`: captions if the video has any (1 credit), otherwise an AI transcript.
- `"generate"`: always an AI transcript.

An AI transcript costs 3 credits per minute of video, rounded up, minimum 3 (videos up to 4 hours). Reading your own AI transcript again within 24 hours costs 0, and credits are refunded automatically if it fails. With an AI mode, `language` is the language spoken; leave it out to use the video's own audio language.

```ts
const t = await client.getTranscript({ v: "jNQXAC9IVRw", mode: "auto" });
console.log(t.caption_type, t.source, t.duration_seconds); // "ai" "ai" 19 when the video had no captions
```

A long video can take a while. When the API answers `202` with a job, `getTranscript` polls it (free, every 5 seconds) until the transcript is ready, for up to 30 minutes by default:

```ts
const t = await client.getTranscript({ v: "dQw4w9WgXcQ", mode: "generate" }, { timeoutMs: 10 * 60_000 });
```

To handle the job yourself, use `startTranscript`. It makes one call and returns `{ data, job, creditsCharged }`: `data` is the transcript, or `null` with a `job` to poll.

```ts
const { data, job, creditsCharged } = await client.startTranscript({ v: "dQw4w9WgXcQ", mode: "generate" });
console.log("cost:", creditsCharged); // X-Credits-Charged header

if (!data && job) {
  // later, or from another process:
  const status = await client.getTranscriptJob({ id: job.job_id }); // { data: null, job: { status: "running", ... } } until done
  const transcript = await client.waitForTranscript(job.job_id); // or poll until done
}
```

A failed job throws its error (`AI_FAILED`, `AUDIO_UNAVAILABLE`, or `UPSTREAM_UNAVAILABLE` when the audio could not be downloaded) and its credits are refunded; a timeout throws an `Error` naming the job id, and the job keeps running so you can poll it later. Other AI errors: `LIVE_STREAM` and `TOO_LONG` (422), `TOO_MANY_JOBS` (429, 5 already in progress), and `PAYMENT_REQUIRED` (402) with `err.creditsRequired` set to what the transcript needs.

### Batch: many videos at once

Queue up to 100 videos in one call; transcripts are fetched in the background. Submitting is free, each video that returns a transcript costs 1 credit, and failed videos are never charged (10 videos where 2 have no captions = 8 credits).

```ts
const { batch_id } = await client.createBatch({ videos: ["jNQXAC9IVRw", "https://youtu.be/dQw4w9WgXcQ"] });
const result = await client.waitForBatch(batch_id); // polls, then collects every page

for (const item of result.items ?? []) {
  if (item.status === "succeeded") console.log(item.video_id, item.caption_type, item.transcript?.slice(0, 80));
  else console.log(item.video_id, "failed:", item.error_code); // e.g. TRANSCRIPT_DISABLED
}
console.log("credits used:", result.credits_charged);
```

`getBatch({ id, offset, limit })` returns the status and one page if you'd rather poll yourself. Pass `idempotencyKey` to `createBatch` so a retried call returns the same batch instead of queuing a second one. Batches are kept for 7 days, and an account can have 5 unfinished batches at a time.

To be notified instead of polling, pass `webhookUrl` (public https). The response includes a `webhook_secret` (shown once); each delivery is signed, so check it against the raw body before trusting it:

```ts
import { verifyWebhookSignature } from "@tubeagentkit/getyoutubetranscript";

// e.g. a Next.js route handler
export async function POST(request: Request) {
  const body = await request.text(); // raw body, not re-serialized JSON
  if (!(await verifyWebhookSignature(body, request.headers.get("x-gyt-signature"), process.env.GYT_WEBHOOK_SECRET!))) {
    return new Response("invalid signature", { status: 401 });
  }
  const event = JSON.parse(body); // { event: "batch.completed", batch_id, results_url, ... }
  return new Response("ok");
}
```

### Your own audio and video files

`transcribeFile` makes a speech-to-text transcript of any audio or video file from a direct https link (a podcast episode, a meeting recording, a file in your own storage). Not a web page and not a YouTube link: use `getTranscript` for YouTube. It answers at once with a `transcript_id`; poll `getFileTranscript` (free) until `status` is `"done"` or `"failed"`.

It costs 3 credits per minute of audio, rounded up, charged when the transcript is finished. A failed transcript is not charged. Files up to 2 GB or 4 hours.

```ts
const { transcript_id } = await client.transcribeFile({
  url: "https://example.com/podcast/episode-12.mp3",
  title: "Episode 12", // optional; language is detected when left out
});

let file = await client.getFileTranscript({ id: transcript_id });
while (file.status !== "done" && file.status !== "failed") {
  await new Promise((resolve) => setTimeout(resolve, 5000));
  file = await client.getFileTranscript({ id: transcript_id });
}

if (file.status === "done") console.log(file.duration_seconds, file.credits_charged, file.text);
else console.log("failed:", file.error?.code); // e.g. NO_SPEECH, TOO_LONG, BAD_LINK
```

A failed transcript is not an exception: `getFileTranscript` returns it with `status: "failed"` and `error: { code, message }`. Pass `format: "timestamps"`, `"srt"` or `"vtt"` to get `text` in that layout instead of plain text. Every field of the record is always present and is `null` when empty.

`listFileTranscripts()` lists every file transcript on the account (from any key, the website and the MCP connector), newest first. `{ status: "done" }` lists finished ones only, most recently finished first, and `includeText: true` adds their text (with `status: "done"` only, and `limit` at most 10):

```ts
const { transcripts } = await client.listFileTranscripts({ status: "done", limit: 10, includeText: true });
```

`callbackUrl` on `transcribeFile` takes a Zapier callback address (`https://hooks.zapier.com/...` only); the finished or failed record is POSTed there once.

## Command line

The same API from a shell: `npm install -g @tubeagentkit/cli`, then `gyt login` and `gyt transcript <url>`. It is built on this SDK; see [tubeagentkit/youtube-transcript-cli](https://github.com/tubeagentkit/youtube-transcript-cli).

## Getting an API key

Every request needs an API key. Get one at [getyoutubetranscript.com](https://getyoutubetranscript.com). See [pricing](https://getyoutubetranscript.com/pricing) for plans and credits.

Prefer to do it in code? Use the self-serve signup flow, which sends a 6-digit email OTP and hands back a key once verified:

```ts
import { signup, verifySignup } from "@tubeagentkit/getyoutubetranscript";

await signup("you@example.com");
// check your inbox for the 6-digit code, then:
const { api_key } = await verifySignup("you@example.com", "123456");
```

## Usage

Every method returns the parsed `data` payload directly - no need to unwrap `{ success, data }` yourself.

```ts
// Search videos or channels
const results = await client.search({ q: "lofi beats" });

// Resolve a channel handle to its channel ID (1 credit)
const { channel_id } = await client.resolveChannel({ handle: "@mkbhd" });

// List a playlist's videos
const playlist = await client.getPlaylist({ list: "PLillGF-RfqbYE6Ik_EuXA2iZFcE082B3s" });

// Channel metadata + latest uploads (1 credit)
const channel = await client.getChannelLatest({ channel: "@mkbhd" });

// Search within a channel
const channelResults = await client.searchChannel({ channel: "@mkbhd", q: "iphone" });

// List all of a channel's uploads
const uploads = await client.listChannelVideos({ channel: "@mkbhd" });

// Shorts or live streams instead, most popular first (first page only)
const topShorts = await client.listChannelVideos({ channel: "@mkbhd", tab: "shorts", sort: "popular" });

// A channel's playlists (1 credit); pass a playlist's id to getPlaylist for its videos
const { playlists } = await client.listChannelPlaylists({ channel: "@mkbhd" });

// A channel's community posts (1 credit)
const { posts } = await client.listChannelPosts({ channel: "@mkbhd" });

// A channel's banner and avatar (1 credit)
const { has_banner, banner, avatar } = await client.getChannelBanner({ channel: "@mkbhd" });
console.log(banner?.largest);

// A channel's About panel: exact lifetime views, video count, join date, country, links (1 credit)
const about = await client.getChannelAbout({ channel: "@mkbhd" });
console.log(about.total_views, about.videos, about.joined_date, about.country);

// A channel's daily subscribers, views and video count (1 credit). Tracking starts the
// first time anyone looks a channel up: for a new channel this call records today's numbers as the first point.
const { tracking_since, points } = await client.getChannelHistory({ channel: "@mkbhd", days: 30 });

// Videos YouTube suggests next to a video (1 credit)
const { related } = await client.getRelatedVideos({ v: "dQw4w9WgXcQ" });

// Estimated likes and dislikes (1 credit)
const { likes, dislikes, estimated } = await client.getVideoDislikes({ v: "dQw4w9WgXcQ" });

// A video's details: title, description, channel, views, likes, duration, tags (1 credit)
const video = await client.getVideoDetails({ v: "dQw4w9WgXcQ" });
console.log(video.title, video.views, video.duration_formatted);

// A page of a video's comments, top comments first (1 credit per page)
const { comments, has_more, continuation_token } = await client.getVideoComments({ v: "dQw4w9WgXcQ" });

// A TikTok video's captions with start times: URL, vm.tiktok.com short link, or numeric ID (1 credit)
const tiktok = await client.getTikTokTranscript({ url: "https://www.tiktok.com/@thedailybugleofficial/video/7039900146041343278" });
console.log(tiktok.author, tiktok.language, tiktok.segments[0]); // { start: 4.525, text: "In your book, ..." }

// Check remaining credits, plan, and rate limit (free). total_credits_left is
// plan + top-up combined - use that, not plan_credits_left alone, to check
// whether the key is actually out of credits.
const { total_credits_left, plan } = await client.getCredits();
```

Paginated endpoints (`search`, `getPlaylist`, `searchChannel`, `listChannelVideos`, `listChannelPlaylists`, `listChannelPosts`, `getVideoComments`) return a continuation token you feed back in on the next call:

```ts
let page = await client.search({ q: "lofi beats" });
while (page.continuation_token) {
  page = await client.search({ pageToken: page.continuation_token });
}
```

The channel lists take `continuation` instead of `channel` on later pages. `tab` (`"videos"`, `"shorts"` or `"streams"`, the Live tab) and `sort` (`"latest"`, `"popular"` or `"oldest"`) on `listChannelVideos` only apply to a first page: a continuation already carries them, so the SDK leaves them out of continuation requests.

```ts
let page = await client.listChannelVideos({ channel: "@mkbhd", tab: "streams", sort: "oldest" });
while (page.has_more && page.continuation_token) {
  page = await client.listChannelVideos({ continuation: page.continuation_token });
}
```

`getVideoComments` is different: every page needs the same `v` as well as `continuation` (the token does not replace `v`). A 404 with code `COMMENTS_DISABLED` means comments are turned off or the video does not exist.

```ts
let comments = await client.getVideoComments({ v: "dQw4w9WgXcQ" });
while (comments.has_more && comments.continuation_token) {
  comments = await client.getVideoComments({ v: "dQw4w9WgXcQ", continuation: comments.continuation_token });
}
```

To read the replies to a comment, pass its `replies_next_page_token` as `continuation`. You get the first ones, up to 10, for 1 credit:

```ts
const page = await client.getVideoComments({ v: "dQw4w9WgXcQ" });
const top = page.comments.find((comment) => comment.replies_next_page_token);
if (top) {
  const replies = await client.getVideoComments({ v: "dQw4w9WgXcQ", continuation: top.replies_next_page_token });
  for (const reply of replies.comments) console.log(reply.channel?.handle, reply.text);
}
```

Each call is 1 credit. The dislike numbers are estimates: YouTube no longer publishes dislikes, so `getVideoDislikes` always returns `estimated: true`.

`getTikTokTranscript` throws a 404 with code `TRANSCRIPT_NOT_FOUND` when the video has no captions or does not exist; that call is not charged.

### Handling errors

```ts
import { GetYouTubeTranscriptError } from "@tubeagentkit/getyoutubetranscript";

try {
  await client.getTranscript({ v: "invalid" });
} catch (err) {
  if (err instanceof GetYouTubeTranscriptError) {
    console.error(err.statusCode, err.code, err.message);
    // e.g. 402 PAYMENT_REQUIRED "You have used all your credits."
  } else {
    throw err;
  }
}
```

`UPSTREAM_UNAVAILABLE` (503, a temporary problem reaching YouTube) and `UPSTREAM_TIMEOUT` (504, YouTube did not answer within 25 seconds) are safe to retry with back-off. The API sends no `Retry-After` header for them, and they are never charged. The SDK does not retry for you.

`UPSTREAM_RATE_LIMITED` (429) is a temporary capacity limit on our side, unrelated to your key's plan limit. It shares the 429 status with `RATE_LIMITED` (your plan's per-minute limit), so branch on `err.code`, not the status. Retry it with back-off; it sends no `Retry-After` header (only `RATE_LIMITED` does) and is never charged.

### Videos that cannot be read

When a video has no transcript to return, the API answers 404 with a stable `code`, and the request is not charged:

| The video | `err.code` |
| --- | --- |
| has no captions, or has them turned off | `TRANSCRIPT_DISABLED` |
| is a live stream or premiere that has not ended | `TRANSCRIPT_DISABLED`, with a `reason` |
| is age-restricted, private, members-only or removed | `VIDEO_UNAVAILABLE` |

`VIDEO_UNAVAILABLE` is one code for all of those cases. When YouTube states the cause, the error body also has a `reason` field, `err.body?.reason`: `private`, `age_restricted`, `members_only` or `removed`. It is missing when the cause is not stated (region-blocked videos, for example).

A stream that has not ended has the same field: `live_now` or `upcoming`. Try it again after it has ended. New captions can take hours: [how long they took on streams we measured](https://github.com/tubeagentkit/awesome-youtube-transcripts#how-long-does-youtube-take-to-add-automatic-captions-to-a-new-video-or-live-stream).

`err.message` is written for people and may be reworded, so branch on `err.code` and `reason`, and log or show `err.message`:

```ts
try {
  const transcript = await client.getTranscript({ v: videoId });
} catch (err) {
  if (err instanceof GetYouTubeTranscriptError && (err.code === "TRANSCRIPT_DISABLED" || err.code === "VIDEO_UNAVAILABLE")) {
    console.log(`skipping ${videoId}: ${err.message}`); // retrying right away will not help
  } else {
    throw err;
  }
}
```

A list of every code is in [YouTube transcript API errors explained](https://getyoutubetranscript.com/blog/youtube-transcript-api-errors-explained).

## "Transcript is disabled on this video", but only on your server?

The free [`youtube-transcript`](https://www.npmjs.com/package/youtube-transcript) package sends requests to YouTube from your own server. YouTube often blocks cloud hosts such as Vercel, AWS Lambda, Render and Railway, so the same code works on your computer and fails after you deploy. You may see:

- `YoutubeTranscriptDisabledError: Transcript is disabled on this video`, for a video that does have captions
- `YoutubeTranscriptVideoUnavailableError: The video is no longer available`, for a video that plays fine
- `YoutubeTranscriptTooManyRequestError: YouTube is receiving too many requests from this IP`
- an empty array and no error

To keep that package, send its requests through a residential proxy: [how to do it, and what each error means](https://getyoutubetranscript.com/blog/youtube-transcript-npm-not-working). The [error reference on GitHub](https://github.com/tubeagentkit/youtube-transcript-errors#javascript-youtube-transcript-on-npm) has a script that reproduces them. To switch to this SDK:

```ts
// before
import { YoutubeTranscript } from "youtube-transcript";
const lines = await YoutubeTranscript.fetchTranscript("jNQXAC9IVRw");

// after
import { GetYouTubeTranscript } from "@tubeagentkit/getyoutubetranscript";
const client = new GetYouTubeTranscript({ apiKey: process.env.GYT_API_KEY! });
const { segments = [] } = await client.getTranscript({
  v: "jNQXAC9IVRw",
  timestamps: true,
});

// same shape as before: milliseconds, called offset
const lines = segments.map((s) => ({
  text: s.text,
  offset: s.start * 1000,
  duration: s.duration * 1000,
}));
```

The trade-off: this SDK needs an API key, and each transcript costs 1 credit. Failed requests are free.

## API coverage

| Method | Endpoint | Credits |
| --- | --- | --- |
| `getTranscript(params, options?)` | `GET /transcript` (optional `timestamps: true`, `translate`, `mode`) | 1 (AI: 3 per minute of video) |
| `startTranscript(params)` | `GET /transcript`, without waiting for an AI job | 1 (AI: 3 per minute of video) |
| `getTranscriptJob(params)` / `waitForTranscript(job)` | `GET /transcript/jobs` | free |
| `getTranscriptLanguages(params)` | `GET /transcript/languages` | 1 credit |
| `createBatch(params)` | `POST /batch` (up to 100 videos) | 1 per successful video |
| `getBatch(params)` / `waitForBatch(id)` | `GET /batch` | free |
| `search(params)` | `GET /search` | 1 |
| `resolveChannel(params)` | `GET /resolve` | 1 credit |
| `getPlaylist(params)` | `GET /playlist` | 1 |
| `getChannelLatest(params)` | `GET /channel/latest` | 1 credit |
| `searchChannel(params)` | `GET /channel/search` | 1 |
| `listChannelVideos(params)` | `GET /channel/videos` (optional `tab`, `sort`) | 1 |
| `listChannelPlaylists(params)` | `GET /channel/playlists` | 1 |
| `listChannelPosts(params)` | `GET /channel/posts` | 1 |
| `getChannelBanner(params)` | `GET /channel/banner` | 1 |
| `getChannelAbout(params)` | `GET /channel/about` | 1 |
| `getChannelHistory(params)` | `GET /channel/history` (optional `days`, 1-3650) | 1 |
| `getRelatedVideos(params)` | `GET /video/related` | 1 |
| `getVideoDislikes(params)` | `GET /video/dislikes` (estimates) | 1 |
| `getVideoDetails(params)` | `GET /video` | 1 |
| `getVideoComments(params)` | `GET /video/comments` (paginated) | 1 per page |
| `getTikTokTranscript(params)` | `GET /tiktok/transcript` | 1 |
| `transcribeFile(params)` | `POST /files/transcribe` (audio or video file link) | 3 per minute of audio, when finished |
| `getFileTranscript(params)` | `GET /files/transcript` (optional `format`) | free |
| `listFileTranscripts(params?)` | `GET /files` (optional `status`, `limit`, `includeText`) | free |
| `getCredits()` | `GET /credits` | free |
| `signup(email)` | `POST /signup` | free |
| `verifySignup(email, otp)` | `POST /signup/verify` | free |

Full parameter and response shapes are exported as TypeScript types (`TranscriptData`, `SearchData`, `PlaylistData`, etc.) - see [`src/types.ts`](./src/types.ts) or your editor's autocomplete.

## Development

```bash
npm install
npm run build       # tsup -> dist/ (ESM + CJS + .d.ts)
npm test            # unit tests, mocked fetch, no network
npm run typecheck
```

Live integration tests hit the real API and are skipped unless `GYT_API_KEY` is set:

```bash
GYT_API_KEY=sk_live_... npm run test:live
```

## Links

- Docs: [getyoutubetranscript.com/docs](https://getyoutubetranscript.com/docs)
- API reference (OpenAPI): [getyoutubetranscript.com/openapi.json](https://getyoutubetranscript.com/openapi.json)

## Related projects

Other ways to use the [GetYouTubeTranscript API](https://getyoutubetranscript.com):

- [youtube-transcript-api](https://github.com/tubeagentkit/youtube-transcript-api): YouTube Transcript API docs, endpoint reference, OpenAPI spec and examples in curl, Python, JavaScript, Go and PHP
- [youtube-transcript-api-python](https://github.com/tubeagentkit/youtube-transcript-api-python): YouTube Transcript API SDK for Python
- [youtube-mcp](https://github.com/tubeagentkit/youtube-mcp): Remote YouTube MCP server for Claude, ChatGPT, Cursor and VS Code
- [youtube-transcript-skills](https://github.com/tubeagentkit/youtube-transcript-skills): YouTube transcript Agent Skill for Claude Code, Cursor, Codex and OpenClaw
- [youtube-transcript-cursor-plugin](https://github.com/tubeagentkit/youtube-transcript-cursor-plugin): YouTube Transcript Cursor plugin bundling the MCP server, skills, commands and a research agent
- [n8n-nodes-getyoutubetranscript](https://github.com/tubeagentkit/n8n-nodes-getyoutubetranscript): YouTube transcript n8n community node, also usable as an AI Agent tool

Requests carry the package name and version in the `User-Agent` header, for example `getyoutubetranscript-node/0.7.2` (not in browsers). The package sends no other usage data.

## License

MIT © tubeagentkit
