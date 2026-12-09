"""Shared helpers for building and rendering the Bruiser's Bone rooms in Blender 5.2.

Coordinates: metres. Floor at z=0. Back wall at y=+D. Camera near y=0 looking +y.
Every clickable thing is "tagged" with a prop key; the render writes a cryptomatte
mask per key so the page can cut each prop out of the same pixels.
"""
import bpy, bmesh, math, os, json, sys, random
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.dirname(HERE)
PH = os.path.join(ASSETS, "ph")
TEX = os.path.join(ASSETS, "textures")      # generated signs/posters (PIL)
PEOPLE = os.path.join(ASSETS, "people", "cut")
OUT = os.path.join(ASSETS, "renders")

TAGS = {}          # key -> set(object names)
OVERLAY = set()    # keys hidden in the background render (squirrels, removable items)
_mat_cache = {}

# ---------------------------------------------------------------- scene
def reset(res=(1600, 900), samples=128):
    if os.environ.get("FINAL"): res = (1920, 1080)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.02
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = "OPENIMAGEDENOISE"
    sc.cycles.max_bounces = 8
    sc.cycles.diffuse_bounces = 4
    sc.cycles.glossy_bounces = 3
    sc.cycles.transparent_max_bounces = 16
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.blur_glossy = 1.0
    sc.cycles.sample_clamp_indirect = 6.0
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.film_transparent = False
    try:
        sc.view_settings.view_transform = "AgX"
        sc.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    world = bpy.data.worlds.new("World"); sc.world = world
    world.use_nodes = True
    TAGS.clear(); OVERLAY.clear(); _mat_cache.clear()
    return sc

def world_hdri(name, strength=1.0, rot=0.0, color=None):
    w = bpy.context.scene.world; nt = w.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground"); bg.inputs["Strength"].default_value = strength
    if name:
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(os.path.join(PH, "hdri", name, name + ".hdr"))
        mp = nt.nodes.new("ShaderNodeMapping"); tc = nt.nodes.new("ShaderNodeTexCoord")
        mp.inputs["Rotation"].default_value[2] = math.radians(rot)
        nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], env.inputs["Vector"])
        nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    else:
        bg.inputs["Color"].default_value = (*(color or (0.05, 0.05, 0.05)), 1)
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

def camera(loc, look_at, lens=24, shift_y=0.0, shift_x=0.0):
    cam_data = bpy.data.cameras.new("Cam"); cam_data.lens = lens
    cam_data.shift_y = shift_y; cam_data.shift_x = shift_x
    cam_data.clip_start = 0.05; cam_data.clip_end = 200
    cam = bpy.data.objects.new("Cam", cam_data); bpy.context.collection.objects.link(cam)
    cam.location = Vector(loc)
    d = Vector(look_at) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    return cam

# ---------------------------------------------------------------- materials
def _nodes(mat):
    mat.use_nodes = True
    nt = mat.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return nt, bsdf, out

def flat(name, color, rough=0.5, metal=0.0, emit=None, emit_strength=0.0, alpha=1.0, transmission=0.0, ior=1.45, coat=0.0):
    key = ("flat", name)
    if key in _mat_cache: return _mat_cache[key]
    m = bpy.data.materials.new(name); nt, b, out = _nodes(m)
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["IOR"].default_value = ior
    if transmission: b.inputs["Transmission Weight"].default_value = transmission
    if coat: b.inputs["Coat Weight"].default_value = coat
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1: b.inputs["Alpha"].default_value = alpha
    _mat_cache[key] = m
    return m

def glass(name="Glass", tint=(0.92, 0.96, 0.97)):
    return flat(name, tint, rough=0.02, transmission=1.0, ior=1.5)

