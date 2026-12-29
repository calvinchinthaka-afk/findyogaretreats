// Site styles and scripts carry the release in their address, so browsers can keep them for good and still
// get the new ones the moment we publish. The long cache is set in next.config.ts.
const RELEASE = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || "").slice(0, 12);
export const asset = (file: string) => `/assets/${file}${RELEASE ? `?v=${RELEASE}` : ""}`;
