"""Knight's Journey art: the shared setup every picture uses.

PINNED BLENDER VERSION: 5.3  (Blender 5.3.0, Steam build, 2026-11-10).
ART.md asks for the 5.2 install; this machine has only the Steam copy, which
has already updated to 5.3, so 5.3 is pinned (as for Merchant). Every script
refuses to run on any other major.minor.

Run a picture headless (from the folder above scripts/):
    blender -b --factory-startup -P scripts/<script>.py -- --preview
    blender -b --factory-startup -P scripts/<script>.py -- --final

Holds: version check, argument parsing, scene reset, one seeded random
source, Cycles + GPU setup, the colour transform, the named light presets,
the named lenses, the materials library, mesh helpers, and the savers.
"""
import argparse
import math
import os
import random
import sys

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

PINNED = (5, 3)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
INPUTS = os.path.join(ROOT, "inputs")
TEX = os.path.join(INPUTS, "tex")
MASTERS = os.path.join(ROOT, "masters")
SCRATCH = os.path.join(ROOT, "masters", "preview")   # preview renders, never shipped
OUT = os.path.join(ROOT, "out")
PREVIEWS = os.path.join(ROOT, "previews")
REPORTS = os.path.join(ROOT, "reports")

# One contrast look, chosen in batch 1 (look test) and then never changed.
LOOK = "AgX - Medium High Contrast"

SEED = 1250          # Blackthorn's years run 1250 to 1350
FINAL_SAMPLES = 512
PREVIEW_SAMPLES = 64

STILL_MASTER = (2560, 1440)
STILL_SHIP = (1600, 900)
STILL_MAX_BYTES = 300 * 1024
TITLE_SHIP = (1920, 1080)
TITLE_MAX_BYTES = 400 * 1024
CUTOUT_MASTER = 1536
CUTOUT_SHIP = 768
CUTOUT_MAX_BYTES = 120 * 1024
ICON_MASTER = 512
ICON_SHIP = 128
ICON_MAX_BYTES = 20 * 1024
CREAM = (0.953, 0.910, 0.816)      # the game's parchment square, #f3e8d0

ARGS = None
RNG = random.Random(SEED)
RESET_HOOKS = []   # kits register cache-clearing functions here


# --------------------------------------------------------------------------
# version, arguments, reset
# --------------------------------------------------------------------------
def check_version():
    v = bpy.app.version[:2]
    if tuple(v) != PINNED:
        sys.stderr.write("\n*** Knight's Journey scripts are pinned to Blender %d.%d; this is %d.%d. "
                         "Refusing to run. ***\n\n" % (PINNED + tuple(v)))
        sys.exit(2)


def parse_args(extra=None):
    """extra: function(parser) that adds the script's own options."""
    global ARGS
    check_version()
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    g = p.add_mutually_exclusive_group()
    g.add_argument("--preview", action="store_true", help="quarter size, 64 samples")
    g.add_argument("--final", action="store_true", help="full size, 512 samples")
    p.add_argument("--samples", type=int, default=0, help="override sample count")
    p.add_argument("--pct", type=int, default=0, help="preview only: override resolution percent")
    if extra:
        extra(p)
    ARGS = p.parse_args(argv)
    if not ARGS.final:
        ARGS.preview = True
    return ARGS


def reset():
    """Empty scene, fixed seed, fresh random source."""
    global RNG
    bpy.ops.wm.read_factory_settings(use_empty=True)
    RNG = random.Random(SEED)
    _MATS.clear()
    _IMAGES.clear()
    for h in RESET_HOOKS:
        h()
    return bpy.context.scene


def rng(salt=0):
    """A seeded random source. Same salt, same numbers, every run."""
    return random.Random(SEED * 7919 + salt)


# --------------------------------------------------------------------------
# Cycles, GPU, colour
# --------------------------------------------------------------------------
GPU_REPORT = {"type": None, "devices": []}


def enable_gpu():
    prefs = bpy.context.preferences
    cp = prefs.addons["cycles"].preferences
    chosen = None
    for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
        try:
            cp.compute_device_type = kind
        except TypeError:
            continue
        try:
            cp.refresh_devices()
        except AttributeError:
            cp.get_devices()
        gpus = [d for d in cp.devices if d.type == kind]
        if gpus:
            chosen = kind
            for d in cp.devices:
                d.use = (d.type == kind)
            GPU_REPORT["devices"] = [d.name for d in gpus]
            break
    GPU_REPORT["type"] = chosen
    if not chosen:
        msg = "!!! NO GPU FOUND: rendering on the CPU. Say so in the report. !!!"
        print("\n" + "!" * len(msg) + "\n" + msg + "\n" + "!" * len(msg) + "\n")
        bpy.context.scene.cycles.device = "CPU"
    else:
        bpy.context.scene.cycles.device = "GPU"
        print("GPU:", chosen, GPU_REPORT["devices"])
    return chosen


def setup_render(width, height, transparent=False, exposure=0.0):
    s = bpy.context.scene
    try:
        s.render.engine = "CYCLES"
    except TypeError as e:
        raise SystemExit("Cycles not available: %s" % e)
    enable_gpu()
    c = s.cycles
    final = bool(ARGS and ARGS.final)
    c.samples = (ARGS.samples if ARGS and ARGS.samples else
                 (FINAL_SAMPLES if final else PREVIEW_SAMPLES))
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.01
    c.adaptive_min_samples = 32 if final else 16
    c.use_denoising = True
    try:
        c.denoiser = "OPENIMAGEDENOISE"
    except TypeError:
        pass
    c.denoising_use_gpu = True
    c.seed = SEED
    c.use_animated_seed = False
    c.max_bounces = 10
    c.diffuse_bounces = 4
    c.glossy_bounces = 6
    c.transmission_bounces = 10
    c.volume_bounces = 1
    c.transparent_max_bounces = 16
    c.sample_clamp_indirect = 8.0
    c.blur_glossy = 0.5
    s.render.resolution_x = width
    s.render.resolution_y = height
    s.render.resolution_percentage = 100 if final else (ARGS.pct if ARGS and ARGS.pct else 25)
    s.render.film_transparent = transparent
    # colour: AgX with the one chosen look
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = LOOK
    s.view_settings.exposure = exposure
    s.view_settings.gamma = 1.0
    s.display_settings.display_device = "sRGB"
    return s


# --------------------------------------------------------------------------
# sky and sun presets
# --------------------------------------------------------------------------
# elevation and azimuth in degrees. azimuth: 0 = sun in +Y (north of scene),
# 90 = sun in +X. Each scene may rotate the azimuth (sun_turn) to suit its
# window or view; the preset fixes elevation, colour and strength.
SKY_PRESETS = {
    "dawn":     dict(kind="sky", elev=4.0,  sky=0.35, sun_size=1.2, air=1.4, aerosol=2.2, ozone=1.0),
    "day":      dict(kind="sky", elev=34.0, sky=0.30, sun_size=1.4, air=1.0, aerosol=1.2, ozone=1.0),
    "late":     dict(kind="sky", elev=14.0, sky=0.32, sun_size=1.2, air=1.2, aerosol=2.0, ozone=1.0),
    "dusk":     dict(kind="sky", elev=2.2,  sky=0.40, sun_size=1.6, air=1.6, aerosol=3.0, ozone=1.2),
    "moon":     dict(kind="moon", elev=38.0, sky=0.012, sun=0.06, sun_size=0.6,
                     sun_col=(0.62, 0.72, 1.0), sky_col=(0.012, 0.018, 0.04)),
    "overcast": dict(kind="flat", elev=55.0, sky=0.9, sun=0.6, sun_size=30.0,
                     sun_col=(0.95, 0.97, 1.0), sky_col=(0.62, 0.66, 0.70), ground=(0.18, 0.17, 0.16)),
    "rain":     dict(kind="flat", elev=40.0, sky=0.55, sun=0.25, sun_size=40.0,
                     sun_col=(0.86, 0.90, 0.96), sky_col=(0.40, 0.43, 0.47), ground=(0.10, 0.10, 0.10)),
    # night-torch: almost no sky; the scene's torches and candles do the work
    "night-torch": dict(kind="moon", elev=30.0, sky=0.004, sun=0.012, sun_size=0.6,
                        sun_col=(0.55, 0.65, 1.0), sky_col=(0.010, 0.014, 0.030)),
}


def sky(preset, sun_turn=0.0, strength=1.0, elev=None, tint=None):
    """Build the world for a preset. Returns a dict with the sun direction
    (unit vector pointing TOWARD the sun) and the preset.
    elev overrides the preset's sun elevation; use it only where the preset
    angle cannot work (token shadows that must stay in the cutout, dusk
    light that must clear a window sill) and say so in the report.
    tint multiplies the sky's colour (keeps a raised dusk sun orange)."""
    P = dict(SKY_PRESETS[preset])
    if elev is not None:
        P["elev"] = elev
    s = bpy.context.scene
    w = bpy.data.worlds.new("World_" + preset)
    s.world = w
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(bg.outputs[0], out.inputs["Surface"])
    elev = math.radians(P["elev"])
    az = math.radians(sun_turn)
    sun_dir = Vector((math.sin(az) * math.cos(elev), math.cos(az) * math.cos(elev), math.sin(elev)))

    if P["kind"] == "sky":
        st = nt.nodes.new("ShaderNodeTexSky")
        st.sky_type = "MULTIPLE_SCATTERING"
        st.sun_disc = True
        st.sun_size = math.radians(P["sun_size"])
        st.sun_intensity = 1.0
        st.sun_elevation = elev
        # measured in 5.3: sun_rotation is the sun's azimuth from +Y toward +X,
        # the same convention as sun_dir above
        st.sun_rotation = az % (2 * math.pi)
        st.altitude = 0.0
        st.air_density = P["air"]
        st.aerosol_density = P["aerosol"]
        st.ozone_density = P["ozone"]
        if tint:
            mx = nt.nodes.new("ShaderNodeMix")
            mx.data_type = "RGBA"
            mx.blend_type = "MULTIPLY"
            mx.inputs["Factor"].default_value = 1.0
            nt.links.new(st.outputs[0], mx.inputs[6])
            mx.inputs[7].default_value = (*tint, 1)
            nt.links.new(mx.outputs[2], bg.inputs["Color"])
        else:
            nt.links.new(st.outputs[0], bg.inputs["Color"])
        bg.inputs["Strength"].default_value = P["sky"] * strength
        sun_obj = None
    else:
        # flat gradient sky + a sun lamp
        tc = nt.nodes.new("ShaderNodeTexCoord")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        nt.links.new(tc.outputs["Generated"] if False else tc.outputs["Normal"], sep.inputs[0])
        nt.links.new(sep.outputs["Z"], ramp.inputs[0])
        sc = P["sky_col"]
        gc = P.get("ground", tuple(x * 0.3 for x in sc))
        ramp.color_ramp.elements[0].position = 0.45
        ramp.color_ramp.elements[0].color = (*gc, 1)
        ramp.color_ramp.elements[1].position = 0.75
        ramp.color_ramp.elements[1].color = (*sc, 1)
        # map Z (-1..1) to 0..1
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = -1
        mr.inputs["From Max"].default_value = 1
        nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
        nt.links.new(mr.outputs[0], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], bg.inputs["Color"])
        bg.inputs["Strength"].default_value = P["sky"] * strength
        ld = bpy.data.lights.new("Sun_" + preset, "SUN")
        ld.energy = P["sun"] * strength
        ld.color = P["sun_col"]
        ld.angle = math.radians(P["sun_size"])
        sun_obj = bpy.data.objects.new("Sun_" + preset, ld)
        s.collection.objects.link(sun_obj)
        sun_obj.rotation_euler = sun_dir.to_track_quat("Z", "Y").to_euler()
    return {"dir": sun_dir, "preset": P, "sun": sun_obj, "world": w, "bg": bg}


