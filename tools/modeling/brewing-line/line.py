"""Run with Blender --background --factory-startup --python tools/modeling/brewing-line/line.py"""
import bpy,bmesh,math,os
from mathutils import Matrix,Vector
from math import pi,cos,sin
tmp=os.path.abspath('.local/brewing-line-v1')
out=os.path.abspath('output/brewing-line-v1')
for path in [tmp,out]:os.makedirs(path,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
materials=[]
def mat(name,hex,metal=0,rough=.46):
    m=bpy.data.materials.new(name)
    m.diffuse_color=tuple((n/255)**2.2 for n in bytes.fromhex(hex))+(1,)
    m.metallic=metal
    m.roughness=rough
    materials.append(m)
    return len(materials)-1
white=mat('Pearl','edf3f4',.25)
steel=mat('Brushed steel','a4b6c2',.52,.34)
iron=mat('Gunmetal','415768',.44)
ink=mat('Rubber','1b3044')
jade=mat('Enamel','00978c',.2)
deep=mat('Deep teal','096668',.26)
blue=mat('Motors','31659b',.25)
yellow=mat('Bridge gold','ffb222',.25)
orange=mat('Amber','df6e19',.26)
red=mat('Indicator','e12c38')
mash=mat('Grain','b77742')
pit=mat('Pit clay','714b3b')
floor=mat('Deck','cedde4',.08)
pad=mat('Work zones','a9c3cb')
black=mat('Channel','293740')
def group(name,x=0,z=0,h=0):
    global bm,origin,label
    bm=bmesh.new();origin=Vector((x,-z,h));label=name
def end(bevel=.024):
    me=bpy.data.meshes.new(label)
    bm.to_mesh(me);bm.free()
    obj=bpy.data.objects.new(label,me)
    scene.collection.objects.link(obj)
    for m in materials:me.materials.append(m)
    obj.location=origin
    if bevel:
        m=obj.modifiers.new('Edge highlights','BEVEL')
        m.width=bevel;m.segments=1;m.limit_method='ANGLE';m.angle_limit=.65
        m.use_clamp_overlap=False
    return obj
def geom(kind,x,z,h,w,d,l,c,rot=None,top=1,n=16):
    pos=Vector((x,-z,h))-origin
    tr=Matrix.Translation(pos) @ (rot or Matrix.Identity(4)) @ Matrix.Diagonal((w,d,l,1))
    if kind:vs=bmesh.ops.create_cone(bm,cap_ends=True,cap_tris=False,segments=n,radius1=.5,radius2=top*.5,depth=1,matrix=tr)['verts']
    else:vs=bmesh.ops.create_cube(bm,size=1,matrix=tr)['verts']
    for v in vs:
        for f in v.link_faces:f.material_index=c
def box(x,z,h,w,d,l,c,rot=None):geom(False,x,z,h,w,d,l,c,rot)
def cyl(x,z,h,w,l,c,axis='Z',top=1,n=16):
    geom(True,x,z,h,w,w,l,c,{'X':Matrix.Rotation(pi/2,4,'Y'),'Y':Matrix.Rotation(pi/2,4,'X')}.get(axis),top,n)
def rod(x,z,h,a,b,y,r,c):
    v=Vector((a-x,z-b,y-h))
    geom(True,(x+a)/2,(z+b)/2,(h+y)/2,r,r,v.length,c,v.to_track_quat('Z','Y').to_matrix().to_4x4(),n=8)
def motor(x,z,h,s=1):
    cyl(x,z,h,.39*s,.68*s,blue,'X')
    for i in range(6):cyl(x+(i-2.5)*.095*s,z,h,.44*s,.042*s,blue,'X')
    cyl(x+.36*s,z,h,.38*s,.09*s,ink,'X')
    box(x,z,h+.22*s,.31*s,.24*s,.14*s,blue)
def legs(x,z,w,d,h):
    for i in [-1,1]:
        for j in [-1,1]:
            a,b=x+i*w*.5,z+j*d*.5
            box(a,b,h/2,.15,.15,h,iron)
            box(a,b,.085,.33,.33,.17,steel)
def rails(x1,x2,z,y=0):
    for j in [-.68,.68]:
        box((x1+x2)/2,z+j,y+.1,x2-x1,.18,.2,iron)
        box((x1+x2)/2,z+j,y+.22,x2-x1,.12,.06,white)
    for i in range(math.ceil(x2-x1)):
        box(x1+i+.3,z,y+.05,.11,1.75,.1,steel)
def conveyor(x,z,y,w,d):
    legs(x,z,w-.34,d-.28,y)
    box(x,z,y,w,d,.34,steel)
    box(x,z,y+.18,w-.06,d-.1,.09,black)
    for j in [-1,1]:
        box(x,z+j*d/2,y+.21,w,.1,.37,white)
        box(x,z+j*d/2,y,w,.08,.085,deep)
    for i in range(int(w/.26)):cyl(x-w/2+.15+i*.26,z,y+.23,.135,d-.16,steel,'Y',n=8)
    motor(x-w/2+.4,z+d/2+.18,y,.8)
def bucket(x,z,y,w=1.47,d=1.52,full=True):
    box(x,z,y+.08,w,d,.16,iron)
    for j in [-1,1]:
        box(x+j*(w*.5-.096),z,y+.56,.08,d-.16,.99,white,Matrix.Rotation(.15*j,4,'Y'))
        box(x,z+j*(d*.5-.096),y+.56,w-.13,.08,.99,steel,Matrix.Rotation(.15*j,4,'X'))
        box(x,z+j*d/2,y+1.04,w+.1,.115,.13,iron)
        box(x+j*w/2,z,y+1.04,.115,d+.1,.13,iron)
        for i in [-1,1]:box(x+i*w*.27,z+j*(d*.5-.06),y+.56,.09,.085,.91,white,Matrix.Rotation(.15*j,4,'X'))
    if full:box(x,z,y+.84,w-.18,d-.18,.11,mash)
def car(name,x,z,double=False,y=0):
    group(name,x,z,y)
    w=3.32 if double else 1.86
    box(x,z,y+.5,w,1.82,.5,jade)
    for i in [-1,1]:
        box(x,z+i*.92,y+.55,w,.06,.17,yellow)
        for j in [-1,1]:
            cyl(x+j*(w/2-.25),z+i*.69,y+.43,.41,.23,ink,'Y')
            box(x+j*(w/2-.16),z+i*.95,y+.52,.12,.06,.12,red)
    for j in ([-.8,.8] if double else [0]):bucket(x+j,z,y+.77,full=j<=0)
    end(.014)
def tower(name,x,z):
    group(name,x,z)
    top=5.72 if name=='LiftMix' else 10.12
    for i in [-1,1]:
        for j in [-1,1]:
            box(x+i*1.17,z+j*1.12,top/2,.22,.21,top,deep)
            box(x+i*1.17,z+j*1.12,.16,.46,.46,.32,iron)
            box(x+i*1.045,z+j*1.05,top/2,.07,.11,top,steel)
        for h in [.42,3.65,top-.16]:
            box(x+1.17*i,z,h,.19,2.3,.19,jade)
            box(x,z+1.12*i,h,2.44,.2,.21,jade)
        cyl(x+i*.68,z,top+.04,.48,1.35,steel,'Y')
        for j in [-.47,.47]:cyl(x+i*.68,z+j,top+.04,.54,.1,ink,'Y')
    box(x,z,top-.17,2.5,2.4,.17,steel)
    motor(x,z+.55,top+.26,1.45)
    for j in range(int(top/.53)-1):box(x-1.25,z,j*.53+.54,.08,1.05,.07,iron)
    for j in [-1,1]:box(x-1.25,z+j*.5,top/2,.07,.07,top-.2,iron)
    end(.017)
    group(name+'Car',x,z)
    box(x,z,.81,2,2,.26,yellow)
    bucket(x,z,.95,1.75,1.75)
    end(.015)
# Assemble the industrial deck. Axis z runs from the common equipment face to the pits.
def shift(names,dx,dz):
    for name in names.split():
        obj=bpy.data.objects[name];obj.location.x+=dx;obj.location.y-=dz
def copyset(names,suffix,dx,dz):
    for name in names.split():
        obj=bpy.data.objects[name].copy();scene.collection.objects.link(obj)
        obj.name=name+suffix;obj.location.x+=dx;obj.location.y-=dz
group('Foundation')
box(0,9.85,-.5,48,54.3,.66,iron)
box(0,9.85,-.15,47.86,54.2,.3,floor)
for x,z,w,d in [(0,-10,46,7.5),(8.5,-3,27,7.4),(-13,-1,17,6),(0,11.46,46,7.5)]:
    box(x,z,.015,w,d,.03,pad)
for x in range(-22,23,2):box(x,0,.006,.015,31,.012,white)
for z in range(-14,16,2):box(0,z,.006,47,.016,.012,white)
for z in [-15.4,14.99,36.5]:
    box(0,z,.021,47,.07,.04,white)
    for i in range(23):box(i*2-22,z-.3,.021,.85,.11,.04,yellow)
for x in [-23.8,-8,8,23.8]:box(x,26,.021,.12,21,.04,white)
end(0)
for k,x in enumerate([-16,0,16]):
    z=6.08
    group('Scale'+str(k),x,z)
    legs(x,z,2.84,2.18,2.55)
    conveyor(x,z,.78,3.36,2.21)
    bucket(x,z,2.16,3.27,2.46)
    for j in [-1,1]:
        box(x,z+j*1.1,2.03,3.12,.22,.22,jade)
        box(x+j*1.25,z+1.2,1.68,.18,.16,.8,steel)
    motor(x+1.47,z,1.6)
    box(x,z+1.32,1.55,1.15,.13,.55,iron)
    box(x,z+1.4,1.55,.89,.04,.32,jade)
    end(.014)
group('Rails')
rails(-22.8,22.8,11.65)
rails(-22.8,22.8,9.04)
rails(-11.55,-7.3,-10)
rails(-4.52,20.6,-1.45)
for x in [-16,0,16]:
    for z in [7.72,10.35,12.83]:
        box(x,z,.06,3,.095,.073,yellow)
end(.014)
# Single and double decks each carry their own independent buckets and roller bed.
def transfer(name,x,z,count,c):
    group(name,x,z)
    width=2.37*count+.22
    box(x,z,.47,width,2.05,.45,iron)
    box(x,z,.71,width,2.1,.25,c)
    for side in [-1,1]:
        for sign in [-1,1]:
            cyl(x+sign*(width/2-.39),z+side*.7,.44,.42,.28,ink,'Y')
            box(x+sign*(width/2-.21),z+side*1.06,.56,.19,.07,.18,red)
        box(x,z+side*1.044,.4,width-.07,.08,.17,yellow)
        for i in range(count*6):box(x-width*.5+.2+i*.388,z+side*1.09,.408,.12,.03,.16,ink,Matrix.Rotation(-.39,4,'Y'))
    for i in range(count):
        a=x+(i-(count-1)/2)*2.37
        for j in range(9):cyl(a, z-.86+.21*j,.9,.125,2.06,steel,'X',n=8)
        bucket(a,z,.98,1.85,1.71,True)
        for s in [-1,1]:
            box(a+s*1.035,z,.99,.095,2.05,.32,c)
            for j in [-.78,.78]:box(a+s*1.035,z+j,1.15,.12,.18,.39,yellow)
        box(a,z+.8,1.57,.65,.052,.38,c)
    motor(x+width/2-.4,z,.8,.7)
    end(.012)
transfer('Single',-11,11.65,1,blue)
transfer('Double',6,9.04,2,jade)
# Shared transverse handling and the hoists.
group('Chain',-21.55,-1.23)
conveyor(-21.55,-1.23,.87,17.88,1.78)
end(.015).rotation_euler.z=pi/2
group('Buffers')
conveyor(-19.32,-10,.76,2.39,1.85)
end(.014)
# Perpendicular to RGV travel. Match the double-deck centre distance, empty end facing +Z.
for j,x in enumerate([-19.34,-11.185,-8.815,8.815,11.185,19.34]):
    z=5.79
    group('Buffer'+str(j),x,z)
    conveyor(x,z,.68,3.94,1.97)
    bucket(x+.99,z,.98,1.85,1.71,False)
    end(.014).rotation_euler.z=-pi/2
tower('LiftMix',-17,-10)
tower('LiftSteam',-6,-5.95)
tower('LiftOut',-6,-1.45)
car('MixRGV',-9.55,-10,True)
# Two cars share a through track. The side rails leave the whole discharge path open.
for k,(x,j) in enumerate([(-3.4,-1),(15,1)],1):
    name='Upper'+str(k)
    y=8.55; z=-5.95
    group(name+'Track',8.31,z+j*1.31,y)
    box(8.31,z+j*1.31,y-.15,25.8,.29,.3,iron)
    box(8.31,z+j*1.31,y+.055,25.8,.15,.11,steel)
    for a in [-4.35,4.27,12.82,21.4]:
        box(a,z+j*1.31,7.9,.32,.36,1.27,deep)
    end(.012)
    group(name,x,z,y)
    for s in [-1,1]:
        box(x,z+s*1.31,y+.42,2.56,.32,.32,jade)
        box(x,z+s*1.48,y+.48,2.55,.05,.1,yellow)
        for a in [-.91,.91]:cyl(x+a,z+s*1.31,y+.31,.41,.24,ink,'Y')
        box(x+s*1.09,z,y+.46,.23,2.61,.26,jade)
        box(x+s*1.09,z,y+.92,.18,.22,.91,deep)
        cyl(x+s*1.04,z,y+1.36,.34,.38,yellow,'X')
        for d in [-1,1]:rod(x+s*1.09,z+d*1.11,y+.51,x+s*1.09,z,y+1.33,.085,iron)
    motor(x+1.54,z,y+1.36,.86)
    end(.012)
    for grain in [False,True]:
        group(name+('Load' if grain else 'Skip'),x,z,y+1.36)
        if grain:box(x,z,y+1.66,1.27,1.32,.1,mash)
        else:
            bucket(x,z,y+.82,1.47,1.52,False)
            for side in [-1,1]:cyl(x+.82*side,z,y+1.36,.16,.35,iron,'X')
        end(.012)
for j,x in enumerate([0,8.55,17.1]):
    z=-5.95
    group('Intake'+str(j),x,z,7.86)
    # Bottom throat centred over the feeder's chain, with the top open to both RGVs.
    for side in [-1,1]:
        for a in [-1,1]:
            box(x+side*.95,z+a*.95,7.97,.09,.62,.13,deep)
        box(x+side*.62,z,8.24,.08,1.58,1.13,steel,Matrix.Rotation(side*.68,4,'Y'))
        box(x,z+side*.63,8.24,1.72,.08,1.06,steel,Matrix.Rotation(side*.51,4,'X'))
        box(x+side*.98,z,8.68,.09,1.85,.12,jade)
        box(x,z+side*.89,8.68,2,.09,.12,jade)
    end(.012)

car('Catch',12,-1.45)


group('Mixer',-2.27,-5)
legs(-2.27,-5,2.75,2.53,2.6)
conveyor(-2.27,-5,.65,3.5,1.63)
for i in [-1,1]:
    box(-2.27+i*1.38,-5,2.33,.33,2.8,.45,deep)
    cyl(-2.27+i*1.4,-5,2.79,.7,.49,iron,'X')
motor(-.86,-4.25,2.93)
end(.018)
group('Drum',-2.27,-5,2.78)
cyl(-2.27,-5,2.78,2.25,2.37,steel,'X',n=32)
for i in [-1,1]:
    cyl(-2.27+i*.93,-5,2.78,2.35,.18,jade,'X',n=32)
    cyl(-2.27+i*1.2,-5,2.78,1.43,.13,white,'X')
box(-2.27,-5,3.87,1.25,1,.26,iron)
end()
shift('Mixer Drum',-11.5,-5)
# Lift the pot deck and preserve the robot base offset. Keep clearance for the receiving car.
group('MixLink',-9.55,-7.57)
conveyor(-9.55,-7.57,.47,3.05,1.81)
end(.01).rotation_euler.z=-pi/2
group('Platform',16,0)
# Open access walkway across the fronts of the pots, over the receiving rail.
for x in [12.12,19.93]:
    for z in [2.48,4.48]:box(x,z,1.18,.13,.13,2.36,steel)
    box(x,3.48,2.3,.19,2.17,.22,iron)
box(16,3.54,2.44,8.42,1.03,.15,iron)
box(16,3.54,2.535,8.42,1.01,.06,steel)
for j in range(9):
    box(12+j,4.04,3.01,.06,.06,.98,steel)
for h in [2.93,3.48]:box(16,4.04,h,8.45,.07,.075,white)
for x in [12.4,19.6]:box(x,2.71,2.21,.93,.88,.15,steel)
for i in range(7):
    x=12.52+i*1.15
    box(x,-3.08,2.56,.06,.07,1.1,steel)
for h in [2.6,3.08]:box(16,-3.08,h,7,.07,.07,white)
legs(16,-.39,8.45,5.45,1.87)
box(16,-.39,1.91,8.82,5.81,.25,steel)
box(16,.01,2.31,1.85,1.9,.61,iron)
for j in [-1,1]:
    for q in range(9):box(16+j*4.33,-2.96+q*.64,2.57,.07,.07,1.05,yellow)
    for h in [2.51,3.08]:box(16+j*4.33,-.38,h,.09,5.34,.08,yellow)
    box(16+j*.79,-2.49,3.39,.09,.09,2.78,steel)
    cyl(16+j*2.1,-.79,2.02,2.67,.21,deep,n=32)
end(.016)
shift('Platform',-16,-5)
bpy.data.objects['Platform'].location.z+=1.3
group('Footings')
for x in [0,8.55,17.1]:
    for a in [-4.225,4.225]:
        for z in [-8.115,-2.665]:box(x+a,z,.65,.19,.19,1.3,iron)
    for a in [-3.88,3.93]:
        for z in [-2.52,-.52]:box(x+a,z,.65,.14,.14,1.3,steel)
end(.012)
copyset('Platform','B',8.55,0)
copyset('Platform','C',17.1,0)
group('Columns')
for x in [-4.35,4.27,12.82,21.4]:
    for z in [-9.34,-2.58]:
        box(x,z,3.72,.37,.38,7.44,white)
        box(x,z,.55,.5,.51,1.1,steel)
        box(x,z,7.31,.64,.58,.33,steel)
    box(x,-5.96,7.23,.31,7.4,.34,deep)
end(.012)
group('Gallery')
for z in [-9.35,-2.56]:
    for h in [8.32,8.84]:box(8.55,z,h,26,.07,.08,steel)
    for j in range(23):
        box(-4+j*1.16,z,8.26,.072,.07,1.17,steel)
        box(-4+j*1.16,z,7.1,.085,.08,1.36,iron,Matrix.Rotation((1 if j%2 else -1)*.98,4,'Y'))
    box(8.55,z,7.61,26,.7,.16,iron)
    box(8.55,z,6.72,26,.1,.12,iron)
# Third-floor cross transfer from the lift to the two upper rails
box(-6,-5.95,7.89,2.21,5.86,.25,steel)
for i in range(22):cyl(-6,-8.65+i*.25,8.08,.17,1.93,iron,'X',n=8)
for x in [-4.35,4.27,12.82,21.4]:
    for z in [-9.34,-2.58]:box(x,z,3.24,.72,.68,.24,jade)
end(.012)
# Shared waste belt follows the workshop gallery. It continues into adjacent bays.
# The raw-material RGV and the waste belt occupy different decks of the same link.
group('WasteBelt',0,-13.7,4.58)
for x in [-22,-15,-8,-1,6,13,20]:
    legs(x,-13.7,.45,2.4,4.28)
for side in [-1,1]:
    box(0,-13.7+side*.99,4.32,48,.19,.44,iron)
    box(0,-13.7+side*.91,4.74,48,.1,.39,orange)
for i in range(48):cyl(-23.5+i,-13.7,4.4,.28,2,steel,'Y',n=8)
box(0,-13.7,4.56,48,1.78,.09,ink)
for j in range(12):
    x=-22+4*j
    for d in [-1,1]:box(x,-13.7+d*.19,4.624,.68,.1,.03,yellow,Matrix.Rotation(.63*d,4,'Z'))
end(.009)
group('RawGallery',0,-12.11,7.7)
for h in [3.32,7.7]:
    box(0,-15.75,h-.11,48,2.62,.22,iron)
    for k in [-1,1]:
        for i in range(32):box(-23.6+i*1.5,-15.75+k*1.29,h+.48,.06,.06,.96,steel)
        for dh in [.55,.96]:box(0,-15.75+k*1.29,h+dh,48,.065,.065,steel)
for a,b in [(-16.8,14.4),(8.15,31.7)]:box(a,-12.56,7.59,b,3.76,.22,iron)
box(0,-12.56,3.21,48,3.76,.22,iron)
for a,h in [(8.77,3.32),(16.78,7.7)]:box(a,-10.58,h-.095,1.22,.39,.19,steel)
rails(-24,24,-15.75,7.7)
for x in [-22,-15,-6,1,7,13,19,23]:
    for z in [-16.95,-10.67]:box(x,z,3.78,.16,.16,7.56,steel)
# Stairs between platforms, clear of the raw-material track.
for i in range(24):
    a=9.5+i*.28
    box(a,-10.02,3.32+(i+1)*4.38/24-.055,.285,1.07,.11,steel)
    if i%3==0:box(a,-9.5,3.86+(i+1)*4.38/24,.055,.055,1.08,iron)
rod(9.46,-9.5,4.54,16.08,-9.5,8.83,.076,yellow)
for a,h in [(8.77,3.32),(16.78,7.7)]:box(a,-10.02,h-.095,1.22,1.2,.19,steel)
end(.009)
group('RawRGV',10,-15.75,7.7)
box(10,-15.75,8.18,4.18,1.84,.47,blue)
for a in [9.05,10.95]:
    bucket(a,-15.75,8.42,1.78,1.58,False)
    box(a,-15.75,9.28,1.59,1.4,.13,mash if a<10 else white)
    for s in [-1,1]:cyl(a,-15.75+s*.68,8.11,.38,.22,ink,'Y')
end(.012)
# Enclosed drop from the third-floor scraper through the slab opening to the belt.
group('WasteChute',-8.65,-13.7,6.48)
for s in [-1,1]:
    box(-8.65+s*.69,-13.7,6.57,.085,1.25,3.18,steel)
    for h in [5.14,6.72,8.11]:box(-8.65,-13.7+s*.62,h,1.43,.09,.115,orange)
end(.009)
# The brewing auxiliary rooms occupy levels 2 and 3 beyond the equipment area.
# Ground level below is open. The scraper crosses the boundary, not the belt.
shift('WasteBelt RawGallery RawRGV WasteChute',0,-7.55)
group('Auxiliary',0,-21.25)
box(0,-21.25,-.5,48,7.9,.66,iron)
box(0,-21.25,-.15,47.86,7.9,.3,floor)
for a in [-23.7,-15.8,-5.5,3,12,21,23.7]:
    for z in [-24.72,-18.35]:
        box(a,z,5.12,.23,.26,10.24,white)
        box(a,z,.33,.41,.4,.66,iron)
        for h in [3.12,7.46]:box(a,z,h,.38,.4,.34,steel)
for z in [-24.72,-18.35]:
    for h in [3.13,7.44,10.26]:
        for a,b in [(-16.8,14.4),(8.15,31.7)] if h==7.44 else [(0,48)]:
            box(a,z,h,b,.23,.19,deep)
    for h in [3.91,4.35,8.21,8.64]:
        if z<-20:continue
        for a,b in [(-16.8,14.4),(-.1,15.2),(20.95,6.1)]:
            box(a,z,h,b,.075,.07,steel)
            if h in [3.91,8.21]:
                for j in range(int(b/1.24)):box(a-b/2+.4+j*1.24,z,h-.11,.07,.06,1,steel)
end(.01)
group('Scraper',-8.65,-11.295,8.54)
for x in [-9.42,-7.88]:
    box(x,-11.295,8.58,.13,19.95,.68,orange)
    for z in [-2.65,-4.62,-9.8,-15.64]:box(x,z,4.13,.12,.13,8.26,iron)
box(-8.65,-11.015,8.32,1.47,19.33,.13,steel)
for j in range(26):box(-8.65,-1.67-j*.766,8.59,1.46,.12,.38,iron)
for z in [-21.04,-1.57]:cyl(-8.65,z,8.59,.48,1.56,iron,'X')
motor(-9.69,-21.04,8.59)
box(-7.36,-1.45,8.74,2.38,1.51,.2,steel)
for s in [-1,1]:
    box(-7.36,-1.45+s*.74,8.94,2.38,.1,.49,orange)

end(.014)

group('CoolingFeeder',0,1.58)
conveyor(0,1.58,1.71,10.65,1.62)
for a in [-4.2,4.2]:bucket(a,1.58,2.02,1.77,1.59)
end(.014)
for i,x in enumerate([-4.2,4.2]):
    group('Cooler'+str(i),x,4.94)
    # Open steel troughs with transverse flights and under-deck blowers.
    legs(x,4.94,2.89,4.84,1.67)
    box(x,4.94,1.68,3.12,5.28,.28,iron)
    box(x,4.94,1.88,2.98,5.21,.19,mash)
    for k in [-1,1]:
        box(x+1.56*k,4.94,1.98,.095,5.31,.7,steel)
        box(x+1.56*k,4.94,2.33,.15,5.39,.08,white)
        for j in range(6):
            box(x+1.64*k,2.48+j*.93,1.91,.11,.12,.61,iron)
    for j in range(10):box(x,2.44+j*.55,1.99,3.04,.064,.26,steel)
    for k in [-1,1]:
        for j in range(3):
            z=3.25+j*1.68
            cyl(x+k*.83,z,.94,1.14,.91,steel,'X',n=24)
            cyl(x+k*1.33,z,.94,.96,.11,ink,'X',n=24)
            cyl(x+k*1.47,z,.94,.26,.22,steel,'X')
    end(.012)
    for k in [-1,1]:
        for j in range(3):
            a=x+k*1.4;z=3.25+j*1.68
            group('Fan'+str(i*6+(3 if k==1 else 0)+j),a,z,.94)
            for n in range(6):
                angle=n*pi/3
                box(a,z-.26*cos(angle),.94+.26*sin(angle),.05,.32,.09,steel,Matrix.Rotation(angle+.21,4,'X'))
            end(.008)


# Export only original machinery. The browser loads the project's calibrated cell separately.
bpy.ops.export_scene.gltf(filepath=os.path.join(tmp,'line.glb'),export_format='GLB',export_apply=True,export_yup=True,export_extras=False)
bpy.ops.import_scene.gltf(filepath=os.path.join(tmp,'cell.glb'))
line=bpy.data.collections.new('A1 - 3 bays')
scene.collection.children.link(line)
for o in list(scene.objects):
    for col in list(o.users_collection):col.objects.unlink(o)
    line.objects.link(o)
for i in range(1,5):
    inst=bpy.data.objects.new('A'+str(i+1)+' - 3 bays',None)
    inst.instance_type='COLLECTION';inst.instance_collection=line
    inst.location.x=i*49
    scene.collection.objects.link(inst)
def aim(obj,point):
    obj.rotation_euler=(Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(122,-95,105))
cam=bpy.context.object
aim(cam,(98,-10,2));cam.data.type='ORTHO';cam.data.ortho_scale=267
scene.camera=cam
scene.world=bpy.data.worlds.new('Sky')
scene.world.color=(.5,.55,.61)
bpy.ops.object.light_add(type='SUN',location=(-11,-5,20))
sun=bpy.context.object;aim(sun,(0,0,0));sun.data.energy=2.4;sun.data.angle=.2
scene.render.engine='CYCLES';scene.cycles.samples=12
scene.render.resolution_x=1600;scene.render.resolution_y=900
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        v=area.spaces.active
        v.region_3d.view_perspective='CAMERA'
        v.shading.color_type='MATERIAL';v.shading.show_cavity=True
        v.overlay.show_overlays=False
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,'brewing-line.blend'),compress=True)
