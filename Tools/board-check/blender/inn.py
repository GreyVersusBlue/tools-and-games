# inn.py: the homepage's inn, cut open to show a room for every game.
#
#   node blender/run.mjs inn                      both plates and every close-up (about 70 minutes on huginn)
#   node blender/run.mjs inn -- --preview         the same at half size and 16 samples (about 8 minutes)
#   node blender/run.mjs inn -- close hearth      one room's close-up again
#   python3 blender/inn-plates.py                 grade the renders into assets/inn/ and write rooms.json
#
# out/inn/ gets lit.png and dim.png (2880 by 1800, the same frame with the room lamps up and at a fifth) and
# close/<game>.png, each room re-rendered by the same camera at four times the size, so a close-up lies exactly
# over its rectangle in the plate. The page crossfades from dim to lit; nothing is 3D in the browser.
#
# TO ADD A GAME: write a function that dresses a room, add ('<preview name>', width, function) to a floor in F,
# render, run inn-plates.py, and put the rectangle it prints on the game's notice in index.html as data-room.
# check-inn.mjs holds the page, rooms.json and the files to each other. A changed width moves its neighbours, so
# re-render everything, not one room.
#
# Units are metres of dollhouse: x to the right, z up, y away from the camera. A room function gets (a, b, z, h):
# its left and right walls, its floor and its height. Rooms are open at y=0 and D deep.
import bpy,bmesh,math,os,random,subprocess,sys,json
from mathutils import Vector,Matrix
HERE=os.path.dirname(os.path.abspath(__file__))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
PREVIEW='--preview' in args;args=[a for a in args if a!='--preview']
OUT=os.path.join(HERE,'out','inn');os.makedirs(os.path.join(OUT,'close'),exist_ok=True)
if not args or args[0] not in('lit','dim','close'):
    # no plate named: render all three in turn, each in its own Blender, since the lamps are set while the scene is built
    for plate in('lit','dim','close'):
        rc=subprocess.run([bpy.app.binary_path,'-b','--factory-startup','-t',os.environ.get('BLENDER_THREADS','4'),'-P',os.path.abspath(__file__),'--',plate,*args,*(['--preview'] if PREVIEW else [])]).returncode
        if rc:sys.exit(rc)
    sys.exit(0)
PLATE,ONLY=args[0],args[1:]
LIT=.2 if PLATE=='dim' else 1.0
PCT={'close':400}.get(PLATE,100)//(2 if PREVIEW else 1);SPP=16 if PREVIEW else {'close':56}.get(PLATE,72)
random.seed(7);R=random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;C=S.collection
M={}
def hx(h):
    h=h.lstrip('#');c=[int(h[i:i+2],16)/255 for i in (0,2,4)];return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]
def mat(h,kind='',rough=.65,emit=0,metal=0):
    k=(h,kind,rough,emit,metal)
    if k in M:return M[k]
    m=bpy.data.materials.new(str(k));m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;b=n['Principled BSDF'];c=hx(h)
    b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    if emit:b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=emit
    else:
        t=n.new('ShaderNodeTexCoord');mp=n.new('ShaderNodeMapping');no=n.new('ShaderNodeTexNoise');rr=n.new('ShaderNodeValToRGB');bu=n.new('ShaderNodeBump')
        l.new(t.outputs['Object'],mp.inputs[0]);l.new(mp.outputs[0],no.inputs['Vector']);no.inputs['Detail'].default_value=4
        lo,hi=.72,1.18
        if kind=='wood':mp.inputs['Scale'].default_value=(9,9,1.1);no.inputs['Scale'].default_value=2.2;lo,hi=.5,1.35
        elif kind=='plank':mp.inputs['Scale'].default_value=(1,9,9);no.inputs['Scale'].default_value=2.2;lo,hi=.5,1.35
        elif kind=='rock':no.inputs['Scale'].default_value=1.5;lo,hi=.45,1.4
        else:no.inputs['Scale'].default_value=2.4
        rr.color_ramp.elements[0].position=.3;rr.color_ramp.elements[1].position=.7
        rr.color_ramp.elements[0].color=(*[x*lo for x in c],1);rr.color_ramp.elements[1].color=(*[min(1,x*hi) for x in c],1)
        l.new(no.outputs[0],rr.inputs[0]);l.new(rr.outputs[0],b.inputs['Base Color']);bu.inputs['Strength'].default_value=.5 if kind=='rock' else .12;l.new(no.outputs[0],bu.inputs['Height']);l.new(bu.outputs[0],b.inputs['Normal'])
    M[k]=m;return m
def add(bm,m,loc,rot=(0,0,0),bev=0,smooth=False):
    me=bpy.data.meshes.new('m');
    if smooth:
        for f in bm.faces:f.smooth=True
    bm.to_mesh(me);bm.free();o=bpy.data.objects.new('o',me);C.objects.link(o);o.location=loc;o.rotation_euler=[math.radians(a) for a in rot];me.materials.append(m)
    if bev:b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=2
    return o
def box(x,y,z,sx,sy,sz,m,rot=(0,0,0),bev=.025):   # x,y centre; z bottom
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=(sx,sy,sz),verts=bm.verts);return add(bm,m,(x,y,z+sz/2),rot,min(bev,min(sx,sy,sz)*.3))
def cyl(x,y,z,r,h,m,r2=None,rot=(0,0,0),n=20,bev=0):
    bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r if r2 is None else r2,depth=h);o=add(bm,m,(x,y,z+h/2),rot,bev)
    if n>8:
        for f in o.data.polygons:f.use_smooth=len(f.vertices)==4 or r2==0
    return o
def sph(x,y,z,r,m,s=(1,1,1),sub=3):
    bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=r);bmesh.ops.scale(bm,vec=s,verts=bm.verts);return add(bm,m,(x,y,z),smooth=sub>1)
def tor(x,y,z,r,t,m,rot=(90,0,0)):
    bm=bmesh.new();N,K=36,8;v=[[bm.verts.new(((r+t*math.cos(b))*math.cos(a),(r+t*math.cos(b))*math.sin(a),t*math.sin(b))) for b in [2*math.pi*j/K for j in range(K)]] for a in [2*math.pi*i/N for i in range(N)]]
    for i in range(N):
        for j in range(K):bm.faces.new((v[i][j],v[(i+1)%N][j],v[(i+1)%N][(j+1)%K],v[i][(j+1)%K]))
    return add(bm,m,(x,y,z),rot,smooth=True)
def poly(pts,y,d,m,bev=.02):   # polygon in x,z extruded back by d
    bm=bmesh.new();a=[bm.verts.new((p[0],0,p[1])) for p in pts];f=bm.faces.new(a);e=bmesh.ops.extrude_face_region(bm,geom=[f]);bmesh.ops.translate(bm,vec=(0,d,0),verts=[q for q in e['geom'] if isinstance(q,bmesh.types.BMVert)]);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return add(bm,m,(0,y,0),bev=bev)
def light(x,y,z,h,e,r=.12):
    L=bpy.data.lights.new('l','POINT');L.color=hx(h);L.energy=e;L.shadow_soft_size=r;o=bpy.data.objects.new('l',L);o.location=(x,y,z);C.objects.link(o);return o
G=lambda h,e=6:mat(h,emit=e*(.3+.7*LIT))   # glow that follows the room lights
W=mat('#4a2c17','wood');WP=mat('#6a4122','plank');WD=mat('#2b180d','wood');WH=mat('#2b180d','plank');ST=mat('#6d6a72','rock',.9);GOLD=mat('#d79a2b',rough=.3,metal=1);IRON=mat('#33343c',rough=.4,metal=1);WHITE=mat('#e9e6e0');RED=mat('#b3251e');BLACK=mat('#17161a')
D=3.0
def table(x,y,z,w,m=WP,h=.75,d=.7):
    box(x,y,z+h-.08,w,d,.08,m)
    for sx in(-1,1):
        for sy in(-1,1):box(x+sx*(w/2-.07),y+sy*(d/2-.07),z,.08,.08,h-.08,m)