def haze(density, colour=(0.85, 0.80, 0.72), anisotropy=0.3, box=None, extent=8000.0, top=1500.0):
    """Distance haze. box=None makes a large volume box round the origin
    (outdoor views: +-extent across, up to `top`, thinning with height).
    A world volume is not used: rays to the sky would cross infinite haze
    and the sky would go black. box=((x0,y0,z0),(x1,y1,z1)) makes a plain
    volume box instead (rooms, dust)."""
    s = bpy.context.scene
    if box is None:
        ob = box_mesh("Haze", (2 * extent, 2 * extent, top + 50), (0, 0, (top - 50) / 2))
        m = bpy.data.materials.new("Haze")
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        v = nt.nodes.new("ShaderNodeVolumePrincipled")
        v.inputs["Color"].default_value = (*colour, 1)
        v.inputs["Anisotropy"].default_value = anisotropy
        # thins with height: density * exp(-z / (top/4))
        tc = nt.nodes.new("ShaderNodeTexCoord")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(tc.outputs["Object"], sep.inputs[0])
        mz = nt.nodes.new("ShaderNodeMath")
        mz.operation = "MULTIPLY"
        nt.links.new(sep.outputs["Z"], mz.inputs[0])
        mz.inputs[1].default_value = -4.0 / top
        ex = nt.nodes.new("ShaderNodeMath")
        ex.operation = "EXPONENT"
        nt.links.new(mz.outputs[0], ex.inputs[0])
        dm = nt.nodes.new("ShaderNodeMath")
        dm.operation = "MULTIPLY"
        dm.use_clamp = False
        nt.links.new(ex.outputs[0], dm.inputs[0])
        dm.inputs[1].default_value = density
        nt.links.new(dm.outputs[0], v.inputs["Density"])
        nt.links.new(v.outputs[0], out.inputs["Volume"])
        ob.data.materials.append(m)
        ob.visible_shadow = False
        return ob
    (x0, y0, z0), (x1, y1, z1) = box
    ob = box_mesh("Haze", (x1 - x0, y1 - y0, z1 - z0),
                  ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    m = bpy.data.materials.new("Haze")
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    v = nt.nodes.new("ShaderNodeVolumePrincipled")
    v.inputs["Color"].default_value = (*colour, 1)
    v.inputs["Density"].default_value = density
    v.inputs["Anisotropy"].default_value = anisotropy
    nt.links.new(v.outputs[0], out.inputs["Volume"])
    ob.data.materials.append(m)
    ob.visible_shadow = False
    return ob


def window_light(az=-50.0, elev=40.0, dist=2.2, size=(1.4, 1.1), energy=180.0,
                 colour=(1.0, 0.95, 0.88), fill=0.18, fill_col=(0.80, 0.84, 0.92)):
    """Soft window light for still lifes and cutouts: a large area light
    standing where a window would be (az from +Y toward +X, like the sun),
    plus a dim cool room fill as the world. Returns the light object."""
    s = bpy.context.scene
    w = bpy.data.worlds.new("World_room")
    s.world = w
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (*fill_col, 1)
    bg.inputs["Strength"].default_value = fill
    a, e = math.radians(az), math.radians(elev)
    d = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))
    ld = bpy.data.lights.new("Window", "AREA")
    ld.shape = "RECTANGLE"
    ld.size, ld.size_y = size
    ld.energy = energy
    ld.color = colour
    ob = bpy.data.objects.new("Window", ld)
    s.collection.objects.link(ob)
    ob.location = d * dist
    ob.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    return ob


# --------------------------------------------------------------------------
# lenses and camera
# --------------------------------------------------------------------------
LENSES = {
    "wide":   dict(mm=24, fstop=None),
    "normal": dict(mm=40, fstop=None),
    "table":  dict(mm=50, fstop=2.8),     # shallow depth of field
    "long":   dict(mm=85, fstop=None),
}


def camera(lens, location, target, focus=None, fstop=None, name="Cam"):
    s = bpy.context.scene
    L = LENSES[lens]
    cd = bpy.data.cameras.new(name)
    cd.lens = L["mm"]
    cd.sensor_width = 36.0
    cd.sensor_fit = "HORIZONTAL"
    cd.clip_start = 0.01
    cd.clip_end = 1.0e5
    ob = bpy.data.objects.new(name, cd)
    s.collection.objects.link(ob)
    ob.location = Vector(location)
    d = Vector(target) - Vector(location)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    fs = fstop if fstop is not None else L["fstop"]
    if fs:
        cd.dof.use_dof = True
        cd.dof.aperture_fstop = fs
        cd.dof.focus_distance = focus if focus else d.length
    s.camera = ob
    return ob


def tilt_camera(lens, target, distance, down_deg, heading_deg=0.0, **kw):
    """Camera looking at target from `distance`, pitched down_deg below the
    horizontal; heading 0 = camera stands south of target looking north."""
    a = math.radians(down_deg)
    h = math.radians(heading_deg)
    t = Vector(target)
    back = Vector((-math.sin(h), -math.cos(h), 0.0))
    loc = t + back * (distance * math.cos(a)) + Vector((0, 0, distance * math.sin(a)))
    return camera(lens, loc, t, **kw)


