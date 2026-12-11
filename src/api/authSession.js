import axios from "axios";
import { API_BASE_URL } from "./config.js";

// Login sessions in localStorage and automatic token refresh (2026-12-07).
//
// Login / sign-up answers carry { token, refreshToken, expiresIn }. When the access token is about to
// expire (or a call gets 401) we ask POST /api/v1/auth/refresh once for a new pair and send the call
// again. Several calls failing together share one refresh. A refused refresh (401) clears the refresh
// token, and the normal 401 handling (login page) takes over. Logins from before this have no
// refresh token and end when the token expires, as before.
//
// Tokens handed over between sites (gigfine.com → business. / rent. / admin. via #token=) come
// WITHOUT a refresh token on purpose: two sites rotating one refresh token would look like a stolen
// copy to the backend and end both sessions.

const KEYS = {
  user: { token: "token", refresh: "refreshToken" },
  admin: { token: "adminToken", refresh: "adminRefreshToken" },
};
const REFRESH_EARLY_MS = 2 * 60 * 1000;
const inflight = {};

const browser = () => typeof window !== "undefined";
const isAuthCall = (url = "") => url.includes("/api/v1/auth/");

// Saves a login answer ({ token, refreshToken? }). Without refreshToken an older one is removed.
export function saveAuth(data, kind = "user") {
  const k = KEYS[kind];
  localStorage.setItem(k.token, data.token);
  if (data.refreshToken) localStorage.setItem(k.refresh, data.refreshToken);
  else localStorage.removeItem(k.refresh);
}

// Logout: forgets the tokens and ends the session on the server (its refresh token stops working)
export function clearAuth(kind = "user") {
  const k = KEYS[kind];
  const refreshToken = localStorage.getItem(k.refresh);
  localStorage.removeItem(k.token);
  localStorage.removeItem(k.refresh);
  if (refreshToken) {
    axios.post(`${API_BASE_URL}/api/v1/auth/logout`, { refreshToken }).catch(() => {});
  }
}

// `exp` of a JWT in ms, or null
export function tokenExpiry(jwt) {
  try {
    const payload = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

// New access token, or null. One refresh per kind at a time.
export function refreshNow(kind = "user") {
  if (!inflight[kind]) {
    inflight[kind] = doRefresh(kind).finally(() => {
      inflight[kind] = null;
    });
  }
  return inflight[kind];
}

async function doRefresh(kind) {
  const k = KEYS[kind];
  const refreshToken = localStorage.getItem(k.refresh);
  if (!refreshToken) return null;
  try {
    const res = await axios.post(`${API_BASE_URL}/api/v1/auth/refresh`, { refreshToken });
    localStorage.setItem(k.token, res.data.token);
    if (res.data.refreshToken) localStorage.setItem(k.refresh, res.data.refreshToken);
    return res.data.token;
  } catch (error) {
    // Refused: the session is over (another tab may already have a newer pair, so compare first)
    if (error.response?.status === 401 && localStorage.getItem(k.refresh) === refreshToken) {
      localStorage.removeItem(k.refresh);
    }
    return null;
  }
}

// Current access token of a kind, refreshed first when it is about to expire (for fetch / file
// downloads that do not go through an axios instance with installRefresh)
export async function freshToken(kind = "user") {
  const k = KEYS[kind];
  const token = localStorage.getItem(k.token);
  if (!token || !localStorage.getItem(k.refresh)) return token;
  const expiry = tokenExpiry(token);
  if (expiry && Date.now() > expiry - REFRESH_EARLY_MS) return (await refreshNow(kind)) ?? token;
  return token;
}

const bearerOf = (config) => String(config.headers?.Authorization ?? "").replace(/^Bearer /, "");

function setBearer(config, token) {
  if (config.headers?.set) config.headers.set("Authorization", `Bearer ${token}`);
  else config.headers = { ...config.headers, Authorization: `Bearer ${token}` };
}

// Adds early refresh + "refresh and retry once on 401" to an axios instance. Call it BEFORE the
// instance's own 401 handler is added (response handlers run in the order they were added).
// ownsAllCalls: every call of this instance uses this kind's token (adminApi adds the header itself).
export function installRefresh(instance, kind = "user", { ownsAllCalls = false } = {}) {
  const k = KEYS[kind];

  instance.interceptors.request.use(async (config) => {
    if (!browser() || isAuthCall(config.url)) return config;
    const token = localStorage.getItem(k.token);
    const sent = bearerOf(config);
    const ours = sent ? sent === token : ownsAllCalls;
    if (!token || !ours || !localStorage.getItem(k.refresh)) return config;
    const expiry = tokenExpiry(token);
    if (expiry && Date.now() > expiry - REFRESH_EARLY_MS) {
      const fresh = await refreshNow(kind);
      if (fresh && sent) setBearer(config, fresh);
    }
    return config;
  });

  instance.interceptors.response.use(
    (response) => response,
    async (error) => {
      const config = error.config;
      if (!browser() || error.response?.status !== 401 || !config || config._refreshRetried || isAuthCall(config.url)) {
        throw error;
      }
      const token = localStorage.getItem(k.token);
      const sent = bearerOf(config);
      if (!token || !sent) throw error;
      // Another call refreshed meanwhile → use its token; else refresh now
      const next = sent !== token ? token : await refreshNow(kind);
      if (!next) throw error;
      config._refreshRetried = true;
      setBearer(config, next);
      return instance(config);
    },
  );
}

// Plain `axios.get(...)` calls with authHeader() all over src/api
if (browser()) installRefresh(axios, "user");
