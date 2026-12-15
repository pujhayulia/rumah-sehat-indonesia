"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatRupiah } from "@/lib/format";
import type { Branch, Product } from "@/types/database";
import { createSale } from "./actions";

const METHODS = [
  ["cash", "Tunai"],
  ["qris", "QRIS"],
  ["transfer", "Transfer"],
] as const;

export function SaleForm({
  branches,
  lockedBranch,
  defaultBranchId,
  products,
  today,
}: {
  branches: Branch[];
  lockedBranch: { id: string; name: string } | null;
  defaultBranchId: string | null;
  products: Product[];
  today: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [branchId, setBranchId] = useState(lockedBranch?.id ?? defaultBranchId ?? branches[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<(typeof METHODS)[number][0]>("cash");
  const [buyerName, setBuyerName] = useState("");
  const [note, setNote] = useState("");

  const productsInBranch = useMemo(
    () => products.filter((p) => p.branch_id === branchId && p.active),
    [products, branchId]
  );
  const selected = productsInBranch.find((p) => p.id === productId);
  const total = (Number(qty) || 0) * (Number(unitPrice) || 0);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createSale({
        branchId,
        date,
        productId,
        qty: Number(qty),
        unitPrice: Number(unitPrice),
        paymentMethod,
        buyerName,
        note,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setProductId("");
      setQty("1");
      setUnitPrice("");
      setBuyerName("");
      setNote("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="sm:col-span-2 lg:col-span-4">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Catat Penjualan</h2>
        <p className="text-xs text-zinc-500">Otomatis masuk Buku Kas sebagai &ldquo;Penjualan Barang&rdquo; dan stok berkurang.</p>
      </div>

      <div>
        <label className="field-label">Cabang</label>
        {lockedBranch ? (
          <div className="rounded-lg border border-orange-100 bg-orange-50/60 px-3 py-2 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            {lockedBranch.name}
          </div>
        ) : (
          <select
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setProductId("");
              setUnitPrice("");
            }}
            className="field-input"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div>
        <label className="field-label">Tanggal</label>
        <input
          type="date"
          required
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="field-input"
        />
      </div>

      <div>
        <label className="field-label">Barang</label>
        <select
          required
          value={productId}
          onChange={(e) => {
            setProductId(e.target.value);
            const p = productsInBranch.find((x) => x.id === e.target.value);
            setUnitPrice(p ? String(Number(p.price)) : "");
          }}
          className="field-input"
        >
          <option value="">{productsInBranch.length ? "Pilih barang" : "Belum ada barang — tambah di bawah"}</option>
          {productsInBranch.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.stock !== null ? ` (stok ${p.stock})` : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label">Jumlah</label>
          <input
            type="number"
            min={1}
            max={selected?.stock ?? undefined}
            required
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="field-input"
          />
        </div>
        <div>
          <label className="field-label">Harga satuan</label>
          <input
            type="number"
            min={0}
            required
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
            className="field-input"
          />
        </div>
      </div>

      <div>
        <label className="field-label">Dibayar pakai</label>
        <div className="flex gap-2">
          {METHODS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setPaymentMethod(value)}
              className={`toggle-btn normal-case ${paymentMethod === value ? "toggle-btn-active" : "toggle-btn-inactive"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="field-label">Nama pembeli (opsional)</label>
        <input value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className="field-input" />
      </div>

      <div className="sm:col-span-2">
        <label className="field-label">Catatan (opsional)</label>
        <input value={note} onChange={(e) => setNote(e.target.value)} className="field-input" />
      </div>

      {error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600 sm:col-span-2 lg:col-span-4 dark:bg-rose-950/30 dark:text-rose-400">
          {error}
        </p>
      )}

      <div className="flex items-center gap-4 sm:col-span-2 lg:col-span-4">
        <button type="submit" disabled={isPending || !productId} className="btn-primary">
          {isPending ? "Menyimpan..." : "Simpan Penjualan"}
        </button>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Total: <b className="text-emerald-600">{formatRupiah(total)}</b>
        </p>
      </div>
    </form>
  );
}
