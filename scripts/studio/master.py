"""Model APEX RIDGE's public interiors and facades, export and bake in Blender 4.3.
Run from the repo root. See README.md for transport units and the command line.
"""
from pathlib import Path
import bpy, math, sys, os, json, numpy as np
from math import sin, cos, pi, tau
from mathutils import Vector
from collections import defaultdict

out = Path(os.environ.get("APEX_BUILD", "studio-build")).resolve()
out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples = int(os.environ.get('SAMPLES','48'))
sc.cycles.max_bounces = 4
sc.cycles.diffuse_bounces = 3
sc.cycles.glossy_bounces = 1
sc.cycles.sample_clamp_indirect = 8
sc.world = bpy.data.worlds.new("D65 sky")
sc.world.use_nodes = True
sky = sc.world.node_tree.nodes.get('Background')
sky.inputs[0].default_value=(.82,.9,1,1)
sc.render.image_settings.file_format='PNG'
size = int(os.environ.get('ATLAS','1024'))
# Registry origins in Y-up game space. All design coordinates in metres.
datum = {
    'Pit':(-46.35,25.3,-.49), 'Hall':(1,0,-.14), 'Press':(4,-103,-.125),
    'Tech':(47,-45,.32), 'Tower':(59,-6,-.16), 'Museum':(35,46,.48)
}
def coord(p):
    u,y,v=p
    x,z,a=datum[zone]
    return (x+cos(a)*u+sin(a)*v,-z+sin(a)*u-cos(a)*v,y)
def point(t,r,h):
    return sin(t)*r,h,cos(t)*r

# Linear reflectance. Mirrors, exterior glass, cars and GI emissive practicals
# are deliberately excluded from the irradiance receiver atlas.
spec = {
    'Concrete': ((.44,.45,.46),0,.68),
    'Teak': ((.26,.134,.066),0,.44),
    'Slate': ((.106,.132,.15),.13,.34),
    'Terrazzo': ((.49,.47,.42),.04,.39),
    'Gypsum': ((.64,.626,.58),.02,.68),
    'Resin': ((.37,.39,.39),.045,.39),
    'Aluminium': ((.54,.56,.58),.74,.31),
    'Nickel': ((.24,.27,.29),.72,.35),
    'Burnished': ((.39,.265,.16),.68,.37),
    'Ash': ((.64,.45,.26),.03,.47),
    'Graphite': ((.048,.052,.059),.53,.39),
    'Frost': ((.98,.93,.84),.025,.43),
    'Shadow': ((.035,.04,.05),0,.59),
}
mats={}
for k,(rgb,met,rough) in spec.items():
    ma=bpy.data.materials.new(k)
    mats[k]=ma
    ma.use_nodes=True
    p=ma.node_tree.nodes.get("Principled BSDF")
    p.inputs['Base Color'].default_value=(*rgb,1)
    p.inputs['Metallic'].default_value=met
    p.inputs['Roughness'].default_value=rough
    if k=='Frost':
        p.inputs['Emission Color'].default_value=(1,.899,.768,1)
        p.inputs['Emission Strength'].default_value=1.5
    ma.diffuse_color=(*rgb,1)

# Surveyed chart widths keep texel density stable. Each chart has one
# continuous UV seam even around the arc of a floor or compartment wall.
fields=[]
def chart(key,width,height,fn,n=1,m=1,density=1):
    fields.append((zone,key,width,height,n,m,density,
        [coord(fn(i/n,j/m)) for j in range(m+1) for i in range(n+1)]))
def floor(k,x,y,z,w,d,density=1):
    chart(k,w,d,lambda u,v:(x+(u-.5)*w,y,z+(.5-v)*d),density=density)
def wall(k,x,y,z,w,d,density=1):
    chart(k,w,d,lambda u,v:(x+(u-.5)*w,y+v*d,z),density=density)
def arc(k,r,R,y,t,b,n,density=1):
    chart(k,(R+r)/2*(b-t),R-r,lambda u,v:point(t+u*(b-t),R-(R-r)*v,y),n,density=density)
