import axios from "axios";
import { API_BASE_URL } from "./config.js";
import { installRefresh, saveAuth } from "./authSession.js";
import { dropSession, googleAuth } from "./google.js";
import { notificationBody, notificationSearchParams } from "./notification.js";

export const ADMIN_ROLE = "ROLE_ADMIN";

// In `next dev` the admin panel is on the same server, so stay on the current origin
export const ADMIN_URL =
  process.env.NEXT_PUBLIC_ADMIN_URL ??
  (process.env.NODE_ENV === "development" ? "" : "https://admin.gigfine.com");

export const isAdmin = (user) => !!user?.roles?.includes(ADMIN_ROLE);

// Axios instance for admin panel calls — uses adminToken, not the user token
export const adminApi = axios.create({ baseURL: API_BASE_URL });

// First: refresh the admin token and retry once on 401 (before the handler below logs out)
installRefresh(adminApi, "admin", { ownsAllCalls: true });

adminApi.interceptors.request.use((config) => {
  const token = localStorage.getItem("adminToken");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

adminApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("adminToken");
      localStorage.removeItem("adminRefreshToken");
      window.location.href = "/admin/login";
    }
    return Promise.reject(error);
  },
);

// ---------- Auth ----------

export const adminLogin = async ({ phone, password }) => {
  const res = await axios.post(`${API_BASE_URL}/api/v1/auth/login`, {
    username: phone,
    password,
  });
  if (!isAdmin(res.data.user)) {
    throw new Error("This account does not have admin access.");
  }
  saveAuth(res.data, "admin");
  return res.data;
};

// "Continue with Google" on the admin login: only an admin account is kept
export const adminGoogleLogin = async (idToken) => {
  const data = await googleAuth(idToken);
  if (!isAdmin(data.user)) {
    dropSession(data);
    throw new Error("This Google account does not have admin access.");
  }
  saveAuth(data, "admin");
  return data;
};

