/**
 * Shared request/response types for the GetYouTubeTranscript API.
 * Mirrors https://getyoutubetranscript.com/openapi.json
 */

/** Standard error body returned by the API on any non-2xx response. */
export interface ApiErrorBody {
  success: false;
  code: string;
  message: string;
  /** Present on 402 responses. */
  creditsLeft?: number;
  topupCreditsLeft?: number;
  /** Present on 429 responses. */
  requestsThisMinute?: number;
  /** Credits an AI transcript needs. Present on 402 responses to `mode: 'generate' | 'auto'`. */
  credits_required?: number;
  /** The failed AI transcript job, on errors from `getTranscriptJob`. */
  job?: TranscriptJob;
  [key: string]: unknown;
}

export interface ApiSuccessBody<T> {
  success: true;
  data: T;
}

// ---------------------------------------------------------------------------
// GET /transcript
// ---------------------------------------------------------------------------

/**
 * `native` (default): captions only, 1 credit.
 * `auto`: captions if the video has any (1 credit), otherwise an AI speech-to-text transcript.
 * `generate`: always an AI transcript.
 * An AI transcript costs 3 credits per minute of video, rounded up, minimum 3. Videos up to 4 hours.
 */
export type TranscriptMode = "native" | "auto" | "generate";

export interface GetTranscriptParams {
  /** YouTube video URL (full or short) or an 11-character video ID. */
  v: string;
  /**
   * Caption language code, e.g. 'en', 'es'. Defaults to 'en'. 'original' =
   * the language spoken in the video, not a dub or a translation. With an AI
   * `mode`, the language spoken in the video; omit it to use the video's own
   * audio language.
   */
  language?: string;
  /**
   * Also return per-line timing as `segments`. Same 1 credit. The query
   * param is only sent when this is `true`.
   */
  timestamps?: boolean;
  /**
   * Language code to machine-translate the transcript into, e.g. 'es', 'de',
   * 'zh-CN'. Each caption line is translated in place, so `segments` timings
   * stay aligned. The result adds `translated_to`; `language_code` stays the
   * source track. Same 1 credit. Cannot be combined with `mode: 'generate'`
   * or `mode: 'auto'`. Only sent when set.
   */
  translate?: string;
  /** See {@link TranscriptMode}. Defaults to 'native'. Only sent when set. */
  mode?: TranscriptMode;
}

export type TranscriptJobStatus = "queued" | "running" | "done" | "failed";

/** An AI transcript job, returned when the transcript takes longer than about 20 seconds. */
export interface TranscriptJob {
  job_id: string;
  status: TranscriptJobStatus;
  video_id: string;
  /** Credits taken when the job started. Refunded automatically if it fails. */
  credits_charged: number;
  /** Path to poll: /api/v1/transcript/jobs?id=<job_id>. */
  poll_url: string;
  /** How long to wait between polls (5). */
  poll_interval_seconds: number;
  created_at: string;
  /** Present only when `status` is 'failed'. */
  error?: { code?: string; message?: string };
}

/**
 * One answer from GET /transcript, unwrapped: `data` is the transcript
 * (HTTP 200), or `null` with a `job` to poll (HTTP 202).
 */
export interface TranscriptResponse {
  data: TranscriptData | null;
  /** Present on a 202, and on AI transcripts that came from a job. */
  job?: TranscriptJob;
  /** The X-Credits-Charged header: what this call cost. Sent on `mode: 'auto' | 'generate'` answers. */
  creditsCharged?: number;
}

export interface GetTranscriptJobParams {
  /** The `job_id` from a 202 answer. */
  id: string;
  /** Include `segments` in the finished transcript. */
  timestamps?: boolean;
}

/** GET /transcript/jobs: `data` is `null` while the job is queued or running. */
export interface TranscriptJobResponse {
  data: TranscriptData | null;
  job: TranscriptJob;
}

export interface WaitForTranscriptOptions {
  /** Milliseconds between polls. Defaults to the job's `poll_interval_seconds` (5 seconds). */
  pollIntervalMs?: number;
  /** Give up after this many milliseconds. Defaults to 1800000 (30 minutes). The job keeps running; poll it later with `getTranscriptJob`. */
  timeoutMs?: number;
}

/** One caption line with its timing, returned in `segments` when `timestamps: true`. */
export interface Segment {
  /** Start time in seconds. */
  start: number;
  /** Duration in seconds. */
  duration: number;
  text: string;
}

