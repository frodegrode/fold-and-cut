// localStorage kan saknas eller kasta (t.ex. i inbäddade vyer); appen ska fungera ändå.
export const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* ignoreras */
    }
  },
};
