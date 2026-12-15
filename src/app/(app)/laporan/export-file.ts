import "server-only";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatRupiah } from "@/lib/format";
import { CATEGORY_LABEL, GROUP_LABEL, shortDate, type ReportData } from "./report-data";

const BRAND: [number, number, number] = [234, 88, 12]; // oranye RSI
const INK: [number, number, number] = [38, 33, 15];
const RUPIAH_FMT = '"Rp" #,##0';

export function reportFileName(data: ReportData, ext: "pdf" | "xlsx") {
  const branch = data.branchLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const group = GROUP_LABEL[data.group].toLowerCase();
  return `laporan-rsi-${branch}-${group}-${data.from}-sd-${data.to}.${ext}`;
}

const KETERANGAN = [
  "Pasien = jumlah orang yang datang (nama sama di hari yang sama dihitung 1). Layanan = jumlah terapi yang diberikan.",
  "Qris & Cash = pemasukan dari kunjungan sesuai metode bayar. Penjualan = menu Penjualan Barang. Masuk Lain = pemasukan di luar kunjungan (dicatat manual).",
  "Komisi = fee terapis dari kunjungan (otomatis). Uang Makan & Operasional = dicatat lewat menu Pengeluaran.",
  "Saldo = Total Masuk - Total Keluar. Pasien istimewa (gratis) dihitung sebagai pasien dengan nominal Rp0.",
  "\"Belum ada data\" = tanggal tanpa kunjungan maupun pengeluaran yang diinput, cek apakah terlewat.",
];

function periodColumnTitle(data: ReportData) {
  return { day: "Tanggal", week: "Minggu", month: "Bulan" }[data.group];
}

