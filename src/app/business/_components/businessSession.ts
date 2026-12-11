// Business panel: the profile refresh (and "my business") is done once per page load, not on every
// menu click. Each panel page used to call GET /users/me (and /business) on mount and show a
// full-page spinner until it came back. Kept in module memory: a full reload or another user starts
// again. A just-approved business still gets its new role on the first page it opens.

type WithId = { userId?: number } | null | undefined;

let freshFor: number | null = null;
const businessOf = new Map<number, unknown>();

// The profile of this user was already refreshed during this page load
export const profileFresh = (user: WithId) => user?.userId != null && freshFor === user.userId;

export const markProfileFresh = (user: WithId) => {
  freshFor = user?.userId ?? null;
};

// undefined = not loaded yet; null = no business
export const cachedBusiness = <T>(user: WithId): T | null | undefined =>
  user?.userId != null && businessOf.has(user.userId) ? (businessOf.get(user.userId) as T | null) : undefined;

export const cacheBusiness = (userId: number, business: unknown) => {
  businessOf.set(userId, business ?? null);
};

// Logout: the next login checks again
export const clearBusinessSession = () => {
  freshFor = null;
  businessOf.clear();
};