def pbr(texname, scale=1.0, tint=None, tint_mix=1.0, rough_mul=1.0, bump=0.4, name=None, hue_shift=None, rot=0.0, offset=(0, 0, 0)):
    """Poly Haven texture set, box-projected in world space; `scale` = metres per tile."""
    name = name or f"{texname}_{scale}_{tint}_{tint_mix}"
    key = ("pbr", name)
    if key in _mat_cache: return _mat_cache[key]
    d = os.path.join(PH, "tex", texname)
    m = bpy.data.materials.new(name); nt, b, out = _nodes(m)
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / scale, 1 / scale, 1 / scale)
    mp.inputs["Rotation"].default_value[2] = math.radians(rot)
    mp.inputs["Location"].default_value = offset
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    def img(fn, color=True):
        p = os.path.join(d, fn)
        if not os.path.exists(p): return None
        n = nt.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(p, check_existing=True)
        n.projection = "BOX"; n.projection_blend = 0.15
        if not color: n.image.colorspace_settings.name = "Non-Color"
        nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])
        return n
    dif = img("Diffuse.jpg")
    col = dif.outputs["Color"] if dif else None
    if col is not None and hue_shift is not None:
        hsv = nt.nodes.new("ShaderNodeHueSaturation")
        hsv.inputs["Hue"].default_value = hue_shift[0]; hsv.inputs["Saturation"].default_value = hue_shift[1]; hsv.inputs["Value"].default_value = hue_shift[2]
        nt.links.new(col, hsv.inputs["Color"]); col = hsv.outputs["Color"]
    if col is not None and tint is not None:
        # paint over: keep the texture's light/dark detail, replace its colour with `tint`
        bw = nt.nodes.new("ShaderNodeRGBToBW"); nt.links.new(col, bw.inputs[0])
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.0; mr.inputs["From Max"].default_value = 1.0
        mr.inputs["To Min"].default_value = 1.0 - 0.9 * tint_mix; mr.inputs["To Max"].default_value = 1.0 + 0.9 * tint_mix
        nt.links.new(bw.outputs[0], mr.inputs["Value"])
        mul = nt.nodes.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"
        mul.inputs[0].default_value = 1.0; mul.inputs[6].default_value = (*tint, 1)
        nt.links.new(mr.outputs[0], mul.inputs[7])
        col = mul.outputs[2]
    if col is not None: nt.links.new(col, b.inputs["Base Color"])
    r = img("Rough.jpg", False) or img("Rough.png", False)
    if r:
        mm = nt.nodes.new("ShaderNodeMath"); mm.operation = "MULTIPLY"; mm.inputs[1].default_value = rough_mul
        mm.use_clamp = True
        nt.links.new(r.outputs["Color"], mm.inputs[0]); nt.links.new(mm.outputs[0], b.inputs["Roughness"])
    nrm = img("nor_gl.jpg", False) or img("nor_gl.png", False)
    if nrm and bump > 0:
        nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = bump
        nt.links.new(nrm.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    _mat_cache[key] = m
    return m

def image_mat(path, name=None, emit=0.0, rough=0.6, alpha=True, extension="CLIP", interp="Linear"):
    """Material showing an image on a plane's UVs (signs, posters, screens)."""
    name = name or os.path.basename(path)
    key = ("img", name, emit)
    if key in _mat_cache: return _mat_cache[key]
    m = bpy.data.materials.new(name); nt, b, out = _nodes(m)
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path, check_existing=True)
    t.extension = extension; t.interpolation = interp
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    if alpha: nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    if emit:
        nt.links.new(t.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = emit
    _mat_cache[key] = m
    return m

def person_mat(path, name, emit=0.35, diffuse=0.85):
    """Cut-out photo: mostly lit like a matte card, a touch of emission so the photo's own
    lighting survives, alpha from the PNG so shadows take the silhouette."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path, check_existing=True); t.extension = "CLIP"
    dif = nt.nodes.new("ShaderNodeBsdfDiffuse"); em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = emit
    bc = nt.nodes.new("ShaderNodeMix"); bc.data_type = "RGBA"; bc.blend_type = "MULTIPLY"
    bc.inputs["Factor"].default_value = 1.0
    nt.links.new(t.outputs["Color"], bc.inputs[6]); bc.inputs[7].default_value = (diffuse, diffuse, diffuse, 1)
    nt.links.new(bc.outputs[2], dif.inputs["Color"]); nt.links.new(t.outputs["Color"], em.inputs["Color"])
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(dif.outputs[0], add.inputs[0]); nt.links.new(em.outputs[0], add.inputs[1])
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(t.outputs["Alpha"], mix.inputs[0]); nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(add.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return m

# ---------------------------------------------------------------- geometry
def _link(ob, parent=None):
    bpy.context.collection.objects.link(ob)
    if parent: ob.parent = parent
    return ob

def box(name, size, loc, mat=None, rot=(0, 0, 0), bevel=0.0, parent=None):
    """Axis box; `loc` is the centre of the bottom face (z = base)."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2] + size[2] / 2))
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); ob.location = loc; ob.rotation_euler = [math.radians(a) for a in rot]
    if mat: me.materials.append(mat)
    _link(ob, parent)
    if bevel:
        mod = ob.modifiers.new("bev", "BEVEL"); mod.width = bevel; mod.segments = 2; mod.limit_method = "ANGLE"
    for p in me.polygons: p.use_smooth = False
    return ob