# Solids are swept along datum-matched curves. Roundovers remain editable
# via separate bevel and weighted-normal modifiers in the master.
batches=defaultdict(lambda:([],[]))
def sweep(k,path,closed=False,rad=0):
    verts,faces=batches[(zone,k,rad)]
    length=len(path)
    off=len(verts)
    n=len(path[0])
    verts.extend(coord(p) for ring in path for p in ring)
    for i in range(length-1+closed):
        a,b=off+i*n,off+((i+1)%length)*n
        for j in range(n):
            l=(j+1)%n
            faces.append((a+j,a+l,b+l,b+j))
    if not closed:
        faces.extend([tuple(off+j for j in reversed(range(n))),tuple(off+(length-1)*n+j for j in range(n))])
def section(k,a,b,w,h,r=0):
    # Tangent frame, swept rectangle even for cables under inclined roofs
    a,b=Vector(a),Vector(b)
    tangent=(b-a).normalized()
    x=tangent.cross(Vector((0,1,0) if abs(tangent.y)<.99 else (1,0,0))).normalized()*(w*.5)
    y=tangent.cross(x).normalized()*(h*.5)
    sweep(k,[[p-x-y,p+x-y,p+x+y,p-x+y] for p in [a,b]],rad=r)
def trim(k,x,y,z,w,h,d,r=0):
    section(k,(x-w/2,y,z),(x+w/2,y,z),d,h,r)
def lathe(k,x,z,profile,a=0,b=tau,n=64,r=0):
    full=b-a>=tau-1e-5
    sweep(k,[[(x+sin(t)*radius,h,z+cos(t)*radius) for radius,h in profile]
             for t in (a+(b-a)*i/n for i in range(n+(not full)))],full,r)
def band(k,x,z,y,r,w,h,n=64):
    lathe(k,x,z,[(r,y),(r+w,y),(r+w,y+h),(r,y+h)],n=n)
lamps=[]
def light(p,w,d,power,temp=(1,.864,.74),yaw=0,direction=(0,-1,0)):
    lamp=bpy.data.lights.new(zone+' · line source','AREA')
    lamp.shape='RECTANGLE'
    lamp.size=w
    lamp.size_y=d
    lamp.energy=power
    lamp.color=temp
    o=bpy.data.objects.new(lamp.name,lamp)
    sc.collection.objects.link(o)
    o.location=coord(p)
    o.rotation_euler=(Vector(coord(Vector(p)+Vector(direction)))-Vector(o.location)).to_track_quat('-Z','Y').to_euler()
    o.rotation_euler.z+=datum[zone][2]+yaw
    lamps.append((o,power))
def occult(x,y,z,w,h,d):
    # Non-exported bake-only occluders for furniture and permanent carcasses.
    trim("Shadow",x,y,z,w,h,d)

zone='Museum'
floor("Terrazzo",0,.171,-.02,41.55,10.94,1.9)
chart("Gypsum",41.6,10.6,lambda u,v:((u-.5)*41.6,5.405,(v-.5)*10.6))
wall('Slate',0,.17,-4.87,41.64,5.22,1.5)
for i in range(-3,4):
    x=i*5.9
    # Inlaid ceramic turntables with three separate reveal profiles.
    arc('Terrazzo',.002,2.528,.288,0,tau,64,1.35)
    a=fields[-1]
    dx,dy,_=coord((x,0,1)); X,Y,_=coord((0,0,0))
    fields[-1]=(*a[:-1],[(u+dx-X,v+dy-Y,w) for u,v,w in a[-1]])
    lathe('Nickel',x,1,[(2.46,.17),(2.57,.17),(2.57,.221),(2.56,.228),(2.53,.228),(2.53,.266),(2.525,.286),(2.477,.286)])
    band('Frost',x,1,.229,2.538,.01,.016)
    occult(x,.48,-3.55,3.98,.56,.67)
    # The pedestal and angled information rail stand in front of the bench.
    # This point is common to the baked atlas and the close-up scene.
    occult(x+2.35,.61,-2.9,.18,.89,.21)
    occult(x+2.35,1.07,-2.9,.54,.06,.36)
    # Folded acoustic walls and grazing cove lighting.
    for side in (-1,1):
        for j in range(10):
            p=x+side*(1.495+j*.137)
            section('Burnished',(p,.215,-4.69),(p,5.085,-4.69),.087,.043,.005)
        section('Frost',(x+side*1.382,.53,-4.817),(x+side*1.382,4.76,-4.817),.08,.031)
        section('Ash',(x+side*1.45,.159,-4.744),(x+side*1.45,5.05,-4.744),.248,.053,.008)
    trim("Graphite",x,.277,-4.76,5.84,.184,.26,.01)
    trim("Frost",x,.209,-4.73,5.425,.023,.228)
    trim("Aluminium",x,4.785,-4.53,5.82,.083,.69,.01)
    # Suspended broad elliptical stretch diffusers, cable support and twin extrusion
    for side in (-1,1):
        section('Nickel',(x+side*1.65,4.68,-1.23),(x+side*1.65,5.39,-1.23),.022,.022)
    def canopy(k,profile):
        sweep(k,[[(x+sin(a)*w,h,1+cos(a)*d) for w,d,h in profile] for a in (i*tau/56 for i in range(56))],True)
    canopy('Aluminium',[(2.04,2.21,4.78),(2.41,2.61,4.78),(2.425,2.64,4.815),(2.4,2.62,4.906),(2.05,2.23,4.9)])
    canopy('Frost',[(.06,.062,4.766),(2.325,2.535,4.766),(2.316,2.525,4.802),(.06,.062,4.802)])
    light((x,4.62,1),3.7,4.4,450,(.98,.975,1))
    light((x,4.6,-4.23),4.97,.23,87,direction=(0,-1,-.38))
    light((x,.25,-4.284),4.05,.112,32,direction=(0,-1,.12))