// =========================================================
// EXCEL
// =========================================================
export async function buildExcel(data: ReportData): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Sistem Resepsionis RSI";
  wb.created = new Date();
  const t = data.totals;

  const styleHeader = (row: ExcelJS.Row) => {
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.eachCell((c) => {
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEA580C" } };
      c.alignment = { vertical: "middle", wrapText: true };
    });
  };
  const styleTotal = (row: ExcelJS.Row) => {
    row.font = { bold: true };
    row.eachCell((c) => {
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEDD5" } };
    });
  };

  // --- Ringkasan
  const ws = wb.addWorksheet("Ringkasan");
  ws.columns = [{ width: 30 }, { width: 22 }, { width: 22 }, { width: 22 }];
  ws.addRow(["Laporan Rumah Sehat Indonesia"]).font = { bold: true, size: 14 };
  ws.addRow(["Cabang", data.branchLabel]);
  ws.addRow(["Periode", `${shortDate(data.from)} s/d ${shortDate(data.to)}`]);
  ws.addRow(["Tampilan", GROUP_LABEL[data.group]]);
  ws.addRow([]);
  styleHeader(ws.addRow(["Keterangan", "Jumlah"]));
  ws.addRow(["Pasien (orang)", t.pasien]);
  ws.addRow(["Layanan diberikan", t.layanan]);
  ws.addRow(["Pasien istimewa (gratis)", t.istimewa]);
  ws.addRow(["Hari tanpa pasien", t.hariTanpaPasien]);
  ws.addRow(["Hari belum ada data", t.hariBelumDiisi]);
  const money: [string, number, boolean?][] = [
    ["Qris", t.qris],
    ["Cash", t.cash],
    ["Penjualan barang", t.penjualan],
    ["Pemasukan lain", t.lainMasuk],
    ["TOTAL MASUK", t.totalMasuk, true],
    ["Komisi terapis", t.komisi],
    ["Uang makan terapis", t.uangMakan],
    ["Operasional", t.operasional],
    ["Pengeluaran lain", t.lainKeluar],
    ["TOTAL KELUAR", t.totalKeluar, true],
    ["SALDO", t.saldo, true],
  ];
  for (const [label, value, bold] of money) {
    const row = ws.addRow([label, value]);
    row.getCell(2).numFmt = RUPIAH_FMT;
    if (bold) styleTotal(row);
  }

  if (data.isAll && data.perBranch.length > 0) {
    ws.addRow([]);
    styleHeader(ws.addRow(["Cabang", "Pasien", "Total Masuk", "Total Keluar", "Saldo"]));
    ws.getColumn(5).width = 22;
    for (const b of data.perBranch) {
      const row = ws.addRow([b.name, b.pasien, b.totalMasuk, b.totalKeluar, b.saldo]);
      [3, 4, 5].forEach((i) => (row.getCell(i).numFmt = RUPIAH_FMT));
    }
  }

  ws.addRow([]);
  ws.addRow(["Keterangan:"]).font = { bold: true };
  for (const k of KETERANGAN) ws.addRow([`• ${k}`]);

  // --- Rekap per periode
  const rekap = wb.addWorksheet(`Rekap ${GROUP_LABEL[data.group]}`);
  rekap.columns = [
    { header: periodColumnTitle(data), key: "label", width: data.group === "week" ? 26 : 16 },
    ...(data.isAll ? [{ header: "Cabang", key: "branchName", width: 14 }] : []),
    { header: "Pasien", key: "pasien", width: 8 },
    { header: "Layanan", key: "layanan", width: 9 },
    { header: "Qris", key: "qris", width: 14, style: { numFmt: RUPIAH_FMT } },
    { header: "Cash", key: "cash", width: 14, style: { numFmt: RUPIAH_FMT } },
    { header: "Penjualan", key: "penjualan", width: 13, style: { numFmt: RUPIAH_FMT } },
    { header: "Masuk Lain", key: "lainMasuk", width: 13, style: { numFmt: RUPIAH_FMT } },
    { header: "Total Masuk", key: "totalMasuk", width: 15, style: { numFmt: RUPIAH_FMT } },
    { header: "Komisi", key: "komisi", width: 14, style: { numFmt: RUPIAH_FMT } },
    { header: "Uang Makan", key: "uangMakan", width: 13, style: { numFmt: RUPIAH_FMT } },
    { header: "Operasional", key: "ops", width: 14, style: { numFmt: RUPIAH_FMT } },
    { header: "Total Keluar", key: "totalKeluar", width: 15, style: { numFmt: RUPIAH_FMT } },
    { header: "Saldo", key: "saldo", width: 15, style: { numFmt: RUPIAH_FMT } },
    { header: "Keterangan", key: "catatan", width: 40 },
  ];
  styleHeader(rekap.getRow(1));
  for (const p of data.periods) rekap.addRow({ ...p, ops: p.operasional + p.lainKeluar });
  styleTotal(
    rekap.addRow({
      label: "TOTAL",
      ...t,
      ops: t.operasional + t.lainKeluar,
      catatan: "",
      branchName: "",
    })
  );
  rekap.views = [{ state: "frozen", ySplit: 1 }];

  // --- Terapis
  const ter = wb.addWorksheet("Rekap Terapis");
  ter.columns = [
    { header: "Terapis", key: "name", width: 26 },
    { header: "Layanan", key: "layanan", width: 10 },
    { header: "Komisi", key: "komisi", width: 16, style: { numFmt: RUPIAH_FMT } },
    { header: "Uang Makan", key: "uangMakan", width: 16, style: { numFmt: RUPIAH_FMT } },
    { header: "Total Diterima", key: "total", width: 18, style: { numFmt: RUPIAH_FMT } },
  ];
  styleHeader(ter.getRow(1));
  for (const th of data.therapists) ter.addRow(th);

  // --- Rincian pengeluaran
  const exp = wb.addWorksheet("Rincian Pengeluaran");
  exp.columns = [
    { header: "Tanggal", key: "date", width: 12 },
    { header: "Cabang", key: "branch_name", width: 14 },
    { header: "Jenis", key: "jenis", width: 12 },
    { header: "Kategori", key: "kategori", width: 20 },
    { header: "Keterangan", key: "description", width: 34 },
    { header: "Terapis", key: "therapist_name", width: 20 },
    { header: "Nominal", key: "amount", width: 15, style: { numFmt: RUPIAH_FMT } },
  ];
  styleHeader(exp.getRow(1));
  for (const c of data.manualCash) {
    exp.addRow({
      ...c,
      jenis: c.type === "income" ? "Pemasukan" : "Pengeluaran",
      kategori: c.type === "income" ? "Pemasukan Lain" : CATEGORY_LABEL[c.category] ?? c.category,
    });
  }
  exp.views = [{ state: "frozen", ySplit: 1 }];

  // --- Rincian kunjungan (format seperti laporan harian manual)
  const det = wb.addWorksheet("Rincian Kunjungan");
  det.columns = [
    { header: "Tanggal", key: "visit_date", width: 12 },
    { header: "Cabang", key: "branch_name", width: 14 },
    { header: "Pasien", key: "patient_name", width: 22 },
    { header: "Umur", key: "age", width: 7 },
    { header: "Keluhan", key: "complaint", width: 22 },
    { header: "Rekomendasi", key: "recommendation", width: 22 },
    { header: "Terapis", key: "therapist_name", width: 20 },
    { header: "Layanan", key: "service_name", width: 16 },
    { header: "Bayar", key: "payment_method", width: 8 },
    { header: "Harga", key: "price", width: 14, style: { numFmt: RUPIAH_FMT } },
    { header: "Komisi", key: "commission_amount", width: 14, style: { numFmt: RUPIAH_FMT } },
    { header: "Istimewa", key: "istimewa", width: 10 },
  ];
  styleHeader(det.getRow(1));
  for (const v of data.visits) {
    det.addRow({ ...v, payment_method: v.payment_method.toUpperCase(), istimewa: v.is_special ? "Ya" : "" });
  }
  det.views = [{ state: "frozen", ySplit: 1 }];

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