# --------------------------------------------------------------------------
# mesh helpers (kits use these)
# --------------------------------------------------------------------------
def link(ob, coll=None):
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def mesh_object(name, verts, faces, mat=None, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.validate()
    me.update()
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    link(ob)
    if mat:
        ob.data.materials.append(mat if isinstance(mat, bpy.types.Material) else M(mat))
    return ob


def from_bmesh(name, bm, mat=None, smooth=False):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    link(ob)
    if mat:
        ob.data.materials.append(mat if isinstance(mat, bpy.types.Material) else M(mat))
    return ob


def box_mesh(name, size, center=(0, 0, 0), mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return from_bmesh(name, bm, mat)


def lathe(name, profile, segments=48, mat=None, smooth=True, cap_bottom=False, jitter=0.0, salt=0):
    """Revolve a list of (radius, z) points around Z. jitter adds a
    hand-made wobble to the radius (fraction of radius)."""
    r = rng(salt)
    ph = [r.uniform(0, 6.283) for _ in range(3)]
    verts, faces = [], []
    n = len(profile)
    for i in range(segments):
        a = 2 * math.pi * i / segments
        wob = 1.0 + jitter * (0.6 * math.sin(2 * a + ph[0]) + 0.3 * math.sin(3 * a + ph[1])
                              + 0.2 * math.sin(5 * a + ph[2]))
        for (rad, z) in profile:
            verts.append((rad * wob * math.cos(a), rad * wob * math.sin(a), z))
    for i in range(segments):
        j = (i + 1) % segments
        for k in range(n - 1):
            faces.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
    if cap_bottom:
        c = len(verts)
        verts.append((0, 0, profile[0][1]))
        for i in range(segments):
            j = (i + 1) % segments
            faces.append((j * n, i * n, c))
    return mesh_object(name, verts, faces, mat, smooth)


def add_mod(ob, kind, **props):
    m = ob.modifiers.new(kind.title(), kind)
    for k, v in props.items():
        setattr(m, k, v)
    return m


def bevel(ob, width=0.002, segments=2):
    return add_mod(ob, "BEVEL", width=width, segments=segments, limit_method="ANGLE")


def subsurf(ob, levels=2):
    return add_mod(ob, "SUBSURF", levels=levels, render_levels=levels)


def apply_all(ob):
    bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers):
        with bpy.context.temp_override(object=ob, active_object=ob):
            bpy.ops.object.modifier_apply(modifier=m.name)


def shadow_catcher(size=4.0, z=0.0):
    ob = box_mesh("ShadowCatcher", (size, size, 0.0001), (0, 0, z - 0.00005))
    ob.is_shadow_catcher = True
    # never seen in metal or crystal: a catcher shows as a white floor there
    ob.visible_glossy = False
    ob.visible_transmission = False
    return ob


# --------------------------------------------------------------------------
# materials library
# --------------------------------------------------------------------------
_MATS = {}
_IMAGES = {}


def _img(path, noncolor=False):
    key = (path, noncolor)
    if key in _IMAGES:
        return _IMAGES[key]
    im = bpy.data.images.load(path, check_existing=True)
    if noncolor:
        im.colorspace_settings.name = "Non-Color"
    _IMAGES[key] = im
    return im


def _tex_paths(tid):
    d = os.path.join(TEX, tid)
    f = lambda t: os.path.join(d, "%s_%s_2k.jpg" % (tid, t))
    return f("diff"), f("nor"), f("rough"), f("disp")


class _NB:
    """Tiny node-builder for a material."""

    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.nt = self.m.node_tree
        self.nt.nodes.clear()
        self.out = self.nt.nodes.new("ShaderNodeOutputMaterial")
        self.bsdf = self.nt.nodes.new("ShaderNodeBsdfPrincipled")
        self.link(self.bsdf.outputs[0], self.out.inputs["Surface"])

    def n(self, kind, **inputs):
        node = self.nt.nodes.new(kind)
        for k, v in inputs.items():
            if k.startswith("_"):
                setattr(node, k[1:], v)
            else:
                node.inputs[k].default_value = v
        return node

    def link(self, a, b):
        self.nt.links.new(a, b)

    def set(self, **kw):
        for k, v in kw.items():
            key = k.replace("_", " ")
            inp = self.bsdf.inputs[key]
            if isinstance(v, (tuple, list)) and len(v) == 3 and inp.type == "RGBA":
                v = (*v, 1.0)
            inp.default_value = v

    def coords(self, scale=1.0, uv=False):
        tc = self.n("ShaderNodeTexCoord")
        mp = self.n("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (scale, scale, scale)
        self.link(tc.outputs["UV" if uv else "Object"], mp.inputs["Vector"])
        return mp.outputs[0]

    def noise(self, vec, scale, detail=6.0, rough=0.55):
        nz = self.n("ShaderNodeTexNoise", Scale=scale, Detail=detail, Roughness=rough)
        self.link(vec, nz.inputs["Vector"])
        return nz

    def ramp(self, src, a, b, pa=0.0, pb=1.0):
        r = self.n("ShaderNodeValToRGB")
        e = r.color_ramp.elements
        e[0].position, e[1].position = pa, pb
        e[0].color = (*a, 1) if len(a) == 3 else a
        e[1].color = (*b, 1) if len(b) == 3 else b
        self.link(src, r.inputs[0])
        return r

    def band(self, src, a, b):
        """0 below a, 1 above b, smooth between: for thresholds in real
        units (a colour ramp only takes positions 0..1)."""
        m = self.n("ShaderNodeMapRange", **{"From Min": a, "From Max": b})
        m.interpolation_type = "SMOOTHSTEP"
        m.clamp = True
        self.link(src, m.inputs["Value"])
        return m.outputs[0]

    def bump(self, height, strength=0.2, distance=0.002, normal=None):
        b = self.n("ShaderNodeBump", Strength=strength, Distance=distance)
        self.link(height, b.inputs["Height"])
        if normal is not None:
            self.link(normal, b.inputs["Normal"])
        return b

    def mix(self, fac, a, b, blend="MIX"):
        mx = self.n("ShaderNodeMix", _data_type="RGBA", _blend_type=blend)
        if isinstance(fac, (int, float)):
            mx.inputs["Factor"].default_value = fac
        else:
            self.link(fac, mx.inputs["Factor"])
        for slot, v in ((6, a), (7, b)):
            if isinstance(v, (tuple, list)):
                mx.inputs[slot].default_value = (*v, 1) if len(v) == 3 else v
            else:
                self.link(v, mx.inputs[slot])
        return mx.outputs[2]

    def math(self, op, a, b=0.0):
        m = self.n("ShaderNodeMath", _operation=op)
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                self.link(v, m.inputs[i])
        return m.outputs[0]

    def pbr(self, tid, scale=1.0, tint=None, tint_amt=1.0, rough_add=0.0, rough_mul=1.0,
            nor_strength=1.0, bump_strength=0.0, uv=False, blend=0.25, sat=1.0, val=1.0,
            flat=None, weave=0.0, detile=0.0):
        """Poly Haven texture set, box-projected on object coordinates.
        flat=(r,g,b) ignores the colour map and uses this colour (the cloth
        scans are near-solid colour; their weave lives in the height map).
        weave>0 darkens the colour in the hollows of the height map, so the
        weave reads in colour as well as in the shading.
        detile>0 hides the repeat: every map is read twice, the second time
        turned, shifted and rescaled, and the two are mixed through broad
        patches of noise, so no tile shows twice the same way."""
        diff, nor, rough, disp = _tex_paths(tid)
        vec = self.coords(scale, uv)
        vecs = [vec]
        mask = None
        if detile > 0:
            mp = self.n("ShaderNodeMapping")
            mp.inputs["Location"].default_value = (0.37, 0.61, 0.23)
            mp.inputs["Rotation"].default_value = (0.0, 0.0, 1.1)
            mp.inputs["Scale"].default_value = (0.81, 0.81, 0.81)
            self.link(vec, mp.inputs["Vector"])
            vecs.append(mp.outputs[0])
            nz = self.noise(vec, 0.55, 3.0, 0.5)
            mask = self.math("MULTIPLY", self.band(nz.outputs["Fac"], 0.44, 0.56), detile)

        def tex(path, noncolor):
            outs = []
            for v in vecs:
                t = self.n("ShaderNodeTexImage")
                t.image = _img(path, noncolor)
                if not uv:
                    t.projection = "BOX"
                    t.projection_blend = blend
                self.link(v, t.inputs["Vector"])
                outs.append(t)
            first = outs[0]
            if mask is None:
                return first, first.outputs["Color"]
            return first, self.mix(mask, outs[0].outputs["Color"], outs[1].outputs["Color"])

        td, col = tex(diff, False)
        if flat is not None:
            rgb = self.n("ShaderNodeRGB")
            rgb.outputs[0].default_value = (*flat, 1)
            col = rgb.outputs[0]
        if weave > 0:
            _, th = tex(disp, True)
            sh = self.ramp(th, (1 - weave,) * 3, (1.0, 1.0, 1.0), 0.15, 0.75)
            col = self.mix(1.0, col, sh.outputs[0], "MULTIPLY")
        if sat != 1.0 or val != 1.0:
            hsv = self.n("ShaderNodeHueSaturation", Saturation=sat, Value=val)
            self.link(col, hsv.inputs["Color"])
            col = hsv.outputs[0]
        if tint is not None:
            col = self.mix(tint_amt, col, tint, "MULTIPLY")
        self.link(col, self.bsdf.inputs["Base Color"])
        _, tr = tex(rough, True)
        r = self.math("MULTIPLY", tr, rough_mul)
        r = self.math("ADD", r, rough_add)
        self.link(r, self.bsdf.inputs["Roughness"])
        _, tn = tex(nor, True)
        nm = self.n("ShaderNodeNormalMap", Strength=nor_strength)
        self.link(tn, nm.inputs["Color"])
        nrm = nm.outputs[0]
        if bump_strength > 0:
            _, th = tex(disp, True)
            b = self.bump(th, bump_strength, 0.003, nrm)
            nrm = b.outputs[0]
        self.link(nrm, self.bsdf.inputs["Normal"])
        return td

    def ground_dirt(self, amount=1.0, straw=0.5):
        """Dirt worked into a floor: broad dark trodden patches, soil in the
        hollows, and flecks of chopped straw. World coordinates, so it does
        not repeat with the texture."""
        base = self.bsdf.inputs["Base Color"].links[0].from_socket
        geo = self.n("ShaderNodeNewGeometry")
        p = geo.outputs["Position"]
        big = self.noise(p, 0.35, 4.0, 0.55)
        patch = self.band(big.outputs["Fac"], 0.42, 0.62)
        col = self.mix(self.math("MULTIPLY", patch, 0.5 * amount), base, (0.085, 0.07, 0.05))
        mid = self.noise(p, 2.2, 6.0, 0.6)
        col = self.mix(self.math("MULTIPLY", self.band(mid.outputs["Fac"], 0.55, 0.7), 0.35 * amount), col,
                       (0.16, 0.13, 0.09))
        if straw > 0:
            fl = self.n("ShaderNodeTexVoronoi", Scale=38.0)
            mp = self.n("ShaderNodeMapping")
            mp.inputs["Scale"].default_value = (1.0, 0.25, 1.0)
            mp.inputs["Rotation"].default_value = (0.0, 0.0, 0.6)
            self.link(p, mp.inputs["Vector"])
            self.link(mp.outputs[0], fl.inputs["Vector"])
            fleck = self.math("SUBTRACT", 1.0, self.band(fl.outputs["Distance"], 0.03, 0.08))
            sm = self.noise(p, 0.9, 3.0, 0.5)
            fleck = self.math("MULTIPLY", fleck, self.band(sm.outputs["Fac"], 0.5, 0.62))
            col = self.mix(self.math("MULTIPLY", fleck, 0.8 * straw * amount), col, (0.42, 0.33, 0.15))
        self.link(col, self.bsdf.inputs["Base Color"])
        rl = self.bsdf.inputs["Roughness"].links[0].from_socket
        self.link(self.math("ADD", rl, self.math("MULTIPLY", patch, 0.15 * amount)), self.bsdf.inputs["Roughness"])

    def foot_grime(self, z0=0.0, height=1.2, moss=0.5, amount=1.0):
        """Darken and green the foot of a wall: splash dirt and moss rising
        from the ground at world height z0, broken up by noise."""
        base = self.bsdf.inputs["Base Color"].links[0].from_socket
        geo = self.n("ShaderNodeNewGeometry")
        sep = self.n("ShaderNodeSeparateXYZ")
        self.link(geo.outputs["Position"], sep.inputs[0])
        nz = self.noise(geo.outputs["Position"], 1.3, 5.0, 0.6)
        jit = self.math("MULTIPLY", nz.outputs["Fac"], height * 0.8)
        zz = self.math("SUBTRACT", self.math("SUBTRACT", sep.outputs["Z"], z0), jit)
        foot = self.math("SUBTRACT", 1.0, self.band(zz, -0.3 * height, 0.45 * height))
        col = self.mix(self.math("MULTIPLY", foot, 0.55 * amount), base, (0.10, 0.085, 0.065))
        if moss > 0:
            mz = self.noise(geo.outputs["Position"], 3.5, 6.0, 0.65)
            mm = self.math("MULTIPLY", self.band(mz.outputs["Fac"], 0.52, 0.66), foot)
            col = self.mix(self.math("MULTIPLY", mm, moss * amount), col, (0.07, 0.09, 0.03))
        self.link(col, self.bsdf.inputs["Base Color"])


def M(name, **kw):
    """Get a library material by name. Keyword options make a variant
    (colour etc.), cached by name + options."""
    key = (name, tuple(sorted(kw.items())))
    if key in _MATS:
        return _MATS[key]
    fn = LIBRARY[name]
    m = fn(**kw)
    m.name = name + ("_" + "_".join("%s%s" % (k, v) for k, v in sorted(kw.items())) if kw else "")
    _MATS[key] = m
    return m


# ---- metals ---------------------------------------------------------------
def _metal(name, col, rough, tarnish_col, tarnish=0.35, scale=18.0, hammer=0.0, ao_dist=0.01, film=0.0):
    b = _NB(name)
    vec = b.coords(scale)
    nz = b.noise(vec, 1.0, 8, 0.6)
    t = b.ramp(nz.outputs["Fac"], (0, 0, 0), (1, 1, 1), 0.42, 0.7)
    # tarnish collects in hollows (AO)
    ao = b.n("ShaderNodeAmbientOcclusion", Distance=ao_dist, _samples=8)
    inv = b.math("MULTIPLY", b.math("SUBTRACT", 1.0, ao.outputs["AO"]), 2.0)
    tm = b.math("MINIMUM", b.math("MULTIPLY", b.math("ADD", b.math("ADD", inv, film),
                                                     b.math("MULTIPLY", t.outputs[0], 0.5)), tarnish), 1.0)
    c = b.mix(tm, col, tarnish_col)
    b.link(c, b.bsdf.inputs["Base Color"])
    rr = b.ramp(nz.outputs["Fac"], (rough * 0.7,) * 3, (rough * 1.7,) * 3, 0.3, 0.75)
    b.link(rr.outputs[0], b.bsdf.inputs["Roughness"])
    # fine handling scratches
    sc = b.n("ShaderNodeTexNoise", Scale=1.0, Detail=10.0, Roughness=0.7)
    mp = b.n("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale * 8, scale * 0.6, scale * 8)
    tc = b.n("ShaderNodeTexCoord")
    b.link(tc.outputs["Object"], mp.inputs["Vector"])
    b.link(mp.outputs[0], sc.inputs["Vector"])
    bp = b.bump(sc.outputs["Fac"], 0.04, 0.001)
    nrm = bp.outputs[0]
    if hammer > 0:
        # hammer marks: shallow round facets, each a slightly different dish
        vo = b.n("ShaderNodeTexVoronoi", Scale=1.0, _feature="SMOOTH_F1")
        vo.inputs["Smoothness"].default_value = 0.6
        vo.inputs["Randomness"].default_value = 0.9
        mph = b.n("ShaderNodeMapping")
        mph.inputs["Scale"].default_value = (150.0, 150.0, 150.0)
        tch = b.n("ShaderNodeTexCoord")
        b.link(tch.outputs["Object"], mph.inputs["Vector"])
        b.link(mph.outputs[0], vo.inputs["Vector"])
        hb = b.bump(vo.outputs["Distance"], 0.35 * hammer, 0.0015, nrm)
        nrm = hb.outputs[0]
    b.link(nrm, b.bsdf.inputs["Normal"])
    b.set(Metallic=1.0)
    return b.m


def _brass():
    return _metal("brass", (0.78, 0.56, 0.26), 0.26, (0.30, 0.24, 0.12), 0.45)


def _gold(hammer=0.0):
    return _metal("gold", (0.98, 0.66, 0.22), 0.14 + 0.06 * hammer, (0.50, 0.32, 0.10), 0.15 + 0.15 * hammer,
                  hammer=hammer)


def _silver(tarnish=0.45):
    """tarnish above 0.45 is old silver: a grey patina over the whole face,
    near black in the recesses, the high points rubbed bright."""
    old = max(0.0, tarnish - 0.45) / 0.55
    col = tuple(c * (1 - 0.3 * old) for c in (0.90, 0.89, 0.86))
    m = _metal("silver", col, 0.24 + 0.2 * old, (0.035, 0.03, 0.028), tarnish * (1 + 0.4 * old),
               ao_dist=0.01 - 0.007 * old, film=0.65 * old)
    if old > 0:
        # tarnish is a dark film, not metal: where it lies the surface stops
        # mirroring the room and goes dull grey-black. (Pointiness was tried
        # for rubbed-bright high points: on a displaced flan it is noise.)
        nt = m.node_tree
        bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        tm = nt.nodes["Mix"].inputs["Factor"].links[0].from_socket
        k = nt.nodes.new("ShaderNodeMath")
        k.operation = "MULTIPLY_ADD"
        nt.links.new(tm, k.inputs[0])
        k.inputs[1].default_value = -0.85 * old
        k.inputs[2].default_value = 1.0
        nt.links.new(k.outputs[0], bs.inputs["Metallic"])
    return m


def _paper(ink=False, tone=(0.78, 0.72, 0.58), lines=28.0, ink_amt=0.35, line_rows=(0.0, 1.0),
           rule=0.0, mottle=1.0):
    """Handmade paper. ink=True lays faint, illegible lines of soft ink:
    rows of broken dashes with no letter shapes. Lines run along object X,
    `lines` per metre along Y. line_rows limits them to a band of the
    object's Y extent in generated coordinates (0..1)."""
    b = _NB("paper")
    vec = b.coords(1.0)
    nz = b.noise(vec, 60.0, 8, 0.6)                   # fibre mottling
    big = b.noise(vec, 6.0, 3, 0.5)
    c = b.ramp(nz.outputs["Fac"], tuple(x * (1 - 0.07 * mottle) for x in tone),
               tuple(min(1, x * (1 + 0.04 * mottle)) for x in tone), 0.3, 0.7)
    col = b.mix(b.math("MULTIPLY", big.outputs["Fac"], 0.3 * mottle),
                c.outputs[0], tuple(x * 0.88 for x in tone))
    if ink:
        tc = b.n("ShaderNodeTexCoord")
        sep = b.n("ShaderNodeSeparateXYZ")
        b.link(tc.outputs["Object"], sep.inputs[0])
        g = b.n("ShaderNodeSeparateXYZ")
        b.link(tc.outputs["Generated"], g.inputs[0])
        # row profile: soft stripes
        wy = b.math("MULTIPLY", sep.outputs["Y"], lines * math.pi * 2)
        row = b.math("SINE", wy)
        row = b.math("POWER", b.math("MAXIMUM", row, 0.0), 6.0)
        # dashes along the row: noise thresholded, varies per row
        dash_vec = b.n("ShaderNodeCombineXYZ")
        b.link(b.math("MULTIPLY", sep.outputs["X"], 90.0), dash_vec.inputs["X"])
        b.link(b.math("FLOOR", b.math("MULTIPLY", sep.outputs["Y"], lines)), dash_vec.inputs["Y"])
        dn = b.n("ShaderNodeTexNoise", Scale=1.0, Detail=2.0, Roughness=0.5)
        b.link(dash_vec.outputs[0], dn.inputs["Vector"])
        dash = b.ramp(dn.outputs["Fac"], (0, 0, 0), (1, 1, 1), 0.44, 0.52)
        # row length: lines end at varying points on the right
        endn = b.n("ShaderNodeTexNoise", Scale=1.0, Detail=0.0)
        ev = b.n("ShaderNodeCombineXYZ")
        b.link(b.math("FLOOR", b.math("MULTIPLY", sep.outputs["Y"], lines)), ev.inputs["Y"])
        ev.inputs["X"].default_value = 3.3
        b.link(ev.outputs[0], endn.inputs["Vector"])
        within = b.math("LESS_THAN", g.outputs["X"], b.math("ADD", 0.72, b.math("MULTIPLY", endn.outputs["Fac"], 0.35)))
        within = b.math("MULTIPLY", within, b.math("GREATER_THAN", g.outputs["X"], 0.08))
        band = b.math("MULTIPLY", b.math("GREATER_THAN", g.outputs["Y"], line_rows[0]),
                      b.math("LESS_THAN", g.outputs["Y"], line_rows[1]))
        ink_m = b.math("MULTIPLY", b.math("MULTIPLY", row, dash.outputs[0]), b.math("MULTIPLY", within, band))
        ink_m = b.math("MULTIPLY", ink_m, ink_amt)
        col = b.mix(ink_m, col, (0.16, 0.12, 0.09))
    if rule > 0:
        # faint ruled lines: thin, continuous, inside the margins (a ledger)
        tcr = b.n("ShaderNodeTexCoord")
        sr = b.n("ShaderNodeSeparateXYZ")
        b.link(tcr.outputs["Object"], sr.inputs[0])
        gr = b.n("ShaderNodeSeparateXYZ")
        b.link(tcr.outputs["Generated"], gr.inputs[0])
        rl = b.math("SINE", b.math("MULTIPLY", sr.outputs["Y"], lines * math.pi * 2))
        rl = b.math("POWER", b.math("MAXIMUM", rl, 0.0), 80.0)
        inside = b.math("MULTIPLY", b.math("GREATER_THAN", gr.outputs["X"], 0.06),
                        b.math("LESS_THAN", gr.outputs["X"], 0.95))
        inside = b.math("MULTIPLY", inside, b.math("MULTIPLY", b.math("GREATER_THAN", gr.outputs["Y"], 0.05),
                                                   b.math("LESS_THAN", gr.outputs["Y"], 0.95)))
        col = b.mix(b.math("MULTIPLY", b.math("MULTIPLY", rl, inside), rule), col, (0.42, 0.36, 0.30))
    b.link(col, b.bsdf.inputs["Base Color"])
    bp = b.bump(nz.outputs["Fac"], 0.08, 0.0005)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    # low sheen: at grazing angles in low sun a stronger sheen turns paper white
    b.set(Roughness=0.82, Sheen_Weight=0.06, Subsurface_Weight=0.08,
          Subsurface_Radius=(0.02, 0.015, 0.01), Subsurface_Scale=0.01, Specular_IOR_Level=0.35)
    return b.m


# ---- cloth ----------------------------------------------------------------
def _leather(tint=(0.85, 0.75, 0.65)):
    b = _NB("leather")
    b.pbr("brown_leather", scale=3.0, tint=tint, nor_strength=0.8)
    b.set(Sheen_Weight=0.2)
    return b.m


def _linen(colour=(0.50, 0.46, 0.37), scale=28.0):
    """Linen: matt, off-white, a clear open weave."""
    b = _NB("linen")
    b.pbr("rough_linen", scale=scale, flat=colour, weave=0.45, nor_strength=1.4, rough_add=0.2)
    b.set(Sheen_Weight=0.3, Sheen_Roughness=0.7, Specular_IOR_Level=0.25,
          Sheen_Tint=(*colour, 1))
    return b.m


def _hessian(colour=(0.80, 0.66, 0.46), scale=4.0):
    b = _NB("hessian")
    b.pbr("hessian_230", scale=scale, tint=colour, sat=0.8, nor_strength=1.2)
    b.set(Sheen_Weight=0.4, Sheen_Roughness=0.7, Sheen_Tint=(*colour, 1))
    return b.m


def _wool(colour=(0.025, 0.035, 0.095), scale=3.0):
    """Fulled wool broadcloth: heavy, dense, matt, a soft fuzzy sheen."""
    b = _NB("wool")
    b.pbr("caban", scale=scale, flat=colour, weave=0.35, nor_strength=1.0, rough_add=0.3)
    b.set(Sheen_Weight=0.7, Sheen_Roughness=0.9,
          Sheen_Tint=(*[min(1, x * 2.2 + 0.04) for x in colour], 1), Specular_IOR_Level=0.15)
    return b.m


def _rope(colour=(0.62, 0.50, 0.34)):
    b = _NB("rope")
    b.pbr("hessian_380" if os.path.exists(os.path.join(TEX, "hessian_380")) else "hessian_230",
          scale=22.0, tint=colour, nor_strength=1.8, sat=0.8)
    return b.m


def _glazed(colour=(0.46, 0.55, 0.44), rough=0.06, pool=0.6):
    """Thick glaze: glossy coat, glaze pooling darker in hollows, a slight
    ripple in the surface."""
    b = _NB("glazed")
    ao = b.n("ShaderNodeAmbientOcclusion", Distance=0.015, _samples=8)
    deep = tuple(x * 0.55 for x in colour)
    c = b.mix(b.math("MULTIPLY", b.math("SUBTRACT", 1.0, ao.outputs["AO"]), pool * 2), colour, deep)
    vec = b.coords(1.0)
    nz = b.noise(vec, 35.0, 4, 0.5)
    c = b.mix(b.math("MULTIPLY", nz.outputs["Fac"], 0.25), c, tuple(min(1, x * 1.15) for x in colour))
    b.link(c, b.bsdf.inputs["Base Color"])
    rip = b.noise(vec, 12.0, 3, 0.5)
    bp = b.bump(rip.outputs["Fac"], 0.06, 0.001)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.link(bp.outputs[0], b.bsdf.inputs["Coat Normal"])
    b.set(Roughness=0.45, Coat_Weight=1.0, Coat_Roughness=rough, Coat_IOR=1.52,
          Subsurface_Weight=0.15, Subsurface_Radius=(0.01, 0.01, 0.008), Subsurface_Scale=0.005)
    return b.m


def _glass(colour=(0.78, 0.88, 0.72), rough=0.02):
    """Blown glass, faintly green, uneven: wavy bump, tiny seeds."""
    b = _NB("glass")
    vec = b.coords(1.0)
    w = b.noise(vec, 9.0, 3, 0.5)
    seeds = b.n("ShaderNodeTexVoronoi", Scale=180.0)
    b.link(vec, seeds.inputs["Vector"])
    s = b.ramp(seeds.outputs["Distance"], (1, 1, 1), (0, 0, 0), 0.0, 0.06)
    h = b.math("ADD", w.outputs["Fac"], b.math("MULTIPLY", s.outputs[0], 0.2))
    bp = b.bump(h, 0.12, 0.002)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Base_Color=colour, Roughness=rough, Transmission_Weight=1.0, IOR=1.51,
          Specular_IOR_Level=0.5)
    return b.m


def _water(deep=(0.02, 0.10, 0.11), murk=0.0):
    b = _NB("water")
    vec = b.coords(1.0)
    nz = b.noise(vec, 4.0, 6, 0.55)
    bp = b.bump(nz.outputs["Fac"], 0.05, 0.01)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Base_Color=(0.9, 0.97, 0.97), Roughness=0.02, Transmission_Weight=1.0, IOR=1.333)
    v = b.n("ShaderNodeVolumeAbsorption", Density=6.0 + murk * 20)
    v.inputs["Color"].default_value = (*[min(1, x * 6) for x in deep], 1)
    b.link(v.outputs[0], b.out.inputs["Volume"])
    if murk > 0:
        sc = b.n("ShaderNodeVolumeScatter", Density=murk * 4)
        sc.inputs["Color"].default_value = (0.3, 0.45, 0.35, 1)
        add = b.n("ShaderNodeAddShader")
        b.link(v.outputs[0], add.inputs[0])
        b.link(sc.outputs[0], add.inputs[1])
        b.link(add.outputs[0], b.out.inputs["Volume"])
    return b.m


def _salt():
    b = _NB("salt")
    vec = b.coords(1.0)
    nz = b.noise(vec, 9.0, 8, 0.65)
    c = b.ramp(nz.outputs["Fac"], (0.36, 0.35, 0.33), (0.66, 0.64, 0.60), 0.35, 0.7)
    # grey bands of earthy impurity through the bed, as in mined rock salt
    wv = b.n("ShaderNodeTexWave", Scale=18.0, Distortion=6.0, Detail=4.0)
    wv.bands_direction = "Z"
    b.link(vec, wv.inputs["Vector"])
    bands = b.ramp(wv.outputs["Fac"], (0, 0, 0), (1, 1, 1), 0.55, 0.9)
    cc = b.mix(b.math("MULTIPLY", bands.outputs[0], 0.55), c.outputs[0], (0.22, 0.20, 0.18))
    b.link(cc, b.bsdf.inputs["Base Color"])
    bp = b.bump(nz.outputs["Fac"], 0.4, 0.004)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.6, Subsurface_Weight=0.4, Subsurface_Radius=(0.05, 0.05, 0.05),
          Subsurface_Scale=0.01)
    return b.m