/** `manual` = uploaded by the creator, `auto` = YouTube speech recognition, `ai` = our AI transcript (`mode: 'auto' | 'generate'`), `null` = unknown (older transcripts). */
export type CaptionType = "manual" | "auto" | "ai" | null;

/** Fields shared by a transcript and a succeeded batch item. */
export interface TranscriptFields {
  video_id: string;
  /** The caption track actually returned. */
  language_code: string;
  /** What was asked for. Differs from `language_code` when YouTube didn't have that language. */
  requested_language: string;
  /**
   * The language spoken in the video. Another code than `language_code` means
   * the text is a dub or a translation. Absent when YouTube does not say, or
   * when the choice of captions did not depend on it.
   */
  original_language?: string;
  /**
   * Present only when the text is automatic captions and the video has them in
   * other languages too, e.g. ['en', 'ko']: it is then probably dubbed.
   */
  automatic_caption_languages?: string[];
  caption_type: CaptionType;
  title: string;
  author_name: string;
  author_url: string;
  thumbnail_url: string;
  transcript: string;
  word_count: number;
  /** ISO 8601 time the transcript was fetched from YouTube. */
  fetched_at: string | null;
  /** Per-line timing. Present only when the request set `timestamps: true`. */
  segments?: Segment[];
  /** Always 'ai'. Present only on AI transcripts. */
  source?: "ai";
  /** Video length in seconds. Present only on AI transcripts; the cost is based on it. */
  duration_seconds?: number;
}

export interface TranscriptData extends TranscriptFields {
  /** `true` when served from the stored copy rather than fetched from YouTube just now. Absent on AI transcripts. */
  cached?: boolean;
  /** The language passed in `translate`. Present only when it was used; `language_code` stays the source track. */
  translated_to?: string;
}

// ---------------------------------------------------------------------------
// GET /transcript/languages (1 credit)
// ---------------------------------------------------------------------------

export interface GetTranscriptLanguagesParams {
  /** YouTube video URL (full or short) or an 11-character video ID. */
  v: string;
}

export interface TranscriptLanguage {
  language_code: string;
  /** YouTube's display name, e.g. "English (auto-generated)". */
  name: string;
  caption_type: "manual" | "auto";
}

export interface TranscriptLanguagesData {
  video_id: string;
  /** What `getTranscript` returns with no `language`; `null` when the video has no captions. */
  default_language_code: string | null;
  /** One per language and caption type. Empty when the video has captions turned off. */
  languages: TranscriptLanguage[];
}

// ---------------------------------------------------------------------------
// POST /batch, GET /batch
// ---------------------------------------------------------------------------

export interface CreateBatchParams {
  /** 1-100 video URLs or 11-character IDs. Duplicates are fetched once. */
  videos: string[];
  /** Caption language code for every video, or 'original' for the language spoken in each. Defaults to 'en'. */
  language?: string;
  /** Include per-line `segments` in the results. */
  timestamps?: boolean;
  /** Public https URL (port 443) that receives a signed `batch.completed` POST. See `verifyWebhookSignature`. */
  webhookUrl?: string;
  /** Sent as the `Idempotency-Key` header: a retry with the same key returns the original batch. */
  idempotencyKey?: string;
}

export interface GetBatchParams {
  /** The `batch_id` from `createBatch`. */
  id: string;
  /** Items to skip. Defaults to 0. */
  offset?: number;
  /** Items per page, 1-50. Defaults to 20. */
  limit?: number;
}

export interface WaitForBatchOptions {
  /** Milliseconds between status checks. Defaults to 3000. */
  pollIntervalMs?: number;
  /** Give up after this many milliseconds. Defaults to 900000 (15 minutes). */
  timeoutMs?: number;
  /** Items fetched per request once complete, 1-50. Defaults to 50. */
  pageSize?: number;
}

export type BatchStatus = "queued" | "processing" | "completed";

/** One video in a batch: succeeded items carry the transcript fields, failed ones an `error_code`. */
export interface BatchItem extends Partial<TranscriptFields> {
  /** Index in the submitted `videos` list (after de-duplication). */
  position: number;
  video_id: string;
  status: "pending" | "succeeded" | "failed";
  /** `true` when this video used a credit. */
  charged: boolean;
  /** e.g. `TRANSCRIPT_DISABLED`, `VIDEO_UNAVAILABLE`, `PAYMENT_REQUIRED`. */
  error_code?: string;
}

