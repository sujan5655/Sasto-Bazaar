const KEY = "recently_viewed_ids";
const MAX = 12;

export const getRecentlyViewed = (): number[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
};

/** Move a product to the front of the recently-viewed list. */
export const trackProductView = (id: number) => {
  try {
    const next = [id, ...getRecentlyViewed().filter((x) => x !== id)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage unavailable – recently viewed simply won't persist
  }
};

export const clearRecentlyViewed = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
};