def _clay(colour=(0.62, 0.40, 0.26)):
    b = _NB("clay")
    vec = b.coords(1.0)
    nz = b.noise(vec, 40.0, 6, 0.6)
    c = b.ramp(nz.outputs["Fac"], tuple(x * 0.85 for x in colour), colour, 0.3, 0.7)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    bp = b.bump(nz.outputs["Fac"], 0.15, 0.001)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.85)
    return b.m


def _bone(colour=(0.82, 0.76, 0.62)):
    b = _NB("bone")
    vec = b.coords(1.0)
    nz = b.noise(vec, 30.0, 4, 0.5)
    c = b.ramp(nz.outputs["Fac"], tuple(x * 0.9 for x in colour), colour, 0.3, 0.7)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.35, Subsurface_Weight=0.3, Subsurface_Radius=(0.01, 0.008, 0.006), Subsurface_Scale=0.004)
    return b.m


def _tex_mat(name, tid, scale=1.0, tint=None, sat=1.0, val=1.0, nor=1.0, rough_add=0.0, bump=0.0,
             detile=0.0, nb=False):
    b = _NB(name)
    b.pbr(tid, scale=scale, tint=tint, sat=sat, val=val, nor_strength=nor, rough_add=rough_add,
          bump_strength=bump, detile=detile)
    return b if nb else b.m