def cyl(name, r, h, loc, mat=None, rot=(0, 0, 0), verts=32, parent=None, r2=None):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=h)
    for v in bm.verts: v.co.z += h / 2
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); ob.location = loc; ob.rotation_euler = [math.radians(a) for a in rot]
    if mat: me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    return _link(ob, parent)

def sphere(name, r, loc, mat=None, scale=(1, 1, 1), parent=None, segs=32):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=segs // 2, radius=r)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); ob.location = loc; ob.scale = scale
    if mat: me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    return _link(ob, parent)

def plane(name, w, h, loc, mat=None, rot=(90, 0, 0), parent=None):
    """Vertical plane facing -y (towards the camera) by default; UVs 0..1."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [], [(0, 1, 2, 3)])
    # local plane lies in XZ already; rot param kept for flexibility (default faces -y)
    uv = me.uv_layers.new();
    for i, c in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[i].uv = c
    ob = bpy.data.objects.new(name, me); ob.location = loc
    ob.rotation_euler = [math.radians(a - (90 if i == 0 else 0)) for i, a in enumerate(rot)]
    if mat: me.materials.append(mat)
    return _link(ob, parent)

def floor_plane(name, x0, x1, y0, y1, z, mat, flip=False):
    me = bpy.data.meshes.new(name)
    vs = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
    f = (0, 1, 2, 3) if not flip else (3, 2, 1, 0)
    me.from_pydata(vs, [], [f])
    uv = me.uv_layers.new()
    for i, c in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[i].uv = c
    ob = bpy.data.objects.new(name, me); me.materials.append(mat)
    return _link(ob)

def text(name, body, loc, size=0.1, mat=None, rot=(90, 0, 0), font=None, align="CENTER", extrude=0.0, parent=None, valign="CENTER"):
    cu = bpy.data.curves.new(name, "FONT"); cu.body = body; cu.size = size
    cu.align_x = align; cu.align_y = valign; cu.extrude = extrude
    if font: cu.font = bpy.data.fonts.load(font, check_existing=True)
    ob = bpy.data.objects.new(name, cu); ob.location = loc; ob.rotation_euler = [math.radians(a) for a in rot]
    if mat: cu.materials.append(mat)
    return _link(ob, parent)

FONT_SANS_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
FONT_SANS = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
FONT_NARROW_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSansNarrow-Bold.ttf"
FONT_SERIF = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"

def wall_with_holes(name, axis, fixed, u0, u1, z0, z1, thick, mat, holes=()):
    """Wall made of boxes with rectangular openings.
    axis 'x': wall runs along x at y=fixed (thickness toward +y). axis 'y': along y at x=fixed.
    holes: (a0, a1, b0, b1) in wall u (along axis) and z."""
    cuts = sorted({u0, u1, *[h[0] for h in holes], *[h[1] for h in holes]})
    obs = []
    for a, b in zip(cuts, cuts[1:]):
        if b - a < 1e-4: continue
        mid = (a + b) / 2
        hs = [h for h in holes if h[0] <= mid <= h[1]]
        spans = [(z0, z1)]
        for h in hs:
            new = []
            for s0, s1 in spans:
                if h[3] <= s0 or h[2] >= s1: new.append((s0, s1)); continue
                if h[2] > s0: new.append((s0, h[2]))
                if h[3] < s1: new.append((h[3], s1))
            spans = new
        for s0, s1 in spans:
            if axis == "x":
                obs.append(box(name, (b - a, thick, s1 - s0), (mid, fixed + thick / 2, s0), mat))
            else:
                obs.append(box(name, (thick, b - a, s1 - s0), (fixed + (thick / 2 if fixed > 0 else -thick / 2), mid, s0), mat))
    return obs

def room_shell(W, D, H, floor_mat, wall_mat, ceil_mat, back_holes=(), left_holes=(), right_holes=(), front=False, thick=0.2,
               wall_mats=None):
    """Open-front box: floor, ceiling, back wall (y=D), side walls at x=±W/2. Returns dict of objects."""
    floor_plane("Floor", -W / 2 - 0.5, W / 2 + 0.5, -3, D + 0.5, 0, floor_mat)
    floor_plane("Ceiling", -W / 2 - 0.5, W / 2 + 0.5, -3, D + 0.5, H, ceil_mat, flip=True)
    wm = wall_mats or {}
    wall_with_holes("BackWall", "x", D, -W / 2 - thick, W / 2 + thick, 0, H, thick, wm.get("back", wall_mat), back_holes)
    wall_with_holes("LeftWall", "y", -W / 2, -3, D, 0, H, thick, wm.get("left", wall_mat), left_holes)
    wall_with_holes("RightWall", "y", W / 2, -3, D, 0, H, thick, wm.get("right", wall_mat), right_holes)
    if front:
        box("FrontWall", (W + 2 * thick, thick, H), (0, -3 - thick / 2, 0), wall_mat)

# ---------------------------------------------------------------- lights
def area(name, loc, size=(1, 1), energy=200, color=(1, 1, 1), rot=(0, 0, 0), spread=180, shape="RECTANGLE", visible=False):
    ld = bpy.data.lights.new(name, "AREA"); ld.energy = energy; ld.color = color
    ld.shape = shape; ld.size = size[0]; ld.size_y = size[1]
    ld.spread = math.radians(spread)
    ob = bpy.data.objects.new(name, ld); ob.location = loc; ob.rotation_euler = [math.radians(a) for a in rot]
    ob.visible_camera = visible
    return _link(ob)

def point(name, loc, energy=50, color=(1, 1, 1), radius=0.05):
    ld = bpy.data.lights.new(name, "POINT"); ld.energy = energy; ld.color = color; ld.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, ld); ob.location = loc
    return _link(ob)

def spot(name, loc, target, energy=500, angle=45, blend=0.4, color=(1, 1, 1), radius=0.05):
    ld = bpy.data.lights.new(name, "SPOT"); ld.energy = energy; ld.spot_size = math.radians(angle); ld.spot_blend = blend
    ld.color = color; ld.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, ld); ob.location = Vector(loc)
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return _link(ob)

def sun(name, rot, energy=3, color=(1, 0.96, 0.9), angle=1.0):
    ld = bpy.data.lights.new(name, "SUN"); ld.energy = energy; ld.color = color; ld.angle = math.radians(angle)
    ob = bpy.data.objects.new(name, ld); ob.rotation_euler = [math.radians(a) for a in rot]
    return _link(ob)

def fluorescent_grid(W, D, H, nx=2, ny=2, energy=120, y0=0.6, model=True, warm=(1.0, 0.97, 0.92)):
    """Ceiling troffers: visible emissive panel + an area light just below."""
    panel = flat("Troffer", (1, 1, 1), emit=(1, 0.98, 0.94), emit_strength=6)
    frame = flat("TrofferFrame", (0.85, 0.85, 0.83), rough=0.4)
    for i in range(nx):
        for j in range(ny):
            x = -W / 2 + W * (i + 0.5) / nx
            y = y0 + (D - y0) * (j + 0.5) / ny
            box("TrofferF", (0.66, 1.26, 0.03), (x, y, H - 0.03), frame)
            box("TrofferP", (0.6, 1.2, 0.01), (x, y, H - 0.035), panel)
            area("Fl", (x, y, H - 0.06), (0.6, 1.2), energy, warm, rot=(0, 0, 0))

# ---------------------------------------------------------------- imported models
def import_ph(name, loc=(0, 0, 0), rot=0.0, scale=1.0, height=None, width=None, parent=None, mat_tweak=None):
    """Import a Poly Haven glTF; returns an Empty parent. `height`/`width` rescale to fit (metres)."""
    d = os.path.join(PH, "model", name)
    gl = [f for f in os.listdir(d) if f.endswith(".gltf")][0]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(d, gl))
    new = [o for o in bpy.data.objects if o not in before]
    emp = bpy.data.objects.new(name + "_root", None); _link(emp)
    roots = [o for o in new if o.parent is None or o.parent not in new]
    for o in roots:
        o.parent = emp
    bpy.context.view_layer.update()
    # measure
    mn = Vector((1e9, 1e9, 1e9)); mx = Vector((-1e9, -1e9, -1e9))
    for o in new:
        if o.type != "MESH": continue
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
    size = mx - mn
    s = scale
    if height: s = height / max(size.z, 1e-6)
    if width: s = width / max(size.x, 1e-6)
    # recentre on base centre
    for o in roots:
        o.location -= Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    emp.scale = (s, s, s); emp.location = loc; emp.rotation_euler[2] = math.radians(rot)
    if parent: emp.parent = parent
    if mat_tweak:
        for o in new:
            for slot in getattr(o, "material_slots", []):
                if slot.material: mat_tweak(slot.material)
    bpy.context.view_layer.update()
    return emp

def meshes_under(ob):
    out = []
    def walk(o):
        if o.type in ("MESH", "FONT", "CURVE"): out.append(o)
        for c in o.children: walk(c)
    walk(ob)
    return out

def group(name, *objs, loc=None):
    emp = bpy.data.objects.new(name, None); _link(emp)
    for o in objs:
        mw = o.matrix_world.copy(); o.parent = emp; o.matrix_world = mw
    return emp

# ---------------------------------------------------------------- people + squirrels
def cutout(name, img, height, loc, face=None, emit=0.35, diffuse=0.85, flip=False, lean=0.0, shadow=True):
    """Photo cut-out standing on the floor at loc (base centre), facing the camera."""
    p = img if os.path.isabs(img) else os.path.join(PEOPLE, img)
    im = bpy.data.images.load(p, check_existing=True)
    w = height * im.size[0] / im.size[1]
    me = bpy.data.meshes.new(name)
    a, b = (1, 0) if flip else (0, 1)
    me.from_pydata([(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, height), (-w / 2, 0, height)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new()
    for i, c in enumerate([(a, 0), (b, 0), (b, 1), (a, 1)]): uv.data[i].uv = c
    ob = bpy.data.objects.new(name, me); ob.location = loc
    me.materials.append(person_mat(p, name + "_m", emit, diffuse))
    _link(ob)
    if bpy.context.scene.camera is not None: face_camera(ob)
    if face == "away": ob.rotation_euler[2] += math.pi
    ob.rotation_euler[0] = math.radians(lean)
    ob.visible_shadow = shadow
    return ob

def face_camera(ob, target=None):
    """Rotate about z so the plane's local -y points at the camera."""
    cam = bpy.context.scene.camera
    d = (Vector(target) if target else cam.location) - ob.location
    ob.rotation_euler[2] = math.atan2(d.x, -d.y)
    return ob

