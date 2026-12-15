// Kategori pengeluaran (nilai disimpan di kolom cash_transactions.category).
export type ExpenseCategory =
  | "capital_return"
  | "electricity"
  | "phone_credit"
  | "staff_salary"
  | "rent"
  | "dues"
  | "transport"
  | "office_supplies"
  | "supplies"
  | "meal_allowance"
  | "other"
  | "operational"; // kategori lama, hanya untuk data yang sudah tercatat

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string; hint: string }[] = [
  { value: "capital_return", label: "Pengembalian Modal", hint: "Uang modal yang dikembalikan ke pemilik/investor" },
  { value: "electricity", label: "Listrik", hint: "Token / tagihan listrik" },
  { value: "phone_credit", label: "Pulsa", hint: "Pulsa & paket data" },
  { value: "staff_salary", label: "Gaji Tim", hint: "Gaji admin / tim klinik (fee terapis sudah otomatis dari Kunjungan)" },
  { value: "rent", label: "Sewa Tempat", hint: "Sewa ruko / tempat klinik" },
  { value: "dues", label: "Iuran", hint: "Iuran kebersihan, keamanan, lingkungan, dll" },
  { value: "transport", label: "Transport", hint: "Ongkos, bensin, parkir, ojek" },
  { value: "office_supplies", label: "ATK", hint: "Alat tulis kantor: kertas, pulpen, nota, dll" },
  { value: "supplies", label: "Perlengkapan", hint: "Bahan & alat klinik: tisu, sabun, minyak, alat terapi, dll" },
  { value: "meal_allowance", label: "Uang Makan", hint: "Uang makan terapis — pilih terapis penerimanya" },
  { value: "other", label: "Biaya Lain-lain", hint: "Pengeluaran di luar kategori di atas" },
];

// Kategori yang bisa dipilih saat catat baru (yang lama "operational" tidak ditawarkan lagi)
export const EXPENSE_CATEGORY_VALUES = EXPENSE_CATEGORIES.map((c) => c.value);

export const EXPENSE_CATEGORY_LABEL: Record<string, string> = {
  ...Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.value, c.label])),
  operational: "Operasional",
};
