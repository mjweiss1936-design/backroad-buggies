// Paste target for view.html: await speed() gives the graphics card's own time in ms for five views at iPhone size.
window.speed = async (views, n = 30) => {
  r.setPixelRatio(1); r.setSize(1477, 682); cam.aspect = 1477 / 682; cam.updateProjectionMatrix(); const g = r.getContext(), X = g.getExtension('EXT_disjoint_timer_query_webgl2'); if (!X) return 'no timer';
  const V = views || { road: () => look(600, 0, 2.4, 30), pines: () => look(2000, 0, 2.4, 30), ford: () => look(1232, -2, 1.8, 12, -.8), pass: () => look(923, 0, 2.4, 30), pond: () => { const p = w.ponds[0]; cam.position.set(p.x + 28, p.level + 2.5, p.z); cam.lookAt(p.x - 10, p.level, p.z); wood.update(cam.position, cam.getWorldDirection(cam.position.clone())); } }, out = {};
  for (const [k, f] of Object.entries(V)) { f(); const T = []; for (let i = 0; i < n; i++) { const q = g.createQuery(); g.beginQuery(X.TIME_ELAPSED_EXT, q); r.render(s, cam); g.endQuery(X.TIME_ELAPSED_EXT); g.flush(); let t = 0; while (!g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE) && t++ < 300) await new Promise(z => setTimeout(z, 3)); if (g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE)) T.push(g.getQueryParameter(q, g.QUERY_RESULT) / 1e6); g.deleteQuery(q); } T.sort((a, b) => a - b); out[k] = [T[T.length >> 2], T[T.length >> 1]].map(v => +(v ?? -1).toFixed(2)); }
  return out;
};