def barrel(x,y,z,s=1):
    cyl(x,y,z,.26*s,.35*s,W,.31*s);cyl(x,y,z+.35*s,.31*s,.35*s,W,.26*s)
    for q in(.12,.55):cyl(x,y,z+q*s,.305*s,.06*s,IRON)
def pine(x,y,z,h,c='#1f5a3c'):
    cyl(x,y,z,.05*h,.2*h,W)
    for i in range(4):cyl(x,y,z+h*(.13+.2*i),h*(.31-.065*i),h*.34,mat(c),0,n=11)
def man(x,y,z,h,c,skin='#d9a578'):
    cyl(x,y,z,.17*h,.62*h,mat(c),.1*h);sph(x,y,z+.78*h,.15*h,mat(skin))
def chest(x,y,z,s=1):
    box(x,y,z,.8*s,.5*s,.38*s,WP);cyl(x,y,z+.38*s-.4*s,.25*s,.8*s,WP,rot=(0,90,0))
    for q in(-.3,0,.3):box(x+q*s,y-.25*s,z,.06*s,.03,.4*s,GOLD)
def house(x,y,z,s,c,r='#8f2f26'):
    box(x,y,z,s,s*.9,s*.7,mat(c));poly([(x-s*.62,z+s*.68),(x+s*.62,z+s*.68),(x,z+s*1.25)],y-s*.5,s,mat(r));box(x,y-s*.45,z,s*.2,.04,s*.36,WD);box(x+s*.28,y-s*.46,z+s*.3,s*.18,.03,s*.18,G('#ffd27a',5))
def crystal(x,y,z,h,c,rot=(0,0,0),e=2.5):cyl(x,y,z,h*.17,h*.72,G(c,e),h*.2,rot,6);
def cone6(x,y,z,h,c,rot=(0,0,0),e=2.5):cyl(x,y,z,h*.2,h,G(c,e),0,rot,6)
def shelf(x,y,z,w,cols):
    box(x,y,z,w,.3,.06,WP);q=x-w/2+.08
    while q<x+w/2-.1:
        t=R(.05,.1);box(q+t/2,y-.02,z+.06,t*.9,.2,R(.24,.38),mat(random.choice(cols)),bev=.006);q+=t
BK=['#9c2f2a','#2d5a7a','#c08a2c','#3f6b4a','#5d3a66','#d8c9a8']
def flame(x,y,z,s):
    cyl(x,y,z,.16*s,.55*s,mat('#ff5a10',emit=9),0,n=12);cyl(x+.03*s,y-.09*s,z,.1*s,.36*s,mat('#ffc04a',emit=16),0,n=12)
def torch(x,y,z):
    cyl(x,y-.1,z-.35,.035,.4,W,rot=(12,0,0));flame(x,y-.14,z+.03,.6);light(x,y-.35,z+.25,'#ff8a3a',12*(.35+.65*LIT))
# ---- rooms: each gets (x0,x1,z,h) and dresses itself; y runs 0 (open front) to D (back wall)
def absalom(a,b,z,h):
    for q in(.16,.84):x=a+(b-a)*q;cyl(x,2.1,z,.2,h-.3,ST);box(x,2.1,z,.6,.6,.18,ST);box(x,2.1,z+h-.45,.6,.6,.18,ST)
    m=(a+b)/2;box(m,2.3,z,1.5,.8,.25,ST);box(m,2.3,z+.25,.9,.5,.5,GOLD);crystal(m,2.3,z+.8,.9,'#38c7ff',e=6);chest(a+.9,.9,z,.85);man(b-1,1.1,z,.95,'#5a3f8c');man(b-1.5,.75,z,.85,'#2f7d56')
def torchb(a,b,z,h):
    m=(a+b)/2;torch(a+.6,D-.1,z+1.6);torch(b-.6,D-.1,z+1.6);cyl(m,1.3,z,.12,.55,W);cyl(m,1.3,z+.55,.95,.1,WP,n=28);sph(m,1.2,z+1.06,.4,mat('#c4161c',rough=.25),sub=1)
    for i,c in enumerate(['#e4b43c','#3a7bd0','#4aa35a']):man(m-.75+i*.28 if i<2 else m+.7,1.0+.2*(i%2),z+.65,.34,c)
    poly([(m-.5,z+1.7),(m+.5,z+1.7),(m+.5,z+2.35),(m,z+2.55),(m-.5,z+2.35)],D-.1,.06,RED)
def throne(a,b,z,h):
    m=(a+b)/2;box(m,2,z,2.4,1.4,.18,ST);box(m,2.1,z+.18,1.7,1.1,.18,ST);box(m,2.2,z+.36,.95,.7,.5,BLACK);box(m,2.5,z+.36,1,.16,1.5,BLACK)
    for i in range(7):cone6(m-.75+.25*i,2.6,z+1.1+.35*(3-abs(i-3))*.5,1.0,'#b44bff' if i%2 else '#21d6c0',(0,(i-3)*9,0),5)
    crystal(a+.5,1,z,.8,'#21d6c0',(0,-14,0),4);crystal(b-.5,1.1,z,.9,'#b44bff',(0,15,0),4)
def skyw(a,b,z,h):
    m=(a+b)/2;box(m,1.5,z,b-a,D,.1,mat('#1c7fb8',rough=.12));cyl(a+1,2.2,z+.1,.7,.35,mat('#4d9b45'),.4,n=11);pine(a+1,2.2,z+.4,.8)
    for i,(x,q,r) in enumerate([(a+1.4,1.35,.34),(m+.1,1.65,.42),(b-.8,1.4,.5)]):tor(x,1.9-.4*i,z+q,r,.05,G('#ffc933',4),(90,0,20))
    poly([(m-1.0,z+.95),(m,z+1.25),(m+1.0,z+.95),(m,z+1.08)],.7,.7,mat('#ff5a2b'));man(m,1,z+.52,.5,'#2b2f66')
def dare(a,b,z,h):
    m=(a+b)/2
    for i in range(4):box(a+1.35+i*.36,1.5,z,.3,1.3,.55,mat('#f2b01e'));box(a+1.35+i*.36,.84,z+.3,.24,.03,.17,BLACK)
    poly([(a+.15,z),(a+1.1,z),(a+1.1,z+.75)],1,1,RED);poly([(b-.1,z),(b-.95,z),(b-.95,z+.75)],1,1,RED)
    x,q=m+.1,z+1.35;tor(x-.28,1.4,q,.17,.05,BLACK);tor(x+.32,1.4,q+.12,.17,.05,BLACK);box(x,1.4,q+.12,.5,.14,.16,mat('#e8e8ee',rough=.25),(0,-12,0));man(x-.04,1.4,q+.24,.5,'#d1201b','#ffffff')
    for i in range(9):sph(a+.3+i*(b-a-.6)/8,D-.2,z+h-.55-.25*math.sin(i/8*math.pi),.07,G('#ffe08a',14))
