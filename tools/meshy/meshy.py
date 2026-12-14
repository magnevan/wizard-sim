#!/usr/bin/env python3
"""A small Meshy API v2 client for cloud sessions (no MCP server there).

The key is never read here: in a cloud session the network proxy adds it to
requests to api.meshy.ai. Elsewhere, set MESHY_API_KEY.

  meshy.py balance
  meshy.py image <picture.png> <out-dir> [--smart [--polycount N] [--pose t-pose|a-pose]]
  meshy.py rig <image-task-id> <out-dir> [--quadruped] [--height M]
  meshy.py animate <rig-task-id> <out-dir> <action-id>[,<action-id>...]
  meshy.py actions [quadruped|biped]
  meshy.py get <task-id>
  meshy.py fetch <task-id> <out-dir>

Every create waits for the task, downloads its files into <out-dir> and appends
a line to <out-dir>/ledger.jsonl (task id, kind, input, credits, files), so a
task's links can be fetched again before they expire (`fetch`).
"""
import base64, json, mimetypes, os, sys, time, urllib.request, urllib.error

API = "https://api.meshy.ai/openapi"
KEY = os.environ.get("MESHY_API_KEY", "proxy-injected")


def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"{method} {path}: {e.code} {e.read().decode()[:600]}")


def data_uri(path):
    mime = mimetypes.guess_type(path)[0] or "image/png"
    return f"data:{mime};base64," + base64.b64encode(open(path, "rb").read()).decode()


def wait(tid):
    while True:
        t = call("GET", f"/v2/tasks/{tid}")
        if t["status"] in ("SUCCEEDED", "FAILED", "CANCELED", "EXPIRED"):
            return t
        print(f"  {tid} {t['status']} {t.get('progress', 0)}%", file=sys.stderr, flush=True)
        time.sleep(15)


def urls(t):
    """Every downloadable file of a finished task, by a file name to save it as."""
    out, o = {}, t.get("output") or {}
    for k, u in (o.get("model_urls") or {}).items():
        if u: out[f"model.{k}" if k in ("glb", "fbx", "obj", "usdz", "stl") else f"{k}.glb"] = u
    if o.get("thumbnail_url"): out["thumbnail.png"] = o["thumbnail_url"]
    for k, u in (o.get("basic_animations") or {}).items():
        if isinstance(u, str) and u.endswith(".glb") or (isinstance(u, str) and ".glb?" in u):
            out[f"{k.replace('_glb_url', '')}.glb"] = u
    for k in ("rigged_character_glb_url", "animation_glb_url"):
        if o.get(k): out[k.replace("_url", "").replace("_glb", "") + ".glb"] = o[k]
    for k, u in (o.get("result") or {}).items() if isinstance(o.get("result"), dict) else []:
        if isinstance(u, str) and u.startswith("http"): out[k] = u
    return out


def fetch(t, outdir):
    os.makedirs(outdir, exist_ok=True)
    got = []
    for name, u in urls(t).items():
        dest = os.path.join(outdir, name)
        urllib.request.urlretrieve(u, dest)
        got.append(name)
    return got


def finish(kind, t, outdir, given):
    t = wait(t["id"])
    files = fetch(t, outdir) if t["status"] == "SUCCEEDED" else []
    line = {"task": t["id"], "kind": kind, "status": t["status"], "credits": t.get("consumed_credits"),
            "input": given, "files": files, "error": t.get("task_error"),
            "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "ledger.jsonl"), "a") as f:
        f.write(json.dumps(line) + "\n")
    print(json.dumps(line))
    if t["status"] != "SUCCEEDED":
        sys.exit(1)


def opt(args, name, default=None):
    return args[args.index(name) + 1] if name in args else default


def main(a):
    cmd = a[0] if a else "help"
    if cmd == "balance":
        print(json.dumps(call("GET", "/v1/balance")))
    elif cmd == "get":
        print(json.dumps(call("GET", f"/v2/tasks/{a[1]}"), indent=1))
    elif cmd == "fetch":
        print(fetch(call("GET", f"/v2/tasks/{a[1]}"), a[2]))
    elif cmd == "image":
        pic, outdir = a[1], a[2]
        if "--smart" in a:   # low poly, riggable as made: 15 credits textured
            body = {"ai_model": "meshy-t2.5", "texture_model": "meshy-n1",
                    "target_polycount": int(opt(a, "--polycount", 15000))}
            if opt(a, "--pose"): body["pose_mode"] = opt(a, "--pose")
        else:                # Meshy 7.1 with Meshy 7 textures, for anything seen all round: 30 credits
            body = {"ai_model": "meshy-7.1", "texture_model": "meshy-7"}
        body["target_formats"] = ["glb"]
        given = dict(body, image=pic)
        body["image_url"] = data_uri(pic)
        finish("image-to-3d", call("POST", "/v2/image-to-3d", body), outdir, given)
    elif cmd == "rig":
        body = {"input_task_id": a[1]}
        if "--quadruped" in a: body["animation_type"] = "quadruped"
        else: body["skeleton_template"] = "meshyrig"
        if opt(a, "--height"): body["height_meters"] = float(opt(a, "--height"))
        finish("rigging", call("POST", "/v2/rigging", body), a[2], body)
    elif cmd == "animate":
        ids = [int(x) for x in a[3].split(",")]
        body = {"rig_task_id": a[1]}
        body.update({"action_id": ids[0]} if len(ids) == 1 else {"action_ids": ids})
        finish("animation", call("POST", "/v2/animations", body), a[2], body)
    elif cmd == "actions":
        print(json.dumps(call("GET", "/v2/animations/library" + (f"?rig_type={a[1]}" if len(a) > 1 else "")))[:20000])
    else:
        print(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
