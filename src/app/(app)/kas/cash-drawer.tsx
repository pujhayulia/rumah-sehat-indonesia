"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatRupiah } from "@/lib/format";
import type { CashDrawerDay } from "@/types/database";
import { saveDrawerDay } from "./drawer-actions";
import { expectedClosing, type DrawerFlow } from "./drawer-math";

export interface DrawerHistoryRow {
  day: string;
  opening: number;
  expected: number;
  counted: number | null;
}

function toNumber(value: string) {
  return value.trim() === "" ? 0 : Number(value);
}

function Line({ label, value, sign, hint }: { label: string; value: number; sign?: "+" | "-"; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <div>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">{label}</p>
        {hint && <p className="text-[11px] text-zinc-500">{hint}</p>}
      </div>
      <p
        className={`whitespace-nowrap text-sm font-medium ${
          sign === "+" ? "text-emerald-600" : sign === "-" ? "text-rose-600" : ""
        }`}
      >
        {sign ? `${sign} ` : ""}
        {formatRupiah(value)}
      </p>
    </div>
  );
}

export function CashDrawer({
  branchId,
  branchName,
  day,
  record,
  suggestedOpening,
  openingSource,
  flow,
  history,
}: {
  branchId: string;
  branchName: string;
  day: string;
  record: CashDrawerDay | null;
  suggestedOpening: number;
  openingSource: string;
  flow: DrawerFlow;
  history: DrawerHistoryRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [opening, setOpening] = useState(String(record ? Number(record.opening_balance) : suggestedOpening));
  const [commissionPaid, setCommissionPaid] = useState(
    String(record ? Number(record.commission_paid) : flow.commissionTotal)
  );
  const [deposit, setDeposit] = useState(record ? String(Number(record.deposit)) : "0");
  const [counted, setCounted] = useState(record?.closing_counted != null ? String(Number(record.closing_counted)) : "");
  const [note, setNote] = useState(record?.note ?? "");

  const expected = expectedClosing(toNumber(opening), flow, toNumber(commissionPaid), toNumber(deposit));
  const difference = counted.trim() === "" ? null : toNumber(counted) - expected;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await saveDrawerDay({
        branchId,
        day,
        openingBalance: toNumber(opening),
        commissionPaid: toNumber(commissionPaid),
        deposit: toNumber(deposit),
        closingCounted: counted.trim() === "" ? null : toNumber(counted),
        note,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <div className="card flex flex-col gap-4 p-4">
      <div>
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          Kas Tunai (Uang di Laci) — {branchName}, {day}
        </h2>
        <p className="text-xs text-zinc-500">
          Isi saat tutup klinik: hitung uang fisik di laci, lalu cocokkan dengan &ldquo;Saldo akhir seharusnya&rdquo;.
          QRIS dan transfer tidak dihitung karena tidak masuk laci.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div>
            <label className="field-label">Saldo awal (uang di laci saat buka)</label>
            <input
              type="number"
              min={0}
              value={opening}
              onChange={(e) => setOpening(e.target.value)}
              className="field-input"
            />
            <p className="mt-1 text-[11px] text-zinc-500">
              {record ? "Sudah tersimpan untuk hari ini (boleh diubah)." : openingSource}
            </p>
            {record && toNumber(opening) !== suggestedOpening && (
              <button
                type="button"
                onClick={() => setOpening(String(suggestedOpening))}
                className="mt-1 text-[11px] font-medium text-orange-700 hover:underline dark:text-orange-300"
              >
                Saldo akhir hari sebelumnya {formatRupiah(suggestedOpening)} — pakai angka ini
              </button>
            )}
          </div>
          <div>
            <label className="field-label">Fee terapis dibayar tunai hari ini</label>
            <input
              type="number"
              min={0}
              value={commissionPaid}
              onChange={(e) => setCommissionPaid(e.target.value)}
              className="field-input"
            />
            <p className="mt-1 text-[11px] text-zinc-500">
              Total fee terapis hari ini {formatRupiah(flow.commissionTotal)}. Isi 0 kalau fee tidak dibayar dari laci.
            </p>
          </div>
          <div>
            <label className="field-label">Setoran / uang diambil dari laci</label>
            <input
              type="number"
              min={0}
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
              className="field-input"
            />
            <p className="mt-1 text-[11px] text-zinc-500">mis. disetor ke owner atau ke bank.</p>
          </div>
          <div>
            <label className="field-label">Uang fisik di laci saat tutup (hasil hitung)</label>
            <input
              type="number"
              min={0}
              value={counted}
              onChange={(e) => setCounted(e.target.value)}
              placeholder="hitung uangnya, lalu isi di sini"
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Catatan</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="mis. selisih karena kembalian"
              className="field-input"
            />
          </div>
        </div>

        <div className="flex flex-col">
          <div className="rounded-lg border border-orange-100 p-3 dark:border-zinc-800">
            <Line label="Saldo awal" value={toNumber(opening)} />
            <Line label="Uang tunai masuk" value={flow.cashIn} sign="+" hint="pasien bayar tunai, penjualan tunai, pemasukan lain" />
            <Line label="Pengeluaran tunai" value={flow.cashOut} sign="-" hint="dari menu Pengeluaran yang dibayar tunai" />
            <Line label="Fee terapis dibayar tunai" value={toNumber(commissionPaid)} sign="-" />
            <Line label="Setoran / diambil" value={toNumber(deposit)} sign="-" />
            <div className="mt-2 border-t border-orange-100 pt-2 dark:border-zinc-800">
              <div className="flex items-baseline justify-between">
                <p className="text-sm font-semibold">Saldo akhir seharusnya</p>
                <p className="text-base font-semibold text-orange-600 dark:text-orange-400">{formatRupiah(expected)}</p>
              </div>
              {difference !== null && (
                <div
                  className={`mt-2 rounded-lg px-3 py-2 text-sm ${
                    difference === 0
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400"
                      : "bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
                  }`}
                >
                  {difference === 0
                    ? "Cocok — uang di laci sama dengan catatan."
                    : difference > 0
                      ? `Uang di laci LEBIH ${formatRupiah(difference)} dari catatan.`
                      : `Uang di laci KURANG ${formatRupiah(-difference)} dari catatan.`}
                </div>
              )}
            </div>
          </div>

          {error && (
            <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950/30 dark:text-rose-400">
              {error}
            </p>
          )}
          {saved && !error && <p className="mt-3 text-sm text-emerald-600">Tersimpan.</p>}
          <div className="mt-3">
            <button type="submit" disabled={isPending} className="btn-primary">
              {isPending ? "Menyimpan..." : record ? "Simpan Perubahan Kas Tunai" : "Simpan Kas Tunai"}
            </button>
          </div>
        </div>
      </form>

      {history.length > 0 && (
        <div className="overflow-x-auto">
          <p className="mb-2 text-xs font-semibold uppercase text-zinc-500">Riwayat kas tunai</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="table-head-row">
                <th className="px-3 py-2 font-medium">Tanggal</th>
                <th className="px-3 py-2 text-right font-medium">Saldo awal</th>
                <th className="px-3 py-2 text-right font-medium">Seharusnya</th>
                <th className="px-3 py-2 text-right font-medium">Uang fisik</th>
                <th className="px-3 py-2 text-right font-medium">Selisih</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => {
                const diff = h.counted === null ? null : h.counted - h.expected;
                return (
                  <tr key={h.day} className="table-row">
                    <td className="whitespace-nowrap px-3 py-2">{h.day}</td>
                    <td className="px-3 py-2 text-right">{formatRupiah(h.opening)}</td>
                    <td className="px-3 py-2 text-right">{formatRupiah(h.expected)}</td>
                    <td className="px-3 py-2 text-right">{h.counted === null ? "-" : formatRupiah(h.counted)}</td>
                    <td
                      className={`px-3 py-2 text-right font-medium ${
                        diff === null ? "text-zinc-400" : diff === 0 ? "text-emerald-600" : "text-amber-600"
                      }`}
                    >
                      {diff === null ? "belum dihitung" : diff === 0 ? "cocok" : `${diff > 0 ? "+" : "-"} ${formatRupiah(Math.abs(diff))}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
