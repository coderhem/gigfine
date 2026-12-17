import { cache } from "react";

// A public Home feed post for the share page (gigfine.com/p/<id>, 2026-12-17). Read on the server
// from the public API (GET /api/v1/feed/{id}, no login), cached for a minute. null = gone / bad id.

export type SharedPost = {
  id: number;
  text?: string | null;
  company?: string | null;
  service?: string | null;
  image?: string | null; // the first photo
  images?: string[]; // every photo (2026-12-17)
  video?: SharedVideo | null; // Cloudflare R2, video.gigfine.com (2026-12-17)
  voice?: string | null;
  createdAt?: string;
  supportCount?: number;
  commentCount?: number;
  verifiedAuthor?: { name?: string; designation?: string | null; organization?: string | null } | null;
};

export type SharedVideo = { url: string; thumbUrl?: string | null; durationMs?: number; width?: number; height?: number };

// Server side: the browser-only "" (dev rewrite) does not work here
const API = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "https://api.gigfine.com").replace(/\/$/, "");
const MEDIA = (process.env.NEXT_PUBLIC_MEDIA_URL || (API === "https://api.gigfine.com" ? "https://media.gigfine.com" : API)).replace(/\/$/, "");

export const PLAY_URL = "https://play.google.com/store/apps/details?id=com.gigfine.app";

export const getSharedPost = cache(async (id: string): Promise<SharedPost | null> => {
  if (!/^\d{1,12}$/.test(id)) return null;
  try {
    const res = await fetch(`${API}/api/v1/feed/${id}`, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    return (await res.json()) as SharedPost;
  } catch {
    return null;
  }
});

export const postPhotoUrl = (file: string) => `${MEDIA}/api/v1/feed/media/${encodeURIComponent(file)}`;

// "@[Name](12)" → "@Name"
export const plainText = (text?: string | null) =>
  (text ?? "").replace(/@\[([^\]\n]{1,80})\]\(\d{1,12}\)/g, (_, n: string) => `@${n.trim()}`).trim();

// Every photo; older API answers have only `image`
export const postImages = (p: SharedPost) => (p.images?.length ? p.images : p.image ? [p.image] : []);

// The picture for link previews: the first photo, else the video's poster frame
export const previewPhotoUrl = (p: SharedPost) => {
  const first = postImages(p)[0];
  return first ? postPhotoUrl(first) : p.video?.thumbUrl ?? null;
};

export const authorName = (p: SharedPost) => p.verifiedAuthor?.name || "GIGFINE user";

export const serviceLabel = (p: SharedPost) => (p.service === "delivery" ? "Delivery" : p.service ? "Ride" : null);

export function shortText(p: SharedPost, max = 160) {
  const t = plainText(p.text);
  if (!t) {
    if (p.video) return "A video shared on GIGFINE";
    const n = postImages(p).length;
    return n > 1 ? `${n} photos shared on GIGFINE` : n ? "A photo shared on GIGFINE" : "A voice note shared on GIGFINE";
  }
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