def glut(a,b,z,h):
    m=(a+b)/2;box(m,1.5,z,b-a,D,.12,mat('#eef4ff'));pine(m+.45,2,z+.1,2.3,'#1c5e3a')
    for i in range(26):t=i/26;r=.72*(1-t)+.04;an=i*2.4;sph(m+.45+r*math.cos(an),2+r*math.sin(an),z+.55+1.7*t,.055,G(['#ff3b30','#ffd23c','#3fa9ff'][i%3],9),sub=2)
    sph(m+.45,2,z+2.48,.12,G('#ffe27a',14),sub=2);x=a+.75;sph(x,1.0,z+.6,.33,WHITE,(1.25,.9,.95));cyl(x+.28,1,z+.7,.1,.55,WHITE,.07);sph(x+.3,1,z+1.3,.13,WHITE);cyl(x+.5,1,z+1.2,.05,.2,mat('#ff8a1e'),0,(0,90,0));tor(x+.28,1,z+.95,.1,.055,RED,(0,0,0))
    for q in(-.1,.12):cyl(x+q,.95,z+.1,.03,.25,mat('#ff8a1e'))
def bruiser(a,b,z,h):
    n=int((b-a-.3)/.36)
    for i in range(n):x=a+.33+i*.36;box(x,D-.25,z,.33,.4,1.75,mat(['#2f6fb0','#2f6fb0','#285f99'][i%3],rough=.35));box(x+.1,D-.46,z+.85,.04,.03,.16,IRON)
    m=(a+b)/2
    x=a+1.05;br=mat('#c98d54');sph(x,1.1,z+.42,.36,br,(1.25,.85,.85));sph(x+.42,1,z+.66,.29,br);sph(x+.6,.86,z+.56,.17,WHITE,(1,1,.8));sph(x+.72,.78,z+.62,.05,BLACK)
    for q in(-.28,.25):
        for w in(-.17,.17):cyl(x+q,1.1+w,z,.09,.3,WHITE)
    for q in(-.14,.14):sph(x+.4+q,1.02,z+.92,.085,mat('#7a4d28'))
    bx=b-.75;bm=mat('#fff3d9',emit=.6*LIT);cyl(bx,1.0,z-.02,.09,.62,bm,rot=(0,90,20))
    for q in(-1,1):
        for w in(-.09,.09):sph(bx+q*.33,1.0+q*.1,z+.29+w,.13,bm)
def castle(a,b,z,h):
    m=(a+b)/2
    for i in range(9):an=math.pi*i/8;box(m+.85*math.cos(an),2.5,z+1.1+.85*math.sin(an),.4,.5,.36,ST,(0,-math.degrees(an)+90,0))
    for s in(-1,1):
        for k in range(3):box(m+s*.86,2.5,z+.02+k*.38,.44,.5,.36,ST)
    box(m,2.85,z,1.4,.1,1.9,mat('#0c0f1e'))
    for i in range(4):cyl(a+.45+i*(b-a-.9)/3,1.5,z+h-.75,.17,.24,GOLD,.08);sph(a+.45+i*(b-a-.9)/3,1.5,z+h-.76,.05,IRON)
    box(m+.2,.9,z,1.25,.34,.16,mat('#7d1f2a'),(0,0,14));sph(m+.85,1.05,z+.12,.14,mat('#d9a578'));torch(a+.35,D-.1,z+1.4)
def foundry(a,b,z,h):
    m=(a+b)/2;box(m,1.3,z+.55,b-a-.3,.6,.1,BLACK)
    for i in range(7):cyl(a+.35+i*(b-a-.7)/6,1.3,z+.33,.13,.5,IRON,rot=(90,0,0))
    for i in range(4):box(a+.5+i*.72,1.3,z+.65,.34,.34,.34,G(['#ff5a10','#ff7a1a','#ff9a20','#12c79c'][i],1.6),(0,0,8*i))
    box(m,2.4,z,1.3,.8,1.7,IRON);cyl(m,1.98,z+.75,.36,.1,G('#ff5a10',4),rot=(90,0,0));cyl(b-.5,2.4,z,.2,h-.3,mat('#8a4a2c',metal=.8,rough=.4));cyl(a+.45,2.4,z,.14,h-.3,mat('#8a4a2c',metal=.8,rough=.4))
def orbital(a,b,z,h):
    m=(a+b)/2;c=z+1.35;sph(m,1.7,c,.4,G('#ffb52e',9))
    for r,an,s,cl in[(.72,20,.13,'#d95f3b'),(1.0,140,.2,'#3e9be0'),(1.32,-28,.26,'#c98ad9')]:
        o=tor(m,1.7,c,r,.013,GOLD,(68,8,0));p=o.rotation_euler.to_matrix()@Vector((r*math.cos(math.radians(an)),r*math.sin(math.radians(an)),0));sph(m+p.x,1.7+p.y,c+p.z,s,mat(cl,rough=.4))
    cyl(m,1.7,z,.4,.1,WD);cyl(m,1.7,z,.05,1.1,GOLD)
def knights(a,b,z,h):
    m=(a+b)/2;x=m
    box(x,1.9,z,2.7,1.5,.3,mat('#4f7a3a'));
    for sx in(-.95,.95):
        for y in(1.5,2.4):cyl(x+sx,y,z+.3,.27,1.25,mat('#a7a29b','rock'));cyl(x+sx,y,z+1.55,.34,.5,mat('#2d5a9a'),0,n=16)
    box(x,1.6,z+.3,1.6,.25,.85,mat('#a7a29b','rock'));box(x,2.2,z+.3,.9,.7,1.25,mat('#b5b0a8','rock'));box(x,1.46,z+.3,.4,.05,.55,WD)
    for i in range(5):box(x-.64+i*.32,1.6,z+1.15,.17,.25,.14,mat('#a7a29b','rock'))
    sx=a+.85;sph(sx,1.1,z+.1,.42,ST,(1.1,.9,.7),1);box(sx,1.1,z+.35,.1,.03,.75,mat('#dfe6ee',rough=.15,metal=1));box(sx,1.1,z+1.05,.42,.06,.07,GOLD);cyl(sx,1.1,z+1.1,.035,.26,WD);man(b-.75,1.1,z,1.0,'#8f2a2a');box(b-1.02,.95,z+.2,.32,.06,.42,mat('#2d5a9a'))
def pelican(a,b,z,h):
    m=(a+b)/2;box(m,1.5,z,b-a,D,.12,mat('#e2bd74'));box(m,2.5,z+.1,b-a,1,.05,mat('#1ba3a8',rough=.1));chest(m+.1,1.3,z+.1,1.35)
    px=m+.1;pz=z+.98;sph(px,1.3,pz+.12,.3,WHITE,(1.15,.85,.8));cyl(px+.2,1.3,pz+.15,.075,.5,WHITE,.06);sph(px+.24,1.3,pz+.72,.13,WHITE);poly([(px+.32,pz+.76),(px+.95,pz+.52),(px+.36,pz+.5)],1.24,.12,mat('#ff9a2a'))
    tx=a+.65
    for i in range(6):cyl(tx+.05*i,2,z+.08+.3*i,.09,.32,WP,.075)
    for i in range(7):
        an=i*2*math.pi/7;o=box(tx+.3+.42*math.cos(an),2+.42*math.sin(an),z+1.85,.95,.2,.03,mat('#2f8a3e'));o.rotation_euler=(0,.42,an)
    sph(b-.5,1,z+.2,.13,mat('#ff7d6b'))
