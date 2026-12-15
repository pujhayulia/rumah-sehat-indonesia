import Link from "next/link";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { resolveBranchSelection } from "@/lib/branch";
import { formatRupiah } from "@/lib/format";
import {
  CATEGORY_LABEL,
  GROUP_LABEL,
  getReportData,
  resolveRange,
  shortDate,
  type ReportGroup,
} from "./report-data";

function Th({
  children,
  right,
}: {
  children: React.ReactNode;
  right?: boolean;
}) {
  return (
    <th
      className={`whitespace-nowrap px-3 py-2 font-medium ${right ? "text-right" : ""}`}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  right,
  muted,
  strong,
}: {
  children: React.ReactNode;
  right?: boolean;
  muted?: boolean;
  strong?: boolean;
}) {
  return (
    <td
      className={`px-3 py-2 ${right ? "whitespace-nowrap text-right" : ""} ${muted ? "text-zinc-500" : ""} ${
        strong ? "font-semibold" : ""
      }`}
    >
      {children}
    </td>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="table-wrap">
      <div className="border-b border-orange-100 px-4 py-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          {title}
        </h2>
        {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

function rp(n: number) {
  return n === 0 ? (
    <span className="text-zinc-300 dark:text-zinc-600">–</span>
  ) : (
    formatRupiah(n)
  );
}

function toDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default async function LaporanPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    branch?: string;
    group?: string;
  }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) return null;

  const params = await searchParams;
  const selection = await resolveBranchSelection(profile, params);
  const range = resolveRange(params);
  const data = await getReportData(selection, range);
  const { from, to, group } = range;
  const t = data.totals;

  // Link (preset, tampilan, download) memakai filter yang sedang tampil
  const branchParam = selection.branchId ?? "all";
  const href = (
    over: Partial<{ from: string; to: string; group: ReportGroup }>,
    path = "/laporan",
  ) => {
    const q = new URLSearchParams({ from, to, group, ...over });
    if (path !== "/laporan") q.set("branch", branchParam);
    return `${path}?${q.toString()}`;
  };
  const exportHref = (format: "pdf" | "xlsx") =>
    `${href({}, "/laporan/export")}&format=${format}`;

  const now = new Date();
  const today = toDate(now);
  const presets = [
    { label: "Hari ini", from: today, to: today },
    {
      label: "7 hari terakhir",
      from: toDate(new Date(now.getTime() - 6 * 864e5)),
      to: today,
    },
    {
      label: "Bulan ini",
      from: toDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1))),
      to: today,
    },
    {
      label: "Bulan lalu",
      from: toDate(
        new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1)),
      ),
      to: toDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 0))),
    },
  ];

  const showBranchCol = data.isAll;
  const periodTitle = { day: "Tanggal", week: "Minggu", month: "Bulan" }[group];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
          Laporan
        </h1>
        <p className="text-sm text-zinc-500">
          {data.branchLabel} · {shortDate(from)} s/d {shortDate(to)} · tampilan{" "}
          {GROUP_LABEL[group].toLowerCase()}
        </p>
      </div>

      {/* Filter */}
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <Link
              key={p.label}
              href={href({ from: p.from, to: p.to })}
              className={`toggle-btn px-3 py-1.5 text-xs normal-case ${
                from === p.from && to === p.to
                  ? "toggle-btn-active"
                  : "toggle-btn-inactive"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </div>
        <form className="flex flex-wrap items-end gap-3">
          <div>
            <label className="field-label">Dari</label>
            <input
              type="date"
              name="from"
              defaultValue={from}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Sampai</label>
            <input
              type="date"
              name="to"
              defaultValue={to}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Tampilan</label>
            <select name="group" defaultValue={group} className="field-input">
              <option value="day">Per Hari</option>
              <option value="week">Per Minggu</option>
              <option value="month">Per Bulan</option>
            </select>
          </div>
          <button type="submit" className="btn-primary">
            Tampilkan
          </button>
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <a href={exportHref("pdf")} className="btn-secondary" download>
              Download PDF
            </a>
            <a href={exportHref("xlsx")} className="btn-secondary" download>
              Download Excel
            </a>
          </div>
        </form>
        <p className="text-xs text-zinc-500">
          File download berisi laporan yang sedang tampil. Klik
          &ldquo;Tampilkan&rdquo; dulu kalau tanggal atau tampilan baru diubah.
        </p>
      </div>

      {/* Keterangan */}
      <details className="card p-4 text-sm" open>
        <summary className="cursor-pointer font-semibold text-zinc-900 select-none dark:text-zinc-50">
          Keterangan angka di laporan ini
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-zinc-600 dark:text-zinc-400">
          <li>
            <b>Pasien</b> = jumlah orang yang datang (nama yang sama di hari
            yang sama dihitung 1). <b>Layanan</b> = jumlah terapi yang diberikan
            — 1 pasien yang Bekam + Itera dihitung 2 layanan.
          </li>
          <li>
            <b>Qris</b> dan <b>Cash</b> = pemasukan dari kunjungan pasien,
            sesuai metode bayar. <b>Penjualan</b> = uang dari menu Penjualan
            Barang. <b>Masuk Lain</b> = pemasukan di luar kunjungan yang dicatat
            manual.
          </li>
          <li>
            <b>Komisi</b> = fee terapis dari setiap kunjungan (otomatis).{" "}
            <b>Uang Makan</b> dan <b>Operasional</b> dicatat lewat menu
            Pengeluaran.
          </li>
          <li>
            <b>Saldo</b> = Total Masuk − Total Keluar. Pasien istimewa (gratis)
            ikut dihitung sebagai pasien, tapi Rp0.
          </li>
          <li>
            Baris bertanda{" "}
            <span className="font-medium text-amber-700 dark:text-amber-400">
              Belum ada data
            </span>{" "}
            berarti tanggal itu belum ada kunjungan maupun pengeluaran yang
            diinput — cek apakah terlewat.
          </li>
        </ul>
      </details>

      {/* Ringkasan */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">Pasien</p>
          <p className="mt-1 text-lg font-semibold text-orange-600 dark:text-orange-400">
            {t.pasien} orang
          </p>
          <p className="text-xs text-zinc-500">
            {t.layanan} layanan
            {t.istimewa > 0 ? ` · ${t.istimewa} istimewa` : ""}
          </p>
        </div>
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">Total Masuk</p>
          <p className="mt-1 text-lg font-semibold">
            {formatRupiah(t.totalMasuk)}
          </p>
          <p className="text-xs text-zinc-500">
            Qris {formatRupiah(t.qris)} · Cash {formatRupiah(t.cash)}
            {t.penjualan > 0 ? ` · Barang ${formatRupiah(t.penjualan)}` : ""}
            {t.lainMasuk > 0 ? ` · Lain ${formatRupiah(t.lainMasuk)}` : ""}
          </p>
        </div>
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">Total Keluar</p>
          <p className="mt-1 text-lg font-semibold text-rose-600">
            {formatRupiah(t.totalKeluar)}
          </p>
          <p className="text-xs text-zinc-500">
            Komisi {formatRupiah(t.komisi)} · Makan {formatRupiah(t.uangMakan)}{" "}
            · Operasional {formatRupiah(t.operasional + t.lainKeluar)}
          </p>
        </div>
        <div className="stat-tile">
          <p className="text-xs uppercase text-zinc-500">Saldo</p>
          <p className="mt-1 text-lg font-semibold text-emerald-600">
            {formatRupiah(t.saldo)}
          </p>
          <p className="text-xs text-zinc-500">Total Masuk − Total Keluar</p>
        </div>
      </div>

      {t.hariBelumDiisi > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-300">
          Ada <b>{t.hariBelumDiisi} hari</b> tanpa data sama sekali pada rentang
          ini. Kalau memang tidak ada pasien, tandai lewat tombol &ldquo;Tidak
          ada pasien&rdquo; di menu Kunjungan supaya laporannya lengkap.
        </p>
      )}

      {showBranchCol && data.perBranch.length > 0 && (
        <Section title="Per Cabang">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-head-row">
                <Th>Cabang</Th>
                <Th right>Pasien</Th>
                <Th right>Layanan</Th>
                <Th right>Total Masuk</Th>
                <Th right>Total Keluar</Th>
                <Th right>Saldo</Th>
              </tr>
            </thead>
            <tbody>
              {data.perBranch.map((b) => (
                <tr key={b.name} className="table-row">
                  <Td>{b.name}</Td>
                  <Td right>{b.pasien}</Td>
                  <Td right>{b.layanan}</Td>
                  <Td right>{formatRupiah(b.totalMasuk)}</Td>
                  <Td right>{formatRupiah(b.totalKeluar)}</Td>
                  <Td right strong>
                    {formatRupiah(b.saldo)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <Section
        title={`Rekap ${GROUP_LABEL[group]}`}
        hint="Urut dari tanggal terlama. Cocokkan baris ini dengan laporan harian manual."
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="table-head-row">
              <Th>{periodTitle}</Th>
              {showBranchCol && <Th>Cabang</Th>}
              <Th right>Pasien</Th>
              <Th right>Layanan</Th>
              <Th right>Qris</Th>
              <Th right>Cash</Th>
              <Th right>Penjualan</Th>
              <Th right>Masuk Lain</Th>
              <Th right>Total Masuk</Th>
              <Th right>Komisi</Th>
              <Th right>Uang Makan</Th>
              <Th right>Operasional</Th>
              <Th right>Total Keluar</Th>
              <Th right>Saldo</Th>
              <Th>Keterangan</Th>
            </tr>
          </thead>
          <tbody>
            {data.periods.length === 0 && (
              <tr>
                <td
                  colSpan={15}
                  className="px-4 py-6 text-center text-zinc-400"
                >
                  Tidak ada data pada rentang ini.
                </td>
              </tr>
            )}
            {data.periods.map((p) => {
              const empty = group === "day" && p.hariBelumDiisi > 0;
              return (
                <tr
                  key={p.key}
                  className={`table-row ${empty ? "bg-amber-50/60 dark:bg-amber-950/10" : ""}`}
                >
                  <Td>
                    <span className="whitespace-nowrap">{p.label}</span>
                  </Td>
                  {showBranchCol && <Td muted>{p.branchName}</Td>}
                  <Td right>{p.pasien}</Td>
                  <Td right muted>
                    {p.layanan}
                  </Td>
                  <Td right>{rp(p.qris)}</Td>
                  <Td right>{rp(p.cash)}</Td>
                  <Td right>{rp(p.penjualan)}</Td>
                  <Td right>{rp(p.lainMasuk)}</Td>
                  <Td right strong>
                    {rp(p.totalMasuk)}
                  </Td>
                  <Td right>{rp(p.komisi)}</Td>
                  <Td right>{rp(p.uangMakan)}</Td>
                  <Td right>{rp(p.operasional + p.lainKeluar)}</Td>
                  <Td right strong>
                    {rp(p.totalKeluar)}
                  </Td>
                  <Td right strong>
                    {formatRupiah(p.saldo)}
                  </Td>
                  <td
                    className={`min-w-48 px-3 py-2 text-xs ${
                      empty
                        ? "font-medium text-amber-700 dark:text-amber-400"
                        : "text-zinc-500"
                    }`}
                  >
                    {p.catatan || "–"}
                  </td>
                </tr>
              );
            })}
          </tbody>
          {data.periods.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-orange-200 font-semibold dark:border-zinc-700">
                <Td>Total</Td>
                {showBranchCol && <Td> </Td>}
                <Td right>{t.pasien}</Td>
                <Td right>{t.layanan}</Td>
                <Td right>{formatRupiah(t.qris)}</Td>
                <Td right>{formatRupiah(t.cash)}</Td>
                <Td right>{formatRupiah(t.penjualan)}</Td>
                <Td right>{formatRupiah(t.lainMasuk)}</Td>
                <Td right>{formatRupiah(t.totalMasuk)}</Td>
                <Td right>{formatRupiah(t.komisi)}</Td>
                <Td right>{formatRupiah(t.uangMakan)}</Td>
                <Td right>{formatRupiah(t.operasional + t.lainKeluar)}</Td>
                <Td right>{formatRupiah(t.totalKeluar)}</Td>
                <Td right>{formatRupiah(t.saldo)}</Td>
                <Td> </Td>
              </tr>
            </tfoot>
          )}
        </table>
      </Section>

      <Section
        title="Rekap per Terapis"
        hint="Total yang diterima terapis = komisi dari kunjungan + uang makan."
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="table-head-row">
              <Th>Terapis</Th>
              <Th right>Layanan</Th>
              <Th right>Komisi</Th>
              <Th right>Uang Makan</Th>
              <Th right>Total Diterima</Th>
            </tr>
          </thead>
          <tbody>
            {data.therapists.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-zinc-400">
                  Tidak ada data pada rentang ini.
                </td>
              </tr>
            )}
            {data.therapists.map((th) => (
              <tr key={th.name} className="table-row">
                <Td>{th.name}</Td>
                <Td right>{th.layanan}</Td>
                <Td right>{rp(th.komisi)}</Td>
                <Td right>{rp(th.uangMakan)}</Td>
                <Td right strong>
                  <span className="text-orange-600 dark:text-orange-400">
                    {formatRupiah(th.total)}
                  </span>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section
        title={`Rincian Pengeluaran & Pemasukan Lain (${data.manualCash.length})`}
        hint="Semua catatan manual dari menu Pengeluaran. Komisi dari kunjungan tidak ditampilkan di sini."
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="table-head-row">
              <Th>Tanggal</Th>
              {showBranchCol && <Th>Cabang</Th>}
              <Th>Kategori</Th>
              <Th>Keterangan</Th>
              <Th>Terapis</Th>
              <Th right>Nominal</Th>
            </tr>
          </thead>
          <tbody>
            {data.manualCash.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-zinc-400">
                  Tidak ada catatan pada rentang ini.
                </td>
              </tr>
            )}
            {data.manualCash.map((c, i) => (
              <tr key={i} className="table-row">
                <Td>
                  <span className="whitespace-nowrap">{shortDate(c.date)}</span>
                </Td>
                {showBranchCol && <Td muted>{c.branch_name}</Td>}
                <Td>
                  {c.type === "income"
                    ? "Pemasukan Lain"
                    : (CATEGORY_LABEL[c.category] ?? c.category)}
                </Td>
                <Td muted>{c.description ?? "–"}</Td>
                <Td muted>{c.therapist_name ?? "–"}</Td>
                <Td right>
                  <span
                    className={
                      c.type === "income" ? "text-emerald-600" : "text-rose-600"
                    }
                  >
                    {c.type === "income" ? "+" : "−"} {formatRupiah(c.amount)}
                  </span>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <details className="table-wrap">
        <summary className="cursor-pointer border-b border-orange-100 px-4 py-3 text-sm font-semibold text-zinc-900 select-none dark:border-zinc-800 dark:text-zinc-50">
          Rincian Kunjungan ({data.visits.length} layanan) — klik untuk buka
        </summary>
        <div className="max-h-[32rem] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white dark:bg-zinc-900">
              <tr className="table-head-row">
                <Th>Tanggal</Th>
                {showBranchCol && <Th>Cabang</Th>}
                <Th>Pasien</Th>
                <Th>Umur</Th>
                <Th>Keluhan</Th>
                <Th>Rekomendasi</Th>
                <Th>Terapis</Th>
                <Th>Layanan</Th>
                <Th>Bayar</Th>
                <Th right>Harga</Th>
                <Th right>Komisi</Th>
              </tr>
            </thead>
            <tbody>
              {data.visits.length === 0 && (
                <tr>
                  <td
                    colSpan={11}
                    className="px-4 py-6 text-center text-zinc-400"
                  >
                    Tidak ada kunjungan pada rentang ini.
                  </td>
                </tr>
              )}
              {data.visits.map((v, i) => (
                <tr key={i} className="table-row">
                  <Td>
                    <span className="whitespace-nowrap">
                      {shortDate(v.visit_date)}
                    </span>
                  </Td>
                  {showBranchCol && <Td muted>{v.branch_name}</Td>}
                  <Td>
                    {v.patient_name}
                    {v.is_special && (
                      <span className="badge badge-orange ml-2">Istimewa</span>
                    )}
                  </Td>
                  <Td muted>{v.age ?? "–"}</Td>
                  <Td muted>{v.complaint ?? "–"}</Td>
                  <Td muted>{v.recommendation ?? "–"}</Td>
                  <Td>{v.therapist_name}</Td>
                  <Td>{v.service_name}</Td>
                  <Td muted>{v.payment_method.toUpperCase()}</Td>
                  <Td right>{formatRupiah(v.price)}</Td>
                  <Td right muted>
                    {formatRupiah(v.commission_amount)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
