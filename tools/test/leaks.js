// Can anybody get from one valley to the next without the pass?  await import('/test/leaks.js'), then leaks(w)
import { N, CELL, HALF } from '/js/world.js';
export function leaks(w, flat = .74) {
  const near = k => Math.abs(w.D[k]) < 14 && (w.S[k] < w.L ? w.gates.slice(1).some(g => Math.abs(g.s - w.S[k]) < 45) : [30, 90, 150, 210, 270, 330].some(g => { const [x, z] = w.P[w.S[k]], d = Math.atan2(z, x) - g * Math.PI / 180; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * Math.hypot(x, z) < 50; })), seen = new Int8Array(N * N).fill(-1), out = [];
  for (let v = 0; v < 6; v++) {
    const a = v * Math.PI / 3 + .1, k0 = w.cell(Math.cos(a) * 470, Math.sin(a) * 470); if (seen[k0] >= 0) { out.push([v, 'joins', seen[k0]]); continue; }
    const q = [k0]; seen[k0] = v; let n = 0;
    while (q.length) { const k = q.pop(); n++; for (const j of [k - 1, k + 1, k - N, k + N]) if (j > 0 && j < N * N && seen[j] < 0 && !near(j) && w.NY[j] > flat) { seen[j] = v; q.push(j); } }
    out.push([v, 'closed', Math.round(n * CELL * CELL / 1000) + 'k m2']);
  }
  return out;
}