def fracture(a,b,z,h):
    m=(a+b)/2;box(m-(b-a)/4,1.5,z,(b-a)/2,D,.1,mat('#7fa05a'));box(m+(b-a)/4,1.5,z,(b-a)/2,D,.1,mat('#4a2430','rock'))
    box(m,1.1,z+.1,1.5,.9,.3,WD)
    for s in(-1,1):
        box(m+s*.38,1.0,z+.47,.76,.95,.1,mat('#f0e4c4'),(0,-s*10,0))
        for i in range(4):box(m+s*.38,.72+.16*i,z+.59,.5,.02,.012,mat('#5b4a3a'),(0,-s*10,0),0)
    x=m-2.35;cyl(x,2,z+.1,.42,1.35,mat('#e8e0c8'),.3,n=10);cyl(x,2,z+1.45,.42,.12,GOLD,n=10);cone6(x,2,z+1.55,.62,'#ffe9a8',e=2.2);pine(x-.7,2.3,z+.1,1.1,'#5a9a4a');pine(x+.75,2.3,z+.1,.9,'#5a9a4a')
    x=m+2.35;cyl(x,2,z+.1,.5,1.3,mat('#3a1c28','rock'),.26,n=6);cone6(x,2,z+1.35,.75,'#ff2e2e',e=3)
    for s in(-1,1):cone6(x+s*.42,2,z+.75,.85,'#7a1722',(0,s*24,0),.8)
    for q,k in((-.85,.8),(.8,1.0)):cone6(x+q,1.3,z+.1,k,'#ff2e2e',(0,q*14,0),2)
    for i in range(6):
        t_=i/5;sph(m+(t_-.5)*1.5,1.1,z+1.0+.5*math.sin(math.pi*t_),.05+.05*math.sin(math.pi*t_),G('#c9f1ff' if i<3 else '#ff9a8a',8),sub=1)
    sph(m,1.1,z+1.75,.19,G('#ffffff',7),sub=1)
def merchant(a,b,z,h):
    m=(a+b)/2
    for i in range(9):an=math.pi*i/8;box(m+.75*math.cos(an),2.85,z+1.25+.75*math.sin(an),.34,.2,.2,mat('#e0c08a'),(0,-math.degrees(an)+90,0))
    cyl(m,2.93,z+.53,.7,.08,G('#ff9d4a',2.2),rot=(90,0,0),n=30);box(m,2.93,z+.5,1.4,.08,.75,G('#ff9d4a',2.2))
    for i,q in enumerate((-.4,-.1,.25)):cyl(m+q,2.8,z+.5,.12,.35+.1*i,mat('#8a5a34'));sph(m+q,2.8,z+.87+.1*i,.13,mat('#8a5a34'))
    table(m,1.4,z,1.5);cyl(m,1.4,z+.75,.03,.62,GOLD);box(m,1.4,z+1.33,.9,.03,.03,GOLD)
    for s in(-1,1):cyl(m+s*.42,1.4,z+.98,.17,.04,GOLD);cyl(m+s*.42,1.4,z+1.0,.008,.35,GOLD)
    for i,c in enumerate(['#c0392b','#1f6f8b','#d9a02e']):cyl(a+.4,1+.0*i,z+.24*i,.13,.8,mat(c),rot=(0,90,60))
    barrel(b-.45,1.6,z,1);sph(b-.45,1.6,z+.75,.24,mat('#d98a1f'),(1,1,.4));cyl(a+.45,2.2,z,.2,.6,mat('#b25a33'),.12)
def kettle(a,b,z,h):
    m=(a+b)/2;man(m+.95,2.3,z,1.55,'#7a3f2a');[box(m-1.35+.3*i,1.13,z+.12,.22,.02,.62,mat('#28706b')) for i in range(10)];box(m,1.5,z,b-a-.7,.7,.9,mat('#1f5f5b'));box(m,1.5,z+.9,b-a-.5,.85,.08,WP)
    k=mat('#c8602f',rough=.25,metal=.9);sph(m-.5,1.5,z+1.28,.33,k,(1,1,.9));cyl(m-.5,1.5,z+1.55,.1,.1,k);cyl(m-.25,1.5,z+1.24,.07,.4,k,.04,(0,48,0));tor(m-.5,1.5,z+1.6,.24,.03,WD)
    for i in range(3):cyl(m+.12+.36*i,1.35,z+.98,.1,.24,WHITE,.14);cyl(m+.12+.36*i,1.35,z+1.19,.125,.035,mat('#4a2712'))
    shelf(m,D-.2,z+1.75,b-a-.8,['#d9d2c6','#c8602f','#1f5f5b']);
    for q in(.3,.7):x=a+(b-a)*q;cyl(x,1.2,z+h-.62,.2,.18,GOLD,.05);sph(x,1.2,z+h-.62,.08,G('#ffdf9a',18));cyl(x,1.2,z+h-.45,.01,.3,BLACK)
def faire(a,b,z,h):
    m=(a+b)/2;box(m,1.5,z,b-a,D,.08,mat('#5b9140'));x=m-.35;N=12
    for i in range(N):
        a0,a1=2*math.pi*i/N,2*math.pi*(i+1)/N;bm=bmesh.new();v=[bm.verts.new((.85*math.cos(t),.85*math.sin(t),k)) for t,k in((a0,0),(a1,0),(a1,.85),(a0,.85))];w=[bm.verts.new((1.0*math.cos(t),1.0*math.sin(t),.85)) for t in(a0,a1)]+[bm.verts.new((0,0,1.75))];bm.faces.new(v);bm.faces.new(w);add(bm,WHITE if i%2 else mat('#c22a2a'),(x,1.7,z+.08))
    cyl(x,1.7,z+1.8,.02,.35,GOLD);poly([(x,z+2.15),(x+.4,z+2.03),(x,z+1.92)],1.7,.02,mat('#f2c230'),0)
    for i in range(8):q=a+.25+i*(b-a-.5)/7;poly([(q-.11,z+h-.42),(q+.11,z+h-.42),(q,z+h-.72)],.7,.02,mat(['#f2c230','#2f7fc4','#c22a2a','#3f9a55'][i%4]),0)
    table(b-.65,1.1,z+.06,.9,h=.55);man(b-.65,1.75,z+.08,.9,'#2f7fc4')
def closing(a,b,z,h):
    m=(a+b)/2;box(m,D-.1,z,b-a,.05,h,mat('#8fc3e0'),bev=0);[sph(m+q,D-.25,z+k,.3,WHITE,(1.7,.3,.6)) for q,k in((-1.2,2.0),(.5,2.2),(1.5,1.85))];box(m,1.6,z,b-a-.3,1.9,.12,mat('#6aa04a'));box(m,.95,z+.12,b-a-.3,.45,.02,mat('#3a3b42'))
    for i,(c,s) in enumerate([('#e8d9b8',.72),('#7fa8c9',.85),('#d8785a',.68)]):house(a+.7+i*(b-a-1.4)/2,2,z+.12,s,c,['#8f2f26','#39424e','#5b3a2a'][i])
    box(a+.95,.8,z+.14,.42,.2,.12,RED);box(a+.95,.8,z+.25,.24,.18,.1,BLACK);cyl(b-.75,1.25,z+.12,.025,.7,WHITE);box(b-.75,1.22,z+.5,.5,.04,.28,RED)