def _thatch(scale=0.6):
    return _tex_mat("thatch", "thatch_roof_angled", scale, (0.85, 0.75, 0.6), 0.8, 0.9, 1.0)


def _foliage(colour=(0.10, 0.20, 0.06)):
    """Leaves seen from far off: dark green, a little translucent, waxy."""
    b = _NB("foliage")
    vec = b.coords(1.0)
    nz = b.noise(vec, 2.0, 4, 0.6)
    c = b.ramp(nz.outputs["Fac"], tuple(x * 0.6 for x in colour), tuple(min(1, x * 1.4) for x in colour), 0.3, 0.75)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.55, Subsurface_Weight=0.3, Subsurface_Radius=(0.1, 0.2, 0.05), Subsurface_Scale=0.02,
          Specular_IOR_Level=0.4)
    return b.m


def _meadow(green=(0.07, 0.11, 0.035), straw=(0.22, 0.18, 0.08)):
    """Rough pasture seen from a distance: patches of green grass and dry
    straw-coloured tussock, darker clumps, a fine grass grain in the bump."""
    b = _NB("meadow")
    vec = b.coords(1.0)
    big = b.noise(vec, 0.02, 4, 0.6)
    mid = b.noise(vec, 0.25, 4, 0.6)
    fine = b.noise(vec, 9.0, 3, 0.7)
    c = b.ramp(big.outputs["Fac"], green, straw, 0.35, 0.7)
    col = b.mix(b.math("MULTIPLY", b.band(mid.outputs["Fac"], 0.45, 0.7), 0.5), c.outputs[0],
                tuple(x * 0.55 for x in green))
    col = b.mix(b.math("MULTIPLY", fine.outputs["Fac"], 0.25), col, tuple(x * 1.3 for x in straw))
    b.link(col, b.bsdf.inputs["Base Color"])
    bp = b.bump(fine.outputs["Fac"], 0.5, 0.05)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.95, Specular_IOR_Level=0.25)
    return b.m


def _bark(colour=(0.30, 0.25, 0.20)):
    b = _NB("bark")
    vec = b.coords(1.0)
    mp = b.n("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (8.0, 8.0, 1.5)
    b.link(vec, mp.inputs["Vector"])
    nz = b.n("ShaderNodeTexNoise", Scale=3.0, Detail=8.0, Roughness=0.7)
    b.link(mp.outputs[0], nz.inputs["Vector"])
    c = b.ramp(nz.outputs["Fac"], tuple(x * 0.6 for x in colour), colour, 0.35, 0.7)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    bp = b.bump(nz.outputs["Fac"], 0.6, 0.02)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.9)
    return b.m


def _soft_ink(colour=(0.16, 0.12, 0.09), opacity=0.6):
    """Soft pen ink soaked into paper (batch 5): the same brown-black as the
    faint lines in the paper material, partly see-through and patchy where
    the reed ran dry. For ink_strokes meshes lying just above a sheet."""
    m = bpy.data.materials.new("soft_ink")
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 900.0
    nz.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    rp = nt.nodes.new("ShaderNodeMapRange")
    rp.inputs["From Min"].default_value = 0.30
    rp.inputs["From Max"].default_value = 0.62
    rp.inputs["To Min"].default_value = opacity * 0.55
    rp.inputs["To Max"].default_value = opacity
    nt.links.new(nz.outputs["Fac"], rp.inputs["Value"])
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    bs = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bs.inputs["Base Color"].default_value = (*colour, 1)
    bs.inputs["Roughness"].default_value = 0.8
    mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(rp.outputs[0], mx.inputs["Fac"])
    nt.links.new(tr.outputs[0], mx.inputs[1])
    nt.links.new(bs.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs["Surface"])
    return m


def _ink(colour=(0.05, 0.035, 0.03)):
    b = _NB("ink")
    b.set(Base_Color=colour, Roughness=0.15)
    return b.m


def _dark(colour=(0.02, 0.02, 0.02)):
    b = _NB("dark")
    b.set(Base_Color=colour, Roughness=0.9)
    return b.m





# ---- Knight's Journey: stone, earth, wood ---------------------------------
def _limestone(scale=0.35, tint=(1.0, 0.94, 0.84), val=1.25, grime=1.0, rough_add=0.0, z0=0.0, spec=0.5):
    """Rough-cut limestone walling: coursed rubble of an English castle.
    grime breaks up the texture's repeat: broad patches of lighter and
    darker stone, rain streaks down the faces, dirt rising from the foot."""
    b = _NB("limestone")
    b.pbr("castle_wall_slates", scale=scale, tint=tint, sat=0.55, val=val, nor_strength=1.2, rough_add=rough_add,
          detile=1.0 if grime > 0 else 0.0)
    if grime > 0:
        base = b.bsdf.inputs["Base Color"].links[0].from_socket
        big = b.noise(b.coords(1.0), 0.12, 4, 0.55)
        col = b.mix(b.math("MULTIPLY", b.band(big.outputs["Fac"], 0.35, 0.7), 0.45 * grime), base,
                    tuple(x * 0.55 for x in tint))
        geo = b.n("ShaderNodeNewGeometry")
        mp = b.n("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1.6, 1.6, 0.12)
        b.link(geo.outputs["Position"], mp.inputs["Vector"])
        st = b.n("ShaderNodeTexNoise", Scale=1.0, Detail=3.0, Roughness=0.6)
        b.link(mp.outputs[0], st.inputs["Vector"])
        col = b.mix(b.math("MULTIPLY", b.band(st.outputs["Fac"], 0.5, 0.72), 0.35 * grime), col, (0.18, 0.16, 0.14))
        pz = b.n("ShaderNodeSeparateXYZ")
        b.link(geo.outputs["Position"], pz.inputs[0])
        b.link(col, b.bsdf.inputs["Base Color"])
        b.foot_grime(z0, 1.3, 0.6, grime)
    if spec != 0.5:
        b.set(Specular_IOR_Level=spec)
    return b.m


def _ashlar(scale=0.3, tint=(1.0, 0.93, 0.80)):
    """Large dressed blocks (gate arches, quoins, window ledges)."""
    b = _tex_mat("ashlar", "large_sandstone_blocks", scale, tint, 0.35, 1.45, 1.0, detile=1.0, nb=True)
    b.foot_grime(0.0, 1.0, 0.4, 0.8)
    return b.m


def _mortar(colour=(0.62, 0.59, 0.53)):
    b = _NB("mortar")
    vec = b.coords(1.0)
    nz = b.noise(vec, 40.0, 6, 0.6)
    c = b.ramp(nz.outputs["Fac"], tuple(x * 0.8 for x in colour), colour, 0.3, 0.7)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    bp = b.bump(nz.outputs["Fac"], 0.4, 0.002)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.95)
    return b.m


