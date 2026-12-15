export type ExpenseCategory = "operational" | "meal_allowance" | "other";

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string; hint: string }[] = [
  { value: "operational", label: "Operasional", hint: "ATK, kebersihan, listrik, air, bahan habis pakai, dll" },
  { value: "meal_allowance", label: "Uang Makan Terapis", hint: "Pilih terapis penerimanya" },
  { value: "other", label: "Lainnya", hint: "Pengeluaran di luar kategori di atas" },
];