def tap(a,b,z,h):
    x=a+1.35;box(x,2.6,z,2.0,.8,h-.1,ST);box(x,2.18,z+.12,1.2,.1,1.05,BLACK);box(x,2.05,z+1.3,2.2,.5,.16,WP)
    for q in(-.2,.15):cyl(x+q,1.98,z+.02,.09,.8,W,rot=(0,90,12))
    flame(x-.15,2.0,z+.2,1.35);flame(x+.2,2.02,z+.18,1.1);flame(x,1.98,z+.2,1.6);light(x,1.5,z+.8,'#ff7a28',75*(.5+.5*LIT),.25)
    c=b-1.9;box(c,1.95,z,3.0,.55,1.0,W);box(c,1.95,z+1,3.2,.7,.09,WP);shelf(c,D-.2,z+1.45,2.9,['#2f7a45','#9c5a1e','#7a1f1f','#2d5a7a']);shelf(c,D-.2,z+2.05,2.9,['#c08a2c','#2f7a45','#d8d0c0'])
    man(c+.3,2.45,z,1.75,'#5a2a1c');
    for i in range(4):cyl(c-1.2+i*.72,1.3,z,.03,.62,IRON);cyl(c-1.2+i*.72,1.3,z+.62,.17,.08,WP)
    for i in range(3):cyl(c-1+i*.7,1.8,z+1.09,.07,.18,mat('#d79a2b',rough=.2));cyl(c-1+i*.7,1.8,z+1.27,.075,.05,WHITE)
    t=a+3.35;cyl(t,1.1,z,.1,.7,W);cyl(t,1.1,z+.7,.62,.08,WP,n=28);cyl(t,1.05,z+.78,.03,.2,WHITE);flame(t,1.05,z+.96,.22);man(t-.75,1.3,z+.1,1.15,'#3b5a35');man(t+.72,1.35,z+.1,1.15,'#6b2f5a');barrel(b-.35,.8,z,1.05);barrel(b-.95,.6,z,.9)
def signal(a,b,z,h):
    m=(a+b)/2;[box(m-2.1+i*.72,D-.22,z,.6,.2,.8+.35*((i*5)%4),mat('#5f7f96')) for i in range(7)];box(m,1.5,z,b-a,D,.06,mat('#4b7a3c'));box(m,1.5,z+.06,b-a,.8,.02,mat('#2c2d33'));box(m,1.5,z+.065,.8,D,.02,mat('#2c2d33'))
    x=m+.62;cyl(x,2.1,z,.05,1.3,IRON);box(x,2.1,z+1.05,.42,.32,1.15,mat('#22242a'))
    for i,c in enumerate(['#18e06a','#ffb400','#ff2a1f']):sph(x,1.93,z+1.26+.35*i,.135,G(c,[14,3,3][i]))
    for q,y,c in[(-1.05,1.33,'#e6472e'),(.1,1.68,'#f2c230'),(1.25,1.35,'#3a86d8')]:box(m+q,y,z+.1,.46,.24,.13,mat(c,rough=.3));box(m+q,y,z+.22,.25,.21,.11,BLACK)
    for q in(-1,):box(m+q,2.5,z,.6,.5,1.0,mat('#a65e42'));[box(m+q+w,2.23,z+k,.12,.02,.14,G('#ffd27a',5)) for w in(-.15,.15) for k in(.25,.6)]
def flatbar(a,b,z,h):
    m=(a+b)/2;box(m,1.7,z,1.8,.8,.55,WP);box(m,1.75,z+.55,1.6,.9,1.25,mat('#3a2a22'));box(m,1.28,z+.68,1.28,.05,.98,G('#1b1209',1));
    s=G('#ffa63a',5);g=G('#46d07a',5);y=1.24
    for i in range(5):box(m-.2,y,z+.78+i*.16,.65,.02,.05,s,bev=0);box(m+.35,y,z+.78+i*.16,.22,.02,.05,g,bev=0)
    for q in(-.3,.3):cyl(m+q*.6,1.75,z+1.75,.012,.6,IRON,rot=(0,q*80,0))
    sph(a+.42,1.2,z+.17,.17,mat('#d86a24'));barrel(b-.4,1.2,z,.8)
def golden(a,b,z,h):
    m=(a+b)/2;box(m,D-.08,z,b-a,.05,h,G('#ff8a4a',.6),bev=0);cyl(m-.35,D-.22,z+.5,.55,.06,G('#ffe08a',7),rot=(90,0,0),n=36)
    for q,w,k,c in((-1.3,1.5,1.75,'#ffb27a'),(.7,1.9,2.05,'#ff9d6b'),(1.5,1.1,1.5,'#ffc18a')):box(m+q,D-.2,z+k,w,.04,.07,G(c,.9),bev=.03)
    box(m,2.2,z,b-a,1.5,.2,mat('#c2552f',rough=.06));box(m,.75,z,b-a,1.5,.26,mat('#e6b877'))
    for i in range(6):box(m-1.9+i*.72,1.5+.12*(i%2),z+.2,.5,.05,.025,mat('#ffd9a8',emit=1.2*(.3+.7*LIT)))
    x=b-.7;cyl(x,2,z+.1,.6,.55,ST,.38,n=9)
    for i in range(5):cyl(x,2,z+.6+.27*i,.22-.018*i,.27,WHITE if i%2 else RED,.202-.018*i)
    cyl(x,2,z+1.95,.2,.05,BLACK);sph(x,2,z+2.08,.12,G('#fff0b0',22));cyl(x,2,z+2.18,.18,.18,RED,0)
    cyl(a+1.1,.8,z+.05,.1,1.1,W,.06,(0,88,18));cyl(a+.75,.9,z+.32,.035,.32,W,.02,(0,-35,0))
    man(m+.35,.85,z+.26,.72,'#2f6f8f');man(m+.72,.95,z+.26,.6,'#c98a2a')
    for i in range(7):sph(a+1.9+.2*i,.5-.1*(i%2),z+.29,.07,ST,(1,1,.6),2)
    for i in range(3):
        for s in(-1,1):box(m-.9+.5*i+s*.07,1.9,z+1.55+.13*(i%2),.16,.02,.02,BLACK,(0,s*22,0),0)
def blueh(a,b,z,h):
    m=(a+b)/2;box(m,D-.08,z,b-a,.05,h,G('#1b4a9c',.8),bev=0);sph(a+.6,D-.35,z+1.95,.2,G('#e8f1ff',8));[poly([(q-w*math.cos(math.pi*i/14),z+hh*math.sin(math.pi*i/14)) for i in range(15)],y,.1,mat(c),0) for q,w,hh,y,c in((m+.3,1.75,.75,2.5,'#24384f'),(a+1.1,1.0,.5,2.2,'#1d2f44'))]
    for i in range(6):pine(a+.35+i*(b-a-.7)/5,1.1+.5*(i%2),z+.02,.75+.35*(i%3),'#1d4a4a')
    x=m+.45
    for q in(-.24,.24):
        for y in(2,2.4):cyl(x+q,y,z+.4,.03,1.0,W)
    box(x,2.2,z+1.35,.72,.62,.4,WP);box(x,1.87,z+1.45,.42,.03,.2,G('#ffb03c',14));poly([(x-.5,z+1.73),(x+.5,z+1.73),(x,z+2.1)],1.85,.7,WD)
def hearth(a,b,z,h):
    m=(a+b)/2;box(m,D-.1,z,b-a,.04,h,G('#2b3a72',.5),bev=0);box(m,1.5,z,b-a,D,.16,mat('#1f7f9c',rough=.08));cyl(m,1.6,z+.1,2.15,.3,mat('#d8b878'),1.95,n=15);cyl(m,1.65,z+.3,1.9,.26,mat('#5f9a44'),1.7,n=13)
    for x,y,s,c in[(m-1.25,2.0,.62,'#d9b98a'),(m-.35,2.4,.66,'#caa070'),(m+.75,2.2,.72,'#d9b98a'),(m+1.3,1.4,.5,'#caa070')]:house(x,y,z+.55,s,c,'#a8542c')
    flame(m-.1,1.1,z+.55,.95);light(m-.1,.8,z+1.0,'#ff8a3a',14*LIT)
    for x,y,k in((m-1.75,1.5,.95),(m+.2,2.7,1.5),(m-.85,2.75,1.35),(m+1.7,2.0,1.1)):pine(x,y,z+.5,k,'#2f7a45')
    for i,(x,y) in enumerate(((m-.6,1.0),(m-.35,.75),(m+.2,.78),(m+.45,1.05))):man(x,y,z+.56,.4,['#c0392b','#2f7fc4','#e0b030','#8a4bb0'][i])
    for i in range(4):box(m+.75+.16*i,.85,z+.56,.1,.3,.05+.03*(i%2),mat('#e0b030'),bev=.01)
    poly([(a+.25,z+.2),(a+.8,z+.2),(a+.7,z+.08),(a+.35,z+.08)],.7,.25,WP);box(a+.52,.8,z+.2,.03,.03,.5,W);poly([(a+.55,z+.3),(a+.55,z+.68),(a+.82,z+.32)],.8,.02,WHITE,0)
