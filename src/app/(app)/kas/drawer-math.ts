// Hitungan kas tunai (uang fisik di laci). Dipakai di server dan di form.

export interface DrawerCashRow {
  type: string;
  category: string;
  payment_method: string;
  amount: number | string;
}

export interface DrawerFlow {
  cashIn: number; // uang tunai masuk: pasien bayar tunai, penjualan tunai, pemasukan lain
  cashOut: number; // pengeluaran yang dibayar tunai (operasional, uang makan, dll)
  commissionTotal: number; // total fee terapis hari itu (dibayar tunai atau tidak, dicatat terpisah)
}

export function drawerFlow(rows: DrawerCashRow[]): DrawerFlow {
  let cashIn = 0;
  let cashOut = 0;
  let commissionTotal = 0;
  for (const r of rows) {
    const amount = Number(r.amount);
    if (r.type === "expense" && r.category === "commission_payout") commissionTotal += amount;
    else if (r.payment_method !== "cash") continue;
    else if (r.type === "income") cashIn += amount;
    else cashOut += amount;
  }
  return { cashIn, cashOut, commissionTotal };
}

export function expectedClosing(
  opening: number,
  flow: Pick<DrawerFlow, "cashIn" | "cashOut">,
  commissionPaid: number,
  deposit: number
) {
  return opening + flow.cashIn - flow.cashOut - commissionPaid - deposit;
}
