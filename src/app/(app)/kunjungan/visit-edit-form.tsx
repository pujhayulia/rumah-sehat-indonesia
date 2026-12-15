"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Service, ServicePrice, Therapist } from "@/types/database";
import type { VisitRow } from "./visit-list";
import { updateVisit } from "./actions";

export function VisitEditForm({
  visit,
  therapists,
  services,
  prices,
  maxDate,
  onDone,
}: {
  visit: VisitRow;
  therapists: Therapist[];
  services: Service[];
  prices: ServicePrice[];
  maxDate: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [visitDate, setVisitDate] = useState(visit.visit_date);
  const [patientName, setPatientName] = useState(visit.patient_name);
  const [age, setAge] = useState(visit.age != null ? String(visit.age) : "");
  const [complaint, setComplaint] = useState(visit.complaint ?? "");
  const [recommendation, setRecommendation] = useState(visit.recommendation ?? "");
  const [therapistId, setTherapistId] = useState(visit.therapist_id);
  const [serviceId, setServiceId] = useState(visit.service_id);
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "cash">(visit.payment_method === "qris" ? "qris" : "cash");
  const [isSpecial, setIsSpecial] = useState(visit.is_special);

  // Hanya terapis & layanan di cabang kunjungan ini
  const branchTherapists = therapists.filter((t) => t.branch_id === visit.branch_id);
  if (!branchTherapists.some((t) => t.id === visit.therapist_id)) {
    // terapis lama mungkin sudah nonaktif — tetap tampilkan supaya tidak hilang
    branchTherapists.unshift({ id: visit.therapist_id, name: visit.therapists?.name ?? "(terapis lama)" } as Therapist);
  }
  const branchPrices = new Map(prices.filter((p) => p.branch_id === visit.branch_id).map((p) => [p.service_id, p]));
  const branchServices = services.filter((s) => branchPrices.has(s.id) || s.id === visit.service_id);

  // Perkiraan harga baru untuk ditampilkan (server yang menghitung pastinya)
  const keepOldPrice = serviceId === visit.service_id && isSpecial === visit.is_special;
  const p = branchPrices.get(serviceId);
  const newPrice = isSpecial ? 0 : keepOldPrice ? Number(visit.price) : Number(p?.price ?? 0);
  const newCommission = isSpecial ? 0 : keepOldPrice ? Number(visit.commission_amount) : Number(p?.commission_amount ?? 0);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await updateVisit(visit.id, {
        visitDate,
        patientName,
        age: age ? Number(age) : null,
        complaint,
        recommendation,
        therapistId,
        serviceId,
        paymentMethod,
        isSpecial,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
      onDone();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Edit Kunjungan</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="field-label">Tanggal</label>
          <input
            type="date"
            required
            max={maxDate}
            value={visitDate}
            onChange={(e) => setVisitDate(e.target.value)}
            className="field-input"
          />
        </div>
        <div>
          <label className="field-label">Nama Pasien</label>
          <input required value={patientName} onChange={(e) => setPatientName(e.target.value)} className="field-input" />
        </div>
        <div>
          <label className="field-label">Umur</label>
          <input type="number" min={0} value={age} onChange={(e) => setAge(e.target.value)} className="field-input" />
        </div>
        <div>
          <label className="field-label">Terapis</label>
          <select value={therapistId} onChange={(e) => setTherapistId(e.target.value)} className="field-input">
            {branchTherapists.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label">Layanan</label>
          <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="field-input">
            {branchServices.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label">Bayar</label>
          <div className="flex gap-1">
            {(["cash", "qris"] as const).map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setPaymentMethod(m)}
                className={`toggle-btn flex-1 px-2 py-2 text-xs ${
                  paymentMethod === m ? "toggle-btn-active" : "toggle-btn-inactive"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="field-label">Penyakit / Keluhan</label>
          <input value={complaint} onChange={(e) => setComplaint(e.target.value)} className="field-input" />
        </div>
        <div>
          <label className="field-label">Rekomendasi</label>
          <input value={recommendation} onChange={(e) => setRecommendation(e.target.value)} className="field-input" />
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={isSpecial}
          onChange={(e) => setIsSpecial(e.target.checked)}
          className="h-4 w-4 accent-orange-600"
        />
        Pasien Istimewa (gratis, terapis tidak dapat fee)
      </label>

      <p className="rounded-lg bg-orange-50/60 px-3 py-2 text-xs text-zinc-600 dark:bg-orange-950/20 dark:text-zinc-400">
        Setelah disimpan: harga Rp {newPrice.toLocaleString("id-ID")} · komisi Rp {newCommission.toLocaleString("id-ID")}.
        Buku Kas dan Laporan ikut diperbarui otomatis.
        {keepOldPrice ? "" : " Harga mengikuti tarif layanan yang berlaku sekarang."}
      </p>

      {error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950/30 dark:text-rose-400">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={isPending} className="btn-primary">
          {isPending ? "Menyimpan..." : "Simpan Perubahan"}
        </button>
        <button type="button" onClick={onDone} disabled={isPending} className="btn-secondary">
          Batal
        </button>
      </div>
    </form>
  );
}
