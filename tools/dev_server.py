"""Stand-in for Cloudflare, for testing on one computer: python tools/dev_server.py
Serves public/ and speaks the same room protocol as server/worker.js."""
import asyncio, base64, hashlib, json, mimetypes, re, sys, time
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, unquote

ROOT = Path(__file__).resolve().parent.parent / 'public'
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8780
rooms = {}


class Sock:
    def __init__(self, writer, role, id):
        self.w, self.role, self.id, self.open = writer, role, id, True

    def frame(self, op, data):
        n = len(data)
        head = bytes([0x80 | op]) + (bytes([n]) if n < 126 else b'\x7e' + n.to_bytes(2, 'big') if n < 65536 else b'\x7f' + n.to_bytes(8, 'big'))
        try: self.w.write(head + data)
        except Exception: pass

    def send(self, msg):
        if self.open: self.frame(1, json.dumps(msg, separators=(',', ':')).encode())

    def close(self, code):
        if self.open:
            self.frame(8, code.to_bytes(2, 'big')); self.open = False


async def read_message(r):
    data, kind = b'', 1
    while True:
        a, b = await r.readexactly(2)
        n = b & 127
        if n > 125: n = int.from_bytes(await r.readexactly(2 if n == 126 else 8), 'big')
        mask = await r.readexactly(4)
        part = bytes(c ^ mask[i & 3] for i, c in enumerate(await r.readexactly(n)))
        if a & 15 >= 8: return a & 15, part
        if a & 15: kind = a & 15
        data += part
        if a & 128: return kind, data


async def play(r, w, q):
    role, code, mid = q['role'], q['room'], q['id']
    R = rooms.setdefault(code, {'socks': [], 'race': None, 'seats': {}, 'map': None})
    me = Sock(w, role, mid); me.slot, me.info = -1, None
    live = lambda k=None: [s for s in R['socks'] if s.open and s is not me and (k is None or s.role == k)]
    now = lambda: int(time.time() * 1000)
    def everyone(m, mine=True):
        for s in live() + ([me] if mine and me.open else []): s.send(m)
    def who(): everyone(['who', [[s.slot, s.info] for s in live('car') + ([me] if me.open and role == 'car' else []) if s.info]])
    def set_race(x): R['race'] = x; everyone(['race', x])
    ok = True
    if role == 'car':
        taken = {s.slot for s in live('car') if s.id != mid}
        slot = R['seats'].get(mid, -1)
        if slot < 0 or slot in taken:
            free = [i for i in range(8) if i not in taken]
            fresh = [i for i in free if i not in R['seats'].values()]
            slot = (fresh or free or [-1])[0]
        if slot < 0: me.send(['refused', 4003]); me.close(4003); ok = False
        else:
            for s in live('car'):
                if s.id == mid: s.send(['refused', 4001]); s.close(4001)
            R['seats'] = {k: v for k, v in R['seats'].items() if v != slot}; R['seats'][mid] = slot; me.slot = slot
    if ok: R['socks'].append(me); me.send(['hi', me.slot, now()]); me.send(['map', R['map']]); me.send(['race', R['race']]); who()
    try:
        while me.open:
            op, data = await read_message(r)
            if op == 8: break
            if op == 2:
                if role == 'car' and 1 < len(data) <= 64:
                    data = bytes([me.slot]) + data[1:]
                    for s in live(): s.frame(2, data)
                continue
            if op != 1: continue
            a = json.loads(data)
            if a[0] == 't': me.send(['t', a[1], now()])
            elif a[0] == 'go':
                cars = sorted(s.slot for s in live('car') + ([me] if role == 'car' else []) if s.info)
                if not R['race'] and cars: set_race({'n': now(), 'start': now() + 7000, 'cars': cars, 'done': {}})
            elif a[0] == 'lobby':
                if R['race']: set_race(None)
            elif a[0] == 'map':
                if not R['race'] and isinstance(a[1], str) and re.fullmatch('[a-z]{3,12}', a[1]) and a[1] != R['map']: R['map'] = a[1]; everyone(['map', a[1]])
            elif role != 'car': continue
            elif a[0] == 'me': me.info = a[1]; who()
            elif a[0] == 'done':
                x = R['race']
                if x and x['n'] == a[1] and me.slot in x['cars'] and str(me.slot) not in x['done']: x['done'][str(me.slot)] = [a[2], a[3], now()]; set_race(x)
            elif a[0] == 'x': everyone(['x', me.slot, a[1]], False)
    except (asyncio.IncompleteReadError, ConnectionError): pass
    finally:
        me.close(1000)
        if me in R['socks']: R['socks'].remove(me)
        who()
        if not live(): rooms.pop(code, None)


async def handle(r, w):
    try:
        head = (await r.readuntil(b'\r\n\r\n')).decode('latin1').split('\r\n')
        url = urlsplit(head[0].split(' ')[1])
        hdr = {k.lower(): v.strip() for k, _, v in (h.partition(':') for h in head[1:])}
        if url.path == '/ws':
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            if not (re.fullmatch('[A-Z]{4}', q.get('room', '')) and re.fullmatch('[a-z0-9]{12}', q.get('id', '')) and q.get('role') in ('tv', 'car')):
                w.write(b'HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n'); return
            key = base64.b64encode(hashlib.sha1((hdr['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
            w.write(f'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {key}\r\n\r\n'.encode())
            await play(r, w, q)
            return
        path = unquote(url.path).lstrip('/') or 'index.html'
        if path.startswith('test/'): path = '../tools/' + path
        f = (ROOT / path).resolve()
        if not f.suffix: f = f.with_suffix('.html')
        ok = (f.is_relative_to(ROOT) or f.is_relative_to(ROOT.parent / 'tools' / 'test')) and f.is_file()
        body = f.read_bytes() if ok else b'Not found'
        kind = mimetypes.guess_type(f.name)[0] or 'application/octet-stream'
        if f.suffix == '.js': kind = 'text/javascript'
        w.write(f'HTTP/1.1 {"200 OK" if ok else "404 Not Found"}\r\nContent-Type: {kind}\r\nContent-Length: {len(body)}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n'.encode() + body)
        await w.drain()
    except (asyncio.IncompleteReadError, ConnectionError): pass
    finally: w.close()


async def main():
    server = await asyncio.start_server(handle, '127.0.0.1', PORT)
    print(f'http://localhost:{PORT}', flush=True)
    async with server: await server.serve_forever()

asyncio.run(main())
