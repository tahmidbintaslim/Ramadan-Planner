// The duas the reader starred, kept on this device only. An entry is a dua id ("iftar") or an ayah reference ("2:201").
export const DUA_FAVOURITES_KEY = "rp_dua_favourites";
export const DUA_FAVOURITES_EVENT = "rp:dua-favourites";

/** Storage can be hand-edited or from another version: strings only. */
export function parseFavourites(raw: string | null): string[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function toggleFavourite(id: string): void {
  try {
    const list = parseFavourites(localStorage.getItem(DUA_FAVOURITES_KEY));
    localStorage.setItem(DUA_FAVOURITES_KEY, JSON.stringify(list.includes(id) ? list.filter((v) => v !== id) : [id, ...list]));
  } catch {
    return; // storage blocked or full: the star does not stick
  }
  window.dispatchEvent(new Event(DUA_FAVOURITES_EVENT));
}