for side in (-1,1):
    for i in range(7):
        x=i*6.66-20
        # Sun-control brackets and tapered shade fins outside the glass line.
        section('Aluminium',(x,5.45,side*5.71),(x,6.544,side*7.31),.094,.139,.01)
        section('Nickel',(x,6.122,side*5.71),(x,6.519,side*7.33),.086,.066)
    for i in range(6):
        trim("Burnished",0,6.22+.055*i,side*(5.777+.284*i),40.52,.045,.171,.011)
for x in [-19.99,19.99]:
    for j in range(11):
        z=-5+j
        section('Aluminium',(x,5.41,z),(x,5.205,z+.1),.072,.081)
    section('Frost',(x,5.184,-5),(x,5.184,5),.11,.07)

zone="Pit"
for i in range(6):
    x=(i-2.5)*5.4
    floor("Resin",x,.0935,-.05,4.98,9.3,1.86)
    wall("Gypsum",x,.094,-4.746,5.101,4.53,1.75)
    chart("Gypsum",5.2,9.678,lambda u,v:(x+(u-.5)*5.2,4.91,(v-.5)*9.678))
    occult(x,.531,-4.239,4.196,.971,.96)
    # Fixed bench back, soffit, door head and kick plates. No tools,
    # shutter leaves or moving chassis in the diffuse transport solution.
    occult(x,1.965,-4.73,3.98,1.54,.067)
    occult(x,2.88,-4.47,3.55,.17,.53)
    occult(x,5.02,5.,5.4,1.02,1.15)
    for sign in (-1,1):
        occult(x+sign*2.456,.194,-.22,.078,.205,8.48)
        occult(x+sign*2.42,2.01,.45,.11,.124,7.7)
        occult(x+sign*2.42,.7,.45,.11,.092,7.7)
        occult(x+sign*2.66,2.37,5,.24,4.7,1.15)
        if i in (0,3):
            occult(x+sign*1.71,.19,.94,.59,.22,.64)
        chart("Concrete",8.65,4.55,lambda u,v:(x+sign*2.479,.145+4.55*v,-.262+(u-.5)*8.65*sign),density=1.58)
        # Angled cornice, recessed light rail and steel wall cassettes.
        sweep('Aluminium', [[(x+sign*r,y,z) for r,y in [(2.47,3.91),(2.208,4.13),(2.2,4.18),(2.48,4.22)]] for z in (-4.501,4.04)])
        for k in range(9):
            z=-4.237+1.024*k
            section('Nickel',(x+sign*2.463,.298,z),(x+sign*2.463,3.891,z),.015,.026)
        if i in (0,3): occult(x+sign*1.71,1.985,.94,.33,3.78,.48)
        light((x+1.46*sign,4.15,-.21),.242,7.23,171,(.96,.98,1))
        section('Frost',(x+sign*2.41,3.612,-4.114),(x+sign*2.41,3.612,3.92),.086,.044)
        # Folded screen and fine door jamb trim, facing the forecourt.
        u=x+sign*2.447
        section('Graphite',(u,.14,5.277),(u,4.49,5.277),.168,.126,.012)
        section('Aluminium',(u,.201,5.367),(u,4.51,5.367),.025,.063)
        section('Frost',(u,.421,5.379),(u,3.51,5.379),.024,.027)
    light((x,2.72,-4.32),3.37,.162,49)
    trim('Graphite',x,4.41,6.18,5.39,.13,1.316,.012)
    trim('Frost',x,4.339,6.581,4.94,.027,.063)
    for k in range(4): trim('Aluminium',x,4.54,5.783+k*.284,5.368,.215,.067,.006)
