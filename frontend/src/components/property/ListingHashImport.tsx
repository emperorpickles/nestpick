import { useState } from "react";
import { IMPORT_HASH_PREFIX } from "@/lib/listingBookmarklet";
import BrowserImport from "./BrowserImport";

/** Picks up listing data sent by the bookmarklet in the URL fragment and saves it. */
export default function ListingHashImport() {
  const [text, setText] = useState<string | null>(() => {
    if (!window.location.hash.startsWith(IMPORT_HASH_PREFIX)) return null;
    let data: string;
    try { data = decodeURIComponent(window.location.hash.slice(IMPORT_HASH_PREFIX.length)); } catch { data = ""; }
    // Drop the fragment so a reload doesn't import again.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    try { return JSON.stringify(JSON.parse(data), null, 2); } catch { return data; }
  });
  if (text === null) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div role="dialog" aria-modal="true" aria-label="Import listing" className="bg-white rounded-xl shadow-xl p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
        <h2 className="text-lg font-semibold mb-3">Importing listing…</h2>
        <BrowserImport initialText={text} autoSave onSaved={() => setText(null)} />
        <button onClick={() => setText(null)} className="mt-4 text-sm text-gray-500">Close</button>
      </div>
    </div>
  );
}
