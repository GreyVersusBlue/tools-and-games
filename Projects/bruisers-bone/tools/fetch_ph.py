"""Fetch Poly Haven (CC0) assets. usage: fetch_ph.py model|tex|hdri NAME [res]"""
import json, os, sys, urllib.request
kind, name = sys.argv[1], sys.argv[2]
res = sys.argv[3] if len(sys.argv) > 3 else ("1k" if kind != "hdri" else "2k")
base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ph", kind, name)
def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0: return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "asset-fetch/1.0"})
    with urllib.request.urlopen(req, timeout=120) as r, open(path, "wb") as f: f.write(r.read())
req = urllib.request.Request(f"https://api.polyhaven.com/files/{name}", headers={"User-Agent": "asset-fetch/1.0"})
files = json.load(urllib.request.urlopen(req, timeout=60))
if kind == "model":
    g = files["gltf"][res]["gltf"]
    get(g["url"], os.path.join(base, os.path.basename(g["url"])))
    for rel, v in g.get("include", {}).items(): get(v["url"], os.path.join(base, rel))
elif kind == "tex":
    for m in ["Diffuse", "nor_gl", "Rough", "Displacement", "AO", "arm"]:
        if m in files and res in files[m]:
            fm = files[m][res]; v = fm.get("jpg") or fm.get("png")
            get(v["url"], os.path.join(base, f"{m}.jpg" if "jpg" in fm else f"{m}.png"))
elif kind == "hdri":
    v = files["hdri"][res]["hdr"]; get(v["url"], os.path.join(base, f"{name}.hdr"))
print("ok", kind, name, res)
