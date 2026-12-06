from lib import *
import guns3, guns4
from guns2 import AMB
from guns4 import G,GM,BK,ST,card,lab
CY='#59e3ff'
def glow(x,y,w,h,r=2): return f'<rect x="{x-3}" y="{y-3}" width="{w+6}" height="{h+6}" rx="{r+2}" fill="{CY}" opacity=".22"/><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{CY}"/><rect x="{x+1}" y="{y+h*.2}" width="{w-2}" height="{h*.3}" fill="#eafcff" opacity=".85"/>'
def saber_side():
    st,bk=G(ST),G(BK); sp=grad('#9aa6ae','#4a545b'); pl=grad('#2c3238','#14181b')
    o=[poly('150,56 346,56 392,68 392,76 346,80 150,80',sp,2.8),                       # spine + angular tip
       hi(154,58,190,1.6,.4),line(150,68,388,68,'#1a2026',1.4,.8),
       ''.join(rect(176+i*44,60,26,5,'#0a1216',1.5,1.4)+f'<rect x="{179+i*44}" y="61.5" width="20" height="2" fill="{CY}"/>' for i in range(4)),   # emitter slots along the spine
       glow(158,74,228,5,2.5),                                                              # glowing energy edge along the cutting side
       poly('124,38 146,46 146,90 124,98 112,68',st,2.8),glow(128,50,5,36,2),circ(138,68,0,'none'),      # swept guard with light strip
       rect(62,58,64,22,pl,5,2.6),''.join(line(70+i*10,58,66+i*10,80,'#3a444c',2.2,.9) for i in range(6)),rect(84,62,22,14,'#0a1216',3,1.8),rect(87,65,16,8,CY,2,1),   # polymer grip + power-cell window
       poly('40,70 48,56 60,56 68,70 60,84 48,84',st,2.6),circ(54,70,5,CY,1.6),
       text(300,52,'SW30',AMB,8,'bold','start',True)]
    return ''.join(o)
def saber_top():
    st,bk=G(ST),G(BK); sp=grad('#9aa6ae','#4a545b'); pl=grad('#2c3238','#14181b')
    o=[poly('150,-5 346,-5 392,-1 392,1 346,5 150,5',sp,2.4),
       f'<rect x="154" y="-9" width="226" height="3" fill="{CY}" opacity=".4"/><rect x="154" y="6" width="226" height="3" fill="{CY}" opacity=".4"/>',
       poly('124,-26 146,-20 146,20 124,26 114,0',st,2.8),rect(62,-9,64,18,pl,5,2.6),poly('40,0 48,-12 60,-12 68,0 60,12 48,12',st,2.6),circ(54,0,5,CY,1.6)]
    return ''.join(o)
def doorkicker_side():
    gm,bk,st=G(GM),G(BK),G(ST); wd=grad('#8a5a34','#4a2c18')
    o=[poly('30,72 96,66 130,66 130,98 96,100 60,108 30,100',wd),rect(22,70,10,32,bk,3),path('M36 80 q30 -6 80 -8 M36 90 q30 -3 70 -4',sw=1,stroke='#2a160b',extra='opacity=".55"'),
       rect(126,58,74,38,gm,4),hi(130,60,66),rect(136,50,44,8,bk,2,2),circ(168,76,3,st,1.2),
       poly('130,92 160,92 144,130 120,130',wd,2.4),stipple_poly('130,92 160,92 144,130 120,130'),path('M174 94 q2 20 -12 18',sw=5.8),path('M174 94 q2 20 -12 18',stroke='#8b959c',sw=3.0),path('M167 94 Q162.5 101 167 108',sw=6.4),path('M167 94 Q162.5 101 167 108',stroke='#cfd5d9',sw=3.2),
       rect(198,58,112,30,gm,3),line(200,73,308,73,OL,2.6,.9),hi(200,60,108),
       # hinge knuckle + barrel lug + clamp (no forend, no pump)
       rect(194,54,16,42,bk,3,2.4),circ(202,84,4,st,1.4),rect(226,86,44,10,bk,2,2),rect(244,54,10,34,bk,2,2),
       rect(306,54,22,38,bk,2),''.join(f'<polygon points="{326},{58+i*8} {334},{62+i*8} {326},{66+i*8}" fill="#8a949c" stroke="{OL}" stroke-width="1.6"/>' for i in range(4)),
       rect(160,50,16,5,AMB,1.2,1.5),text(138,92,'SG8',AMB,8,'bold','start',True),scratch((140,64,190,64),(210,60,300,60))]
    return ''.join(o)
def doorkicker_top():
    gm,bk,st=G(GM),G(BK),G(ST); wd=grad('#8a5a34','#4a2c18')
    o=[rect(30,-14,102,28,wd,3),rect(22,-15,10,30,bk,3),rect(126,-15,74,30,gm,4),hi(130,-13,66),rect(142,-4,34,8,bk,2,2),
       rect(198,-15,112,13,gm,2.4),rect(198,2,112,13,gm,2.4),rect(198,-3,112,6,st,1,1.2),rect(194,-17,16,34,bk,3,2.4),
       rect(244,-17,10,34,bk,2,2),rect(226,-6,44,12,bk,2,1.8),
       rect(306,-18,22,36,bk,2),''.join(f'<polygon points="{326},{-16+i*8} {334},{-12+i*8} {326},{-8+i*8}" fill="#8a949c" stroke="{OL}" stroke-width="1.6"/>' for i in range(4)),
       rect(160,-17,16,5,AMB,1.2,1.5)]
    return ''.join(o)
def hand(x,y,l):
    return f'<circle cx="{x}" cy="{y}" r="8" fill="#0e1215" stroke="#ffffff" stroke-width="2"/>'+text(x,y+3.6,l,'#ffffff',10,'bold','middle')
import guns8
doorkicker_side,doorkicker_top=guns8.doorkicker_side,guns8.doorkicker_top
out=[]
H=300;W=1180
def row(i,n,sub,sd,tp,hs,ht,ts=1.0,tx=520,ty=110):
    c=lab(18,24,'SIDE')+f'<g transform="translate(14,34) scale(1.0)">{sd}{"".join(hand(x,y,l) for x,y,l in hs)}</g>'
    c+=lab(tx,24,'TOP-DOWN')+f'<g transform="translate({tx},{ty}) scale({ts})">{tp}{"".join(hand(x,y,l) for x,y,l in ht)}</g>'
    c+=lab(960,24,'IN-GAME SIZE')+f'<g transform="translate(960,{ty}) scale({0.3*ts})">{tp}</g>'
    return card(10,10+i*(H+10),W-20,H,n,sub,c)
out.append(row(0,'SG8 Doorkicker','Break-action double barrel: hinge knuckle, barrel clamp, serrated crown. No pump. White rings = hand positions (1 = trigger hand, 2 = support hand).',
  doorkicker_side(),doorkicker_top(),[(112,114,'1'),(256,92,'2')],[(112,0,'1'),(256,0,'2')]))
out.append(row(1,'SW30 Saber','Energy-edged arming sword: emitter-slotted spine, glowing cutting edge, swept guard, power-cell grip. One-handed (white ring = hand).',
  saber_side(),saber_top(),[(94,68,'1')],[(94,0,'1')],1.0,520,120))
HH=10+2*(H+10)
open('sheet7.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{HH}">{defs()}<rect width="{W}" height="{HH}" fill="#0e1215"/>{"".join(out)}</svg>')