def aphel(a,b,z,h):
    m=(a+b)/2;w=mat('#c9d2dc',rough=.35);box(m,D-.12,z,b-a,.1,h,w);tor(m,D-.2,z+1.4,.82,.11,mat('#7d8894',metal=.8,rough=.3));cyl(m,D-.27,z+1.36,.78,.06,mat('#060a1c'),rot=(90,0,0),n=36)
    for i in range(22):an=R(0,6.28);r=.7*math.sqrt(R(0,1));sph(m+r*math.cos(an),D-.32,z+1.4+r*math.sin(an),R(.01,.022),mat('#ffffff',emit=12),sub=1)
    sph(m+.3,D-.42,z+1.2,.26,mat('#d8693c'),(1,.3,1));box(m,1.7,z,1.9,.5,.62,w);box(m,1.55,z+.62,1.7,.5,.05,BLACK)
    for i in range(8):box(m-.7+i*.2,1.42,z+.67,.1,.1,.04,G(['#ff4a3a','#38c7ff','#ffd23c','#46d07a'][i%4],8))
    sph(m,.95,z+.95,.24,WHITE);sph(m,.86,z+.97,.17,mat('#e8a020',rough=.08,metal=1));sph(m,1,z+.5,.3,WHITE,(1,.8,1.1));box(m-1.35,1.5,z,.5,1,.5,mat('#d86a24'))
def b2b(a,b,z,h):
    m=(a+b)/2;box(m,D-.15,z+.75,1.9,.08,.95,mat('#1f4a38'));box(m,D-.13,z+.7,2.05,.06,1.05,WP);
    for i in range(3):box(m-.35+.1*i,D-.21,z+1.45-.22*i,.9-.2*i,.01,.03,WHITE,bev=0)
    for r in range(2):
        for i in range(3):x=m-.85+i*.85;y=1.6-r*.85;table(x,y,z,.5,mat('#d9a566'),.45,.36);man(x,y-.32,z+.05,.55,['#c0392b','#2f7fc4','#e0b030','#3f9a55','#8a4bb0','#e07a2a'][r*3+i],['#8a5a3a','#d9a578','#5a3a28'][(r+i)%3])
    man(m+1.0,2.3,z,1.0,'#2d3f66')
def schoolg(a,b,z,h):
    m=(a+b)/2;box(m,D-.12,z+.15,b-a-.2,.05,h-.6,mat('#1f56a8'))
    for i in range(7):box(m,D-.16,z+.3+i*.3,b-a-.3,.01,.012,mat('#a9cdf5',emit=.6),bev=0)
    for i in range(12):box(a+.25+i*(b-a-.5)/11,D-.16,z+.2,.012,.01,h-.75,mat('#a9cdf5',emit=.6),bev=0)
    table(m,1.4,z,2.5,h=.6,d=1.4);w=mat('#f2ead8');q=z+.6;box(m,1.6,q,1.5,.5,.42,mat('#b8573a'));box(m-.55,1.2,q,.45,.6,.32,mat('#b8573a'));box(m+.55,1.2,q,.45,.6,.32,mat('#b8573a'));box(m,1.45,q+.42,.4,.4,.35,w);poly([(m-.27,q+.77),(m+.27,q+.77),(m,q+1.05)],1.22,.45,mat('#39424e'))
    for i in range(5):box(m-.56+i*.28,1.34,q+.15,.13,.02,.15,G('#ffe09a',6))
def sv2(a,b,z,h):
    m=(a+b)/2;cs=['#3a86d8','#46b07a','#f2b01e','#e6472e','#8a5bd0','#20b3b3']
    box(m,D-.12,z+1.05,b-a-.5,.06,1.35,mat('#e8edf2'))
    for r in range(2):
        for i in range(4):box(m-1.05+i*.7,D-.17,z+1.15+r*.62,.6,.05,.5,mat(cs[(r*3+i)%6]),bev=.01)
    T=box(m,1.15,z+.42,b-a-.55,1.5,.08,WP,(24,0,0))
    for s in(-1,1):box(m+s*1.35,1.5,z,.09,.09,.75,W);box(m+s*1.35,.6,z,.09,.09,.2,W)
    k=math.radians(24)
    def on(x,v,l,sx,sy,sz,c):box(x,1.15+v*math.cos(k)-l*math.sin(k),z+.46+v*math.sin(k)+l*math.cos(k)-sz/2,sx,sy,sz,c,(24,0,0),.015)
    on(m,0,.06,2.9,1.35,.03,mat('#d5dde6'))
    for r in(-1,1):
        for i in range(4):on(m-1.05+i*.7,r*.42,.15,.58,.44,.17,mat(cs[(r+1+i)%6]))
    for i in range(13):v=(-.06,.07,0)[i%3];sph(m-1.32+i*.22,1.15+v*math.cos(k)-.13*math.sin(k),z+.46+v*math.sin(k)+.13*math.cos(k),.055,mat(['#ff5a2b','#ffffff','#17161a'][i%3]),sub=2)
