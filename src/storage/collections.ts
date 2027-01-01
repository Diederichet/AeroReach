export interface Bookmark {
  airportId: number;
  ident: string;
  notes: string;
  tags: string[];
}
export interface Collection {
  id: string;
  name: string;
  notes: string;
  tags: string[];
  entries: Bookmark[];
}
export interface Collections {
  version: 1;
  collections: Collection[];
}
const key = "aeroreach.destination-collections.v1";
export const newCollection = (id: string, name: string): Collection => ({
  id,
  name,
  notes: "",
  tags: [],
  entries: [],
});
const annotated = (x: Collection | Bookmark) =>
  x &&
  typeof x.notes === "string" &&
  Array.isArray(x.tags) &&
  x.tags.every((t) => typeof t === "string");
export function readCollections(): Collections {
  const raw = localStorage.getItem(key);
  if (raw === null)
    return {
      version: 1,
      collections: [newCollection("bookmarks", "Bookmarks")],
    };
  try {
    const d = JSON.parse(raw) as Collections;
    if (
      d.version === 1 &&
      Array.isArray(d.collections) &&
      d.collections.every(
        (c) =>
          annotated(c) &&
          typeof c.id === "string" &&
          typeof c.name === "string" &&
          c.name.trim() &&
          Array.isArray(c.entries) &&
          c.entries.every(
            (b) =>
              annotated(b) &&
              Number.isSafeInteger(b.airportId) &&
              typeof b.ident === "string",
          ) &&
          new Set(c.entries.map((b) => b.airportId)).size === c.entries.length,
      ) &&
      new Set(d.collections.map((c) => c.id)).size === d.collections.length
    )
      return d;
  } catch {
    /* Preserve the original bytes. */
  }
  throw Error(
    "Destination collections cannot be read. No saved data has been changed.",
  );
}
export function editCollections(edit: (collections: Collection[]) => void) {
  const d = readCollections();
  edit(d.collections);
  if (
    d.collections.some((c) => !c.name.trim()) ||
    new Set(d.collections.map((c) => c.name.trim().toLowerCase())).size !==
      d.collections.length
  )
    throw Error("Choose a nonempty, unused collection name.");
  localStorage.setItem(key, JSON.stringify(d));
  return d;
}
export const tagList = (text: string) => [
  ...new Set(
    text
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  ),
];