# Roof sheeting, weather cap and rolled gutters.
for s in [-1,1]:
    trim('Nickel',0,5.753,5.79*s,33.78,.285,.13,.021)
    trim('Aluminium',0,5.936,5.79*s,33.956,.081,.303,.019)
    for i in range(8):
        trim('Nickel',s*16.769,2.901,-3.814+i,.315,5.467,.213,.03)
zone="Hall"
a=.67
b=tau-a
for k in range(2):
    base=.096 if k==0 else 4.941
    top=4.613 if k==0 else 8.862
    # Quad seams match the curtain wall's 108 steel posts. UV2 spans the
    # complete sweep as a single unrolled strip per zone of the annulus.
    for j in range(4):
        t=a+(b-a)*j/4
        u=a+(b-a)*(j+1)/4
        arc("Terrazzo",23.02,34.34,base,t,u,27,.56)
        chart("Gypsum",28.6*(u-t),11.31,lambda x,y:point(t+(u-t)*x,23.01+11.31*y,top),27,density=.45)
    for j in range(8):
        t=a+(b-a)*(j+.5)/8
        u=t-(b-a)*.0405
        v=t+(b-a)*.0405
        chart('Teak',28.82*(v-u),top-base,lambda x,y:point(v-(v-u)*x,28.82,base+y*(top-base)),10,density=.61)
        chart('Concrete',29.08*(v-u),top-base,lambda x,y:point(u+(v-u)*x,29.08,base+y*(top-base)),10,density=.51)
        # Recessed reveal and graze slots along the curved partition.
        lathe('Graphite',0,0,[(28.544,top-.24),(28.975,top-.24),(28.975,top-.037),(28.544,top-.037)],u,v,10)
        lathe('Frost',0,0,[(28.61,top-.254),(28.744,top-.254),(28.744,top-.212),(28.61,top-.212)],u,v,10)
        for t in (u,v):
            section('Burnished',point(t,28.921,base),point(t,28.921,top),.29,.19,.023)
    for j in range(27):
        t=a+(b-a)*j/27
        for radius in (23.,34.4):
            section('Shadow',point(t,radius,base),point(t,radius,top),.106,.151)
    for j in range(12):
        t=a+(b-a)*(j+.5)/12
        for r in (26.24,31.76):
            light(point(t,r,top-.47),6.23,.37,256,yaw=t)
for j in range(27):
    t=a+(b-a)*j/27
    u=a+(b-a)*(j+1)/27
    h=lambda t:10.4+1.6*cos(2*t)
    ht=lambda t:9.55
    # Tapered canopy with reverse gutter. Inside is a shallow acoustic
    # hardwood soffit stepping back to an individually milled blade.
    for side in (-1,1):
        radius=37.16 if side==1 else 20.598
        evaluate=h if side==1 else ht
        def rake(k,profile):
            sweep(k,[[point(q,radius+s*side,evaluate(q)+y) for s,y in profile] for q in (t+(u-t)*n/4 for n in range(5))])
        rake("Graphite",[(-.21,-.51),(.61,-.537),(.51,-.247),(-.21,.06)])
        rake("Aluminium",[(-.35,.052),(.69,-.003),(.59,-.106),(-.35,-.202)])
        rake("Burnished",[(.63,-.423),(.739,-.432),(.706,-.275),(.612,-.261)])
        rake("Frost",[(.216,-.535),(.556,-.535),(.553,-.57),(.202,-.57)])
        if side==-1:
            for n in range(7):
                angle=t+(u-t)*(n+.5)/7
                section("Ash",point(angle,20.36,8.925),point(angle,22.69,8.925),.118,.114,.008)
    # Deep triangular vertical shading fin with taper toward the sill.
    for radius,dx in ((34.77,1.076),(22.778,-.55)):
        sweep("Nickel", [[point(t+q,radius+dr*d,y) for q,dr in ((-.002,0),(.002,0),(.0007,1),(-.0007,1))]
                         for y,d in [(.21,dx*.124),(4.5,dx),(8.899,dx*.42)]])
        section("Aluminium",point(t,radius+dx*.15,.22),point(t,radius+dx,4.51),.056,.044)
        section("Aluminium",point(t,radius+dx,4.51),point(t,radius+dx*.42,8.899),.056,.044)
    # Glass roof daylight slots with raised zinc kerbs and folded shades.
    if j%3!=1:
        for i in range(3):
            ang=t+(u-t)*(i+.5)/3
            section('Burnished',point(ang,28.21,10.586),point(ang,31.71,10.977),.334,.179,.01)