# ---- building
XL,XR=0,20
F=[(-3.1,2.85,[('absalom-inheritance',4.2,absalom),('torchbearer',4,torchb),('throneshard',4.2,throne),('skywings64',4.4,skyw),('daredevil',4.2,dare)],-.5,'#5a5660','rock'),
(0,2.95,[('sports-bar-sim',3.5,flatbar),('fourth-quarter',9.3,tap),('signal-city',5.2,signal)],1,'#7a4a24','plank'),
(3.2,2.65,[('merchant',4.8,merchant),('corner-and-kettle',4.6,kettle),('faire-weekend',4.7,faire),('closing-time',4.9,closing)],.5,'#a8783f',''),
(6.1,2.6,[('glutmas-audit',3.8,glut),('bruisers-bone',4.2,bruiser),('castle-conundrum',3.9,castle),('integer-foundry',4,foundry),('orbital',3.6,orbital)],.25,'#4f6f78',''),
(8.95,2.65,[('knights-journey',7.2,knights),('pelican-cay',6,pelican),('fracture-cycle',6.8,fracture)],0,'#7a3f3a',''),
(11.85,2.6,[('golden-hour',5,golden),('blue-hour',5,blueh),('hearth',5,hearth),('aphelion',5,aphel)],0,'#3f4a78',''),
(14.7,2.7,[('school-generator',3.9,schoolg),('bell-to-bell',4.4,b2b),('schedule-visualizer-2',3.9,sv2)],3.9,'#6b7a4a','')]
rooms={};walls={'merchant':'#b0552f','corner-and-kettle':'#d8a24a','faire-weekend':'#5fa3cf','closing-time':'#8fb7cf','glutmas-audit':'#27406e','bruisers-bone':'#d9cfae','castle-conundrum':'#5a5660','integer-foundry':'#4a2f2a','orbital':'#1c1f4a','knights-journey':'#6f8fb8','pelican-cay':'#59b8c4','fracture-cycle':'#3f2a55','sports-bar-sim':'#5a3b52','signal-city':'#86a9bd','school-generator':'#c9b27a','bell-to-bell':'#c9b27a','schedule-visualizer-2':'#7f9c8a'}
tint={'fourth-quarter':'#ffb066','orbital':'#ffcf8a','absalom-inheritance':'#9fd0ff','throneshard':'#c89aff','blue-hour':'#7fa8ff','golden-hour':'#ffb27a','aphelion':'#cfe6ff','integer-foundry':'#ff9a5a','glutmas-audit':'#ffe0b0','skywings64':'#cfeaff','fracture-cycle':'#ffd0c0'}
for z,h,L,x0,wc,wk in F:
    tot=sum(r[1] for r in L);x=x0;xe=x0+tot;stone=z<0;fl=mat('#5c5862','rock',.9) if stone else WP
    box((x+xe)/2,D/2,z-.25,tot+.5,D+.3,.25,fl)
    for n,w,fn in L:
        a,b=x+.09,x+w-.09;box((a+b)/2,D+.05,z,w,.12,h+.02,mat(walls.get(n,wc),wk if n not in walls else '',.85),bev=0)
        if n=='fourth-quarter' or stone:pass
        else:
            for q in range(1,int(w/1.3)):pass
        fn(a,b,z,h);c=(a+b)/2;t=tint.get(n,'#ffd3a0')
        L_=bpy.data.lights.new('r','AREA');L_.color=hx(t);L_.energy=(118 if not stone else 95)*(w/4.4)*LIT;L_.shape='RECTANGLE';L_.size=w*.6;L_.size_y=1.1;o=bpy.data.objects.new('r',L_);o.location=(c,1.0,z+h-.12);C.objects.link(o)
        rooms[n]=(a,z,b,z+h);x+=w
        if x<xe-.01:box(x,D/2,z,.18,D,h,ST if stone else W);
    for q in(x0-.05,xe+.05):box(q,D/2,z-.25,.32,D+.3,h+.25,ST if stone else mat('#c9b48a'),bev=.03)
    if not stone:
        q=x0;box((x0+xe)/2,-.08,z-.3,tot+.75,.34,.34,WH,(0,R(-.25,.25),0),.05)
        for n,w,fn in L+[('',0,None)]:box(q,-.05,z,.26,.28,h-.02,WD,(0,R(-.8,.8),0),.04);q+=w
        q=x0
        for n,w,fn in L:
            for s,px in((1,q+.13),(-1,q+w-.13)):poly([(px,z+h-.62),(px+s*.6,z+h-.02),(px+s*.38,z+h-.02),(px,z+h-.4)],-.12,.18,WD,.015)
            q+=w
# front of cellar in rough stone
for i in range(46):x=-.7+i*.485;box(x,-.12,-.36+R(-.03,.03),.46,.4,.33,ST,(0,R(-3,3),0),.06)
for z in range(7):
    for x in(-.72,20.72):box(x,-.05,-3.2+z*.42,R(.45,.65),.5,.4,ST,(0,R(-3,3),0),.06)
box(10,D/2,14.45,20.3,D+.3,.12,WP)
# roofs: a steep main gable over the attic, skirts over the top full floor
RF=mat('#33455e','rock',.75)
def slope(x0,z0,x1,z1,y0=-.55,y1=D+.6):
    ln=math.hypot(x1-x0,z1-z0);n=max(2,int(ln/.36));an=-math.degrees(math.atan2(z1-z0,x1-x0))
    for i in range(n):
        t=(i+.5)/n;x=x0+(x1-x0)*t;z=z0+(z1-z0)*t;k=int((y1-y0)/.42)
        for j in range(k):box(x,y0+(j+.5)*(y1-y0)/k,z+R(-.01,.03),ln/n*1.3,(y1-y0)/k*.95,.1,RF,(0,an+(6 if x1>x0 and z1>z0 else -6),R(-3,3)),.015)
slope(-1.0,14.35,3.95,15.65);slope(21.0,14.35,16.05,15.65)
box(10,D/2,17.42,12.9,D+.3,.12,WP);slope(3.1,17.25,10,20.6);slope(16.9,17.25,10,20.6)
poly([(3.9,17.5),(16.1,17.5),(10,20.4)],.15,.2,mat('#c9a56a','plank'),0)
for q,zz in((6.6,18.7),(10,20.2),(13.4,18.7)):box(q,.02,17.5,.24,.24,zz-17.5,WD)
for an,x,zc in((26,6.6,18.65),(-26,13.4,18.65)):box(x,-.1,zc,7.6,.3,.3,WH,(0,-an,0))
cyl(10,.0,18.35,.62,.12,WD,rot=(90,0,0),n=28);cyl(10,-.08,18.42,.52,.1,mat('#ffcf7a',emit=3),rot=(90,0,0),n=28);box(10,-.18,18.98,.05,.05,.38,BLACK,bev=0);box(10.13,-.18,18.94,.28,.05,.05,BLACK,bev=0)
# belfry
for sx in(-.55,.55):
    for sy in(1.0,2.0):box(10+sx,sy,20.1,.15,.15,1.6,W)
box(10,1.5,21.65,1.5,1.4,.14,WP);cyl(10,1.5,21.75,1.05,1.7,RF,0,n=8);cyl(10,1.5,23.4,.03,.7,GOLD);sph(10,1.5,23.5,.09,GOLD);cyl(10,1.5,20.65,.4,.6,GOLD,.17);sph(10,1.5,20.65,.1,IRON)
# chimney
for i in range(15):box(18.2+.03*math.sin(i),2.2,14.7+i*.34,1.05+R(-.05,.05),.95,.33,mat('#8a5040','rock'),(0,0,R(-3,3)),.04)
box(18.2,2.2,19.8,1.3,1.2,.2,ST);
for q in(-.25,.25):cyl(18.2+q,2.2,20,.16,.45,mat('#a65e42'))
# hanging sign and door lamps
box(-.1,-.5,2.55,2.3,.12,.12,WD);
for q in(-.9,-.1):cyl(q,-.5,2.25,.012,.32,IRON)
box(-.5,-.5,1.45,1.3,.09,.8,WP);sph(-.5,-.58,1.85,.24,GOLD,(1,.2,1),1)
for x in(.72,19.0):cyl(x,-.35,2.05,.1,.26,mat('#ffb85a',emit=16),.13,n=8);cyl(x,-.35,2.32,.16,.14,IRON,0,n=8);light(x,-.7,2.1,'#ff9d4a',26)
# land
EA=mat('#3a2a22','rock',1);GR=mat('#2f5138','rock',1)
box(-30.5,20,-16,59,42,15.9,EA,bev=.1);box(50.5,20,-16,59,42,15.9,EA,bev=.1);box(10,20,-18,24,42,14.6,EA,bev=0);box(10,24,-4,24,42-1.6,3.9,EA,bev=0)
box(-30.6,19.9,-.12,59.2,42.2,.22,GR,bev=.08);box(50.6,19.9,-.12,59.2,42.2,.22,GR,bev=.08);box(10,24,-.12,24,41,.2,GR)
for i in range(70):
    s=random.choice((-1,1));x=-1.6-abs(random.gauss(0,1))*1.0-R(0,26) if s<0 else 21.6+abs(random.gauss(0,1))+R(0,26);box(x,-1.02+.0,-R(.8,10),R(.3,1.1),.3,R(.2,.6),ST,(R(-20,20),R(-20,20),0),.08)
