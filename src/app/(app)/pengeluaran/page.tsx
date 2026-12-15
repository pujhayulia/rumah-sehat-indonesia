import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { resolveBranchSelection } from "@/lib/branch";
import { formatRupiah } from "@/lib/format";
import { ExpenseForm } from "./expense-form";
import { EXPENSE_CATEGORY_LABEL } from "./categories";
import { ExpenseList, type ExpenseRow } from "./expense-list";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function toDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default async function PengeluaranPage({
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
  // default: bulan ini, supaya pengeluaran beberapa hari terakhir langsung kelihatan
  const from = params.from && DATE_RE.test(params.from) ? params.from : firstOfMonth;
  const to = params.to && DATE_RE.test(params.to) ? params.to : today;

  let query = supabase
    .from("cash_transactions")
    .select("id, branch_id, transaction_date, category, amount, description, therapist_id, payment_method, receipt_path, therapists(name), branches(name)")
    .eq("type", "expense")
    .is("visit_id", null)
    .gte("transaction_date", from)
    .lte("transaction_date", to)
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (selection.branchId) query = query.eq("branch_id", selection.branchId);

  const [{ data: branches }, { data: therapists }, { data: rows }] = await Promise.all([
    supabase.from("branches").select("*").order("name"),
    supabase.from("therapists").select("*").eq("active", true).order("name"),
    query,
  ]);

  const expenses = (rows ?? []) as unknown as ExpenseRow[];

  // link sementara (1 jam) untuk membuka foto nota di bucket privat
  const receiptPaths = expenses.map((e) => e.receipt_path).filter((p): p is string => Boolean(p));
  const urlByPath = new Map<string, string>();
  if (receiptPaths.length > 0) {
    const { data: signed } = await supabase.storage.from("receipts").createSignedUrls(receiptPaths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
  }
  for (const e of expenses) e.receipt_url = e.receipt_path ? (urlByPath.get(e.receipt_path) ?? null) : null;
  const cashTotal = expenses.filter((e) => e.payment_method !== "transfer").reduce((s, e) => s + Number(e.amount), 0);
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  // total per kategori, hanya yang ada isinya (urut dari yang terbesar)
  const byCategory = Object.entries(EXPENSE_CATEGORY_LABEL)
    .map(([value, label]) => ({
      value,
      label,
      total: expenses.filter((e) => e.category === value).reduce((s, e) => s + Number(e.amount), 0),
    }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);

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
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">Pengeluaran</h1>
        <p className="text-sm text-zinc-500">
          Catat pengeluaran operasional klinik dan uang makan terapis, lengkap dengan foto nota pembelian. Komisi
          terapis tidak perlu dicatat di sini — sudah otomatis dari menu Kunjungan.
        </p>
      </div>

      <ExpenseForm
        branches={branches ?? []}
        lockedBranch={lockedBranch}
        defaultBranchId={selection.branchId}
        therapists={therapists ?? []}
        today={today}
      />

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div className="flex gap-2">
          {presets.map((p) => (
            <Link
              key={p.label}
              href={`/pengeluaran?from=${p.from}&to=${p.to}`}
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
          <p className="text-xs uppercase text-zinc-500">Total Pengeluaran</p>
          <p className="mt-1 text-lg font-semibold text-rose-600">{formatRupiah(total)}</p>
          <p className="text-[11px] text-zinc-500">Tunai {formatRupiah(cashTotal)} · Transfer {formatRupiah(total - cashTotal)}</p>
        </div>
        {byCategory.map((c) => (
          <div key={c.value} className="stat-tile">
            <p className="text-xs uppercase text-zinc-500">{c.label}</p>
            <p className="mt-1 text-lg font-semibold">{formatRupiah(c.total)}</p>
          </div>
        ))}
      </div>

      <ExpenseList
        expenses={expenses}
        showBranch={selection.isAll}
        branches={branches ?? []}
        lockedBranch={lockedBranch}
        therapists={therapists ?? []}
        today={today}
      />
    </div>
  );
}
