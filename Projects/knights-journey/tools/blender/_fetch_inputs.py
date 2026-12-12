"""Fetch the CC0 Poly Haven inputs batches 4 and 5 use into inputs/ and
record them in inputs.json. Plain Python. Skips what is already there.

    python scripts/_fetch_inputs.py
"""
import concurrent.futures as cf
import json
import os
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.polyhaven.com/files/"
MODELS = {
    "2k": ["tree_stump_01", "tree_stump_02", "wooden_stool_01", "wooden_stool_02", "wicker_basket_01", "wooden_bucket_01",
           "wooden_bucket_02", "root_cluster_01", "root_cluster_02", "pine_roots", "food_apple_01", "kite_shield",
           "large_castle_door", "wooden_barrels_01", "single_root", "dead_tree_trunk_02"],
    "1k": ["island_tree_01", "island_tree_03", "tree_small_02", "shrub_03", "shrub_04", "fern_02", "grass_medium_01",
           "grass_medium_02", "grass_bermuda_01", "nettle_plant", "dandelion_01", "celandine_01", "bark_debris_01",
           "moss_01", "dry_branches_medium_01", "rock_moss_set_01", "stone_01", "wooden_bowl_01", "wooden_bowl_02",
           "wicker_basket_02", "wooden_crate_01", "wooden_crate_02", "brass_pot_01", "brass_pot_02", "jug_01",
           "ceramic_pot", "yellow_onion", "wooden_table_02", "wooden_axe", "cross_pein_hammer", "wooden_hammer_01",
           "chess_set", "wooden_broom", "wine_barrel_01", "wooden_ladder", "bench_vice_01", "planter_pot_clay",
           "namaqualand_stones_01", "periwinkle_plant", "wooden_cutting_board"],
}
HDRIS = {"4k": ["qwantani_moonrise_puresky", "qwantani_dusk_2_puresky", "kloofendal_overcast_puresky",
                "qwantani_late_afternoon_puresky", "kloofendal_misty_morning_puresky", "qwantani_sunset_puresky",
                "qwantani_night_puresky"]}
TEX = {"2k": ["forest_leaves_02", "brown_mud_leaves_01", "leaves_forest_ground", "grass_path_2", "forrest_ground_01",
              "castle_brick_02_red", "bark_brown_02", "rocky_trail", "cobblestone_floor_04", "reed_roof_04", "thatch_roof"]}


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    rq = urllib.request.Request(url, headers={"User-Agent": "cc0-asset-fetch/1.0"})
    with urllib.request.urlopen(rq, timeout=180) as r, open(path + ".part", "wb") as f:
        f.write(r.read())
    os.replace(path + ".part", path)


def files(tid):
    rq = urllib.request.Request(API + tid, headers={"User-Agent": "cc0-asset-fetch/1.0"})
    return json.load(urllib.request.urlopen(rq, timeout=60))


def one(job):
    kind, tid, res = job
    try:
        F = files(tid)
        if kind == "model":
            g = F["gltf"].get(res) or F["gltf"]["1k"]
            g = g["gltf"]
            d = os.path.join(ROOT, "inputs", "models", tid)
            get(g["url"], os.path.join(d, os.path.basename(g["url"])))
            for rel, inc in g["include"].items():
                p = os.path.normpath(os.path.join(d, rel))
                assert p.startswith(os.path.normpath(d))
                get(inc["url"], p)
            return kind, tid, "inputs/models/%s/" % tid
        if kind == "hdri":
            u = F["hdri"][res]["hdr"]["url"]
            p = os.path.join(ROOT, "inputs", "hdri", os.path.basename(u))
            get(u, p)
            return kind, tid, "inputs/hdri/" + os.path.basename(u)
        d = os.path.join(ROOT, "inputs", "tex", tid)
        for m in ("Diffuse", "nor_gl", "Rough", "Displacement"):
            if m in F:
                u = F[m][res]["jpg"]["url"]
                get(u, os.path.join(d, os.path.basename(u)))
        return "texture", tid, "inputs/tex/%s/" % tid
    except Exception as e:
        return "FAIL", tid, repr(e)


jobs = [("model", t, r) for r, ts in MODELS.items() for t in ts] + [("hdri", t, r) for r, ts in HDRIS.items() for t in ts] + \
       [("texture", t, r) for r, ts in TEX.items() for t in ts]
ij = os.path.join(ROOT, "inputs.json")
inv = json.load(open(ij))
have = {x["name"] for x in inv}
with cf.ThreadPoolExecutor(8) as ex:
    for kind, tid, f in ex.map(one, jobs):
        if kind == "FAIL":
            print("FAIL", tid, f)
        elif tid not in have:
            inv.append({"name": tid, "library": "Poly Haven", "url": "https://polyhaven.com/a/" + tid, "licence": "CC0", "file": f,
                        "kind": kind, "used_by": []})
inv.sort(key=lambda x: x["name"])
json.dump(inv, open(ij, "w"), indent=1)
print(len(inv), "inputs")
