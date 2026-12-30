import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { BranchSelection } from "@/lib/branch";
import { EXPENSE_CATEGORY_LABEL } from "../pengeluaran/categories";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export type ReportGroup = "day" | "week" | "month";
export const GROUP_LABEL: Record<ReportGroup, string> = { day: "Harian", week: "Mingguan", month: "Bulanan" };

export const CATEGORY_LABEL: Record<string, string> = {
  ...EXPENSE_CATEGORY_LABEL,
  service_income: "Pemasukan Layanan",
  commission_payout: "Komisi Terapis",
  meal_allowance: "Uang Makan Terapis",
  operational: "Operasional",
  product_sale: "Penjualan Barang",
  other: "Lainnya",
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function shortDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}

// Rentang default: 7 hari terakhir. Grup default: harian.
export function resolveRange(params: { from?: string; to?: string; group?: string }) {
  const today = todayStr();
  let from = params.from && DATE_RE.test(params.from) ? params.from : addDays(today, -6);
  let to = params.to && DATE_RE.test(params.to) ? params.to : today;
  if (from > to) [from, to] = [to, from];
  const group: ReportGroup = params.group === "week" || params.group === "month" ? params.group : "day";
  return { from, to, group };
}

// Kunci & label periode untuk satu tanggal
function periodOf(date: string, group: ReportGroup) {
  if (group === "day") return { key: date, start: date, end: date };
  if (group === "month") {
    const start = `${date.slice(0, 7)}-01`;
    const d = new Date(`${start}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + 1);
    d.setUTCDate(0);
    return { key: date.slice(0, 7), start, end: d.toISOString().slice(0, 10) };
  }
  // minggu: Senin s/d Minggu
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const start = addDays(date, -((day + 6) % 7));
  return { key: start, start, end: addDays(start, 6) };
}

function periodLabel(group: ReportGroup, start: string, end: string, range: { from: string; to: string }) {
  if (group === "day") return shortDate(start);
  if (group === "month") {
    const [y, m] = start.split("-").map(Number);
    return `${MONTHS[m - 1]} ${y}`;
  }
  // potong ke rentang laporan supaya tidak menampilkan tanggal di luar pilihan
  const s = start < range.from ? range.from : start;
  const e = end > range.to ? range.to : end;
  return s === e ? shortDate(s) : `${shortDate(s)} – ${shortDate(e)}`;
}

export interface Money {
  qris: number; // pemasukan layanan via QRIS
  cash: number; // pemasukan layanan tunai
  penjualan: number; // penjualan barang (menu Penjualan Barang)
  lainMasuk: number; // pemasukan lain (dicatat manual)
  totalMasuk: number;
  komisi: number; // fee terapis dari kunjungan
  uangMakan: number;
  operasional: number;
  lainKeluar: number;
  totalKeluar: number;
  saldo: number;
}

export interface PeriodRow extends Money {
  key: string;
  label: string;
  branchName: string;
  pasien: number; // jumlah orang (nama pasien unik per hari)
  layanan: number; // jumlah layanan/terapi yang diberikan
  istimewa: number;
  hariTanpaPasien: number;
  hariBelumDiisi: number;
  catatan: string;
}

export interface VisitDetail {
  visit_date: string;
  branch_name: string;
  patient_name: string;
  age: number | null;
  complaint: string | null;
  recommendation: string | null;
  note: string | null;
  therapist_name: string;
  service_name: string;
  payment_method: string;
  price: number;
  commission_amount: number;
  is_special: boolean;
}

export interface CashDetail {
  date: string;
  branch_name: string;
  type: "income" | "expense";
  category: string;
  description: string | null;
  therapist_name: string | null;
  amount: number;
}

export interface TherapistSummary {
  name: string;
  layanan: number;
  komisi: number;
  uangMakan: number;
  total: number;
}

export interface ReportData {
  from: string;
  to: string;
  group: ReportGroup;
  branchLabel: string;
  isAll: boolean;
  periods: PeriodRow[];
  totals: Money & { pasien: number; layanan: number; istimewa: number; hariTanpaPasien: number; hariBelumDiisi: number };
  perBranch: (Money & { name: string; pasien: number; layanan: number })[];
  therapists: TherapistSummary[];
  visits: VisitDetail[];
  manualCash: CashDetail[];
}

type Joined = { name: string } | { name: string }[] | null;
const nameOf = (j: Joined) => (Array.isArray(j) ? j[0]?.name : j?.name) ?? null;

function emptyMoney(): Money {
  return { qris: 0, cash: 0, penjualan: 0, lainMasuk: 0, totalMasuk: 0, komisi: 0, uangMakan: 0, operasional: 0, lainKeluar: 0, totalKeluar: 0, saldo: 0 };
}

const MONEY_KEYS = Object.keys(emptyMoney()) as (keyof Money)[];

function addMoney(target: Money, src: Money) {
  for (const k of MONEY_KEYS) target[k] += src[k];
}

// Supabase membatasi 1000 baris per permintaan, jadi ambil bertahap
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const size = 1000;
  const out: T[] = [];
  for (let i = 0; ; i += size) {
    const { data } = await build(i, i + size - 1);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < size) break;
  }
  return out;
}

// Dipakai halaman Laporan dan file download (PDF/Excel), supaya angkanya selalu sama.
// Resepsionis otomatis hanya mendapat data cabangnya (lewat selection + RLS database).
export async function getReportData(
  selection: BranchSelection,
  range: { from: string; to: string; group: ReportGroup }
): Promise<ReportData> {
  const supabase = await createClient();
  const { from, to, group } = range;
  const branchId = selection.branchId;

  const [{ data: branchRows }, visitRows, cashRows, { data: noPatientRows }] = await Promise.all([
    supabase.from("branches").select("id, name").order("name"),
    fetchAll<{
      visit_date: string;
      branch_id: string;
      patient_name: string;
      age: number | null;
      complaint: string | null;
      recommendation: string | null;
      note: string | null;
      payment_method: string;
      price: number;
      commission_amount: number;
      is_special: boolean;
      therapists: Joined;
      services: Joined;
    }>((a, b) => {
      let q = supabase
        .from("visits")
        .select(
          "visit_date, branch_id, patient_name, age, complaint, recommendation, note, payment_method, price, commission_amount, is_special, therapists(name), services(name)"
        )
        .gte("visit_date", from)
        .lte("visit_date", to)
        .order("visit_date")
        .order("created_at")
        .range(a, b);
      if (branchId) q = q.eq("branch_id", branchId);
      return q;
    }),
    fetchAll<{
      transaction_date: string;
      branch_id: string;
      type: "income" | "expense";
      category: string;
      amount: number;
      payment_method: string | null;
      description: string | null;
      visit_id: string | null;
      therapists: Joined;
    }>((a, b) => {
      let q = supabase
        .from("cash_transactions")
        .select("transaction_date, branch_id, type, category, amount, payment_method, description, visit_id, therapists(name)")
        .gte("transaction_date", from)
        .lte("transaction_date", to)
        .order("transaction_date")
        .order("created_at")
        .range(a, b);
      if (branchId) q = q.eq("branch_id", branchId);
      return q;
    }),
    (() => {
      let q = supabase.from("no_patient_days").select("day, branch_id, note").gte("day", from).lte("day", to);
      if (branchId) q = q.eq("branch_id", branchId);
      return q;
    })(),
  ]);

  const branches = (branchRows ?? []) as { id: string; name: string }[];
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  const scopeBranches = branchId ? branches.filter((b) => b.id === branchId) : branches;

  // ---------- data per hari per cabang ----------
  interface Day extends Money {
    pasienSet: Set<string>;
    layanan: number;
    istimewaSet: Set<string>;
    tanpaPasien: string | null | undefined; // undefined = tidak ditandai
    adaData: boolean;
  }
  const days = new Map<string, Day>();
  const dayOf = (date: string, bId: string) => {
    const k = `${date}|${bId}`;
    let d = days.get(k);
    if (!d) {
      d = { ...emptyMoney(), pasienSet: new Set(), layanan: 0, istimewaSet: new Set(), tanpaPasien: undefined, adaData: false };
      days.set(k, d);
    }
    return d;
  };

  // semua tanggal dalam rentang (sampai hari ini) dibuat, supaya hari yang belum diisi kelihatan
  const lastDay = to > todayStr() ? todayStr() : to;
  for (let d = from, n = 0; d <= lastDay && n < 400; d = addDays(d, 1), n++) {
    for (const b of scopeBranches) dayOf(d, b.id);
  }

  const visits: VisitDetail[] = [];
  for (const v of visitRows) {
    const d = dayOf(v.visit_date, v.branch_id);
    const person = v.patient_name.trim().toLowerCase();
    d.pasienSet.add(person);
    d.layanan += 1;
    if (v.is_special) d.istimewaSet.add(person);
    d.adaData = true;
    visits.push({
      visit_date: v.visit_date,
      branch_name: branchName.get(v.branch_id) ?? "-",
      patient_name: v.patient_name,
      age: v.age,
      complaint: v.complaint,
      recommendation: v.recommendation,
      note: v.note,
      therapist_name: nameOf(v.therapists) ?? "-",
      service_name: nameOf(v.services) ?? "-",
      payment_method: v.payment_method,
      price: Number(v.price),
      commission_amount: Number(v.commission_amount),
      is_special: v.is_special,
    });
  }

  const manualCash: CashDetail[] = [];
  const mealByTherapist = new Map<string, number>();
  for (const c of cashRows) {
    const d = dayOf(c.transaction_date, c.branch_id);
    const amount = Number(c.amount);
    d.adaData = true;
    if (c.type === "income") {
      if (c.category === "service_income" && c.payment_method === "qris") d.qris += amount;
      else if (c.category === "service_income") d.cash += amount;
      else if (c.category === "product_sale") d.penjualan += amount;
      else d.lainMasuk += amount;
      d.totalMasuk += amount;
    } else {
      if (c.category === "commission_payout") d.komisi += amount;
      else if (c.category === "meal_allowance") d.uangMakan += amount;
      else if (c.category === "operational") d.operasional += amount;
      else d.lainKeluar += amount;
      d.totalKeluar += amount;
    }
    d.saldo = d.totalMasuk - d.totalKeluar;

    const therapist = nameOf(c.therapists);
    if (c.category === "meal_allowance" && therapist) {
      mealByTherapist.set(therapist, (mealByTherapist.get(therapist) ?? 0) + amount);
    }
    if (!c.visit_id) {
      manualCash.push({
        date: c.transaction_date,
        branch_name: branchName.get(c.branch_id) ?? "-",
        type: c.type,
        category: c.category,
        description: c.description,
        therapist_name: therapist ?? (c.category === "meal_allowance" ? "Semua terapis" : null),
        amount,
      });
    }
  }

  for (const n of (noPatientRows ?? []) as { day: string; branch_id: string; note: string | null }[]) {
    const d = dayOf(n.day, n.branch_id);
    d.tanpaPasien = n.note ?? null;
    d.adaData = true;
  }

  // ---------- kelompokkan ke periode (hari/minggu/bulan) ----------
  const periodMap = new Map<string, PeriodRow & { notes: string[] }>();
  const sortedKeys = [...days.keys()].sort();
  for (const k of sortedKeys) {
    const [date, bId] = k.split("|");
    const d = days.get(k)!;
    const p = periodOf(date, group);
    const pk = `${p.key}|${selection.isAll ? bId : ""}`;
    let row = periodMap.get(pk);
    if (!row) {
      row = {
        ...emptyMoney(),
        key: pk,
        label: periodLabel(group, p.start, p.end, { from, to }),
        branchName: branchName.get(bId) ?? "-",
        pasien: 0,
        layanan: 0,
        istimewa: 0,
        hariTanpaPasien: 0,
        hariBelumDiisi: 0,
        catatan: "",
        notes: [],
      };
      periodMap.set(pk, row);
    }
    addMoney(row, d);
    row.pasien += d.pasienSet.size;
    row.layanan += d.layanan;
    row.istimewa += d.istimewaSet.size;
    const prefix = group === "day" ? "" : `${shortDate(date)}: `;
    if (d.tanpaPasien !== undefined) {
      row.hariTanpaPasien += 1;
      if (group === "day") row.notes.push(`Tidak ada pasien${d.tanpaPasien ? ` (${d.tanpaPasien})` : ""}`);
    } else if (!d.adaData) {
      row.hariBelumDiisi += 1;
      if (group === "day") row.notes.push("Belum ada data yang diinput");
    }
    if (d.istimewaSet.size > 0 && group === "day") row.notes.push(`${prefix}${d.istimewaSet.size} pasien istimewa`);
  }

  const periods: PeriodRow[] = [...periodMap.values()].map(({ notes, ...row }) => {
    if (group !== "day") {
      if (row.hariTanpaPasien > 0) notes.push(`${row.hariTanpaPasien} hari tanpa pasien`);
      if (row.hariBelumDiisi > 0) notes.push(`${row.hariBelumDiisi} hari belum diinput`);
      if (row.istimewa > 0) notes.push(`${row.istimewa} pasien istimewa`);
    }
    return { ...row, catatan: notes.join("; ") };
  });

  // ---------- total & per cabang ----------
  const totals = { ...emptyMoney(), pasien: 0, layanan: 0, istimewa: 0, hariTanpaPasien: 0, hariBelumDiisi: 0 };
  for (const p of periods) {
    addMoney(totals, p);
    totals.pasien += p.pasien;
    totals.layanan += p.layanan;
    totals.istimewa += p.istimewa;
    totals.hariTanpaPasien += p.hariTanpaPasien;
    totals.hariBelumDiisi += p.hariBelumDiisi;
  }

  const perBranchMap = new Map<string, Money & { name: string; pasien: number; layanan: number }>();
  for (const [k, d] of days) {
    const name = branchName.get(k.split("|")[1]) ?? "-";
    let b = perBranchMap.get(name);
    if (!b) {
      b = { ...emptyMoney(), name, pasien: 0, layanan: 0 };
      perBranchMap.set(name, b);
    }
    addMoney(b, d);
    b.pasien += d.pasienSet.size;
    b.layanan += d.layanan;
  }

  // ---------- per terapis ----------
  const therapistMap = new Map<string, TherapistSummary>();
  const therapistOf = (name: string) => {
    let t = therapistMap.get(name);
    if (!t) {
      t = { name, layanan: 0, komisi: 0, uangMakan: 0, total: 0 };
      therapistMap.set(name, t);
    }
    return t;
  };
  for (const v of visits) {
    const t = therapistOf(v.therapist_name);
    t.layanan += 1;
    t.komisi += v.commission_amount;
  }
  for (const [name, amount] of mealByTherapist) therapistOf(name).uangMakan += amount;
  for (const t of therapistMap.values()) t.total = t.komisi + t.uangMakan;

  return {
    from,
    to,
    group,
    branchLabel: branchId ? branchName.get(branchId) ?? "-" : "Semua Cabang",
    isAll: selection.isAll,
    periods,
    totals,
    perBranch: [...perBranchMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
    therapists: [...therapistMap.values()].sort((a, b) => b.total - a.total),
    visits,
    manualCash,
  };
}