def _flagstone(scale=0.45, tint=(0.95, 0.92, 0.88), val=1.0, dirt=1.0):
    """Big worn floor slabs for storerooms and halls."""
    b = _tex_mat("flagstone", "stone_pavers", scale, tint, 0.6, val, 1.2, detile=1.0, nb=True)
    if dirt > 0:
        b.ground_dirt(dirt, straw=0.6)
    return b.m


def _cobbles(scale=0.22, wet=0.0, tint=(0.92, 0.88, 0.82), val=0.95, dirt=1.0):
    """Courtyard cobbles. wet > 0 darkens them, fills the joints with water
    sheen and drops the roughness (rain, spilled water)."""
    b = _NB("cobbles")
    b.pbr("cobblestone_large_01", scale=scale, tint=tint, sat=0.55, val=val, nor_strength=1.3, bump_strength=0.0,
          detile=1.0)
    if dirt > 0:
        b.ground_dirt(dirt, straw=1.0)
    if wet > 0:
        base = b.bsdf.inputs["Base Color"].links[0].from_socket
        col = b.mix(wet * 0.55, base, (0.0, 0.0, 0.0))
        b.link(col, b.bsdf.inputs["Base Color"])
        rl = b.bsdf.inputs["Roughness"].links[0].from_socket
        b.link(b.math("MULTIPLY", rl, 1.0 - 0.8 * wet), b.bsdf.inputs["Roughness"])
        b.set(Coat_Weight=0.6 * wet, Coat_Roughness=0.05)
    return b.m


def _packed_earth(scale=0.35, val=0.95):
    return _tex_mat("packed_earth", "brown_mud_dry", scale, (0.95, 0.80, 0.62), 0.9, val, 0.9, detile=1.0)


def _mud(scale=0.3):
    b = _NB("mud")
    b.pbr("brown_mud_02", scale=scale, tint=(0.9, 0.82, 0.72), sat=0.8, val=0.8, nor_strength=1.0, rough_mul=0.7)
    b.set(Coat_Weight=0.25, Coat_Roughness=0.2)
    return b.m


def _plaster(scale=0.4, tint=(0.92, 0.88, 0.80)):
    return _tex_mat("plaster", "plastered_wall_04", scale, tint, 0.5, 1.0, 0.8)


def _oak(age="worn", scale=1.0):
    """Oak without plank seams, for small things (staves, handles, stools).
    age: new (pale honey), worn (grey-brown, handled), dark (old, smoky)."""
    if age == "dark":
        b = _NB("oak_dark")
        b.pbr("dark_wood", scale=scale * 1.2, rough_add=0.15, nor_strength=0.6, val=0.62, sat=0.55,
              tint=(1.0, 0.92, 0.84))
        return b.m
    tint, val, sat = {"new": ((1.0, 0.80, 0.56), 1.45, 0.75),
                      "worn": ((0.92, 0.80, 0.66), 1.05, 0.55)}[age]
    b = _NB("oak_" + age)
    b.pbr("rough_wood", scale=scale, tint=tint, val=val, sat=sat, nor_strength=0.9, rough_add=0.05)
    return b.m


def _planks(kind="old", scale=0.5, tint=(1.0, 0.95, 0.88), val=1.0):
    """Boarded oak with seams (doors, floors, wagon beds). kind: old
    (old_planks_02), weathered, gate (the iron-strapped gate scan)."""
    tid = {"old": "old_planks_02", "weathered": "weathered_planks", "gate": "wooden_gate",
           "deck": "wood_planks"}[kind]
    return _tex_mat("planks_" + kind, tid, scale, tint, 0.8, val, 1.1)


def _straw(colour=(0.78, 0.62, 0.32), var=0.25):
    """Straw and hay stalks (curve strands): golden, a little glossy, with
    stalk-to-stalk colour variation from each strand's random value."""
    b = _NB("straw")
    hi = b.n("ShaderNodeHairInfo")
    c = b.ramp(hi.outputs["Random"], tuple(x * (1 - var) for x in colour),
               tuple(min(1, x * (1 + var * 0.5)) for x in colour))
    ob = b.n("ShaderNodeObjectInfo")
    c2 = b.mix(b.math("MULTIPLY", ob.outputs["Random"], 0.3), c.outputs[0], (0.45, 0.38, 0.22))
    b.link(c2, b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.45, Specular_IOR_Level=0.45, Subsurface_Weight=0.15,
          Subsurface_Radius=(0.01, 0.008, 0.004), Subsurface_Scale=0.002)
    return b.m


def _hay(colour=(0.74, 0.64, 0.34)):
    """Hay: straw's greener, duller cousin."""
    return _straw(colour, 0.35)


# ---- metals ----------------------------------------------------------------
def _iron(kind="forged"):
    """forged: black-brown, hammer-dimpled, waxed. rusted: orange-brown
    rust breaking through in patches."""
    if kind == "rusted":
        m = _metal("iron_rusted", (0.22, 0.20, 0.19), 0.5, (0.30, 0.12, 0.04), 0.9, 6.0)
        nt = m.node_tree
        bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        nz = nt.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = 30.0
        nz.inputs["Detail"].default_value = 8.0
        rp = nt.nodes.new("ShaderNodeMapRange")
        rp.inputs["From Min"].default_value = 0.45
        rp.inputs["From Max"].default_value = 0.6
        nt.links.new(nz.outputs["Fac"], rp.inputs["Value"])
        inv = nt.nodes.new("ShaderNodeMath")
        inv.operation = "SUBTRACT"
        inv.inputs[0].default_value = 1.0
        nt.links.new(rp.outputs[0], inv.inputs[1])
        nt.links.new(inv.outputs[0], bs.inputs["Metallic"])
        return m
    return _metal("iron_forged", (0.16, 0.15, 0.145), 0.42, (0.10, 0.07, 0.05), 0.5, 10.0)


def _steel(kind="dull"):
    if kind == "polished":
        return _metal("steel_polished", (0.78, 0.79, 0.80), 0.10, (0.35, 0.34, 0.33), 0.15, 20.0)
    return _metal("steel_dull", (0.55, 0.56, 0.57), 0.30, (0.20, 0.19, 0.18), 0.35, 14.0)


def _pewter():
    return _metal("pewter", (0.56, 0.56, 0.54), 0.34, (0.22, 0.22, 0.21), 0.5, 12.0)


# ---- leather, cloth, paper, wax ---------------------------------------------
def _tack(tint=(0.55, 0.36, 0.22)):
    """Horse tack leather: darker, oiled, a soft sheen on the high spots."""
    b = _NB("tack")
    b.pbr("brown_leather", scale=4.0, tint=tint, nor_strength=0.7, rough_mul=0.75)
    b.set(Coat_Weight=0.25, Coat_Roughness=0.35)
    return b.m


def _worn_leather(tint=(0.30, 0.15, 0.065)):
    """A boy's travel bag: scuffed, dusty, paler where it rubs, darker in
    the creases and where hands have oiled it. Pointiness drives the
    scuffing on edges; broad patches of rub and grime break up the rest."""
    b = _NB("worn_leather")
    b.pbr("brown_leather", scale=4.0, tint=tint, nor_strength=0.7, rough_add=0.12, val=0.75, sat=1.3)
    base = b.bsdf.inputs["Base Color"].links[0].from_socket
    vec = b.coords(1.0)
    # broad patches: darker oiled hand marks and paler dry, rubbed areas
    big = b.noise(vec, 9.0, 4, 0.55)
    col = b.mix(b.math("MULTIPLY", b.band(big.outputs["Fac"], 0.45, 0.7), 0.3), base,
                tuple(x * 0.6 for x in tint))
    col = b.mix(b.math("MULTIPLY", b.band(big.outputs["Fac"], 0.40, 0.25), 0.12), col,
                tuple(min(1, x * 1.5 + 0.03) for x in tint))
    # scuffed, pale edges and corners
    geo = b.n("ShaderNodeNewGeometry")
    edge = b.ramp(geo.outputs["Pointiness"], (0, 0, 0), (1, 1, 1), 0.53, 0.62)
    scuff = b.noise(vec, 40.0, 6, 0.65)
    sm = b.math("MULTIPLY", edge.outputs[0], b.band(scuff.outputs["Fac"], 0.45, 0.6))
    col = b.mix(b.math("MULTIPLY", sm, 0.4), col, (0.30, 0.21, 0.13))
    # fine scratches
    sc = b.n("ShaderNodeTexNoise", Scale=1.0, Detail=8.0, Roughness=0.7)
    mp = b.n("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (90.0, 6.0, 90.0)
    mp.inputs["Rotation"].default_value = (0.3, 0.5, 0.4)
    b.link(vec, mp.inputs["Vector"])
    b.link(mp.outputs[0], sc.inputs["Vector"])
    col = b.mix(b.math("MULTIPLY", b.band(sc.outputs["Fac"], 0.62, 0.7), 0.4), col, (0.32, 0.23, 0.15))
    # dark in the creases
    ao = b.n("ShaderNodeAmbientOcclusion", Distance=0.015, _samples=8)
    col = b.mix(b.math("MULTIPLY", b.math("SUBTRACT", 1.0, ao.outputs["AO"]), 0.9), col, (0.05, 0.03, 0.015))
    # road dust settled on top
    dust = b.noise(vec, 5.0, 4, 0.5)
    col = b.mix(b.math("MULTIPLY", dust.outputs["Fac"], 0.10), col, (0.40, 0.35, 0.30))
    b.link(col, b.bsdf.inputs["Base Color"])
    nrm = b.bsdf.inputs["Normal"].links[0].from_socket
    bp = b.bump(sc.outputs["Fac"], 0.08, 0.0005, nrm)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Sheen_Weight=0.05, Sheen_Roughness=0.6, Sheen_Tint=(0.5, 0.35, 0.22, 1))
    return b.m


def _parchment(ink=False, tone=(0.47, 0.37, 0.22), **kw):
    """Parchment: warm, never white, a faint skin mottle."""
    return _paper(ink=ink, tone=tone, mottle=1.4, **kw)


def _charcoal_marks(colour=(0.06, 0.055, 0.05), opacity=0.75):
    """Smudged charcoal: soft black, patchy, for marks meshes on a scrap."""
    return _soft_ink(colour, opacity)


def _wax(colour=(0.50, 0.035, 0.03)):
    """Red sealing wax: glossy where pressed, waxy, a little translucent."""
    b = _NB("wax")
    vec = b.coords(1.0)
    nz = b.noise(vec, 120.0, 4, 0.5)
    c = b.ramp(nz.outputs["Fac"], tuple(x * 0.75 for x in colour), colour, 0.3, 0.7)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    bp = b.bump(nz.outputs["Fac"], 0.1, 0.0005)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.28, Subsurface_Weight=0.35, Subsurface_Radius=(0.006, 0.002, 0.001),
          Subsurface_Scale=0.003, Coat_Weight=0.3, Coat_Roughness=0.2)
    return b.m


