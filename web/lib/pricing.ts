import { addDays, today } from "./format";

/** Price split for a booking made today. Shared by the booking box (browser) and checkout (server). */
export function priceFor(
  retreat: { deposit_percent: number; balance_due_days: number },
  roomPrice: number, startDate: string, guests: number, now = today(),
) {
  const total = roomPrice * guests;
  const balanceDue = addDays(startDate, -retreat.balance_due_days);
  // Close to the start date (or a 100% deposit) → pay everything now.
  const payAllNow = retreat.deposit_percent >= 100 || balanceDue <= addDays(now, 3);
  const deposit = payAllNow ? total : Math.round((total * retreat.deposit_percent) / 100);
  return { total, deposit, balance: total - deposit, balanceDueDate: payAllNow ? null : balanceDue };
}