# ---------------------------------------------------------------- tags + render
def tag(key, *objs, overlay=False):
    s = TAGS.setdefault(key, set())
    for o in objs:
        for m in meshes_under(o):
            s.add(m.name)
    if overlay: OVERLAY.add(key)
    return objs[0] if objs else None

def _comp_tree(sc, mask_dir):
    ng = bpy.data.node_groups.new("Comp", "CompositorNodeTree")
    sc.compositing_node_group = ng
    rl = ng.nodes.new("CompositorNodeRLayers")
    try:
        go = ng.nodes.new("NodeGroupOutput")
        ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        ng.links.new(rl.outputs["Image"], go.inputs[0])
    except Exception as e:
        print("group output:", e)
    fo = ng.nodes.new("CompositorNodeOutputFile")
    fo.directory = mask_dir
    fo.file_name = ""
    fo.format.media_type = "IMAGE"; fo.format.file_format = "PNG"; fo.format.color_mode = "BW"; fo.format.color_depth = "8"
    fo.file_output_items.clear()
    for key, names in TAGS.items():
        cr = ng.nodes.new("CompositorNodeCryptomatteV2")
        cr.source = "RENDER"; cr.scene = sc; cr.layer_name = sc.view_layers[0].name + ".CryptoObject"
        cr.matte_id = ",".join(sorted(names))
        ng.links.new(rl.outputs["Image"], cr.inputs["Image"])
        item = fo.file_output_items.new("FLOAT", key)
        ng.links.new(cr.outputs["Matte"], fo.inputs[key])
    return ng