for i in range(120):cyl(R(-30,-1.2) if i%2 else R(21.2,50),-.8+R(0,.6),.08,.05,R(.15,.4),GR,0,(R(-14,14),R(-14,14),0),5)
sph(-24,44,-9,20,mat('#1c3444'),(1.7,.6,.85));sph(34,50,-12,24,mat('#182c3e'),(1.8,.6,.9));sph(66,40,-9,18,mat('#1c3444'),(1.5,.6,.9))
for i in range(64):
    x=random.choice([R(-34,-2.6),R(22.8,58)]);y=R(2.5,24);
    if y<5 and(-6<x<26):y+=4
    pine(x,y,.05,R(2.6,6.4),random.choice(['#173f3a','#1c4a3c','#143642']))
for i in range(7):barrel(-2.2-.62*(i%3)-.3*(i//3),.4+.5*(i//3),.1,1.05) if i<5 else None
for i in range(9):sph(-1.6-i*1.25,-.55+.12*(i%2),.12,.3,ST,(1.3,.8,.25),2)
# travellers' camp
def wheel(x,y,z,q):
    tor(x,y,z,q,.05,WD)
    for i in range(4):box(x,y,z-q,.05,.05,2*q,WD,(0,45*i,0),0)
wx=-9.2;box(wx,1.6,.75,3.3,1.5,.55,WP);[wheel(wx+s,.75,.62,.52) for s in(-1.05,1.05)]
for i in range(5):o=tor(wx-1.4+.7*i,1.6,1.3,.82,.05,WD,(90,0,90))
bm=bmesh.new();N=14;v=[[bm.verts.new((wx-1.6+3.2*k,1.6+.84*math.cos(math.pi*i/N),1.3+.95*math.sin(math.pi*i/N))) for i in range(N+1)] for k in(0,1)]
for i in range(N):bm.faces.new((v[0][i],v[0][i+1],v[1][i+1],v[1][i]))
add(bm,mat('#c8bfae'),(0,0,0))
fx=-5.6;flame(fx,.3,.1,1.5);flame(fx+.15,.35,.1,1.1);light(fx,-.2,.9,'#ff8232',170,.3)
for i in range(7):an=i*.9;sph(fx+.5*math.cos(an),.3+.4*math.sin(an),.16,.13,ST,sub=1)
for x,c,hh in((-6.75,'#6b2f5a',1.35),(-4.5,'#3b5a35',1.3),(-6.1,'#8a5a2a',1.2)):man(x,.75 if x!=-6.1 else 1.3,.1,hh,c)
light(-1.0,-1.6,2.0,'#ffb060',30)
# something large is buried here
BN=mat('#d8cfb4','rock')
for i in range(9):tor(-13.2+i*.95,-.98,-3.6+.12*math.sin(i),1.25-.09*abs(i-3.5),.1,BN,(90,0,12))
for i in range(20):sph(-15.8+i*.62,-1.05,-2.45-.02*(i-7)**2*.35,.2,BN,(1,1,.9),2)
sph(-17.2,-1.05,-2.9,.85,BN,(1.35,.6,.8));sph(-18.3,-1.1,-3.15,.55,BN,(1.5,.6,.55));sph(-17.15,-1.6,-2.75,.2,BLACK);cone=cyl(-16.4,-1.1,-2.5,.16,1.2,BN,0,(0,55,0))
for i in range(5):cyl(-18.9+i*.26,-1.4,-3.75,.07,.28,BN,0,(180,0,0),6)
# unfinished business on the right
for x in(21.35,23.0):
    for y in(.2,1.8):cyl(x,y,.05,.07,13.4,WP,n=8)
for z in(2.9,5.8,8.7,11.6):box(22.15,1.0,z,2.4,2.0,.1,WP);box(22.15,.12,z+.95,2.1,.06,.07,WP);box(22.1,.1,z-1.5,.07,.07,2.6,WP,(0,40,0),0)
for k,x in((0,21.75),(1,22.45),(2,21.75),(3,22.45)):
    for s in(-.17,.17):box(x+s,.35,k*2.9+.1,.06,.06,3.2,WD)
    for i in range(9):box(x,.33,k*2.9+.35+i*.33,.34,.05,.05,WD,bev=0)
cyl(22.8,.6,3.0,.17,.3,IRON,.21);[box(22.0,1.0,11.7+.16*i,.8,.4,.14,WP,(0,0,8*i)) for i in range(4)];man(22.75,.9,8.8,1.35,'#c98a2a');light(22.2,-.4,10.6,'#ffb060',45);cyl(22.2,-.1,10.5,.08,.2,mat('#ffb85a',emit=14))
# sky
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;n=w.node_tree.nodes;l=w.node_tree.links;bg=n['Background'];t=n.new('ShaderNodeTexCoord');sp=n.new('ShaderNodeSeparateXYZ');rp=n.new('ShaderNodeValToRGB');l.new(t.outputs['Generated'],sp.inputs[0]);l.new(sp.outputs[2],rp.inputs[0]);l.new(rp.outputs[0],bg.inputs[0]);e=rp.color_ramp.elements
e[0].position=0;e[0].color=(*hx('#3f6d8c'),1);e[1].position=.34;e[1].color=(*hx('#0d1a3a'),1);x=e.new(.12);x.color=(*hx('#234a74'),1);bg.inputs[1].default_value=.55
for i in range(330):sph(R(-75,95),88,R(4,66),random.choice((.03,.04,.05,.1)),mat('#dfeaff',emit=5),sub=1)
sph(-10,80,31.5,3.1,mat('#f4efdc',emit=1.7),sub=5)
sun=bpy.data.lights.new('m','SUN');sun.energy=1.15;sun.color=hx('#8fb4ff');sun.angle=.06;o=bpy.data.objects.new('m',sun);o.rotation_euler=(math.radians(52),math.radians(-28),0);C.objects.link(o)
# camera: long lens, level, shifted so verticals stay vertical
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);C.objects.link(co);S.camera=co;cam.sensor_width=36;DIST=62;WID=46.4;cam.lens=36*DIST/WID;co.location=(1.7,-DIST,10.3);co.rotation_euler=(math.radians(90),0,0);cam.clip_end=400
r=S.render;r.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=SPP;S.cycles.use_denoising=True;S.cycles.denoiser='OPENIMAGEDENOISE';S.cycles.max_bounces=5;S.cycles.sample_clamp_indirect=4;S.cycles.use_light_tree=True
r.resolution_x=2880;r.resolution_y=1800;r.resolution_percentage=PCT;r.threads_mode='FIXED';r.threads=4;r.image_settings.file_format='PNG';S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast';S.view_settings.exposure=.35
from bpy_extras.object_utils import world_to_camera_view as wc
bpy.context.view_layer.update();S.render.resolution_percentage=PCT
J={}
for n,(a,z,b,t) in rooms.items():p=wc(S,co,Vector((a,0,z)));q=wc(S,co,Vector((b,0,t)));J[n]=[round(v,5) for v in(p.x,1-q.y,q.x,1-p.y)]
json.dump(J,open(os.path.join(OUT,'rooms.json'),'w'),indent=1);print('objects',len(bpy.data.objects),'rooms',len(J));
if PLATE=='close':
    r.use_border=r.use_crop_to_border=True;r.resolution_percentage=PCT
    for n,(x0,y0,x1,y1) in J.items():
        if ONLY and n not in ONLY:continue
        r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=x0,x1,1-y1,1-y0;r.filepath=os.path.join(OUT,'close',n+'.png');bpy.ops.render.render(write_still=True)
else:
    r.filepath=os.path.join(OUT,PLATE+'.png');bpy.ops.render.render(write_still=True)
