// Polygons as [[lat, lng], …], used by the delivery zones (portal) and the ordering page.

/** point in polygon (ray casting) */
export function inside(pt: [number, number], poly: [number, number][]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if (yi > pt[0] !== yj > pt[0] && pt[1] < ((xj - xi) * (pt[0] - yi)) / (yj - yi) + xi) c = !c; }
  return c;
}

/** the polygon's area in square degrees (only to compare zones: the smaller is the more precise one) */
export const area = (poly: [number, number][]) => Math.abs(poly.reduce((a, p, i) => { const q = poly[(i + 1) % poly.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

const cross = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const segs = (a: number[], b: number[], c: number[], d: number[]) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;

const onEdge = (pt: number[], poly: [number, number][]) => poly.some((a, i) => { const b = poly[(i + 1) % poly.length];
  return Math.abs(cross(a, b, pt)) < 1e-12 && pt[0] >= Math.min(a[0], b[0]) && pt[0] <= Math.max(a[0], b[0]) && pt[1] >= Math.min(a[1], b[1]) && pt[1] <= Math.max(a[1], b[1]); });
const mid = (poly: [number, number][]): [number, number] => [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length];
const within = (pt: [number, number], poly: [number, number][]) => !onEdge(pt, poly) && inside(pt, poly);

/** two polygons share some ground (zones that only touch along an edge or at a corner don't): an edge crosses,
 *  or a corner or the middle of one is inside the other */
export function overlaps(p: [number, number][], q: [number, number][]) {
  if (p.length < 3 || q.length < 3) return false;
  if (p.some(x => within(x, q)) || q.some(x => within(x, p)) || within(mid(p), q) || within(mid(q), p)) return true;
  return p.some((a, i) => q.some((c, j) => segs(a, p[(i + 1) % p.length], c, q[(j + 1) % q.length])));
}
