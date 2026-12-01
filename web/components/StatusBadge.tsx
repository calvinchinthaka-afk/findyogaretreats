const MAP: Record<string, [string, string]> = {
  pending_payment: ["Awaiting payment", "amber"], confirmed: ["Confirmed", "green"], cancelled: ["Cancelled", "red"], completed: ["Completed", "dark"], expired: ["Expired", ""],
  draft: ["Draft", ""], in_review: ["In review", "amber"], live: ["Live", "green"], changes_needed: ["Changes needed", "red"], archived: ["Archived", ""],
  approved: ["Approved", "green"], superseded: ["Old version", ""],
  unverified: ["Not verified", ""], pending: ["Checks in progress", "amber"], verified: ["Verified", "green"], rejected: ["Not passed", "red"], suspended: ["Suspended", "red"],
  new: ["New", "amber"], handled: ["Handled", "green"], scheduled: ["Scheduled", ""], released: ["Paid", "green"],
  paid: ["Paid", "green"], failed: ["Failed", "red"], refunded: ["Refunded", ""], partially_refunded: ["Part refunded", ""],
};

export function StatusBadge({ status }: { status: string }) {
  const [label, tone] = MAP[status] ?? [status.replace(/_/g, " "), ""];
  return <span className={`badge ${tone}`.trim()}>{label}</span>;
}