// =========================================================
// PDF (A4 mendatar supaya kolom rekap muat)
// =========================================================
export function buildPdf(data: ReportData): ArrayBuffer {
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 32;
  const t = data.totals;

  doc.setFillColor(...BRAND);
  doc.rect(0, 0, pageW, 62, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("Laporan Rumah Sehat Indonesia", margin, 28);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `${data.branchLabel}  |  ${shortDate(data.from)} s/d ${shortDate(data.to)}  |  Tampilan ${GROUP_LABEL[data.group]}`,
    margin,
    46
  );

  const base = {
    margin: { left: margin, right: margin },
    styles: { fontSize: 8, cellPadding: 3, textColor: INK },
    headStyles: { fillColor: BRAND, textColor: 255, fontStyle: "bold" as const },
    alternateRowStyles: { fillColor: [255, 247, 237] as [number, number, number] },
  };
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const section = (title: string, y: number) => {
    if (y > doc.internal.pageSize.getHeight() - 80) {
      doc.addPage();
      y = 40;
    }
    doc.setTextColor(...INK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(title, margin, y);
    return y + 6;
  };
  const right = (from: number, to: number) =>
    Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [from + i, { halign: "right" as const }]));

  // Ringkasan (dua tabel berdampingan)
  const startY = section("Ringkasan", 84);
  autoTable(doc, {
    ...base,
    startY,
    tableWidth: 250,
    head: [["Pasien & Hari", "Jumlah"]],
    body: [
      ["Pasien (orang)", String(t.pasien)],
      ["Layanan diberikan", String(t.layanan)],
      ["Pasien istimewa (gratis)", String(t.istimewa)],
      ["Hari tanpa pasien", String(t.hariTanpaPasien)],
      ["Hari belum ada data", String(t.hariBelumDiisi)],
    ],
    columnStyles: { 1: { halign: "right" } },
  });
  autoTable(doc, {
    ...base,
    startY,
    margin: { left: margin + 270, right: margin },
    tableWidth: 300,
    head: [["Uang", "Jumlah"]],
    body: [
      ["Qris", formatRupiah(t.qris)],
      ["Cash", formatRupiah(t.cash)],
      ["Penjualan barang", formatRupiah(t.penjualan)],
      ["Pemasukan lain", formatRupiah(t.lainMasuk)],
      [{ content: "Total Masuk", styles: { fontStyle: "bold" } }, { content: formatRupiah(t.totalMasuk), styles: { fontStyle: "bold" } }],
      ["Komisi terapis", formatRupiah(t.komisi)],
      ["Uang makan terapis", formatRupiah(t.uangMakan)],
      ["Operasional & lainnya", formatRupiah(t.operasional + t.lainKeluar)],
      [{ content: "Total Keluar", styles: { fontStyle: "bold" } }, { content: formatRupiah(t.totalKeluar), styles: { fontStyle: "bold" } }],
      [{ content: "SALDO", styles: { fontStyle: "bold" } }, { content: formatRupiah(t.saldo), styles: { fontStyle: "bold" } }],
    ],
    columnStyles: { 1: { halign: "right" } },
  });

  if (data.isAll && data.perBranch.length > 0) {
    autoTable(doc, {
      ...base,
      startY: section("Per Cabang", lastY() + 22),
      tableWidth: 520,
      head: [["Cabang", "Pasien", "Layanan", "Total Masuk", "Total Keluar", "Saldo"]],
      body: data.perBranch.map((b) => [
        b.name,
        String(b.pasien),
        String(b.layanan),
        formatRupiah(b.totalMasuk),
        formatRupiah(b.totalKeluar),
        formatRupiah(b.saldo),
      ]),
      columnStyles: right(1, 5),
    });
  }

  // Rekap per periode
  const off = data.isAll ? 1 : 0;
  autoTable(doc, {
    ...base,
    startY: section(`Rekap ${GROUP_LABEL[data.group]}`, lastY() + 22),
    head: [
      [
        periodColumnTitle(data),
        ...(data.isAll ? ["Cabang"] : []),
        "Pasien",
        "Layanan",
        "Qris",
        "Cash",
        "Penjualan",
        "Masuk Lain",
        "Total Masuk",
        "Komisi",
        "Uang Makan",
        "Operasional",
        "Total Keluar",
        "Saldo",
        "Keterangan",
      ],
    ],
    body: [
      ...data.periods.map((p) => [
        p.label,
        ...(data.isAll ? [p.branchName] : []),
        String(p.pasien),
        String(p.layanan),
        formatRupiah(p.qris),
        formatRupiah(p.cash),
        formatRupiah(p.penjualan),
        formatRupiah(p.lainMasuk),
        formatRupiah(p.totalMasuk),
        formatRupiah(p.komisi),
        formatRupiah(p.uangMakan),
        formatRupiah(p.operasional + p.lainKeluar),
        formatRupiah(p.totalKeluar),
        formatRupiah(p.saldo),
        p.catatan,
      ]),
      [
        "TOTAL",
        ...(data.isAll ? [""] : []),
        String(t.pasien),
        String(t.layanan),
        formatRupiah(t.qris),
        formatRupiah(t.cash),
        formatRupiah(t.penjualan),
        formatRupiah(t.lainMasuk),
        formatRupiah(t.totalMasuk),
        formatRupiah(t.komisi),
        formatRupiah(t.uangMakan),
        formatRupiah(t.operasional + t.lainKeluar),
        formatRupiah(t.totalKeluar),
        formatRupiah(t.saldo),
        "",
      ].map((content) => ({ content, styles: { fontStyle: "bold" as const, fillColor: [255, 237, 213] as [number, number, number] } })),
    ],
    // kolom angka rata kanan; kolom terakhir (Keterangan) tetap rata kiri
    columnStyles: {
      0: { cellWidth: data.group === "week" ? 70 : "auto" },
      ...right(1 + off, 12 + off),
      [13 + off]: { cellWidth: 100 },
    },
    didParseCell: (hook) => {
      // tandai tanggal yang belum ada data
      if (hook.section === "body" && data.group === "day") {
        const p = data.periods[hook.row.index];
        if (p && p.hariBelumDiisi > 0) hook.cell.styles.textColor = [180, 83, 9];
      }
    },
  });

  // Rekap terapis
  autoTable(doc, {
    ...base,
    startY: section("Rekap per Terapis", lastY() + 22),
    tableWidth: 520,
    head: [["Terapis", "Layanan", "Komisi", "Uang Makan", "Total Diterima"]],
    body:
      data.therapists.length === 0
        ? [[{ content: "Tidak ada data pada rentang ini.", colSpan: 5 }]]
        : data.therapists.map((th) => [
            th.name,
            String(th.layanan),
            formatRupiah(th.komisi),
            formatRupiah(th.uangMakan),
            formatRupiah(th.total),
          ]),
    columnStyles: right(1, 4),
  });

  // Rincian pengeluaran manual
  autoTable(doc, {
    ...base,
    startY: section("Rincian Pengeluaran & Pemasukan Lain", lastY() + 22),
    head: [["Tanggal", ...(data.isAll ? ["Cabang"] : []), "Kategori", "Keterangan", "Terapis", "Nominal"]],
    body:
      data.manualCash.length === 0
        ? [[{ content: "Tidak ada catatan pada rentang ini.", colSpan: data.isAll ? 6 : 5 }]]
        : data.manualCash.map((c) => [
            shortDate(c.date),
            ...(data.isAll ? [c.branch_name] : []),
            c.type === "income" ? "Pemasukan Lain" : CATEGORY_LABEL[c.category] ?? c.category,
            c.description ?? "-",
            c.therapist_name ?? "-",
            `${c.type === "income" ? "+" : "-"} ${formatRupiah(c.amount)}`,
          ]),
    columnStyles: { [4 + off]: { halign: "right" } },
  });

  // Rincian kunjungan
  autoTable(doc, {
    ...base,
    startY: section("Rincian Kunjungan", lastY() + 22),
    head: [
      [
        "Tanggal",
        ...(data.isAll ? ["Cabang"] : []),
        "Pasien",
        "Umur",
        "Keluhan",
        "Rekomendasi",
        "Terapis",
        "Layanan",
        "Bayar",
        "Harga",
        "Komisi",
      ],
    ],
    body:
      data.visits.length === 0
        ? [[{ content: "Tidak ada kunjungan pada rentang ini.", colSpan: data.isAll ? 11 : 10 }]]
        : data.visits.map((v) => [
            shortDate(v.visit_date),
            ...(data.isAll ? [v.branch_name] : []),
            v.patient_name + (v.is_special ? " (istimewa)" : ""),
            v.age != null ? String(v.age) : "-",
            v.complaint ?? "-",
            v.recommendation ?? "-",
            v.therapist_name,
            v.service_name,
            v.payment_method.toUpperCase(),
            formatRupiah(v.price),
            formatRupiah(v.commission_amount),
          ]),
    columnStyles: { [8 + off]: { halign: "right" }, [9 + off]: { halign: "right" } },
  });

  // Keterangan
  let y = section("Keterangan", lastY() + 22) + 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  for (const k of KETERANGAN) {
    const lines = doc.splitTextToSize(`• ${k}`, pageW - margin * 2);
    doc.text(lines, margin, y);
    y += lines.length * 11;
  }

  // Nomor halaman & tanggal cetak
  const pages = doc.getNumberOfPages();
  const printed = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(
    new Date()
  );
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    const h = doc.internal.pageSize.getHeight();
    doc.text(`Dicetak ${printed} WIB`, margin, h - 16);
    doc.text(`Hal. ${i} / ${pages}`, pageW - margin, h - 16, { align: "right" });
  }

  return doc.output("arraybuffer");
}