export interface BatchData {
  batch_id: string;
  status: BatchStatus;
  language: string;
  timestamps: boolean;
  total: number;
  succeeded: number;
  failed: number;
  pending: number;
  webhook_status: "none" | "pending" | "delivered" | "failed";
  created_at: string;
  completed_at: string | null;
  results_url: string;
  /** `createBatch` only, and only when `webhookUrl` was given. Shown once. */
  webhook_secret?: string;
  /** `createBatch`: `true` when the Idempotency-Key matched an earlier batch. */
  idempotent_replay?: boolean;
  /** `getBatch` / `waitForBatch`. */
  credits_charged?: number;
  /** `getBatch`: one page. `waitForBatch`: every item. */
  items?: BatchItem[];
  /** `getBatch`: offset of the next page, `null` on the last one. */
  next_offset?: number | null;
}

// ---------------------------------------------------------------------------
// GET /search
// ---------------------------------------------------------------------------

export interface SearchParams {
  /** Search query. Required unless `pageToken` is set. */
  q?: string;
  /** Opaque continuation token from a previous response. */
  pageToken?: string;
  /** Restrict results to one kind. Defaults to 'video'. */
  type?: "video" | "channel";
  /** Two-letter region code, e.g. 'us'. */
  country?: string;
  /** Result language hint, e.g. 'en'. */
  language?: string;
  /** Max results for this page. */
  limit?: number;
}

