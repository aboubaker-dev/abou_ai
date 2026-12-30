/** What survives a refresh and is forgotten when the tab or app is closed. */
export const tab = {
  get(key: string): string {
    try { return sessionStorage.getItem(`elbo.${key}`) ?? ''; } catch { return ''; }
  },
  set(key: string, value: string) {
    try { if (value) sessionStorage.setItem(`elbo.${key}`, value); else sessionStorage.removeItem(`elbo.${key}`); } catch { /* storage blocked: a refresh just starts fresh */ }
  },
};
