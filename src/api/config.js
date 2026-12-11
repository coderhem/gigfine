// Base URL of the User-Service backend (Spring Boot).
// In `next dev` it is empty so requests stay same-origin and go through the
// /api/v1 rewrite in next.config.ts (avoids CORS on localhost).
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "development" ? "" : "https://api.gigfine.com");

// Public photos (rental house / room photos and thumbnails) come through Cloudflare's CDN at
// media.gigfine.com, without a token. It only answers public image paths; private files (ID
// documents, profile, garage, chat) and videos stay on the API. Elsewhere it falls back to the API.
export const MEDIA_BASE_URL =
  process.env.NEXT_PUBLIC_MEDIA_URL ??
  (API_BASE_URL === "https://api.gigfine.com" ? "https://media.gigfine.com" : API_BASE_URL);

export function authHeader() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Backend errors look like { message } or { errors: { field: message } }
export function apiErrorMessage(error, fallback = "Something went wrong") {
  const data = error?.response?.data;
  if (!data) return error?.message || fallback;
  if (typeof data === "string") return data;
  if (data.message) return data.message;
  if (data.errors) return Object.values(data.errors).join(", ");
  return fallback;
}

// Token refresh for every axios call (see authSession.js). Imported here because every API module
// imports this file; authSession.js reads API_BASE_URL only when it runs, so the cycle is fine.
import "./authSession.js";