def render(room, samples=None, skip_bg=False, preview=False):
    sc = bpy.context.scene
    if preview:
        sc.render.resolution_percentage = 50; sc.cycles.samples = 24; room = room + "_preview"
    if samples: sc.cycles.samples = samples
    out = os.path.join(OUT, room); os.makedirs(out, exist_ok=True)
    vl = sc.view_layers[0]
    vl.use_pass_cryptomatte_object = True
    vl.pass_cryptomatte_depth = 6
    mask_dir = os.path.join(out, "masks")
    os.makedirs(mask_dir, exist_ok=True)
    for f in os.listdir(mask_dir): os.remove(os.path.join(mask_dir, f))
    _comp_tree(sc, mask_dir)
    sc.render.filepath = os.path.join(out, "with.png")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, room + ".blend"))
    bpy.ops.render.render(write_still=True)
    meta = {"tags": {k: sorted(v) for k, v in TAGS.items()}, "overlay": sorted(OVERLAY),
            "res": [sc.render.resolution_x * sc.render.resolution_percentage // 100, sc.render.resolution_y * sc.render.resolution_percentage // 100]}
    meta["bg"] = "with.png"; meta["patches"] = {}
    if OVERLAY and not skip_bg:
        import numpy as np
        sc.compositing_node_group = None
        vl.use_pass_cryptomatte_object = False
        hide = set().union(*[TAGS[k] for k in OVERLAY])
        for n in hide: bpy.data.objects[n].hide_render = True
        rx, ry = meta["res"]
        for k in sorted(OVERLAY):
            mp = os.path.join(mask_dir, k + ".png")
            if not os.path.exists(mp): continue
            im = bpy.data.images.load(mp); w, h = im.size
            a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
            a = a.reshape(h, w, 4)[..., 0]
            ys, xs = np.where(a > 0.01)
            if not len(xs): continue
            # rows are bottom-up in Blender; border uses bottom-up fractions too
            x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
            mx = int((x1 - x0) * 0.35) + 24; my = int((y1 - y0) * 0.35) + 24
            x0, x1 = max(0, x0 - mx), min(w, x1 + mx); y0, y1 = max(0, y0 - my * 2), min(h, y1 + my)
            sc.render.use_border = True; sc.render.use_crop_to_border = True
            sc.render.border_min_x, sc.render.border_max_x = x0 / w, x1 / w
            sc.render.border_min_y, sc.render.border_max_y = y0 / h, y1 / h
            sc.render.filepath = os.path.join(out, f"bg_{k}.png")
            bpy.ops.render.render(write_still=True)
            # store top-down pixel box for the compositor step
            meta["patches"][k] = {"file": f"bg_{k}.png", "box": [int(x0), int(h - y1), int(x1), int(h - y0)]}
        sc.render.use_border = False
    json.dump(meta, open(os.path.join(out, "meta.json"), "w"), indent=1)
    print("RENDERED", room)

def tex_mat(name, color_png, scale=1.0, rough=0.4, rough_png=None, rough_mul=1.0, bump_png=None, bump=0.2, coat=0.0, metal=0.0):
    """Image texture (from TEX) box-projected in world space; `scale` metres per image."""
    key = ("tex", name)
    if key in _mat_cache: return _mat_cache[key]
    m = bpy.data.materials.new(name); nt, b, out = _nodes(m)
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / scale,) * 3
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    def img(fn, color=True):
        n = nt.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(os.path.join(TEX, fn), check_existing=True)
        n.projection = "BOX"; n.projection_blend = 0.1
        if not color: n.image.colorspace_settings.name = "Non-Color"
        nt.links.new(mp.outputs["Vector"], n.inputs["Vector"]); return n
    c = img(color_png); nt.links.new(c.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if rough_png:
        r = img(rough_png, False); mm = nt.nodes.new("ShaderNodeMath"); mm.operation = "MULTIPLY"; mm.inputs[1].default_value = rough_mul
        nt.links.new(r.outputs["Color"], mm.inputs[0]); nt.links.new(mm.outputs[0], b.inputs["Roughness"])
    if bump_png:
        bp = img(bump_png, False); bn = nt.nodes.new("ShaderNodeBump"); bn.inputs["Strength"].default_value = bump
        nt.links.new(bp.outputs["Color"], bn.inputs["Height"]); nt.links.new(bn.outputs["Normal"], b.inputs["Normal"])
    if coat: b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = 0.15
    _mat_cache[key] = m
    return m

def rotate_group(emp, deg):
    emp.rotation_euler[2] = math.radians(deg); return emp
