const MAP: Record<string, [string, string]> = {
  pending_payment: ["Awaiting payment", "amber"], requested: ["Waiting for host", "amber"], confirmed: ["Confirmed", "green"],
  declined: ["Declined", "red"], cancelled: ["Cancelled", "red"], completed: ["Completed", "dark"], expired: ["Expired", ""],
  draft: ["Draft", ""], pending: ["Waiting for review", "amber"], approved: ["Live", "green"], changes_requested: ["Changes requested", "amber"],
  rejected: ["Rejected", "red"], archived: ["Archived", ""], suspended: ["Suspended", "red"], new: ["New", "amber"], handled: ["Handled", "green"],
  paid: ["Paid", "green"], authorized: ["Card on hold", "amber"], failed: ["Failed", "red"], refunded: ["Refunded", ""], partially_refunded: ["Part refunded", ""],
};

export function StatusBadge({ status }: { status: string }) {
  const [label, tone] = MAP[status] ?? [status, ""];
  return <span className={`badge ${tone}`.trim()}>{label}</span>;
}
