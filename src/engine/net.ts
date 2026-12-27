/**
 * Finds the voltages in a network of resistors and current sources. Every element lies between two nodes: it lets
 * `g` ampere through for each volt between them, and pushes `i` ampere out of its first node into the network.
 */
export class Net {
  readonly v: Float64Array; private m: Float64Array; private rhs: Float64Array; private order: number[] = []; private near: number[][] = [];
  constructor(readonly n: number, readonly a: number[], readonly b: number[]) {
    this.v = new Float64Array(n); this.m = new Float64Array(n * n); this.rhs = new Float64Array(n);
    // The matrix is almost empty. Taking the node with the fewest neighbours first keeps it so.
    const set = Array.from({ length: n }, () => new Set<number>()), left = new Set(set.keys()); a.forEach((x, k) => { if (x !== b[k]) { set[x].add(b[k]); set[b[k]].add(x); } });
    while (left.size) { let p = -1; for (const x of left) if (p < 0 || set[x].size < set[p].size) p = x; const l = [...set[p]]; left.delete(p); this.order.push(p); this.near[p] = l; for (const x of l) { set[x].delete(p); for (const y of l) if (x !== y) set[x].add(y); } }
  }
  solve(g: ArrayLike<number>, i: ArrayLike<number>) {
    const { n, a, b, m, rhs, v } = this; m.fill(0); rhs.fill(0); for (let k = 0; k < n; k++) m[k * n + k] = 1e-6; // A tiny leak to earth, so that loose parts have a voltage too.
    for (let k = 0; k < a.length; k++) { const x = a[k], y = b[k], c = g[k]; m[x * n + x] += c; m[y * n + y] += c; m[x * n + y] -= c; m[y * n + x] -= c; rhs[x] += i[k]; rhs[y] -= i[k]; }
    for (const p of this.order) { const l = this.near[p], d = m[p * n + p]; for (const x of l) { const f = m[x * n + p] / d; if (!f) continue; rhs[x] -= f * rhs[p]; for (const y of l) m[x * n + y] -= f * m[p * n + y]; } }
    for (let k = n - 1; k >= 0; k--) { const p = this.order[k]; let s = rhs[p]; for (const x of this.near[p]) s -= m[p * n + x] * v[x]; v[p] = s / m[p * n + p]; }
    return v;
  }
}
