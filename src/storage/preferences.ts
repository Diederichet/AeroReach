const key = "aeroreach.departure.v1";
export function readDeparture() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function saveDeparture(ident: string) {
  try {
    localStorage.setItem(key, ident);
  } catch {
    /* Storage is optional in private browsers. */
  }
}
