import { useState } from "react";
import {
  newCollection,
  tagList,
  type Collection,
} from "../storage/collections";
import type { Airport } from "../domain/models";
export type Mutate = (fn: (collections: Collection[]) => void) => boolean;
export function CollectionEditor({
  all,
  active,
  choose,
  mutate,
  airports,
  open,
  append,
}: {
  all: Collection[];
  active: Collection | undefined;
  choose: (id: string) => void;
  mutate: Mutate;
  airports: Airport[];
  open: (a: Airport) => void;
  append: (a: Airport) => void;
}) {
  const [name, setName] = useState("");
  function update(id: string, edit: (c: Collection) => void) {
    mutate((list) => {
      const c = list.find((x) => x.id === id);
      if (!c) throw Error("Collection no longer exists.");
      edit(c);
    });
  }
  return (
    <section className="panel content">
      <h2>Destination collections</h2>
      <p>
        Private to this browser. Notes and tags are yours, not airport service
        or attraction data.
      </p>
      <div className="inputs">
        <label>
          Active collection
          <select
            value={active?.id ?? ""}
            onChange={(e) => choose(e.target.value)}
          >
            {!all.length && <option value="">No collections</option>}
            {all.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          New collection name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      </div>
      <button
        disabled={!name.trim()}
        onClick={() => {
          const id = crypto.randomUUID();
          if (!mutate((list) => list.push(newCollection(id, name.trim()))))
            return;
          choose(id);
          setName("");
        }}
      >
        Create collection
      </button>
      {active && (
        <div key={active.id}>
          <details>
            <summary>Edit collection</summary>
            <form
              className="inputs"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                update(active.id, (c) => {
                  c.name = String(f.get("name")).trim();
                  c.notes = String(f.get("notes"));
                  c.tags = tagList(String(f.get("tags")));
                });
              }}
            >
              <label>
                Collection name
                <input required name="name" defaultValue={active.name} />
              </label>
              <label>
                Collection notes
                <textarea name="notes" defaultValue={active.notes} />
              </label>
              <label>
                Collection tags (comma-separated)
                <input name="tags" defaultValue={active.tags.join(", ")} />
              </label>
              <button>Save collection details</button>
            </form>
          </details>
          <div className="trip-actions">
            <button
              onClick={() => {
                const url = URL.createObjectURL(
                  new Blob(
                    [
                      JSON.stringify(
                        { version: 1, collections: [active] },
                        null,
                        2,
                      ),
                    ],
                    { type: "application/json" },
                  ),
                );
                const a = document.createElement("a");
                a.href = url;
                a.download = "aeroreach-collection.json";
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              Export collection JSON
            </button>
            <button
              onClick={() => {
                if (
                  window.confirm(
                    "Delete collection " + active.name + " and its bookmarks?",
                  )
                )
                  mutate((list) => {
                    const i = list.findIndex((c) => c.id === active.id);
                    if (i >= 0) list.splice(i, 1);
                  });
              }}
            >
              Delete collection
            </button>
          </div>
          {!active.entries.length && (
            <p>
              No bookmarks yet. Select an airport in the results to save it
              here.
            </p>
          )}
          {active.entries.map((b) => {
            const a = airports.find((a) => a.id === b.airportId);
            return (
              <details key={b.airportId}>
                <summary>
                  {a
                    ? a.ident + " · " + a.name
                    : b.ident + " (not in snapshot)"}
                </summary>
                <form
                  className="inputs"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    update(active.id, (c) => {
                      const entry = c.entries.find(
                        (x) => x.airportId === b.airportId,
                      );
                      if (!entry) throw Error("Bookmark no longer exists.");
                      entry.notes = String(f.get("notes"));
                      entry.tags = tagList(String(f.get("tags")));
                    });
                  }}
                >
                  <label>
                    Bookmark notes
                    <textarea name="notes" defaultValue={b.notes} />
                  </label>
                  <label>
                    Bookmark tags (comma-separated)
                    <input name="tags" defaultValue={b.tags.join(", ")} />
                  </label>
                  <button>Save bookmark details</button>
                </form>
                <div className="trip-actions">
                  <button disabled={!a} onClick={() => a && open(a)}>
                    Start new trip here as destination
                  </button>
                  <button disabled={!a} onClick={() => a && append(a)}>
                    Append to open itinerary
                  </button>
                  <button
                    onClick={() =>
                      update(active.id, (c) => {
                        c.entries = c.entries.filter(
                          (x) => x.airportId !== b.airportId,
                        );
                      })
                    }
                  >
                    Remove bookmark
                  </button>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </section>
  );
}
