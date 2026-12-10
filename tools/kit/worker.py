"""The map editor's compile worker: a long-lived process, so each edit compiles without Python's start-up.

  python -u tools/kit/worker.py

One JSON request per line on stdin, {"id": n, "scene": {...}} (compile it) or {"id": n, "room": "<scene>"} (export the
saved scene file's room with tools/kit/room.py, writing game/content/generated/rooms/<scene>.room.json only when its
text changes); one reply per line on stdout, {"id": n, "result": {...}, "ms": time taken} or {"id": n, "error": text}.
Started by the map editor's server (game/packages/client/map-editor/compile-worker.ts).
"""
import json, os, sys, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as C


def room(name):
    import room as R
    text, summary = R.export(name)
    path = R.out_path(name)
    old = open(path, encoding='utf-8').read().replace('\r\n', '\n') if os.path.exists(path) else None
    if old != text:
        os.makedirs(R.OUT_DIR, exist_ok=True)
        with open(path, 'w', encoding='utf-8', newline='\n') as f: f.write(text)
    return dict(written=old != text, file=os.path.relpath(path, R.ROOT).replace(os.sep, '/'), summary=summary)


for line in sys.stdin:
    if not line.strip(): continue
    req = {}
    try:
        req = json.loads(line)
        t = time.perf_counter()
        res = room(req['room']) if 'room' in req else C.compile_scene(req['scene'])
        msg = dict(id=req.get('id'), result=res, ms=round((time.perf_counter() - t) * 1000))
    except SystemExit as e:   # room.py refuses a scene it can't export with SystemExit(reason)
        msg = dict(id=req.get('id'), error=str(e.code))
    except Exception:
        msg = dict(id=req.get('id'), error=traceback.format_exc())
    sys.stdout.write(json.dumps(msg, separators=(',', ':')) + '\n'); sys.stdout.flush()
