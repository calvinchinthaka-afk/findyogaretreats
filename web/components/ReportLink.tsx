/** "Report this …", at the foot of a page. Opens the report form with the page already filled in. */
export const ReportLink = ({ page, what }: { page: string; what: string }) => <p className="report-line"><a href={`/report?page=${encodeURIComponent(page)}`} rel="nofollow">Report this {what}</a></p>;
