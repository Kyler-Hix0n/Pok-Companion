"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast } from "@/lib/client";

const CONDITIONS = ["M", "NM", "LP", "MP", "HP", "DMG"];
const VARIANT_LABEL: Record<string, string> = { normal: "Normal", reverse: "Reverse Holo", holo: "Holo", firstEdition: "1st Edition", wPromo: "W Promo" };

export function AddCardForm({ cardId, variants, binders, canWrite }: { cardId: string; variants: string[]; binders: string[]; canWrite: boolean }) {
  const router = useRouter();
  const opts = variants.length ? variants : ["normal"];
  const [variant, setVariant] = useState(opts[0]);
  const [condition, setCondition] = useState("NM");
  const [quantity, setQuantity] = useState(1);
  const [binder, setBinder] = useState("");
  const submit = async (wishlist: boolean) => {
    await api("POST", "/api/cards/collection", { card_id: cardId, variant, condition, quantity: wishlist ? 0 : quantity, wishlist, binder: binder || null });
    toast(wishlist ? "Added to wishlist" : "Added to collection");
    router.refresh();
  };
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); submit(false); }}>
      <div className="grid grid-cols-2 gap-2">
        <label><span className="label">Variant / finish</span>
          <select className="input" value={variant} onChange={(e) => setVariant(e.target.value)}>
            {opts.map((v) => <option key={v} value={v}>{VARIANT_LABEL[v] ?? v}</option>)}
          </select>
        </label>
        <label><span className="label">Condition</span>
          <select className="input" value={condition} onChange={(e) => setCondition(e.target.value)}>
            {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label><span className="label">Quantity</span><input className="input" type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} /></label>
        <label><span className="label">Binder</span>
          <input className="input" list="binders" value={binder} onChange={(e) => setBinder(e.target.value)} placeholder="e.g. Vintage" />
          <datalist id="binders">{binders.map((b) => <option key={b} value={b} />)}</datalist>
        </label>
      </div>
      {!variants.length && <p className="text-xs text-muted">Provider doesn&apos;t list variants for this card; recorded as Normal.</p>}
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" disabled={!canWrite}>Add to collection</button>
        <button type="button" className="btn" disabled={!canWrite} onClick={() => submit(true)}>♡ Wishlist</button>
      </div>
    </form>
  );
}

export function OwnedRowControls({ id, quantity, wishlist, binder, canWrite }: { id: number; quantity: number; wishlist: number; binder: string | null; canWrite: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState(quantity);
  const patch = async (p: Record<string, unknown>) => { await api("PATCH", `/api/cards/collection/${id}`, p); router.refresh(); };
  return (
    <div className="flex flex-wrap items-center gap-1">
      <button className="btn btn-sm" aria-label="Decrease quantity" disabled={!canWrite || q <= 0} onClick={() => { setQ(q - 1); patch({ quantity: q - 1 }); }}>−</button>
      <span className="w-8 text-center font-mono text-sm">{q}</span>
      <button className="btn btn-sm" aria-label="Increase quantity" disabled={!canWrite} onClick={() => { setQ(q + 1); patch({ quantity: q + 1 }); }}>+</button>
      <button className={`btn btn-sm ${wishlist ? "text-pink-600" : ""}`} disabled={!canWrite} onClick={() => patch({ wishlist: !wishlist })}>{wishlist ? "♥" : "♡"}</button>
      <button className="btn btn-sm" disabled={!canWrite} onClick={() => { const b = prompt("Binder location", binder ?? ""); if (b !== null) patch({ binder: b }); }}>{binder ?? "Binder…"}</button>
      <button className="btn btn-sm text-red-600" aria-label="Remove from collection" disabled={!canWrite} onClick={async () => { if (confirm("Remove this entry?")) { await api("DELETE", `/api/cards/collection/${id}`); router.refresh(); } }}>✕</button>
    </div>
  );
}
