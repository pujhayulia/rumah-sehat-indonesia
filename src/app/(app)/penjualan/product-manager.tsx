"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatRupiah } from "@/lib/format";
import type { Branch, Product } from "@/types/database";
import { createProduct, updateProduct } from "./actions";

function ProductForm({
  branches,
  lockedBranch,
  defaultBranchId,
  product,
  onDone,
}: {
  branches: Branch[];
  lockedBranch: { id: string; name: string } | null;
  defaultBranchId: string | null;
  product?: Product;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [branchId, setBranchId] = useState(
    product?.branch_id ?? lockedBranch?.id ?? defaultBranchId ?? branches[0]?.id ?? ""
  );
  const [name, setName] = useState(product?.name ?? "");
  const [price, setPrice] = useState(product ? String(Number(product.price)) : "");
  const [trackStock, setTrackStock] = useState(product ? product.stock !== null : true);
  const [stock, setStock] = useState(product?.stock != null ? String(product.stock) : "0");
  const [active, setActive] = useState(product?.active ?? true);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const input = {
      branchId,
      name,
      price: Number(price),
      stock: trackStock ? Number(stock) : null,
      active,
    };
    startTransition(async () => {
      const result = product ? await updateProduct(product.id, input) : await createProduct(input);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (!product) {
        setName("");
        setPrice("");
        setStock("0");
      }
      router.refresh();
      onDone?.();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
      {!product && (
        <div>
          <label className="field-label">Cabang</label>
          {lockedBranch ? (
            <div className="rounded-lg border border-orange-100 bg-orange-50/60 px-3 py-2 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              {lockedBranch.name}
            </div>
          ) : (
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="field-input">
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      <div className={product ? "lg:col-span-2" : ""}>
        <label className="field-label">Nama barang</label>
        <input required value={name} onChange={(e) => setName(e.target.value)} className="field-input" />
      </div>
      <div>
        <label className="field-label">Harga jual</label>
        <input
          type="number"
          min={0}
          required
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="field-input"
        />
      </div>
      <div>
        <label className="field-label flex items-center gap-2">
          <input type="checkbox" checked={trackStock} onChange={(e) => setTrackStock(e.target.checked)} />
          Catat stok
        </label>
        <input
          type="number"
          min={0}
          disabled={!trackStock}
          value={trackStock ? stock : ""}
          placeholder="tidak dicatat"
          onChange={(e) => setStock(e.target.value)}
          className="field-input"
        />
      </div>
      <label className="flex items-center gap-2 pb-2 text-sm text-zinc-600 dark:text-zinc-400">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Masih dijual
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={isPending} className="btn-primary">
          {isPending ? "Menyimpan..." : product ? "Simpan" : "Tambah Barang"}
        </button>
        {product && (
          <button type="button" onClick={onDone} className="btn-secondary">
            Batal
          </button>
        )}
      </div>
      {error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600 sm:col-span-2 lg:col-span-6 dark:bg-rose-950/30 dark:text-rose-400">
          {error}
        </p>
      )}
    </form>
  );
}

export function ProductManager({
  products,
  branches,
  lockedBranch,
  defaultBranchId,
  showBranch,
}: {
  products: Product[];
  branches: Branch[];
  lockedBranch: { id: string; name: string } | null;
  defaultBranchId: string | null;
  showBranch: boolean;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const branchName = Object.fromEntries(branches.map((b) => [b.id, b.name]));

  return (
    <details className="card p-4" open={products.length === 0}>
      <summary className="cursor-pointer text-sm font-semibold text-zinc-900 select-none dark:text-zinc-50">
        Daftar Barang ({products.length}) — tambah / ubah harga / stok
      </summary>

      <div className="mt-4 flex flex-col gap-4">
        <ProductForm branches={branches} lockedBranch={lockedBranch} defaultBranchId={defaultBranchId} />

        {products.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head-row">
                  <th className="px-3 py-2 font-medium">Barang</th>
                  {showBranch && <th className="px-3 py-2 font-medium">Cabang</th>}
                  <th className="px-3 py-2 text-right font-medium">Harga</th>
                  <th className="px-3 py-2 text-right font-medium">Stok</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) =>
                  editingId === p.id ? (
                    <tr key={p.id}>
                      <td colSpan={showBranch ? 6 : 5} className="bg-orange-50/30 px-3 py-3 dark:bg-zinc-950">
                        <ProductForm
                          branches={branches}
                          lockedBranch={lockedBranch}
                          defaultBranchId={null}
                          product={p}
                          onDone={() => setEditingId(null)}
                        />
                      </td>
                    </tr>
                  ) : (
                    <tr key={p.id} className="table-row">
                      <td className="px-3 py-2">{p.name}</td>
                      {showBranch && <td className="px-3 py-2 text-zinc-500">{branchName[p.branch_id] ?? "-"}</td>}
                      <td className="px-3 py-2 text-right">{formatRupiah(p.price)}</td>
                      <td
                        className={`px-3 py-2 text-right ${p.stock !== null && p.stock <= 3 ? "font-semibold text-amber-600" : ""}`}
                      >
                        {p.stock === null ? "-" : p.stock}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`badge ${p.active ? "badge-active" : "badge-muted"}`}>
                          {p.active ? "Dijual" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => setEditingId(p.id)}
                          className="text-xs font-medium text-orange-700 hover:underline dark:text-orange-300"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </details>
  );
}
