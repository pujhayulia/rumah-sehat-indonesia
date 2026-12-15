"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatRupiah } from "@/lib/format";
import type { ProductSale } from "@/types/database";
import { deleteSale } from "./actions";

export type SaleRow = ProductSale & {
  products: { name: string } | null;
  branches: { name: string } | null;
};

const METHOD_LABEL: Record<string, string> = { cash: "Tunai", qris: "QRIS", transfer: "Transfer" };

export function SaleList({ sales, showBranch }: { sales: SaleRow[]; showBranch: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleDelete(id: string) {
    if (!confirm("Hapus penjualan ini? Stok dikembalikan dan catatan di Buku Kas ikut terhapus.")) return;
    startTransition(async () => {
      const result = await deleteSale(id);
      if (result.error) alert(result.error);
      router.refresh();
    });
  }

  const columns = 8 + (showBranch ? 1 : 0);

  return (
    <div className="table-wrap">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="table-head-row">
              <th className="px-4 py-2 font-medium">Tanggal</th>
              {showBranch && <th className="px-4 py-2 font-medium">Cabang</th>}
              <th className="px-4 py-2 font-medium">Barang</th>
              <th className="px-4 py-2 text-right font-medium">Jumlah</th>
              <th className="px-4 py-2 text-right font-medium">Harga</th>
              <th className="px-4 py-2 text-right font-medium">Total</th>
              <th className="px-4 py-2 font-medium">Bayar</th>
              <th className="px-4 py-2 font-medium">Pembeli / Catatan</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {sales.length === 0 && (
              <tr>
                <td colSpan={columns} className="px-4 py-6 text-center text-zinc-400">
                  Belum ada penjualan pada rentang ini.
                </td>
              </tr>
            )}
            {sales.map((s) => (
              <tr key={s.id} className="table-row">
                <td className="whitespace-nowrap px-4 py-2">{s.sale_date}</td>
                {showBranch && <td className="px-4 py-2 text-zinc-500">{s.branches?.name ?? "-"}</td>}
                <td className="px-4 py-2">{s.products?.name ?? "-"}</td>
                <td className="px-4 py-2 text-right">{s.qty}</td>
                <td className="whitespace-nowrap px-4 py-2 text-right">{formatRupiah(s.unit_price)}</td>
                <td className="whitespace-nowrap px-4 py-2 text-right font-medium text-emerald-600">
                  {formatRupiah(s.total)}
                </td>
                <td className="px-4 py-2">
                  <span className={`badge ${s.payment_method === "cash" ? "badge-orange" : "badge-muted"}`}>
                    {METHOD_LABEL[s.payment_method] ?? s.payment_method}
                  </span>
                </td>
                <td className="px-4 py-2 text-zinc-500">
                  {[s.buyer_name, s.note].filter(Boolean).join(" · ") || "-"}
                </td>
                <td className="px-4 py-2 text-right">
                  <button onClick={() => handleDelete(s.id)} disabled={isPending} className="btn-danger-text">
                    Hapus
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