def _beeswax(colour=(0.82, 0.62, 0.30)):
    """A beeswax candle: honey-coloured, light glowing through it."""
    b = _NB("beeswax")
    vec = b.coords(1.0)
    nz = b.noise(vec, 60.0, 4, 0.5)
    c = b.ramp(nz.outputs["Fac"], tuple(x * 0.88 for x in colour), colour, 0.3, 0.7)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.42, Subsurface_Weight=1.0, Subsurface_Radius=(0.03, 0.018, 0.008),
          Subsurface_Scale=0.01)
    return b.m


def _bread(colour=(0.55, 0.32, 0.13)):
    """Bread crust: browned and cracked, floury where the crust split."""
    b = _NB("bread")
    vec = b.coords(1.0)
    nz = b.noise(vec, 30.0, 6, 0.6)
    # crust cracks: thin wandering lines from a distorted noise ridge
    cn = b.n("ShaderNodeTexNoise", Scale=9.0, Detail=4.0, Distortion=0.6)
    b.link(vec, cn.inputs["Vector"])
    ridge = b.math("ABSOLUTE", b.math("SUBTRACT", cn.outputs["Fac"], 0.5))
    crack = b.ramp(ridge, (1, 1, 1), (0, 0, 0), 0.0, 0.025)
    c = b.ramp(nz.outputs["Fac"], tuple(x * 0.6 for x in colour), tuple(min(1, x * 1.25) for x in colour), 0.3, 0.7)
    col = b.mix(b.math("MULTIPLY", crack.outputs[0], 0.7), c.outputs[0], (0.80, 0.68, 0.50))
    b.link(col, b.bsdf.inputs["Base Color"])
    h = b.math("SUBTRACT", nz.outputs["Fac"], b.math("MULTIPLY", crack.outputs[0], 0.5))
    bp = b.bump(h, 0.5, 0.003)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.7, Subsurface_Weight=0.1, Subsurface_Radius=(0.01, 0.006, 0.003), Subsurface_Scale=0.005)
    return b.m


def _flour(colour=(0.86, 0.83, 0.76)):
    b = _NB("flour")
    vec = b.coords(1.0)
    nz = b.noise(vec, 200.0, 4, 0.6)
    bp = b.bump(nz.outputs["Fac"], 0.3, 0.0005)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Base_Color=colour, Roughness=0.95, Sheen_Weight=0.5)
    return b.m


def _ash(colour=(0.30, 0.29, 0.28)):
    b = _NB("ash")
    vec = b.coords(1.0)
    nz = b.noise(vec, 50.0, 6, 0.6)
    c = b.ramp(nz.outputs["Fac"], (0.06, 0.055, 0.05), colour, 0.3, 0.75)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.98)
    return b.m


def _coarse_salt(colour=(0.74, 0.73, 0.70)):
    """Spilled coarse salt: white-grey crystals, light passing in a little,
    tiny glints."""
    b = _NB("coarse_salt")
    vec = b.coords(1.0)
    v = b.n("ShaderNodeTexVoronoi", Scale=650.0)
    b.link(vec, v.inputs["Vector"])
    c = b.ramp(v.outputs["Distance"], colour, tuple(x * 0.72 for x in colour), 0.1, 0.9)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    bp = b.bump(v.outputs["Distance"], 0.5, 0.0006)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    gl = b.ramp(v.outputs["Distance"], (0.12,) * 3, (0.55,) * 3, 0.0, 0.3)
    b.link(gl.outputs[0], b.bsdf.inputs["Roughness"])
    b.set(Subsurface_Weight=0.5, Subsurface_Radius=(0.01, 0.01, 0.01), Subsurface_Scale=0.004)
    return b.m


def _salt_pork(colour=(0.55, 0.36, 0.30)):
    """Salted pork in brine: greyed pink meat, waxy fat edges, wet."""
    b = _NB("salt_pork")
    vec = b.coords(1.0)
    nz = b.noise(vec, 25.0, 5, 0.6)
    c = b.ramp(nz.outputs["Fac"], colour, (0.78, 0.68, 0.58), 0.45, 0.62)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.3, Subsurface_Weight=0.5, Subsurface_Radius=(0.02, 0.008, 0.006), Subsurface_Scale=0.01,
          Coat_Weight=0.5, Coat_Roughness=0.1)
    return b.m


def _brine(colour=(0.085, 0.065, 0.04)):
    """The dark brine line and pool in a barrel: opaque, wet, dull."""
    b = _NB("brine")
    b.set(Base_Color=colour, Roughness=0.15, Specular_IOR_Level=0.5)
    return b.m


def _horsehair(coat="bay"):
    """Mane and tail hair (hair curves): principled hair, dark, a strong
    shine along the strands so a back light rims them."""
    m = bpy.data.materials.new("horsehair_" + coat)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    h = nt.nodes.new("ShaderNodeBsdfHairPrincipled")
    h.parametrization = "MELANIN"
    h.inputs["Melanin"].default_value = 0.97 if coat == "black" else 0.85
    h.inputs["Melanin Redness"].default_value = 0.4 if coat == "black" else 0.75
    h.inputs["Roughness"].default_value = 0.32
    nt.links.new(h.outputs[0], out.inputs["Surface"])
    return m


def _horse_coat(coat="bay"):
    """Short horse hair: bay (red-brown) or black, satin sheen."""
    col = {"bay": (0.16, 0.06, 0.025), "black": (0.030, 0.026, 0.024)}[coat]
    b = _NB("horse_" + coat)
    vec = b.coords(1.0)
    nz = b.noise(vec, 3.0, 4, 0.5)
    c = b.ramp(nz.outputs["Fac"], tuple(x * 0.8 for x in col), tuple(min(1, x * 1.2) for x in col), 0.3, 0.7)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.45, Sheen_Weight=0.6, Sheen_Roughness=0.35, Coat_Weight=0.15, Coat_Roughness=0.4)
    return b.m


def _painted_cloth(colour=(0.45, 0.08, 0.06)):
    """Plain dyed cloth for pennants and banners: no devices, ever."""
    b = _NB("painted_cloth")
    b.pbr("rough_linen", scale=3.0, flat=colour, weave=0.25, nor_strength=1.0, rough_add=0.25)
    b.set(Sheen_Weight=0.3, Sheen_Roughness=0.6, Sheen_Tint=(*colour, 1))
    return b.m


def _canvas(colour=(0.44, 0.38, 0.28)):
    """Wagon canvas: heavy, oiled, weathered."""
    b = _NB("canvas")
    b.pbr("rough_linen", scale=2.2, flat=colour, weave=0.3, nor_strength=1.8, rough_add=0.25)
    dirt = b.noise(b.coords(1.0), 2.0, 4, 0.6)
    base = b.bsdf.inputs["Base Color"].links[0].from_socket
    col = b.mix(b.math("MULTIPLY", dirt.outputs["Fac"], 0.35), base, tuple(x * 0.6 for x in colour))
    b.link(col, b.bsdf.inputs["Base Color"])
    b.set(Sheen_Weight=0.2, Sheen_Roughness=0.8, Sheen_Tint=(*colour, 1))
    return b.m


def _ribbon(colour=(0.04, 0.10, 0.36)):
    """Silk-ish ribbon: deep colour, soft sheen along its length."""
    b = _NB("ribbon")
    b.pbr("rough_linen", scale=12.0, flat=colour, weave=0.2, nor_strength=0.6, rough_mul=0.5)
    b.set(Sheen_Weight=0.1, Sheen_Roughness=0.4, Sheen_Tint=(*[min(1, x * 2.0 + 0.05) for x in colour], 1),
          Specular_IOR_Level=0.35)
    return b.m


def _tapestry(c1=(0.18, 0.22, 0.12), c2=(0.40, 0.30, 0.16), c3=(0.12, 0.10, 0.08)):
    """A woodland tapestry seen soft and far: blotches of greens and browns
    in a coarse weave, nothing figurative, nothing heraldic."""
    b = _NB("tapestry")
    vec = b.coords(1.0)
    nz = b.noise(vec, 2.2, 5, 0.65)
    c = b.n("ShaderNodeValToRGB")
    e = c.color_ramp.elements
    e[0].position, e[0].color = 0.35, (*c3, 1)
    e[1].position, e[1].color = 0.65, (*c2, 1)
    m = e.new(0.5)
    m.color = (*c1, 1)
    b.link(nz.outputs["Fac"], c.inputs[0])
    diff, nor, rough, disp = _tex_paths("hessian_230")
    tn = b.n("ShaderNodeTexImage")
    tn.image = _img(nor, True)
    tn.projection = "BOX"
    b.link(b.coords(6.0), tn.inputs["Vector"])
    nm = b.n("ShaderNodeNormalMap", Strength=1.2)
    b.link(tn.outputs["Color"], nm.inputs["Color"])
    b.link(nm.outputs[0], b.bsdf.inputs["Normal"])
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    # little sheen: seen edge-on down a corridor, wool sheen turns it white
    b.set(Roughness=0.95, Sheen_Weight=0.12, Sheen_Roughness=0.8)
    return b.m


def _flame(colour=(1.0, 0.55, 0.18), strength=30.0):
    """Emission for flame meshes: hot yellow core to orange edge."""
    m = bpy.data.materials.new("flame")
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.4
    rp = nt.nodes.new("ShaderNodeValToRGB")
    rp.color_ramp.elements[0].color = (1.0, 0.85, 0.55, 1)
    rp.color_ramp.elements[1].color = (*colour, 1)
    nt.links.new(lw.outputs["Facing"], rp.inputs[0])
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = strength
    nt.links.new(rp.outputs[0], em.inputs["Color"])
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    return m


# ---- batch 2 additions ------------------------------------------------------
def _bronze(tarnish=0.5):
    """Old bronze: warm brown-gold, dark in the hollows, rubbed bright on
    the high points."""
    return _metal("bronze", (0.52, 0.31, 0.13), 0.34, (0.08, 0.05, 0.03), tarnish, 14.0, ao_dist=0.006)


def _crystal(colour=(0.97, 0.98, 1.0)):
    """Clear rock crystal for the prism: water-clear, hard, splitting light
    into colours (dispersion)."""
    b = _NB("crystal")
    b.set(Base_Color=colour, Roughness=0.0, Transmission_Weight=1.0, IOR=1.544, Specular_IOR_Level=0.5)
    try:
        b.set(Dispersion=0.9)
    except KeyError:
        pass
    return b.m


def _horn(colour=(0.62, 0.40, 0.16)):
    """Lantern horn: boiled and scraped thin, amber, cloudy, light glows
    through it (glass panes are later than 1350 in a common lantern)."""
    b = _NB("horn")
    vec = b.coords(1.0)
    nz = b.noise(vec, 35.0, 5, 0.6)
    st = b.n("ShaderNodeTexWave", Scale=14.0, Distortion=4.0, Detail=3.0)
    b.link(vec, st.inputs["Vector"])
    f = b.math("ADD", b.math("MULTIPLY", nz.outputs["Fac"], 0.6), b.math("MULTIPLY", st.outputs["Fac"], 0.4))
    c = b.ramp(f, tuple(x * 0.55 for x in colour), colour, 0.3, 0.75)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.35, Transmission_Weight=0.55, IOR=1.5, Subsurface_Weight=0.6,
          Subsurface_Radius=(0.02, 0.012, 0.005), Subsurface_Scale=0.01)
    return b.m


