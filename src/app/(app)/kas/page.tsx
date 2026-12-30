import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { resolveBranchSelection } from "@/lib/branch";
import { formatRupiah } from "@/lib/format";
import { CashForm } from "./cash-form";
import { CashList } from "./cash-list";
import { CashDrawer, type DrawerHistoryRow } from "./cash-drawer";
import { drawerFlow, expectedClosing, type DrawerCashRow } from "./drawer-math";
import type { CashDrawerDay } from "@/types/database";

// Data kas tunai (laci) untuk satu cabang di satu hari, plus riwayat 14 hari terakhir.
async function loadDrawer(supabase: Awaited<ReturnType<typeof createClient>>, branchId: string, day: string) {
  const shift = (d: string, n: number) => {
    const x = new Date(`${d}T00:00:00Z`);
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  const startStr = shift(day, -14);

  // hitungan kas terakhir sebelum hari ini (bisa kemarin, bisa lebih lama kalau ada hari yang belum diisi)
  const { data: prevRecords } = await supabase
    .from("cash_drawer_days")
    .select("*")
    .eq("branch_id", branchId)
    .lt("day", day)
    .order("day", { ascending: false })
    .limit(1);
  const prev = ((prevRecords ?? []) as CashDrawerDay[])[0] ?? null;
  const rowsFrom = prev && prev.day < startStr ? prev.day : startStr;

  const [{ data: records }, { data: cashRows }] = await Promise.all([
    supabase
      .from("cash_drawer_days")
      .select("*")
      .eq("branch_id", branchId)
      .gte("day", startStr)
      .lte("day", day)
      .order("day", { ascending: false }),
    supabase
      .from("cash_transactions")
      .select("transaction_date, type, category, payment_method, amount")
      .eq("branch_id", branchId)
      .gte("transaction_date", rowsFrom)
      .lte("transaction_date", day),
  ]);

  const rowsByDay = new Map<string, DrawerCashRow[]>();
  for (const r of cashRows ?? []) {
    const list = rowsByDay.get(r.transaction_date) ?? [];
    list.push(r);
    rowsByDay.set(r.transaction_date, list);
  }
  const flowOf = (d: string) => drawerFlow(rowsByDay.get(d) ?? []);

  const all = (records ?? []) as CashDrawerDay[];
  const record = all.find((r) => r.day === day) ?? null;

  // Saldo akhir hari sebelumnya = saldo awal hari ini
  let suggestedOpening = 0;
  let openingSource = "Belum ada hitungan kas sebelumnya — isi jumlah uang di laci saat klinik buka.";
  if (prev) {
    const prevExpected = expectedClosing(
      Number(prev.opening_balance),
      flowOf(prev.day),
      Number(prev.commission_paid),
      Number(prev.deposit)
    );
    suggestedOpening = prev.closing_counted != null ? Number(prev.closing_counted) : prevExpected;
    openingSource =
      prev.closing_counted != null
        ? `Otomatis dari saldo akhir (uang fisik) tanggal ${prev.day}.`
        : `Otomatis dari saldo akhir seharusnya tanggal ${prev.day} (uang fisiknya belum diisi).`;

    // ada hari yang terlewat (tidak diisi)? transaksi tunainya ikut dihitung supaya saldo tetap nyambung
    let skipped = 0;
    for (let d = shift(prev.day, 1); d < day; d = shift(d, 1)) {
      const f = flowOf(d);
      suggestedOpening += f.cashIn - f.cashOut - f.commissionTotal;
      skipped++;
    }
    if (skipped > 0) {
      openingSource += ` Ditambah transaksi tunai ${skipped} hari yang belum dihitung (fee terapis dianggap dibayar tunai).`;
    }
  }

  const history: DrawerHistoryRow[] = all.map((r) => ({
    day: r.day,
    opening: Number(r.opening_balance),
    expected: expectedClosing(Number(r.opening_balance), flowOf(r.day), Number(r.commission_paid), Number(r.deposit)),
    counted: r.closing_counted != null ? Number(r.closing_counted) : null,
  }));

  return { record, suggestedOpening, openingSource, flow: flowOf(day), history };
}

function toDateInput(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default async function KasPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; from?: string; to?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) return null;

  const params = await searchParams;
  const selection = await resolveBranchSelection(profile, params);
  const supabase = await createClient();

  const today = new Date();
  const todayStr = toDateInput(today);
  const from = params.from || todayStr;
  const to = params.to || todayStr;
  const isSingleDay = from === to;

  let entriesQuery = supabase
    .from("cash_transactions")
    .select("*, therapists(name), branches(name)")
    .gte("transaction_date", from)
    .lte("transaction_date", to)
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (selection.branchId) {
    entriesQuery = entriesQuery.eq("branch_id", selection.branchId);
  }

  const [{ data: branches }, { data: therapists }, { data: entries }] = await Promise.all([
    supabase.from("branches").select("*").order("name"),
    supabase.from("therapists").select("*").eq("active", true).order("name"),
    entriesQuery,
  ]);

  const lockedBranch =
    profile.role === "resepsionis" && profile.branchId
      ? { id: profile.branchId, name: profile.branchName ?? "" }
      : null;

  const totalIncome = (entries ?? [])
    .filter((e) => e.type === "income")
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const totalExpense = (entries ?? [])
    .filter((e) => e.type === "expense")
    .reduce((sum, e) => sum + Number(e.amount), 0);

  const drawerBranch = selection.branchId ? (branches ?? []).find((b) => b.id === selection.branchId) : null;
  const drawer = drawerBranch && isSingleDay && from <= todayStr ? await loadDrawer(supabase, drawerBranch.id, from) : null;

  const branchQuery = selection.branchId ? `&branch=${selection.branchId}` : "";
  const firstOfMonth = toDateInput(new Date(today.getFullYear(), today.getMonth(), 1));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
          {isSingleDay && from === todayStr ? "Buku Kas Hari Ini" : "Buku Kas"}
        </h1>
        <p className="text-sm text-zinc-500">
          Catatan semua uang masuk dan keluar klinik, berurutan seperti buku kas.
        </p>
      </div>

      <details className="card p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-zinc-900 select-none dark:text-zinc-50">
          Apa isi Buku Kas?
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-zinc-600 dark:text-zinc-400">
          <li>
            <b>Otomatis dari Kunjungan:</b> setiap pasien yang disimpan menambah baris &ldquo;Pemasukan Layanan&rdquo;
            (uang dari pasien) dan &ldquo;Komisi Terapis&rdquo; (fee terapis).
          </li>
          <li>
            <b>Dari menu Pengeluaran:</b> uang makan terapis, operasional, dan pengeluaran lain.
          </li>
          <li>
            <b>Pemasukan Lain:</b> uang masuk di luar kunjungan pasien, dicatat lewat form di bawah.
          </li>
          <li>
            <b>Dari menu Penjualan Barang:</b> setiap barang yang terjual otomatis masuk sebagai &ldquo;Penjualan
            Barang&rdquo;.
          </li>
          <li>
            <b>Kas Tunai:</b> pilih satu cabang dan satu hari untuk menghitung uang fisik di laci (saldo awal → saldo
            akhir).
          </li>
          <li>
            Baris dari kunjungan tidak bisa dihapus di sini — ubah atau hapus kunjungannya di menu Kunjungan, Buku Kas
            ikut menyesuaikan.
          </li>
        </ul>
      </details>

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div className="flex gap-2">
          <Link
            href={`/kas?from=${todayStr}&to=${todayStr}${branchQuery}`}
            className={`toggle-btn normal-case ${
              from === todayStr && to === todayStr ? "toggle-btn-active" : "toggle-btn-inactive"
            }`}
          >
            Hari Ini
          </Link>
          <Link
            href={`/kas?from=${firstOfMonth}&to=${todayStr}${branchQuery}`}
            className={`toggle-btn normal-case ${
              from === firstOfMonth && to === todayStr ? "toggle-btn-active" : "toggle-btn-inactive"
            }`}
          >
            Bulan Ini
          </Link>
        </div>

        <form className="flex flex-wrap items-end gap-3">
          {selection.branchId && <input type="hidden" name="branch" value={selection.branchId} />}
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

      <div className="grid grid-cols-3 gap-3">
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">Total Masuk</p>
          <p className="mt-1 text-lg font-semibold text-emerald-600">{formatRupiah(totalIncome)}</p>
        </div>
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">Total Keluar</p>
          <p className="mt-1 text-lg font-semibold text-rose-600">{formatRupiah(totalExpense)}</p>
        </div>
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">Saldo</p>
          <p className="mt-1 text-lg font-semibold text-orange-600 dark:text-orange-400">
            {formatRupiah(totalIncome - totalExpense)}
          </p>
        </div>
      </div>

      {drawer && drawerBranch ? (
        <CashDrawer
          key={`${drawerBranch.id}-${from}`}
          branchId={drawerBranch.id}
          branchName={drawerBranch.name}
          day={from}
          {...drawer}
        />
      ) : (
        <p className="rounded-lg border border-dashed border-orange-200 px-4 py-3 text-sm text-zinc-500 dark:border-zinc-800">
          Untuk menghitung <b>kas tunai (uang di laci)</b>, pilih satu cabang di atas dan tampilkan satu hari saja
          (mis. tombol &ldquo;Hari Ini&rdquo;).
        </p>
      )}

      <CashForm
        branches={branches ?? []}
        lockedBranch={lockedBranch}
        defaultBranchId={selection.branchId}
        therapists={therapists ?? []}
      />
      <CashList entries={entries ?? []} showBranch={selection.isAll} showDate={!isSingleDay} />
    </div>
  );
}
