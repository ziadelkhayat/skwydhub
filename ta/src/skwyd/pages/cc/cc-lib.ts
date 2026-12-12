// helpers for the Call Center's windows
// the page colour behind the top buttons, so a window over them hides them cleanly
export const pageBg = (el: HTMLElement | null) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && c !== "transparent" && !/rgba\(0, 0, 0, 0\)/.test(c)) return c; } return ""; };