def _herb(colour=(0.20, 0.24, 0.13)):
    """Dried herbs: dusty grey-green leaves, dull, a little papery."""
    b = _NB("herb")
    ob = b.n("ShaderNodeObjectInfo")
    vec = b.coords(1.0)
    nz = b.noise(vec, 80.0, 4, 0.6)
    c = b.ramp(ob.outputs["Random"], tuple(x * 0.7 for x in colour), tuple(min(1, x * 1.6) for x in colour), 0.0, 1.0)
    col = b.mix(b.math("MULTIPLY", nz.outputs["Fac"], 0.35), c.outputs[0], (0.30, 0.26, 0.16))
    b.link(col, b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.8, Subsurface_Weight=0.15, Subsurface_Radius=(0.02, 0.03, 0.01), Subsurface_Scale=0.004,
          Specular_IOR_Level=0.3)
    return b.m


def _feather(colour=(0.55, 0.05, 0.04)):
    """Dyed feathers: soft, matt, a faint silky sheen along the vanes."""
    b = _NB("feather")
    vec = b.coords(1.0)
    nz = b.noise(vec, 300.0, 3, 0.5)
    c = b.ramp(nz.outputs["Fac"], tuple(x * 0.7 for x in colour), colour, 0.3, 0.7)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.6, Sheen_Weight=0.1, Sheen_Roughness=0.5, Specular_IOR_Level=0.3)
    return b.m


LIBRARY = {
    # stone, earth
    "limestone": _limestone, "ashlar": _ashlar, "mortar": _mortar, "flagstone": _flagstone,
    "cobbles": _cobbles, "packed_earth": _packed_earth, "mud": _mud, "plaster": _plaster,
    # wood, plants
    "oak": _oak, "planks": _planks, "straw": _straw, "hay": _hay, "thatch": _thatch,
    "foliage": _foliage, "bark": _bark, "meadow": _meadow,
    # metals
    "iron": _iron, "steel": _steel, "brass": _brass, "pewter": _pewter, "silver": _silver, "gold": _gold,
    # leather, cloth
    "leather": _leather, "tack": _tack, "worn_leather": _worn_leather, "linen": _linen, "wool": _wool,
    "hessian": _hessian, "rope": _rope, "canvas": _canvas, "ribbon": _ribbon, "tapestry": _tapestry,
    "painted_cloth": _painted_cloth,
    # paper, wax, marks
    "paper": _paper, "parchment": _parchment, "charcoal": _charcoal_marks, "soft_ink": _soft_ink, "ink": _ink,
    "wax": _wax, "beeswax": _beeswax,
    # kitchen and store
    "glazed": _glazed, "clay": _clay, "bread": _bread, "flour": _flour, "ash": _ash,
    "coarse_salt": _coarse_salt, "salt": _salt, "salt_pork": _salt_pork, "brine": _brine,
    "water": _water, "glass": _glass, "bone": _bone,
    # animals, light
    "horse": _horse_coat, "horsehair": _horsehair, "flame": _flame, "dark": _dark,
    # batch 2
    "bronze": _bronze, "crystal": _crystal, "horn": _horn, "herb": _herb, "feather": _feather,
}


# --------------------------------------------------------------------------
# light presets by name, fire
# --------------------------------------------------------------------------
# Each outdoor preset uses a photographed CC0 sky where one suits it (real
# clouds read better than a procedural sky behind a wide view), else the
# procedural sky. Strength and exposure are per preset so every scene in a
# preset matches.
LIGHT = {
    "dawn":  dict(photo="belfast_sunset_puresky", strength=0.55, exposure=-0.2, tint=(1.0, 0.86, 0.78)),
    "day":   dict(photo="kloofendal_48d_partly_cloudy_puresky", strength=0.9, exposure=-0.6, tint=None),
    # the only low-sun photo here (belfast_sunset) has its sun at 3 degrees:
    # too low for 'late' (14 degrees), so late uses the procedural sky
    "late":  dict(photo=None, strength=1.0, exposure=-0.4, tint=None),
    "dusk":  dict(photo=None, strength=1.0, exposure=0.0),
    "night-torch": dict(photo=None, strength=1.0, exposure=0.0),
    "moon":  dict(photo=None, strength=1.0, exposure=0.0),
    "overcast": dict(photo=None, strength=1.0, exposure=0.0),
    "rain":  dict(photo=None, strength=1.0, exposure=0.0),
}


def light(preset, sun_turn=0.0, strength=1.0, photo=True, **kw):
    """Light the scene with a named preset. sun_turn: sun azimuth in degrees
    from +Y toward +X. Returns dict with 'dir' (toward the sun)."""
    L = LIGHT[preset]
    if photo and L.get("photo"):
        import kit_models as KM
        return KM.sky_photo(L["photo"], sun_turn=sun_turn, strength=L["strength"] * strength,
                            tint=kw.get("tint", L.get("tint")), clip=kw.get("clip"))
    return sky(preset, sun_turn=sun_turn, strength=strength, elev=kw.get("elev"), tint=kw.get("tint"))


def sun_lamp(sun_turn, elev, energy=4.0, colour=(1.0, 0.95, 0.88), angle=0.53, name="Sun"):
    """A sun lamp at azimuth sun_turn (degrees from +Y toward +X) and
    elevation elev. Pair with light(..., clip=...) which takes the sun out
    of the sky photo, so the shadows come from one sun at the height the
    picture needs."""
    ld = bpy.data.lights.new(name, "SUN")
    ld.energy = energy
    ld.color = colour
    ld.angle = math.radians(angle)
    ob = bpy.data.objects.new(name, ld)
    link(ob)
    a, e = math.radians(sun_turn), math.radians(elev)
    d = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))
    ob.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    return ob


def flame_mesh(name, loc, height=0.035, width=0.012, strength=30.0, colour=(1.0, 0.55, 0.18)):
    """A small teardrop flame (candle, torch). Emissive only: pair it with
    fire_light()."""
    prof = [(0.0, 0.0), (width * 0.6, height * 0.08), (width, height * 0.3), (width * 0.75, height * 0.6),
            (width * 0.3, height * 0.88), (0.0, height)]
    ob = lathe(name, prof, 16, _flame(colour, strength), True)
    ob.location = loc
    ob.visible_shadow = False
    return ob


def fire_light(name, loc, energy=8.0, radius=0.02, colour=(1.0, 0.58, 0.26)):
    """Warm point light for a candle or torch. Torch ~ 150-400 W, candle ~ 3-10 W."""
    ld = bpy.data.lights.new(name, "POINT")
    ld.energy = energy
    ld.color = colour
    ld.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, ld)
    link(ob)
    ob.location = loc
    return ob


# --------------------------------------------------------------------------
# saving
# --------------------------------------------------------------------------
def _render_to(path):
    s = bpy.context.scene
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_depth = "8"
    s.render.image_settings.color_mode = "RGBA" if s.render.film_transparent else "RGB"
    s.render.filepath = path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    import time
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    dt = time.time() - t0
    print("RENDERED %s in %.1f s" % (path, dt))
    return dt


def _ship_webp(master_path, out_path, size, max_bytes, alpha):
    """Scale the master inside Blender and write WebP, quality 82 stepping
    down to 72 until it fits. Returns (quality, bytes, fits)."""
    s = bpy.context.scene
    im = bpy.data.images.load(master_path, check_existing=False)
    im.scale(size[0], size[1])
    ims = s.render.image_settings
    ims.file_format = "WEBP"
    ims.color_mode = "RGBA" if alpha else "RGB"
    # the master is already display-referred: write it untouched
    ims.color_management = "OVERRIDE"
    ims.view_settings.view_transform = "Standard"
    ims.view_settings.look = "None"
    ims.view_settings.exposure = 0.0
    ims.view_settings.gamma = 1.0
    q, n = 82, 0
    for q in range(82, 71, -1):
        ims.quality = q
        im.save_render(out_path, scene=s)
        n = os.path.getsize(out_path)
        if n <= max_bytes:
            break
    ims.color_management = "FOLLOW_SCENE"
    bpy.data.images.remove(im)
    fits = n <= max_bytes
    print("SHIPPED %s  %dx%d  q=%d  %d bytes%s" % (out_path, size[0], size[1], q, n,
                                                    "" if fits else "  *** OVER LIMIT ***"))
    return q, n, fits


SAVE_LOG = []


def _save(name, sub, ship, max_bytes, alpha):
    """Preview: masters/preview/<name>.png only. Final: master PNG in
    masters/<sub>/, shipped WebP in out/<sub>/ (or previews/ for sub='previews')."""
    if ARGS.preview:
        p = os.path.join(SCRATCH, name + ".png")
        dt = _render_to(p)
        SAVE_LOG.append(dict(name=name, preview=p, seconds=dt))
        return p
    p = os.path.join(MASTERS, sub, name + ".png")
    dt = _render_to(p)
    od = PREVIEWS if sub == "previews" else os.path.join(OUT, sub)
    os.makedirs(od, exist_ok=True)
    o = os.path.join(od, name + ".webp")
    q, n, fits = _ship_webp(p, o, ship, max_bytes, alpha=alpha)
    SAVE_LOG.append(dict(name=name, master=p, out=o, seconds=dt, quality=q, bytes=n, fits=fits))
    return o


def save_still(name, kind="scene"):
    """kind: scene (out/scenes, 1600x900, 300 KB), title (out/ui, 1920x1080,
    400 KB) or preview (previews/, scene size)."""
    if kind == "title":
        return _save(name, "ui", TITLE_SHIP, TITLE_MAX_BYTES, False)
    if kind == "preview":
        return _save(name, "previews", STILL_SHIP, STILL_MAX_BYTES, False)
    return _save(name, "scenes", STILL_SHIP, STILL_MAX_BYTES, False)


def save_cutout(name, size=CUTOUT_SHIP):
    """Prop cutout: render at CUTOUT_MASTER with alpha, ship 768 WebP."""
    return _save(name, "props", (size, size), CUTOUT_MAX_BYTES, True)


def save_icon(name):
    return _save(name, "ui", (ICON_SHIP, ICON_SHIP), ICON_MAX_BYTES, True)


def write_log(script_id):
    """Machine-readable record of what this run made, for the reports."""
    import json
    os.makedirs(os.path.join(MASTERS, "logs"), exist_ok=True)
    rec = dict(script=script_id, blender=bpy.app.version_string, gpu=GPU_REPORT,
               mode="final" if ARGS.final else "preview", saves=SAVE_LOG,
               images=sorted({os.path.basename(i.filepath) for i in bpy.data.images if i.filepath}),
               models=sorted({c.name[4:] for c in bpy.data.collections if c.name.startswith("LIB_")}))
    with open(os.path.join(MASTERS, "logs", "%s-%s.json" % (script_id, rec["mode"])), "w") as f:
        json.dump(rec, f, indent=1)
