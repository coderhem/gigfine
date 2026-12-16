import api from "./axios.js";
import { API_BASE_URL, MEDIA_BASE_URL, authHeader } from "./config.js";

// Business panel "Mentions" (2026-12-16; same API as the app's Mentions tab): Home feed posts and
// comments that @mention this business, have it as their company (e.g. Pathao) or write its name
// without @. User-Service KG "feed mentions".
const FEED = `${API_BASE_URL}/api/v1/feed`;

export const MENTIONS_PAGE_SIZE = 20;

// MentionItemDto[]: { id, kind AT|COMPANY|NAME, postId, commentId?, writerName, text?, createdAt,
// seen, replied, post: FeedPostDto }
export async function getMentions(page = 0) {
  const res = await api.get(`${FEED}/mentions`, {
    params: { page, size: MENTIONS_PAGE_SIZE },
    headers: authHeader(),
  });
  return Array.isArray(res.data) ? res.data : [];
}

export async function getUnseenMentions() {
  const res = await api.get(`${FEED}/mentions/unseen-count`, { headers: authHeader() });
  return Number(res.data?.count ?? 0);
}

export async function markMentionsSeen() {
  await api.put(`${FEED}/mentions/seen`, null, { headers: authHeader() });
}

// Comments on the post (not replies), oldest first: context before answering
export async function getPostComments(postId) {
  const res = await api.get(`${FEED}/${postId}/comments`, {
    params: { top: true, size: 50 },
    headers: authHeader(),
  });
  return Array.isArray(res.data) ? res.data : [];
}

// The business answers as itself (its account has the blue tick, so its name shows ✓).
// parentId: answer a comment (shown under it, like the app's Reply); none = a comment on the post.
export async function replyOnPost(postId, text, parentId) {
  const res = await api.post(`${FEED}/${postId}/comments`, { text, parentId: parentId ?? null }, { headers: authHeader() });
  return res.data; // FeedCommentDto
}

// Public post photo / voice (Cloudflare media host, no token)
export const feedMediaUrl = (file) => `${MEDIA_BASE_URL}/api/v1/feed/media/${encodeURIComponent(file)}`;

// "@[Name](12)" tokens → "@Name" (the website draws no mention links)
export const plainMentions = (text) => (text ?? "").replace(/@\[([^\]\n]{1,80})\]\(\d{1,12}\)/g, (_, n) => `@${n.trim()}`);

export const MENTION_LABEL = (m) => {
  if (m.kind === "COMPANY") return "Post about your company";
  if (m.kind === "AT") return m.commentId ? "Mentioned you in a comment" : "Mentioned you in a post";
  return m.commentId ? "Named you in a comment" : "Named you in a post";
};
