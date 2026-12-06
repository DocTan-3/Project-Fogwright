import re
from lib import *
import guns2
from guns2 import GM1,GM2,POLY1,POLY2,BLK1,BLK2,AMB
# ---------- TOP-DOWN VIEWS (same x axis as the side views; y=0 is the barrel centreline) ----------
def T(inner): return f'<g transform="translate(0,0)">{inner}</g>'
def top_vanguard(opts=None):
    opts=opts or {}
    gm=grad(GM1,GM2,); pl=grad(POLY1,POLY2); bk=grad(BLK1,BLK2); st=grad('#8a949c','#4a525a')
    o=[rect(6,-15,78,30,pl,3),rect(0,-15,10,30,bk,3),stipple(18,-10,50,20,6),
       rect(60,-5,44,10,bk,2),rect(84,-18,8,36,st,2,2),
       rect(100,-13,128,26,gm,3),hi(104,-11,120),
       rect(150,3,42,8,'#20262b',2,1.6),rect(98,-9,14,18,st,2,1.8),  # ejection port (right) + charging handle
       rect(196,6,12,8,st,2,1.6),                                   # forward assist (right)
       rect(110,-5,112,10,bk,1.5,2),ticks(114,218,-4,4,6,'#9aa4ac',1.4,.5),
       rect(112,-8,16,16,gm,1.5,2),                                   # rear sight
       rect(226,-12,96,24,pl,3),ticks(240,310,-8,8,10,OL,5,.5),hi(228,-10,90),
       rect(318,-7,14,14,gm,2),rect(322,-3,6,6,bk,1.5,1.5),          # gas block, front post
       rect(330,-4,36,8,gm,1.5,2)]
    if not opts.get('muzzle'): o.append(rect(366,-8,24,16,bk,2)+ticks(372,386,-7,7,5,'#8a949c',1.6,.7))
    o.append(rect(206,-12,16,6,AMB,1.5,1.8))
    return ''.join(o)
def top_garrison():
    gm=grad('#7a7f6c','#464b3d'); tn=grad('#9a8d68','#5c5238'); bk=grad(BLK1,BLK2); st=grad('#8a949c','#4a525a')
    return ''.join([rect(26,-13,12,26,bk,2),line(36,-9,104,-9,OL,5.5),line(36,-9,104,-9,'#6f7870',2.4),line(36,9,104,9,OL,5.5),line(36,9,104,9,'#6f7870',2.4),
      rect(98,-14,12,28,st,2,2),rect(110,-14,112,28,gm,4),hi(114,-12,104),
      rect(160,4,34,8,'#20262b',2,1.6),rect(190,8,10,8,st,1.5,1.6),
      rect(132,-6,86,12,bk,2,2),circ(139,0,3,'#0a0c0d',1.2),rect(176,-3,8,6,gm,1,1.2),
      rect(222,-13,86,26,tn,4),ticks(232,300,-9,9,8,OL,4.5,.5),
      rect(222,-3,102,6,st,2,1.8),rect(306,-5,20,10,st,2,1.8),
      rect(306,-4,38,8,gm,1.5,2),rect(342,-9,34,18,bk,2),ticks(350,372,-8,8,8,'#000',2,.55),rect(208,-14,14,6,AMB,1.5,1.8)])
def top_plainsman():
    gm=grad('#80898f','#444c53'); bk=grad(BLK1,BLK2); st=grad('#aab3b9','#5a636a')
    return ''.join([rect(60,-7,130,14,bk,2),rect(56,-10,178,20,gm,4),hi(60,-8,166),
      rect(150,2,40,6,'#20262b',2,1.6),ticks(64,86,-9,9,6,OL,1.8,.7),ticks(204,224,-9,9,6,'#000',1.8,.5),
      rect(60,-4,12,8,bk,1.5,1.8),rect(222,-3,10,6,bk,1.5,1.8),
      rect(228,-7,16,14,st,3,2),circ(240,0,3,'#0a0c0d',1),rect(192,-10,16,4,AMB,1.2,1.5)])
def top_scattergun():
    gm=grad('#6a747c','#363e45'); bk=grad(BLK1,BLK2); st=grad('#8a949c','#4a525a'); wd=grad('#9a5e34','#52301a'); rd=grad('#d6402e','#7a1d14'); cv=grad('#4b5a45','#2b3626')
    o=[rect(14,-14,96,28,wd,3),rect(4,-15,10,30,bk,3),line(20,-6,100,-6,'#2a160b',1,.55),line(20,6,100,6,'#2a160b',1,.55),
       rect(104,-14,110,28,gm,4),hi(108,-12,102),rect(172,3,34,8,'#20262b',2,1.6),   # ejection port (right side)
       rect(110,6,56,10,cv,2,2)]                                                        # side-saddle carrier (same side)
    for i in range(4):
        x=116+i*13; o+=[rect(x,8,10,7,rd,1.5,1.4),rect(x,13,10,3,'#c9a24a',1,1)]
    # pump forend rides UNDER the barrel/mag tube: draw it first so only its wider flanks show from above
    o+=[rect(226,-12,96,24,wd,5,2.6),ticks(236,314,-10,10,9,'#2a160b',2.4,.7),rect(212,-6,156,12,gm,2.2),rect(212,-2,156,4,st,1,1.2),
        rect(210,-13,10,26,bk,2),rect(366,-6,8,12,bk,1.5,2),circ(361,0,2.6,'#d8dde0',1),rect(206,-14,12,5,AMB,1.2,1.5)]
    return ''.join(o)
# ---------- mount markers ----------
MC={'M':'#ff6b6b','O':'#4fc3f7','G':'#9ccc65','B':'#ffb74d'}
def mark(x,y,k,dash=False):
    d=' stroke-dasharray="3 2"' if dash else ''
    return f'<circle cx="{x}" cy="{y}" r="7.5" fill="#0e1215" stroke="{MC[k]}" stroke-width="2"{d}/>'+text(x,y+3.6,k,MC[k],10,'bold','middle')
MOUNTS={ # side (x,y), top (x,y)  per gun
 'vanguard':{'M':((392,76),(392,0)),'O':((166,40),(166,0)),'G':((274,104),(274,0)),'B':((196,134),(196,0))},
 'garrison':{'M':((378,71),(378,0)),'O':((176,24),(176,0)),'G':((264,104),(264,0)),'B':((190,130),(190,0))},
 'plainsman':{'M':((246,62),(246,0)),'O':((140,34),(140,0)),'G':((170,98),(170,0)),'B':((100,146),(100,0))},
 'scattergun':{'M':((372,60),(372,0)),'O':((140,40),(140,0)),'G':((240,96),(240,0)),'B':((262,92),(262,0))}}
def markers(g,view):
    o=[]
    for k,(s,t) in MOUNTS[g].items():
        x,y=(s if view=='side' else t)
        if view=='top' and k in 'GB': 
            o.append(mark(x,y+26 if k=='G' else y-26,k,True))   # G/B sit below the weapon: shown dashed off-axis
        else: o.append(mark(x,y-18 if view=='side' and k=='O' else y,k) if not (view=='side' and k=='O') else mark(x,y-14,k))
    return ''.join(o)
