// References and SKUs everywhere: letters, numbers, dashes and underscores only, at most 20 characters
export const REF_MAX = 20;
export const refClean = (v: string) => String(v || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, REF_MAX);
