import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { resolveBranchSelection } from "@/lib/branch";
import { formatRupiah } from "@/lib/format";
import type { Product } from "@/types/database";
import { SaleForm } from "./sale-form";
import { SaleList, type SaleRow } from "./sale-list";
import { ProductManager } from "./product-manager";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function toDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default async function PenjualanPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; from?: string; to?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) return null;

  const params = await searchParams;
  const selection = await resolveBranchSelection(profile, params);
  const supabase = await createClient();

  const now = new Date();
  const today = toDate(now);
  const firstOfMonth = toDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1)));
  const from = params.from && DATE_RE.test(params.from) ? params.from : firstOfMonth;
  const to = params.to && DATE_RE.test(params.to) ? params.to : today;

  let salesQuery = supabase
    .from("product_sales")
    .select("*, products(name), branches(name)")
    .gte("sale_date", from)
    .lte("sale_date", to)
    .order("sale_date", { ascending: false })
    .order("created_at", { ascending: false });
  let productsQuery = supabase.from("products").select("*").order("active", { ascending: false }).order("name");
  if (selection.branchId) {
    salesQuery = salesQuery.eq("branch_id", selection.branchId);
    productsQuery = productsQuery.eq("branch_id", selection.branchId);
  }

  const [{ data: branches }, { data: productRows, error: productError }, { data: saleRows }] = await Promise.all([
    supabase.from("branches").select("*").order("name"),
    productsQuery,
    salesQuery,
  ]);

  const products = (productRows ?? []) as Product[];
  const sales = (saleRows ?? []) as unknown as SaleRow[];
  const total = sales.reduce((s, x) => s + Number(x.total), 0);
  const cashTotal = sales.filter((x) => x.payment_method === "cash").reduce((s, x) => s + Number(x.total), 0);
  const qtyTotal = sales.reduce((s, x) => s + x.qty, 0);

  const perProduct = new Map<string, { name: string; qty: number; total: number }>();
  for (const s of sales) {
    const key = s.product_id;
    const row = perProduct.get(key) ?? { name: s.products?.name ?? "-", qty: 0, total: 0 };
    row.qty += s.qty;
    row.total += Number(s.total);
    perProduct.set(key, row);
  }
  const topProducts = [...perProduct.values()].sort((a, b) => b.total - a.total);

  const lockedBranch =
    profile.role === "resepsionis" && profile.branchId
      ? { id: profile.branchId, name: profile.branchName ?? "" }
      : null;

  const presets = [
    { label: "Hari ini", from: today, to: today },
    { label: "Bulan ini", from: firstOfMonth, to: today },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">Penjualan Barang</h1>
        <p className="text-sm text-zinc-500">
          Catat barang yang dijual di klinik (terpisah dari layanan terapi). Uangnya otomatis masuk Buku Kas dan
          Laporan sebagai &ldquo;Penjualan Barang&rdquo;.
        </p>
      </div>

      {productError && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
          Menu ini belum aktif di database. Jalankan file migrasi <b>009_receipts_cash_drawer_product_sales.sql</b>{" "}
          di Supabase SQL Editor terlebih dahulu.
        </p>
      )}

      <SaleForm
        branches={branches ?? []}
        lockedBranch={lockedBranch}
        defaultBranchId={selection.branchId}
        products={products}
        today={today}
      />

      <ProductManager
        products={products}
        branches={branches ?? []}
        lockedBranch={lockedBranch}
        defaultBranchId={selection.branchId}
        showBranch={selection.isAll}
      />

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div className="flex gap-2">
          {presets.map((p) => (
            <Link
              key={p.label}
              href={`/penjualan?from=${p.from}&to=${p.to}`}
              className={`toggle-btn normal-case ${
                from === p.from && to === p.to ? "toggle-btn-active" : "toggle-btn-inactive"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </div>
        <form className="flex flex-wrap items-end gap-3">
          <div>
            <label className="field-label">Dari</label>
            <input type="date" name="from" defaultValue={from} className="field-input" />
          </div>
          <div>
            <label className="field-label">Sampai</label>
            <input type="date" name="to" defaultValue={to} className="field-input" />
          </div>
          <button type="submit" className="btn-primary">
            Tampilkan
          </button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">Total Penjualan</p>
          <p className="mt-1 text-lg font-semibold text-emerald-600">{formatRupiah(total)}</p>
        </div>
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">Tunai</p>
          <p className="mt-1 text-lg font-semibold">{formatRupiah(cashTotal)}</p>
        </div>
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">QRIS / Transfer</p>
          <p className="mt-1 text-lg font-semibold">{formatRupiah(total - cashTotal)}</p>
        </div>
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">Barang Terjual</p>
          <p className="mt-1 text-lg font-semibold">{qtyTotal} pcs</p>
        </div>
      </div>

      {topProducts.length > 0 && (
        <div className="card p-4">
          <p className="mb-2 text-xs font-semibold uppercase text-zinc-500">Rekap per barang</p>
          <div className="flex flex-wrap gap-2">
            {topProducts.map((p, i) => (
              <span key={i} className="badge badge-orange normal-case">
                {p.name}: {p.qty} pcs · {formatRupiah(p.total)}
              </span>
            ))}
          </div>
        </div>
      )}

      <SaleList sales={sales} showBranch={selection.isAll} />
    </div>
  );
}
