// Browsers have no Keychain/Keystore equivalent, so the web build keeps the
// Supabase session in localStorage (also supabase-js's own web default).
// Falls back to memory when localStorage is missing or blocked: static
// rendering runs this in Node, and some private-browsing modes throw. In that
// case sign-in still works, but only until the page is closed.
const memory = new Map<string, string>();

export const sessionStorage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      return window.localStorage.getItem(key) ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      window.localStorage.setItem(key, value);
      memory.delete(key);
    } catch {
      memory.set(key, value);
    }
  },
  removeItem: async (key: string): Promise<void> => {
    memory.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Nothing persisted to remove.
    }
  },
};
