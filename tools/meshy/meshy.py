#!/usr/bin/env python3
"""A small Meshy API v2 client for cloud sessions (no MCP server there).

The key is never read here: in a cloud session the network proxy adds it to
requests to api.meshy.ai. Elsewhere, set MESHY_API_KEY.

  meshy.py balance
  meshy.py image <picture.png> <out-dir> --of "<what it is>" [--smart [--polycount N] [--pose t-pose|a-pose]]
  meshy.py images <front.png> <back.png>[ <more>...] <out-dir> --of "<what it is>"    2 to 4 views of one thing, the front first
  meshy.py rig <image-task-id | model.glb> <out-dir> [--quadruped] [--height M]
  meshy.py animate <rig-task-id> <out-dir> <action-id>[,<action-id>...]
  meshy.py motion <rig-task-id> <out-dir> <seconds> <prompt>
  meshy.py actions [quadruped|biped]
  meshy.py list [N]          the newest N tasks (20), including ones made on Meshy's agent page
  meshy.py get <task-id>
  meshy.py fetch <task-id> <out-dir> [--rig|--move]    --rig, --move: made on the agent page, which `list` leaves out

`image` and `images` refuse buildings: those are made with the building system (tools/kit/big_models.py).

Every create waits for the task (at most WAIT_S seconds), appends a line to
<out-dir>/ledger.jsonl (task id, kind, input, credits) and then downloads its
files. The line is written first, so a charge is on record even if a download
fails; a second line lists the files once they're saved. A task's links can be
fetched again before they expire (`fetch`).

Models (glb, fbx, obj, usdz, stl) for an out-dir under game/content/generated/meshy/kit-src go to the same
place under the shared sources folder outside git (tools/kit/sources.py); the ledger and thumbnails stay in
the out-dir, committed. why: code/2026-12-16-source-meshes-outside-git
"""
import base64, json, mimetypes, os, sys, time, urllib.request, urllib.error

API = "https://api.meshy.ai/openapi"
WAIT_S = 1800       # give up waiting on a task after 30 minutes (it keeps running at Meshy)
DOWNLOAD_S = 300    # per-file download timeout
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
    deadline = time.time() + WAIT_S
    while True:
        t = call("GET", f"/v2/tasks/{tid}")
        if t["status"] in ("SUCCEEDED", "FAILED", "CANCELED", "EXPIRED"):
            return t
        if time.time() > deadline:
            return t    # still running: the caller records it, and `fetch` gets its files later
        print(f"  {tid} {t['status']} {t.get('progress', 0)}%", file=sys.stderr, flush=True)
        time.sleep(15)


def urls(t):
    """Every downloadable file of a finished task, by a file name to save it as."""
    out, o = {}, t.get("output") or {}
    for k, u in (o.get("model_urls") or {}).items():
        if u: out[f"model.{k}" if k in ("glb", "fbx", "obj", "usdz", "stl") else f"{k}.glb"] = u
    if o.get("motion_url"): out[f"motion.{o.get('motion_format', 'bvh')}"] = o["motion_url"]
    if o.get("thumbnail_url"): out["thumbnail.png"] = o["thumbnail_url"]
    for k, u in (o.get("basic_animations") or {}).items():
        if isinstance(u, str) and u.endswith(".glb") or (isinstance(u, str) and ".glb?" in u):
            out[f"{k.replace('_glb_url', '')}.glb"] = u
    for k in ("rigged_character_glb_url", "animation_glb_url"):
        if o.get(k): out[k.replace("_url", "").replace("_glb", "") + ".glb"] = o[k]
    for k, u in (o.get("result") or {}).items() if isinstance(o.get("result"), dict) else []:
        if isinstance(u, str) and u.startswith("http"): out[k] = u
    return out


MODEL_EXT = (".glb", ".fbx", ".obj", ".usdz", ".stl")


def big_models():
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "kit"))
    import big_models
    return big_models


def model_dir(outdir):
    """Where models for this out-dir go: its mirror in the shared sources folder when it is under the repo's
    meshy/kit-src, else the out-dir itself."""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "kit"))
    import sources
    base = os.path.join(sources.REPO_MESHY, "kit-src")
    o = os.path.normcase(os.path.abspath(outdir))
    if o != os.path.normcase(base) and not o.startswith(os.path.normcase(base) + os.sep):
        return outdir
    return os.path.join(sources.sources(), "kit-src", os.path.relpath(os.path.abspath(outdir), base))


def fetch(t, outdir):
    os.makedirs(outdir, exist_ok=True)
    mdir = model_dir(outdir)
    got = []
    for name, u in urls(t).items():
        d = mdir if name.lower().endswith(MODEL_EXT) else outdir
        os.makedirs(d, exist_ok=True)
        with urllib.request.urlopen(u, timeout=DOWNLOAD_S) as r, open(os.path.join(d, name), "wb") as f:
            while chunk := r.read(1 << 20):
                f.write(chunk)
        got.append(name if d == outdir else os.path.join(d, name).replace(os.sep, "/"))
    return got