for R in (22.66,34.772):
    lathe('Burnished',0,0,[(R-.102,4.671),(R+.161,4.671),(R+.152,4.742),(R-.105,4.833)],a,b,108)
    lathe('Frost',0,0,[(R-.11,4.599),(R+.134,4.599),(R+.153,4.63),(R-.115,4.63)],a,b,108)

zone="Tower"
lathe("Shadow",0,0,[(.01,17.9),(4.08,17.9),(3.8,31.89),(.01,31.89)],n=36)
for j in range(3):
    r,y=5.52+1.08*j,18.5+4.5*j
    arc('Slate',4.04,r,y+.028,0,tau,64,.68)
    chart("Gypsum",(r-1)*tau,r-3.63,lambda u,v:point(u*tau,3.8+(r-3.63)*v,y+4.006),64,density=.59)
    for k in range(6):
        t=(k+.5)*tau/6
        light(point(t,r-.57,y+3.18),3,.2,71,yaw=t)
    for rad,h in [(r+1.038,y-.33),(r+1.98,y+4.057)]:
        lathe('Nickel',0,0,[(rad-.32,h+.086),(rad,h+.053),(rad,h-.028),(rad-.32,h-.081)])
    band('Frost',0,0,y-.16,r+1.05,.053,.041)
    for k in range(32):
        t=k*tau/32
        section('Aluminium',point(t,r+.292,y+.021),point(t,r+.789,y+3.991),.036,.203,.009)
        section('Nickel',point(t,r+.11,y+2.606),point(t,r+1.837,y+4.048),.071,.084)
# Staircase spine, sloping supports and reveal under each floor.
for k in range(24):
    t=k*tau/24
    section("Burnished",point(t,4.86,.154),point(t,4.351,16.046),.091,.192)
    section("Aluminium",point(t,4.291,16.042),point(t,6.097,17.989),.108,.178)
for k in range(5):
    band('Nickel',0,0,14.61+.487*k,4.225+.102*k,.25,.175)
for k in range(3):
    band('Aluminium',0,0,32.15+k*.242,8.65,.066,.056)
zone="Tech"
for i in range(2):
    x=4*i
    y=.253+i*4.41
    floor("Slate",x,y,1.19,25.89,7.3)
    wall("Gypsum",x,y,-2.485,25.23,4.066)
    chart("Concrete",25.99,7.4,lambda u,v:(x+(u-.5)*25.99,y+4.01,-2.485+7.4*v))
    for j in range(-3,4):
        light((x+j*3.09,y+3.737,1.33),2.055,.231,96)
        for z in (2.948,-.151):
            occult(x+j*3.09,y+.76,z,1.81,.088,.72)
            for dx in (-.74,.74):
                occult(x+j*3.09+dx,y+.36,z,.095,.726,.59)
    for j in range(3):
        trim('Nickel',x,y+4.352+j*.11,6.385+j*.086,29.24,.05,.183,.017)
    for j in range(25):
        trim("Ash",x-12+j,y+3.948,5.104,.097,.097,2.115,.009)
zone="Press"
for i in range(9):
    x=(i-4)*10.2
    occult(x,12.178,-8.855,10.229,.229,3.519)
    floor('Terrazzo',x,9.192,-8.659,10.105,1.937,.85)
    wall("Gypsum",x,9.192,-9.698,10.09,2.846,.85)
    light((x,11.685,-8.462),6,.207,111)
    trim("Frost",x,11.798,-7.476,9.911,.07,.092)
    for j in [-1,0,1]:
        occult(x+3.015*j,10.051,-8.338,2.746,.481,.471)
