// The network server. Each race code gets one Room. It hands out places, keeps the
// shared clock and passes messages on. It never computes a car: every phone drives its own.
//
// binary   a car's position. Byte 0 is stamped with the sender's place, and it goes to everybody else.
// ["me", info]        who I am: name, car, colour, help         -> everybody gets ["who", list]
// ["t", x]            what time is it?                          -> ["t", x, server time]
// ["go"] ["lobby"]    start a race, or put it away              -> ["race", race or null]
// ["done", n, ms, best]  I finished race n                      -> ["race", race]
// ["x", anything]     crashes and other rare things             -> ["x", place, anything]
// ["map", id]         race on another map, between races      -> ["map", id]. Null at first: the first phone in says which.
//
// tools/dev_server.py speaks the same protocol for testing on one computer.

const MAX_CARS = 8, MAX_MSG = 1024, LEAD = 7000; // ms between pressing start and the green light

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/ws') return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    let from = '';
    try { from = new URL(request.headers.get('Origin')).host; } catch {}
    if (from !== url.host) return new Response('Forbidden', { status: 403 });
    const q = url.searchParams, role = q.get('role');
    if (!/^[A-Z]{4}$/.test(q.get('room') || '') || !/^[a-z0-9]{12}$/.test(q.get('id') || '') || (role !== 'car' && role !== 'tv')) return new Response('Bad request', { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(q.get('room'))).fetch(request);
  },
};

export class Room {
  constructor(state) {
    this.state = state; this.race = null; this.seats = {}; this.map = null;
    state.blockConcurrencyWhile(async () => { this.race = await state.storage.get('race') || null; this.seats = await state.storage.get('seats') || {}; this.map = await state.storage.get('map') || null; });
  }
  open(role, except) { return this.state.getWebSockets(role).filter(w => w !== except && w.readyState === 1); }
  of(ws) { return ws.deserializeAttachment() || {}; }
  send(ws, m) { try { ws.send(typeof m === 'string' || m instanceof ArrayBuffer ? m : JSON.stringify(m)); } catch {} }
  all(m, except) { const t = m instanceof ArrayBuffer ? m : JSON.stringify(m); for (const w of this.open(undefined, except)) this.send(w, t); }
  who(except) { this.all(['who', this.open('car', except).map(w => this.of(w)).filter(a => a.info).map(a => [a.slot, a.info])], except); }
  setRace(r) { this.race = r; this.state.storage.put('race', r); this.all(['race', r]); }

  async fetch(request) {
    const q = new URL(request.url).searchParams, role = q.get('role'), id = q.get('id');
    const [client, server] = Object.values(new WebSocketPair()), cars = this.open('car');
    this.state.acceptWebSocket(server, [role]);
    const reply = new Response(null, { status: 101, webSocket: client });
    let slot = -1;
    if (role === 'car') {
      const taken = new Set(cars.filter(w => this.of(w).id !== id).map(w => this.of(w).slot));
      slot = this.seats[id] ?? -1; // come back to the place you had
      if (slot < 0 || taken.has(slot)) { slot = -1; const kept = new Set(Object.values(this.seats)); for (const fresh of [true, false]) for (let i = 0; i < MAX_CARS && slot < 0; i++) if (!taken.has(i) && !(fresh && kept.has(i))) slot = i; }
      if (slot < 0) { server.serializeAttachment({ role: 'none', id }); this.send(server, ['refused', 4003]); server.close(4003, 'full'); return reply; }
      for (const w of cars) if (this.of(w).id === id) { this.send(w, ['refused', 4001]); w.close(4001, 'replaced'); }
      for (const k in this.seats) if (this.seats[k] === slot) delete this.seats[k];
      this.seats[id] = slot; this.state.storage.put('seats', this.seats);
    }
    server.serializeAttachment({ role, id, slot });
    this.send(server, ['hi', slot, Date.now()]); this.send(server, ['map', this.map]); this.send(server, ['race', this.race]); this.who();
    return reply;
  }
  webSocketMessage(ws, m) {
    if (ws.readyState !== 1) return;
    const me = this.of(ws);
    if (me.role === 'none') return;
    if (m instanceof ArrayBuffer) { if (me.role === 'car' && m.byteLength > 1 && m.byteLength <= 64) { new Uint8Array(m)[0] = me.slot; this.all(m, ws); } return; }
    if (m.length > MAX_MSG) return;
    let a; try { a = JSON.parse(m); } catch { return; }
    if (!Array.isArray(a)) return;
    if (a[0] === 't') this.send(ws, ['t', a[1], Date.now()]);
    else if (a[0] === 'go') { const cars = this.open('car').map(w => this.of(w)).filter(c => c.info).map(c => c.slot).sort((x, y) => x - y); if (!this.race && cars.length) this.setRace({ n: Date.now(), start: Date.now() + LEAD, cars, done: {} }); }
    else if (a[0] === 'lobby') { if (this.race) this.setRace(null); }
    else if (a[0] === 'map') { if (!this.race && typeof a[1] === 'string' && /^[a-z]{3,12}$/.test(a[1]) && a[1] !== this.map) { this.map = a[1]; this.state.storage.put('map', a[1]); this.all(['map', a[1]]); } }
    else if (me.role !== 'car') return;
    else if (a[0] === 'me' && a[1] && typeof a[1] === 'object') { ws.serializeAttachment({ ...me, info: a[1] }); this.who(); }
    else if (a[0] === 'done') { const r = this.race; if (r && r.n === a[1] && r.cars.includes(me.slot) && !r.done[me.slot]) { r.done[me.slot] = [+a[2] || 0, +a[3] || 0, Date.now()]; this.setRace(r); } }
    else if (a[0] === 'x') this.all(['x', me.slot, a[1]], ws);
  }
  webSocketClose(ws, code) { this.gone(ws); try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch {} }
  webSocketError(ws) { this.gone(ws); }
  // the last one out clears the room
  gone(ws) { this.who(ws); if (!this.open(undefined, ws).length) { this.race = null; this.seats = {}; this.map = null; this.state.storage.deleteAll(); } }
}