def record(outdir, line):
    os.makedirs(outdir, exist_ok=True)
    line["at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    with open(os.path.join(outdir, "ledger.jsonl"), "a") as f:
        f.write(json.dumps(line) + "\n")
    print(json.dumps(line), flush=True)


def finish(kind, t, outdir, given):
    # The charge is recorded before anything else can fail.
    record(outdir, {"task": t["id"], "kind": kind, "status": "CREATED", "input": given})
    t = wait(t["id"])
    line = {"task": t["id"], "kind": kind, "status": t["status"], "credits": t.get("consumed_credits"),
            "input": given, "error": t.get("task_error")}
    if t["status"] != "SUCCEEDED":
        record(outdir, line)
        sys.exit(f"task {t['id']} is {t['status']}; `meshy.py fetch {t['id']} {outdir}` once it succeeds")
    try:
        line["files"] = fetch(t, outdir)
    except Exception as e:
        line["error"] = f"download failed: {e}; retry with `meshy.py fetch {t['id']} {outdir}`"
        record(outdir, line)
        sys.exit(1)
    record(outdir, line)
    return t["id"]


def opt(args, name, default=None):
    return args[args.index(name) + 1] if name in args[:-1] else default


def main(a):
    cmd = a[0] if a else "help"
    if cmd == "balance":
        print(json.dumps(call("GET", "/v1/balance")))
    elif cmd == "list":
        n = min(int(a[1]) if len(a) > 1 else 20, 50)
        for t in call("GET", f"/v2/tasks?page_size={n}&sort_by=-created_at")["data"]:
            made = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t["created_at"] / 1000))
            o = t.get("output") or {}
            kind = "" if "face_count" not in o else f"{o['face_count']} faces, " + ("textured" if o.get("texture_urls") else "NO texture")
            print(made, t["id"], t["type"], t["status"], t.get("name") or "", kind)
    elif cmd == "get":
        print(json.dumps(call("GET", f"/v2/tasks/{a[1]}"), indent=1))
    elif cmd == "fetch":
        kind = "rigging" if "--rig" in a else "animations" if "--move" in a else None
        t = call("GET", f"/v1/{kind}/{a[1]}" if kind else f"/v2/tasks/{a[1]}")
        if kind: t["output"] = t.get("result")
        if big_models().refused(t.get("name") or ""): print(f'STOP: "{t["name"]}" sounds like a building. ' + big_models().HOW, file=sys.stderr)
        print(fetch(t, a[2]) or f"no files; the task is {t.get('status')} {t.get('task_error') or ''}")
    elif cmd == "image":
        pic, outdir, what = a[1], a[2], opt(a, "--of")
        if not what: sys.exit('say what the picture shows: --of "a goblin\'s drum". Buildings are not made in Meshy. ' + big_models().HOW)
        word = big_models().refused(what) or big_models().refused(os.path.basename(pic))
        if word: sys.exit(f'"{word}" is a building, so nothing was sent and nothing was spent. {big_models().HOW} {big_models().EXCEPTION}')
        if "--smart" in a:   # low poly, riggable as made: 15 credits textured
            body = {"ai_model": "meshy-t2.5", "texture_model": "meshy-n1",
                    "target_polycount": int(opt(a, "--polycount", 15000))}
            if opt(a, "--pose"): body["pose_mode"] = opt(a, "--pose")
        else:                # Meshy 7.1 with Meshy 7 textures, for anything seen all round: 30 credits
            body = {"ai_model": "meshy-7.1", "texture_model": "meshy-7"}
        body["target_formats"] = ["glb"]
        given = dict(body, image=pic, of=what)
        body["image_url"] = data_uri(pic)
        finish("image-to-3d", call("POST", "/v2/image-to-3d", body), outdir, given)
    elif cmd == "images":    # 30 credits, as one picture; the fists in the pictures stay closed, since no pose is asked for
        what = opt(a, "--of")
        *pics, outdir = a[1:a.index("--of")] if what else [None]
        if not what: sys.exit('say what the pictures show: --of "a goblin". Buildings are not made in Meshy. ' + big_models().HOW)
        if not 2 <= len(pics) <= 4: sys.exit("give 2 to 4 pictures, the front first, then the out-dir")
        word = next(filter(None, (big_models().refused(x) for x in (what, *map(os.path.basename, pics)))), None)
        if word: sys.exit(f'"{word}" is a building, so nothing was sent and nothing was spent. {big_models().HOW} {big_models().EXCEPTION}')
        body = {"ai_model": "meshy-7.1", "texture_model": "meshy-7", "target_formats": ["glb"]}
        given = dict(body, images=pics, of=what)
        finish("multi-image-to-3d", call("POST", "/v2/multi-image-to-3d", dict(body, image_urls=[data_uri(p) for p in pics])), outdir, given)
    elif cmd == "rig":
        local = a[1].endswith(".glb")    # a thinned model from this machine: Meshy won't rig above 300,000 faces
        body = {} if local else {"input_task_id": a[1]}
        if "--quadruped" in a: body["animation_type"] = "quadruped"
        else: body["skeleton_template"] = "meshyrig"
        if opt(a, "--height"): body["height_meters"] = float(opt(a, "--height"))
        given = dict(body, model=a[1]) if local else body
        if local: body = dict(body, model_url="data:model/gltf-binary;base64," + base64.b64encode(open(a[1], "rb").read()).decode())
        finish("rigging", call("POST", "/v2/rigging", body), a[2], given)
    elif cmd == "animate":
        ids = [int(x) for x in a[3].split(",")]
        body = {"rig_task_id": a[1]}
        body.update({"action_id": ids[0]} if len(ids) == 1 else {"action_ids": ids})
        finish("animation", call("POST", "/v2/animations", body), a[2], body)
    elif cmd == "motion":
        # `swift`, never the default `prime`: prime's clips may not be shown in the EU, the UK or South Korea, and the
        # game's page is open to everyone (docs.meshy.ai/api/v2/text-to-motion)
        body = {"prompt": a[4], "duration": float(a[3]), "mode": "swift"}
        tid = finish("text-to-motion", call("POST", "/v2/text-to-motion", body), a[2], body)
        body = {"rig_task_id": a[1], "motion_task_id": tid}
        finish("animation", call("POST", "/v2/animations", body), a[2], body)
    elif cmd == "actions":
        print(json.dumps(call("GET", "/v2/animations/library" + (f"?rig_type={a[1]}" if len(a) > 1 else "")))[:20000])
    else:
        print(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
