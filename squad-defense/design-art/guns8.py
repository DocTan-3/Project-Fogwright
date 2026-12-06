# Marshal (revolver) + Doorkicker (side-by-side coach gun), drawn from real-gun layout (Colt Python / S&W 686; Stoeger-type coach gun)
from lib import *
AMB='#e0b234'
GM=('#6a747c','#363e45'); BK=('#3c434a','#20262b'); ST=('#8a949c','#4a525a')
def G(c): return grad(*c)
def marshal_side():
    gm,bk,st=G(GM),G(BK),G(ST); wd=grad('#9a5e34','#52301a'); cy=grad('#9aa4ac','#555e66')
    o=[poly('52,54 122,50 126,94 108,98 80,98 58,92',gm),                                   # frame
       poly('58,92 100,92 90,146 46,142',wd),stipple_poly('58,92 100,92 90,146 46,142'),rect(44,142,48,7,bk,2,2),   # raked grip + butt cap
       rect(96,38,68,9,gm,2),rect(100,31,12,7,bk,1.5,1.6),                                   # top strap + adjustable rear sight
       rect(112,46,48,42,cy,6,2.6),''.join(rect(120+i*13,52,7,30,'#161b1f',3,1.6) for i in range(3)),rect(156,48,7,38,bk,2,1.8),   # fluted cylinder + chamber face
       rect(150,84,22,9,bk,2,1.8),                                                           # crane/yoke (cylinder swings out to the LEFT side)
       rect(162,52,98,12,gm,2.2),rect(162,45,98,6,bk,1.5,1.6),ticks(166,256,46,50,12,'#9aa4ac',1,.5),    # barrel + vent rib
       rect(162,64,78,16,gm,3),hi(164,66,74),rect(238,70,8,6,st,1.5,1.4),                      # full underlug shroud hiding the ejector rod, rod tip
       rect(256,48,9,22,bk,2),poly('242,46 256,40 256,46',bk),                              # muzzle + front sight ramp
       path('M54 54 L70 34 L80 38 L72 58 Z',gm,2.4),circ(62,56,2.4,st,1),                    # hammer with spur
       rect(104,98,0,0,bk),path('M84 98 q0 22 22 22 q20 0 20 -22',sw=6),path('M84 98 q0 22 22 22 q20 0 20 -22',stroke='#8b959c',sw=3),
       path('M104 98 Q99.5 105 104 112',sw=6.4),path('M104 98 Q99.5 105 104 112',stroke='#cfd5d9',sw=3.2),                                       # trigger hangs inside the guard
       text(70,80,'RV50',AMB,7,'bold','start',True),rect(168,40,24,4,AMB,1.2,1.5),scratch((120,50,160,50),(70,60,110,60),(170,58,230,58))]
    return ''.join(o)
def marshal_top():
    gm,bk,st=G(GM),G(BK),G(ST); cy=grad('#9aa4ac','#555e66')
    return ''.join([rect(44,-9,80,18,gm,4),rect(112,-14,48,28,cy,7,2.6),''.join(rect(120+i*13,-10,7,20,'#161b1f',3,1.6) for i in range(3)),rect(156,-14,7,28,bk,2,1.8),
       rect(150,-21,22,9,bk,2,1.8),                                                           # crane stub on the shooter's LEFT (-y)
       rect(162,-6,98,12,gm,2.2),rect(162,-3,98,6,bk,1.5,1.6),rect(238,6,22,4,st,1.2,1.2),rect(256,-9,9,18,bk,2),circ(251,0,2,st,.8),
       rect(52,-4,26,8,gm,2,2),rect(100,-5,12,10,bk,1.5,1.6),rect(168,-13,24,5,AMB,1.2,1.5)])
def doorkicker_side():
    gm,bk,st=G(GM),G(BK),G(ST); wd=grad('#8a5a34','#4a2c18')
    o=[poly('26,74 98,66 128,68 128,100 98,100 62,110 26,102',wd),rect(16,70,12,34,bk,3),path('M34 82 q30 -6 78 -8',sw=1,stroke='#2a160b',extra='opacity=".6"'),   # short stock + pad
       poly('98,96 128,96 118,134 90,130',wd),''.join(line(98+i*0,102+i*8,126-i*3,102+i*8,'#2a160b',1,.5) for i in range(4)),   # pistol grip with checkering
       rect(126,60,72,38,gm,4),hi(130,62,64),                                                # receiver (action)
       rect(116,57,14,5,st,1.5,1.5),                                                        # top safety slide
       path('M138 60 q12 -16 30 -12',sw=7),path('M138 60 q12 -16 30 -12',stroke='#aab3b9',sw=4),     # TOP LEVER over the tang
       circ(194,96,6,st,2),circ(194,96,2,'#0a0c0d',.4),                                      # hinge pin
       rect(196,56,140,30,gm,3),hi(198,58,136),rect(196,50,140,6,bk,1.5,1.6),               # barrels (near one shown) + mid rib/top rib
       poly('196,84 224,84 224,92 204,94',bk),                                              # barrel lug into the hinge
       rect(222,84,70,18,wd,5,2.4),''.join(line(230+i*8,87,230+i*8,99,'#2a160b',1,.5) for i in range(7)),rect(290,86,8,14,st,1.5,1.6),   # forend + latch
       rect(330,52,12,38,bk,2.4),''.join(f'<polygon points="342,{54+i*8} 350,{58+i*8} 342,{62+i*8}" fill="#8a949c" stroke="{OL}" stroke-width="1.6"/>' for i in range(4)),   # serrated breaching crown
       rect(322,44,6,8,bk,1.2,1.4),                                                          # front bead
       path('M132 100 q0 24 24 24 q26 0 26 -24',sw=6),path('M132 100 q0 24 24 24 q26 0 26 -24',stroke='#8b959c',sw=3),
       path('M157 100 Q152.5 107 157 114',sw=6.4),path('M157 100 Q152.5 107 157 114',stroke='#cfd5d9',sw=3.2),   # ONE trigger (Doc: every gun has exactly one)
       text(134,90,'SG8',AMB,7,'bold','start',True),rect(176,98,12,4,AMB,1.2,1.5),scratch((130,62,180,62),(240,60,320,60))]
    return ''.join(o)
def doorkicker_top():
    gm,bk,st=G(GM),G(BK),G(ST); wd=grad('#8a5a34','#4a2c18')
    return ''.join([rect(26,-12,102,24,wd,3),rect(16,-14,12,28,bk,3),rect(126,-14,72,28,gm,4),hi(130,-12,64),
       rect(138,-3,30,6,st,1.5,1.4),rect(116,-6,14,4,st,1.2,1.2),circ(194,0,0,'none'),
       rect(222,-16,70,32,wd,5,2.4),                                                          # forend UNDER the barrels: drawn first, flanks peek out
       rect(196,-14,140,13,gm,3),rect(196,1,140,13,gm,3),rect(196,-2,140,4,bk,1),rect(290,-8,8,16,st,1.5,1.6),
       rect(330,-17,12,34,bk,2.4),''.join(f'<polygon points="342,{-15+i*8} 350,{-11+i*8} 342,{-7+i*8}" fill="#8a949c" stroke="{OL}" stroke-width="1.6"/>' for i in range(4)),rect(176,-14,12,5,AMB,1.2,1.5)])