export interface VideoResult {
  title: string;
  videoId: string;
  channel?: {
    name?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface ChannelResult {
  title?: string;
  channelId?: string;
  [key: string]: unknown;
}

/** @deprecated The API never returns `pagination`; use `SearchData.continuation_token`. Kept for type compatibility. */
export interface SearchPagination {
  next_page_token?: string;
  [key: string]: unknown;
}

export interface SearchData {
  query?: string;
  video_results?: VideoResult[];
  channel_results?: ChannelResult[];
  /** Pass back as `pageToken` for the next page. Missing or null when there are no more pages. */
  continuation_token?: string | null;
  /** @deprecated Never returned by the API; use `continuation_token`. */
  pagination?: SearchPagination;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /resolve (1 credit)
// ---------------------------------------------------------------------------

export interface ResolveChannelParams {
  /** Channel @handle, channel URL, or UC... id. */
  handle: string;
}

export interface ResolveChannelData {
  channel_id: string;
  title: string;
  handle: string;
  resolved_via: string;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /playlist
// ---------------------------------------------------------------------------

export interface GetPlaylistParams {
  /** Playlist ID or URL. Required unless `continuation` is set. */
  list?: string;
  /** Opaque continuation token from a previous response. */
  continuation?: string;
}

export interface PlaylistVideo {
  position: number;
  id: string;
  title: string;
  channel?: {
    name?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface PlaylistData {
  playlist_id: string;
  title: string;
  videos: PlaylistVideo[];
  has_more: boolean;
  continuation_token?: string;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /channel/latest (1 credit)
// ---------------------------------------------------------------------------

export interface GetChannelLatestParams {
  /** Channel @handle, channel URL, or UC... id. */
  channel: string;
}

/**
 * Field set is passed through from upstream and may grow over time -
 * treat as loosely typed, per the API's own OpenAPI spec.
 */
export type ChannelLatestData = Record<string, unknown>;

// ---------------------------------------------------------------------------
// GET /channel/search
// ---------------------------------------------------------------------------

export interface SearchChannelParams {
  /** Channel @handle, URL, or UC... id. Required unless `continuation` is set. */
  channel?: string;
  /** Query to search within the channel. Required unless `continuation` is set. */
  q?: string;
  /** Opaque continuation token from a previous response. */
  continuation?: string;
}

export interface ChannelVideo {
  id: string;
  title: string;
  length?: string;
  published_time?: string;
  thumbnail?: string;
  [key: string]: unknown;
}

export interface ChannelVideosData {
  videos: ChannelVideo[];
  has_more: boolean;
  continuation_token?: string;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /channel/videos
// ---------------------------------------------------------------------------

/** Shared by the paged channel lists: `channel` for a first page, `continuation` for the next. */
export interface ChannelPageParams {
  /** Channel @handle, URL, or UC... id. Required unless `continuation` is set. */
  channel?: string;
  /** Opaque continuation token from a previous response. */
  continuation?: string;
}

/** `streams` is the channel's Live tab. */
export type ChannelVideosTab = "videos" | "shorts" | "streams";

export type ChannelVideosSort = "latest" | "popular" | "oldest";

export interface ListChannelVideosParams extends ChannelPageParams {
  /** Which list to read. Defaults to 'videos'. First page only: a continuation already carries it. */
  tab?: ChannelVideosTab;
  /** Order of the list. Defaults to 'latest'. First page only: a continuation already carries it. */
  sort?: ChannelVideosSort;
}

// ---------------------------------------------------------------------------
// GET /channel/playlists (1 credit)
// ---------------------------------------------------------------------------

export type ListChannelPlaylistsParams = ChannelPageParams;

export interface ChannelPlaylist {
  position?: number;
  /** Pass to `getPlaylist` as `list` to read its videos. */
  id: string;
  title: string;
  link?: string;
  type?: string;
  video_count_text?: string;
  video_count?: number;
  thumbnail?: string;
  [key: string]: unknown;
}

export interface ChannelPlaylistsData {
  playlists: ChannelPlaylist[];
  has_more: boolean;
  continuation_token?: string | null;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /channel/posts (1 credit)
// ---------------------------------------------------------------------------

export type ListChannelPostsParams = ChannelPageParams;

export interface ChannelPost {
  position?: number;
  id: string;
  url?: string;
  text?: string;
  links?: string[];
  published_time?: string;
  /** As shown by YouTube, e.g. "12K". */
  likes?: string;
  comments?: string;
  /** The post's image, video or poll, when it has one. */
  attachment?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ChannelPostsData {
  posts: ChannelPost[];
  has_more: boolean;
  continuation_token?: string | null;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /channel/banner (1 credit)
// ---------------------------------------------------------------------------

export interface GetChannelBannerParams {
  /** Channel @handle, URL, or UC... id. */
  channel: string;
}

export interface ChannelBannerSize {
  url: string;
  width?: number;
  height?: number;
}

export interface ChannelBannerData {
  channel_id: string;
  handle?: string;
  title?: string;
  avatar?: string;
  /** `false` for a channel with no banner; `banner` is then absent. */
  has_banner: boolean;
  banner?: {
    original?: string;
    largest?: string;
    sizes?: ChannelBannerSize[];
  };
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /channel/about (1 credit)
// ---------------------------------------------------------------------------

export interface GetChannelAboutParams {
  /** Channel @handle, URL, or UC... id. */
  channel: string;
}

export interface ChannelLink {
  title: string;
  url: string;
}

export interface ChannelAboutData {
  channel_id: string;
  /** "@mkbhd", or empty when the channel has no handle. */
  handle: string;
  /** Subscriber count as a number (YouTube rounds it, e.g. 21500000). null when hidden. */
  subscribers: number | null;
  /** Exact lifetime views. null when hidden. */
  total_views: number | null;
  /** Exact number of videos. null when hidden. */
  videos: number | null;
  /** Join date as YYYY-MM-DD, as YouTube shows it in UTC. null when it could not be read. */
  joined_date: string | null;
  /** The join date as YouTube wrote it, e.g. "Joined Mar 21, 2008". */
  joined_text: string;
  /** Country name as YouTube shows it, e.g. "United States". Empty when the channel set none. */
  country: string;
  /** The links on the About panel. */
  links: ChannelLink[];
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /channel/history (1 credit)
// ---------------------------------------------------------------------------

export interface GetChannelHistoryParams {
  /** Channel @handle, URL, or UC... id. */
  channel: string;
  /** How many days back to return, 1-3650. Defaults to 365 server-side. */
  days?: number;
}

export interface ChannelHistoryPoint {
  /** UTC day, YYYY-MM-DD. */
  date: string;
  subscribers: number | null;
  total_views: number | null;
  videos: number | null;
}

export interface ChannelHistoryData {
  channel_id: string;
  /** First day (YYYY-MM-DD, UTC) with numbers. null only when no numbers are recorded. */
  tracking_since: string | null;
  /**
   * One point per UTC day, oldest first. For a channel not tracked before,
   * this call records today's numbers as the first point; a point is added
   * each day from then on.
   */
  points: ChannelHistoryPoint[];
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /video/related (1 credit)
// ---------------------------------------------------------------------------

export interface GetRelatedVideosParams {
  /** YouTube video URL (full or short) or an 11-character video ID. */
  v: string;
}

export interface RelatedVideo {
  position?: number;
  id: string;
  title: string;
  link?: string;
  channel?: {
    name?: string;
    [key: string]: unknown;
  };
  views?: string;
  published_time?: string;
  length?: string;
  thumbnail?: string;
  [key: string]: unknown;
}

export interface RelatedVideosData {
  video_id: string;
  related: RelatedVideo[];
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /video/dislikes (1 credit)
// ---------------------------------------------------------------------------

export interface GetVideoDislikesParams {
  /** YouTube video URL (full or short) or an 11-character video ID. */
  v: string;
}

/** YouTube no longer publishes dislikes, so every number here is an estimate. */
export interface VideoDislikesData {
  video_id: string;
  likes: number;
  dislikes: number;
  /** Estimated star rating out of 5. */
  rating?: number;
  view_count?: number;
  /** Likes and dislikes as reported by the estimate source's own users. */
  raw_likes?: number;
  raw_dislikes?: number;
  deleted?: boolean;
  /** Always `true`. */
  estimated: boolean;
  source?: string;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /video (1 credit)
// ---------------------------------------------------------------------------

export interface GetVideoDetailsParams {
  /** YouTube video URL (full or short) or an 11-character video ID. */
  v: string;
}

export interface VideoThumbnail {
  url: string;
  width?: number;
  height?: number;
}

export interface VideoDetailsData {
  video_id: string;
  title: string;
  description?: string;
  channel?: {
    id?: string;
    name?: string;
    /** Rounded label as YouTube shows it, e.g. "4.56M subscribers". */
    subscribers?: string;
    thumbnail?: string;
    [key: string]: unknown;
  };
  /** Exact view count as a digit string, e.g. "1840125263". */
  views?: string;
  /** Rounded label as YouTube shows it, e.g. "19M". */
  likes?: string;
  /** As YouTube shows it, e.g. "Oct 24, 2009". */
  upload_date?: string;
  /** Length in seconds. */
  duration?: number;
  duration_formatted?: string;
  thumbnails?: VideoThumbnail[];
  is_live?: boolean;
  is_private?: boolean;
  /** The video's tags. */
  keywords?: string[];
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /video/comments (1 credit per page)
// ---------------------------------------------------------------------------

export interface GetVideoCommentsParams {
  /** YouTube video URL (full or short) or an 11-character video ID. Required on every page. */
  v: string;
  /**
   * `continuation_token` from the previous page. Sent together with `v`
   * (it does not replace it). Expires after 24 hours.
   */
  continuation?: string;
}

export interface VideoComment {
  comment_id: string;
  link?: string;
  /** The commenter. */
  channel?: {
    id?: string;
    handle?: string;
    link?: string;
    thumbnail?: string;
    [key: string]: unknown;
  };
  /** Relative, as YouTube shows it, e.g. "7 years ago (edited)". */
  published_date?: string;
  text: string;
  /** Rounded label, e.g. "73K". */
  likes?: string;
  /** Number of replies. */
  replies?: number;
  /** Present when the comment has replies. Pass it as `continuation`, with the same `v`, to read the first ones (up to 10). */
  replies_next_page_token?: string;
  [key: string]: unknown;
}

export interface VideoCommentsData {
  video_id: string;
  comments: VideoComment[];
  has_more: boolean;
  continuation_token?: string | null;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /tiktok/transcript (1 credit)
// ---------------------------------------------------------------------------

export interface GetTikTokTranscriptParams {
  /** TikTok video URL, short link (vm.tiktok.com/...), or numeric video ID. */
  url: string;
}

/** One TikTok caption line. Unlike `Segment`, there is no `duration`. */
export interface TikTokSegment {
  /** Start time in seconds. */
  start: number;
  text: string;
}

export interface TikTokTranscriptData {
  video_id: string;
  /** The creator's username, without the @. */
  author: string;
  /** The video's caption text, cut to 500 characters. */
  description: string;
  /** Caption language, e.g. "eng-US". */
  language: string;
  /** True when TikTok generated the captions from speech. */
  auto_generated: boolean;
  segments: TikTokSegment[];
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// POST /files/transcribe, GET /files/transcript, GET /files
// ---------------------------------------------------------------------------

export interface TranscribeFileParams {
  /** Direct https link to an audio or video file (not a web page, not a YouTube link). */
  url: string;
  /** Up to 200 characters. Defaults to the file name in the link. */
  title?: string;
  /** Language code spoken in the file, e.g. 'en'. Detected when left out. */
  language?: string;
  /**
   * A Zapier callback address (https://hooks.zapier.com/... only). The
   * finished or failed record is POSTed there once, in the same shape as
   * `getFileTranscript`. Sent as `callback_url`.
   */
  callbackUrl?: string;
}

/**
 * `awaiting_upload` and `uploading` only appear on files uploaded from the
 * website or the MCP connector; a link from `transcribeFile` starts at `queued`.
 */
export type FileTranscriptStatus = "awaiting_upload" | "uploading" | "queued" | "running" | "done" | "failed";

export interface TranscribeFileData {
  transcript_id: string;
  /** Always 'queued' when the job is accepted. */
  status: FileTranscriptStatus;
  [key: string]: unknown;
}

/** How `text` is laid out: plain text (default), timestamped lines, SRT or WebVTT. */
export type FileTranscriptFormat = "text" | "timestamps" | "srt" | "vtt";

export interface GetFileTranscriptParams {
  /** The `transcript_id` from `transcribeFile`. */
  id: string;
  /** Defaults to 'text'. Only sent when set. */
  format?: FileTranscriptFormat;
}

/** Why a file transcript failed, e.g. `NO_SPEECH`, `TOO_LONG` or `BAD_LINK`. */
export interface FileTranscriptError {
  code: string;
  message: string;
}

/** One file transcript. Every field is always present; empty ones are `null`. */
export interface FileTranscript {
  transcript_id: string;
  status: FileTranscriptStatus;
  /** What an unfinished job is doing, e.g. "being transcribed". `null` once done or failed. */
  status_text: string | null;
  /** 'link' for `transcribeFile`, 'upload' for a file uploaded on the website or through the MCP connector. */
  source: "upload" | "link";
  title: string | null;
  /** Language of the transcript, `null` until it is known. */
  language: string | null;
  /** Audio length in seconds, `null` until it is known. */
  duration_seconds: number | null;
  /** 0 until the transcript is finished, and 0 for a failed one. */
  credits_charged: number;
  created_at: string;
  finished_at: string | null;
  /** Set only when `status` is 'failed'. */
  error: FileTranscriptError | null;
  /** The whole transcript once `status` is 'done', otherwise `null`. */
  text: string | null;
  [key: string]: unknown;
}

export interface ListFileTranscriptsParams {
  /** 'done': finished transcripts only, most recently finished first. Left out: every transcript, newest first. */
  status?: "done";
  /** 1-100, or at most 10 with `includeText`. Defaults to 20 (10 with `includeText`). */
  limit?: number;
  /** Add each transcript's `text`. Needs `status: 'done'`. Sent as `include_text`, only when `true`. */
  includeText?: boolean;
}

export interface FileTranscriptsData {
  transcripts: FileTranscript[];
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GET /credits (free)
// ---------------------------------------------------------------------------

export interface CreditsData {
  /** Unused credits from this billing period's plan allowance. Resets on renewal. */
  plan_credits_left: number;
  /** Unused credits from purchased top-up batches. Spent only once plan_credits_left reaches 0. */
  topup_credits_left: number;
  /** plan_credits_left + topup_credits_left - check this, not plan_credits_left alone, for the real spendable balance. */
  total_credits_left: number;
  /** The key owner's plan slug, e.g. "free", "monthly", "starter" or "lifetime". New plans can appear, so don't treat this as a closed list. */
  plan: string;
  rate_limit_per_minute: number;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// POST /signup, POST /signup/verify (free, no key required)
// ---------------------------------------------------------------------------

export interface SignupResponse {
  success: true;
  message: string;
}

export interface VerifySignupResponse {
  success: true;
  api_key: string;
}

// ---------------------------------------------------------------------------
// Client config
// ---------------------------------------------------------------------------

export interface GetYouTubeTranscriptOptions {
  /** Your API key, e.g. `sk_live_...`. Create one at https://getyoutubetranscript.com/dashboard, or call `signup()` then `verifySignup()` to create an account and key by email. */
  apiKey: string;
  /** Override the API base URL. Defaults to `https://getyoutubetranscript.com/api/v1`. */
  baseUrl?: string;
  /** Override the fetch implementation (mainly for testing). Defaults to global `fetch`. */
  fetch?: typeof fetch;
}