// Validates a token handed over from the user site and stores it if it belongs to an admin
export const adminLoginWithToken = async (token) => {
  const res = await axios.get(`${API_BASE_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!isAdmin(res.data)) {
    throw new Error("This account does not have admin access.");
  }
  saveAuth({ token }, "admin"); // handed over: no refresh token (see authSession.js)
  return res.data;
};

// ---------- Users / Riders ----------

// Paged admin lists (backend: size max 20, newest first). page is 0-based.
// Reply: { content, page, size, totalElements, totalPages }
// role: "PASSENGER" | "RIDER" | "ADMIN" | "BUSINESS" | ... or empty for every user
// (Do not load every user at once: GET /api/v1/users is ~25 MB.)
const pageParams = ({ q, page, size, ...rest } = {}) => {
  const params = { page: page ?? 0, size: size ?? 20, ...rest };
  if (q?.trim()) params.q = q.trim();
  return params;
};

export const searchUsersAdmin = async ({ role, ...rest } = {}) =>
  (await adminApi.get("/api/v1/users/search", {
    params: pageParams(role ? { ...rest, role } : rest),
  })).data;

// Riders with vehicle / license and mobile; q also matches vehicle and license no.
export const searchRidersAdmin = async (opts = {}) =>
  (await adminApi.get("/api/v1/riders/search", { params: pageParams(opts) })).data;

export const deleteUser = async (id) =>
  (await adminApi.delete(`/api/v1/users/${id}`)).data;

// Change a user's name / email / mobile directly (no OTP / mail). Any of { name, email, mobile };
// a missing field keeps its value. 409 = taken by another account. Returns the user.
export const adminUpdateUser = async (id, data) =>
  (await adminApi.put(`/api/v1/users/${id}/admin`, data)).data;

// ---------- Reports ----------

// filters: { userId, status, mode, from, to } — from/to as "YYYY-MM-DD",
// mode "RIDER" | "PESSENGER" (the mode the reporter was in when reporting)
export const getReports = async ({ userId, status, mode, from, to } = {}) => {
  const params = {};
  if (userId) params.userId = userId;
  if (status) params.status = status;
  if (mode) params.mode = mode;
  if (from) params.from = `${from}T00:00:00`;
  if (to) params.to = `${to}T23:59:59`;
  return (await adminApi.get("/api/v1/reports", { params })).data;
};

// Same as getReportFileUrl in problem.js, but with the admin token.
// kind: "image" | "voice". Returns an object URL — revoke it when done.
export const getReportFileUrlAdmin = async (kind, fileName) => {
  const res = await adminApi.get(
    `/api/v1/reports/${kind}/${encodeURIComponent(fileName)}`,
    { responseType: "blob" },
  );
  return URL.createObjectURL(res.data);
};

export const updateReportStatus = async (reportId, status) =>
  (await adminApi.put(`/api/v1/reports/${reportId}/status`, { status })).data;

// "New" highlight (kept in Redis). Clears it for every admin.
export const markReportSeenAdmin = async (reportId) => {
  await adminApi.put(`/api/v1/reports/${reportId}/seen`);
};

export const markAllReportsSeenAdmin = async () => {
  await adminApi.put("/api/v1/reports/seen");
};

// businessUserId null takes the report back from the business
export const forwardReport = async (reportId, businessUserId) =>
  (await adminApi.put(`/api/v1/reports/${reportId}/forward`, { businessUserId })).data;

// ---------- Businesses ----------

// filters: { status, mobile, name, registrationNo, panNo, sortBy, direction } — all optional
export const searchBusinesses = async (filters = {}) => {
  const params = Object.fromEntries(
    Object.entries(filters).filter(([, v]) => v !== "" && v != null),
  );
  return (await adminApi.get("/api/v1/businesses", { params })).data;
};

// Map pin; both null clears it
export const updateBusinessLocation = async (userId, latitude, longitude) =>
  (await adminApi.put(`/api/v1/businesses/${userId}/location`, { latitude, longitude })).data;

// type: one of BUSINESS_TYPE_LABEL's keys (from a <select>), or null to clear it
export const updateBusinessType = async (userId, type) =>
  (await adminApi.put(`/api/v1/businesses/${userId}/type`, { type })).data;

// Vehicle rentals on / off for one business (any type). enabled true | false; null = default
// (garages on, other types off). Returns { businessId, rentalsEnabled, rentalsSetting }.
export const updateBusinessRentals = async (businessId, enabled) =>
  (
    await adminApi.put(`/api/v1/vehicle-rentals/admin/businesses/${businessId}`, null, {
      params: enabled == null ? {} : { enabled },
    })
  ).data;

// categoryIds: ids from getCategories(type); [] clears them. Each must fit the business type.
export const updateBusinessCategories = async (userId, categoryIds) =>
  (await adminApi.put(`/api/v1/businesses/${userId}/categories`, { categoryIds })).data;

// "APPROVED" gives the user ROLE_BUSINESS, "PENDING" takes it away
export const updateBusinessStatus = async (userId, status) =>
  (await adminApi.put(`/api/v1/businesses/${userId}/status`, { status })).data;

// ---------- Categories (sub-kinds of a business type: GARAGE -> Car, Bike; RIDE_SHARING -> Yango) ----------

// type: a BUSINESS_TYPE_LABEL key -> that type's categories + the ones for any type; empty = all
export const getCategories = async (type) =>
  (await adminApi.get("/api/v1/categories", { params: type ? { type } : {} })).data;

// data: { name, businessType } (businessType null = any type)
export const createCategory = async (data) => (await adminApi.post("/api/v1/categories", data)).data;

export const updateCategory = async (id, data) =>
  (await adminApi.put(`/api/v1/categories/${id}`, data)).data;

// Also takes it off every business that had it
export const deleteCategory = async (id) => {
  await adminApi.delete(`/api/v1/categories/${id}`);
};

// ---------- Collabs (ride-sharing business <-> garage business; ids are businesses.id) ----------

export const getCollabs = async () => (await adminApi.get("/api/v1/collabs")).data;

export const getCollabsByBusiness = async (businessId) =>
  (await adminApi.get(`/api/v1/collabs/business/${businessId}`)).data;

// data: { rideBusinessId, garageBusinessIds: [..], note? } -> one collab per garage (returns the list)
export const createCollabs = async (data) => (await adminApi.post("/api/v1/collabs", data)).data;

// Only the note can change
export const updateCollabNote = async (id, note) =>
  (await adminApi.put(`/api/v1/collabs/${id}`, { note })).data;

export const deleteCollab = async (id) => {
  await adminApi.delete(`/api/v1/collabs/${id}`);
};

// ---------- Parts catalogue (items garages put on bills) ----------

// { categories: [...], parts: [...] } — ACTIVE items only (what garages see)
export const getPartCatalogue = async () => (await adminApi.get("/api/v1/parts")).data;

// status: CUSTOM (garages' own items to review, default) | ACTIVE | HIDDEN | MERGED
export const getAdminParts = async (status = "CUSTOM") =>
  (await adminApi.get("/api/v1/parts/admin", { params: { status } })).data;

// data: { name, categoryId, vehicleTypes: ["BIKE",..] (empty = all), kind: PART|SERVICE, unit, aliases: [..] }
export const createPart = async (data) => (await adminApi.post("/api/v1/parts", data)).data;

// Same fields + status: ACTIVE approves a garage item / shows a hidden one, HIDDEN takes it out
export const updatePart = async (id, data) => (await adminApi.put(`/api/v1/parts/${id}`, data)).data;

// Garage item -> merged into a catalogue item (its name becomes another name of the target)
export const mergePart = async (id, targetId) =>
  (await adminApi.post(`/api/v1/parts/${id}/merge`, { targetId })).data;

// Garage items only (catalogue items are hidden instead)
export const deletePart = async (id) => {
  await adminApi.delete(`/api/v1/parts/${id}`);
};

export const getPartCategories = async () => (await adminApi.get("/api/v1/parts/categories")).data;

export const createPartCategory = async (data) =>
  (await adminApi.post("/api/v1/parts/categories", data)).data;

export const updatePartCategory = async (id, data) =>
  (await adminApi.put(`/api/v1/parts/categories/${id}`, data)).data;

// Registration certificate / PAN images. Returns an object URL — revoke it when done.
export const getBusinessDocUrlAdmin = async (fileName) => {
  const res = await adminApi.get(
    `/api/v1/users/image/${encodeURIComponent(fileName)}`,
    { responseType: "blob" },
  );
  return URL.createObjectURL(res.data);
};

// ---------- Roles ----------

// role: "admin" | "business" | "rider" | "passenger"
export const getUsersByRole = async (role) =>
  (await adminApi.get(`/api/v1/roles/${role}/users`)).data;

export const assignRole = async (mobile, role) =>
  (await adminApi.post("/api/v1/roles/assign", { mobile, role })).data;

// Removes every role and keeps only passenger. Pass { userId } or { mobile }.
export const removeRoles = async (target) =>
  (await adminApi.post("/api/v1/roles/remove", target)).data;

// ---------- Notifications ----------

// filters: { audience, q, from, to, sort } — see notificationSearchParams
export const getAdminNotifications = async (filters) =>
  (await adminApi.get("/api/v1/notifications/manage", {
    params: notificationSearchParams(filters),
  })).data;

export const createAdminNotification = async (data) =>
  (await adminApi.post("/api/v1/notifications", notificationBody(data))).data;

export const updateAdminNotification = async (id, data) =>
  (await adminApi.put(`/api/v1/notifications/${id}`, notificationBody(data))).data;

export const deleteAdminNotification = async (id) => {
  await adminApi.delete(`/api/v1/notifications/${id}`);
};

// ---------- Rentals (landlords + houses review) ----------

// status: "" | "PENDING" | "APPROVED" | "REJECTED"
export const getLandlords = async (status) =>
  (await adminApi.get("/api/v1/landlords", { params: status ? { status } : {} })).data;

// review: { status, note } — APPROVED gives the user ROLE_LANDLORD
export const reviewLandlord = async (userId, review) =>
  (await adminApi.put(`/api/v1/landlords/${userId}/status`, review)).data;

// Agents list other people's houses — same review, APPROVED gives ROLE_AGENT
export const getAgents = async (status) =>
  (await adminApi.get("/api/v1/agents", { params: status ? { status } : {} })).data;

export const reviewAgent = async (userId, review) =>
  (await adminApi.put(`/api/v1/agents/${userId}/status`, review)).data;

// filters: { status, userId } — oldest first
export const getHousesForReview = async ({ status, userId } = {}) => {
  const params = {};
  if (status) params.status = status;
  if (userId) params.userId = userId;
  return (await adminApi.get("/api/v1/houses", { params })).data;
};

// Rooms / flats the landlord posted under a house (admin may read any landlord's)
export const getHousePostsAdmin = async (userId, houseId) =>
  (await adminApi.get(`/api/v1/users/${userId}/houses/${houseId}/posts`)).data;

// A house can be APPROVED only after its landlord is
export const reviewHouse = async (houseId, review) =>
  (await adminApi.put(`/api/v1/houses/${houseId}/status`, review)).data;

// Every room / flat post. filters: { status, sort } — sort "rent:asc", "createdAt:desc" etc.
export const getAllPostsAdmin = async ({ status, sort } = {}) => {
  const params = {};
  if (status) params.status = status;
  if (sort) [params.sortBy, params.direction] = sort.split(":");
  return (await adminApi.get("/api/v1/rental-posts", { params })).data;
};

// status: "ACTIVE" | "RENTED" | "INACTIVE" — same endpoint the landlord uses
export const updatePostStatusAdmin = async (post, status) =>
  (await adminApi.put(`/api/v1/users/${post.landlordUserId}/houses/${post.houseId}/posts/${post.id}/status`, { status })).data;

// Field visit requests, newest first. status: "" | "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED"
export const getVisitRequestsAdmin = async (status) =>
  (await adminApi.get("/api/v1/visit-requests", { params: status ? { status } : {} })).data;

// adminNote is shown to the user
export const updateVisitRequestAdmin = async (id, status, adminNote) =>
  (await adminApi.put(`/api/v1/visit-requests/${id}/status`, { status, adminNote })).data;

export const getRentalMediaUrlAdmin = async (fileName) => {
  const res = await adminApi.get(`/api/v1/rentals/media/${encodeURIComponent(fileName)}`, {
    responseType: "blob",
  });
  return URL.createObjectURL(res.data);
};

export { NEXT_STATUSES } from "./problem.js";

// ---------- Garage help (breakdowns; the app's Garage tab) ----------

// status optional: OPEN | ACCEPTED | COMPLETED | CANCELLED | EXPIRED. Both sides' contact, radius, rating.
export const getGarageRequests = async (status) =>
  (await adminApi.get("/api/v1/garage-help/admin/requests", { params: status ? { status } : {} })).data;

// Every garage / workshop: pin, online now, rating, jobs done
export const getGarages = async () => (await adminApi.get("/api/v1/garage-help/admin/garages")).data;

// { OPEN, ACCEPTED, COMPLETED, CANCELLED, EXPIRED } counts
export const getGarageStats = async () => (await adminApi.get("/api/v1/garage-help/admin/stats")).data;

// Request photo / voice (needs the admin token): a blob: URL to show or play
export const getGarageMediaUrl = async (fileName) => {
  const res = await adminApi.get(`/api/v1/garage-help/media/${encodeURIComponent(fileName)}`, {
    responseType: "blob",
  });
  return URL.createObjectURL(res.data);
};

// Rider <-> garage chat history of one help request: Redis keeps it 7 days after the accept
// (the two sides see it for 1 day only). [{ id, senderId, kind TEXT|VOICE, text, voice, sentAt }]
export const getGarageChat = async (requestId) =>
  (await adminApi.get(`/api/v1/chats/admin/${requestId}/messages`)).data;

// A chat voice message (admin token) as a blob: URL to play
export const getChatVoiceUrl = async (fileName) => {
  const res = await adminApi.get(`/api/v1/chats/media/${encodeURIComponent(fileName)}`, { responseType: "blob" });
  return URL.createObjectURL(res.data);
};

// ---------- Account deletion requests (gigfine.com/delete-account) ----------

// [{ id, status NEW|DONE|REJECTED, name, phone, email, app, reason, adminNote, createdAt, closedAt,
//    matchedUserId, matchedUserName, matchedUserEmail, matchedUserMobile, accountExists }]
export const getAccountDeletionRequests = async (status) =>
  (await adminApi.get("/api/v1/account-deletion", { params: status ? { status } : {} })).data;

export const updateAccountDeletionStatus = async (id, status, adminNote) =>
  (await adminApi.put(`/api/v1/account-deletion/${id}/status`, { status, adminNote })).data;

// ---------- Verified (blue tick) profiles ----------

// [{ userId, name, photo, designation, organization, bio, facebookUrl, youtubeUrl, linkedinUrl, instagramUrl,
//    tiktokUrl, twitterUrl, websiteUrl, verified, followerCount, postCount, verifiedAt, status, adminNote,
//    updatedAt, email, mobile }]; status PENDING | VERIFIED | REJECTED | REVOKED, empty = all
export const getVerifiedProfiles = async (status) =>
  (await adminApi.get("/api/v1/verified/admin", { params: status ? { status } : {} })).data;

// null when the user has no profile yet (204)
export const getVerifiedProfile = async (userId) =>
  (await adminApi.get(`/api/v1/verified/admin/${userId}`)).data || null;

// Creates or edits; with status "VERIFIED" it also gives the blue tick
export const saveVerifiedProfile = async (userId, body) =>
  (await adminApi.put(`/api/v1/verified/admin/${userId}`, body)).data;

export const setVerifiedStatus = async (userId, status, adminNote) =>
  (await adminApi.put(`/api/v1/verified/admin/${userId}/status`, { status, adminNote })).data;

// The user's profile photo (shown with the blue tick); jpg / png under 5 MB
export const uploadUserPhotoAdmin = async (userId, file) => {
  const form = new FormData();
  form.append("file", file);
  return (await adminApi.post(`/api/v1/users/file/upload/${userId}`, form)).data;
};

// Any user's photo needs the token, so it is fetched as a blob. Revoke the URL when done.
export const getUserPhotoUrlAdmin = async (fileName) => {
  const res = await adminApi.get(`/api/v1/users/image/${encodeURIComponent(fileName)}`, { responseType: "blob" });
  return URL.createObjectURL(res.data);
};

// ---------- Market reports ----------

// filter OPEN (waiting) | REMOVED | ALL → [{ item, sellerMobile, sellerEmail, openReports, removedAt,
//   reports: [{ id, reason, note, reporterId, reporterName, createdAt, handled }] }]
export const getMarketReports = async (filter, page = 0, size = 20) =>
  (await adminApi.get("/api/v1/market/admin/reports", { params: { filter, page, size } })).data;

// Hidden from buyers; the seller sees the note
export const removeMarketItem = async (id, note) =>
  (await adminApi.put(`/api/v1/market/admin/items/${id}/remove`, { note })).data;

export const restoreMarketItem = async (id) =>
  (await adminApi.put(`/api/v1/market/admin/items/${id}/restore`)).data;

// Nothing wrong: the item stays, its reports are closed
export const dismissMarketReports = async (id) => adminApi.put(`/api/v1/market/admin/items/${id}/dismiss`);

export const deleteMarketItem = async (id) => adminApi.delete(`/api/v1/market/items/${id}`);