# Roof suspension follows the surveyed 16 support intervals.
for j in range(-8,9,2):
    x=j*5.82
    foot=(x,7.54,-8.664)
    top=(x,18.519,-6.982)
    section("Aluminium",foot,top,.248,.291,.045)
    section("Graphite",(x-1.24,14.48,-7.201),top,.131,.117)
    for z in [2.41,9.242]:
        section("Nickel",top,(x,14.7,z),.065,.065)
        trim("Nickel",x,14.794,z,.387,.247,.628,.026)
    section('Aluminium',(x,14.271,-9.672),top,.123,.123)
    trim('Burnished',x,18.024,-7.054,.42,.297,.437,.035)
for j in range(4):
    trim('Nickel',0,14.104+j*.149,10.154+j*.042,96.19,.114,.129,.018)
def object_from(name,pts,faces,mat,rad=0):
    import bmesh
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(pts,[],faces)
    geo.materials.append(mats[mat])
    o=bpy.data.objects.new(name,geo)
    sc.collection.objects.link(o)
    bm=bmesh.new()
    bm.from_mesh(geo)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(geo)
    bm.free()
    if rad:
        bevel=o.modifiers.new('Forming roll · %.1f mm'%(1000*rad),'BEVEL')
        bevel.segments=2
        bevel.width=rad
        bevel.harden_normals=True
        bevel.limit_method='ANGLE'
        bevel.angle_limit=.49
        weighted=o.modifiers.new('Satin facets','WEIGHTED_NORMAL')
        weighted.keep_sharp=True
    return o
def louvres():
    # Geometry Nodes, editable external vertical louvre arrays. Each section
    # follows the same airfoil as the gallery shade.
    global zone
    zone='Museum'
    section('Nickel',(0,.34,0),(.002,5.383,-.461),.203,.082,.014)
    pts,faces=batches.pop((zone,'Nickel',.014))
    base=Vector(coord((0,0,0)))
    obj=object_from('Museum · Brise soleil',[(Vector(p)-base) for p in pts],faces,'Nickel',.014)
    obj.location=coord((-20.99,0,-4.961))
    mod=obj.modifiers.new('Vertical shading array','NODES')
    nodes=bpy.data.node_groups.new('Fin pitch and number','GeometryNodeTree')
    mod.node_group=nodes
    nodes.interface.new_socket(name="Geometry",in_out="INPUT",socket_type="NodeSocketGeometry")
    nodes.interface.new_socket(name="Geometry",in_out="OUTPUT",socket_type="NodeSocketGeometry")
    ni=nodes.nodes.new("NodeGroupInput")
    ni.location=(-420,15)
    line=nodes.nodes.new('GeometryNodeMeshLine')
    line.inputs['Count'].default_value=17
    line.inputs['Offset'].default_value=Vector(coord((0,0,.603)))-base
    line.location=(-420,370)
    inst=nodes.nodes.new("GeometryNodeInstanceOnPoints")
    inst.location=(-120,274)
    real=nodes.nodes.new('GeometryNodeRealizeInstances')
    real.location=(120,274)
    no=nodes.nodes.new('NodeGroupOutput')
    no.location=(380,275)
    for a,b in [(ni.outputs[0],inst.inputs['Instance']),(line.outputs[0],inst.inputs['Points']),
                (inst.outputs[0],real.inputs[0]),(real.outputs[0],no.inputs[0])]:
        nodes.links.new(a,b)
    opposite=obj.copy()
    sc.collection.objects.link(opposite)
    opposite.location=coord((20.99,0,-4.961))
louvres()
for (zone,k,r),(verts,faces) in batches.items():
    obj=object_from(zone+' · '+k,verts,faces,k,r)
    if k=='Shadow':obj['occlusion_only']=True
# Pack continuous, unmirrored charts. Use shelf packing with a four-pixel guard
# band around the triangles for mip dilation and convolution after ray tracing.
def layout(density):
    dims=[(max(3,round(w*d*density)),max(3,round(h*d*density))) for _,_,w,h,_,_,d,_ in fields]
    rows=[]
    placements={}
    for i in sorted(range(len(fields)),key=lambda i:-dims[i][1]):
        width,height=dims[i]
        if width>size-8:return
        for row in rows:
            if row[2]+width+8<=size:break
        else:
            row=[rows[-1][0]+rows[-1][1]+8 if rows else 0,height,0]
            rows.append(row)
        if row[0]+height+8>size:return
        placements[i]=(row[2]+4,row[0]+4,width,height)
        row[2]+=width+8
    return placements
d=18
while not (placements:=layout(d)):d-=.25
print('Atlas',size,len(fields),'charts',d,'texels/m',flush=True)
(out/'charts.json').write_text(json.dumps([[f[0], f[1], *placements[i]] for i,f in enumerate(fields)]))
vertices=[];faces=[];uv0=[];uv1=[];ids=[]
target='Interior walls and decks · '+str(len(fields))+' charts'
geo=bpy.data.meshes.new(target)
for k in sorted({s[1] for s in fields}):geo.materials.append(mats[k])
for index,(z,k,w,h,n,m,den,pts) in enumerate(fields):
    x,y,a,b=placements[index]
    f=len(vertices)
    vertices.extend(pts)
    for j in range(m):
        for i in range(n):
            pos=f+j*(n+1)+i
            faces.append((pos,pos+1,pos+n+2,pos+n+1))
            ids.append(geo.materials.find(k))
            for u,v in [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]:
                uv0.extend((w*u/n,h*v/m))
                uv1.extend(((x+a*u/n)/size,(y+b*v/m)/size))
geo.from_pydata(vertices,[],faces)
geo.polygons.foreach_set('material_index',ids)
for key,uv in [('UVMap',uv0),('Irradiance',uv1)]:
    geo.uv_layers.new(name=key).data.foreach_set('uv',uv)
geo.uv_layers.active_index=1
geo.uv_layers[1].active_render=True
obj=bpy.data.objects.new(target,geo)
sc.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
def camera(title,eye,aim):
    cam=bpy.data.cameras.new(title)
    cam.lens=36
    cam.sensor_width=36
    eye=Vector((eye[0],-eye[2],eye[1]))
    aim=Vector((aim[0],-aim[2],aim[1]))
    capture=bpy.data.objects.new(title,cam)
    sc.collection.objects.link(capture)
    capture.location=eye
    capture.rotation_euler=(aim-eye).to_track_quat('-Z','Y').to_euler()
    return capture
def shot(title,x,y,z,d,t,e):
    e=math.radians(e)
    return camera(title,(x+sin(t)*d*cos(e),y+sin(e)*d,z+cos(t)*d*cos(e)),(x,y,z))
cams=[shot('19 · Exhibition',40.7,1.25,44.16,8.22,-.75,4.7),
      shot('18 · Heritage',-44.72,1.13,28,6.8,-.25,4),
      shot('20 · Rotunda',3,3,7,44,.12,8)]
sc.camera=cams[0]
sc.render.resolution_x=1920
sc.render.resolution_y=1080
sc.render.resolution_percentage=100
sky.inputs[1].default_value=.79
bpy.ops.wm.save_as_mainfile(filepath=str(out/"Ridge.blend"),compress=True)
for o in sc.objects:
    o.select_set(o.type=='MESH' and not o.get('occlusion_only'))
bpy.ops.export_scene.gltf(filepath=str(out/"studio.glb"),use_selection=True,
    export_format='GLB',export_apply=True,export_yup=True,export_materials='EXPORT',export_tangents=False,
    export_texcoords=True,export_normals=True,export_extras=False)
print('Exported',flush=True)
if os.environ.get('NO_BAKE'):sys.exit()
bpy.ops.object.select_all(action='DESELECT')
obj.select_set(True)
bpy.context.view_layer.objects.active=obj
sc.render.bake.margin=3
sc.render.bake.margin_type='EXTEND'
sc.render.bake.use_clear=True
for token in ['LED','Sky']:
    image=bpy.data.images.new(token,width=size,height=size,alpha=True,float_buffer=True)
    image.colorspace_settings.name='Non-Color'
    for m in geo.materials:
        n=m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image=image
        m.node_tree.nodes.active=n
    for o,p in lamps:o.data.energy=p if token=='LED' else 0
    mats['Frost'].node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value=1.5 if token=='LED' else 0
    sky.inputs[1].default_value=0 if token=='LED' else 1.0
    print('Beginning',token,flush=True)
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},uv_layer='Irradiance')
    pixels=np.empty(size*size*4,np.float32)
    image.pixels.foreach_get(pixels)
    pixels=pixels.reshape(size,size,4)
    np.save(out/(token+'.npy'),pixels[::-1])
    print(token,'peak',pixels.max(),'mean',pixels[:,:,:3].mean(),flush=True)
