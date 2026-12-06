from lib import *
import guns3, guns4, guns5
from guns2 import AMB
from guns4 import G,GM,BK,ST,card,lab
from guns5 import hand,CY
SAND=('#8a7c5a','#51472f'); OLV=('#58634a','#323a28')
def cut(x,y,w,h,r=6): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="#161b1f" stroke="{OL}" stroke-width="2.2"/>'
def lancer_side():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(OLV)
    o=[poly('10,64 98,60 98,94 70,100 42,98 10,104',pl),cut(34,70,40,18,8),rect(2,62,10,44,bk,3),poly('52,60 98,58 98,64 52,66',bk,2)+hi(56,60,40),   # skeleton stock, cheek riser
       rect(96,54,112,36,gm,4),hi(100,56,104),rect(142,60,36,12,'#20262b',2,1.8),rect(100,48,100,7,bk,1.5,2),ticks(104,196,49,54,6,'#9aa4ac',1.3,.5),
       rect(106,38,14,10,bk,1.5,1.8),circ(190,76,2.4,st,1),rect(98,60,12,9,st,2,1.8),
       poly('112,90 138,90 122,134 98,134',pl),stipple_poly('112,90 138,90 122,134 98,134'),path('M152 90 q2 22 -12 20',sw=5.8),path('M152 90 q2 22 -12 20',stroke='#8b959c',sw=3.0),path('M145 90 Q140.5 97 145 104',sw=6.4),path('M145 90 Q140.5 97 145 104',stroke='#cfd5d9',sw=3.2),
       poly('164,90 190,90 192,140 168,142',bk),rect(166,138,28,6,st,1.5,1.8),rect(172,98,14,8,'#d6d2b4',1.5,1.4),
       rect(206,58,112,26,gm,3),''.join(rect(218+i*20,64,12,5,'#0a0c0d',1.5,1.2) for i in range(5)),hi(208,60,108),     # slim M-LOK handguard
       rect(316,66,84,9,gm,1.8,2),rect(396,60,22,22,bk,2),ticks(400,414,62,80,5,'#8a949c',1.5,.6),rect(330,56,5,10,bk,1,1.6),    # long barrel + brake + front sight
       rect(196,92,12,5,AMB,1.2,1.5),text(112,86,'MR31',AMB,8,'bold','start',True),scratch((110,58,150,58),(220,62,300,62))]
    return ''.join(o)
def lancer_top():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(OLV)
    return ''.join([rect(10,-12,90,24,pl,3),cut(34,-6,40,12,6),rect(2,-13,10,26,bk,3),rect(96,-12,112,24,gm,4),hi(100,-10,104),rect(142,2,36,8,'#20262b',2,1.6),
       rect(100,-5,100,10,bk,1.5,2),ticks(104,196,-4,4,6,'#9aa4ac',1.3,.5),rect(106,-8,14,16,bk,1.5,1.8),
       rect(206,-10,112,20,gm,3),''.join(rect(218+i*20,-3,12,6,'#0a0c0d',1.5,1.2) for i in range(5)),
       rect(316,-4,84,8,gm,1.8,2),rect(396,-9,22,18,bk,2),ticks(400,414,-8,8,5,'#8a949c',1.5,.6),rect(196,-12,12,5,AMB,1.2,1.5)])
def longview_side():
    gm,bk,st,wd=G(GM),G(BK),G(ST),G(('#6e5236','#35261a'))
    o=[poly('10,66 98,58 112,60 112,108 92,112 76,150 52,150 44,108 10,106',wd),cut(52,68,34,32,10),rect(2,64,10,44,bk,3),    # thumbhole stock
       path('M20 78 q30 -8 70 -14',sw=1,stroke='#1c1108',extra='opacity=".6"'),
       rect(108,52,124,42,gm,4),hi(112,54,116),rect(150,60,38,13,'#20262b',2,1.8),circ(124,64,2.4,st,1),circ(220,84,2.4,st,1),
       rect(110,42,112,10,bk,1.5,2),ticks(114,218,43,51,6,'#9aa4ac',1.3,.5),poly('120,42 128,34 150,34 158,42',bk,2),            # raised sight riser
       poly('166,94 200,94 204,136 172,140',bk),rect(168,134,36,6,st,1.5,1.8),rect(176,102,18,8,'#d6d2b4',1.5,1.4),path('M170 94 q2 20 -12 18',sw=5.8),path('M170 94 q2 20 -12 18',stroke='#8b959c',sw=3.0),path('M163 94 Q158.5 101 163 108',sw=6.4),path('M163 94 Q158.5 101 163 108',stroke='#cfd5d9',sw=3.2),
       rect(232,56,96,32,gm,3),''.join(circ(244+i*14,72,3,'#0a0c0d',1) for i in range(6)),hi(234,58,92),                          # heavy vented forend
       rect(326,64,70,12,gm,2.2),line(330,70,392,70,OL,1.4,.6),rect(392,56,34,28,bk,2.4),ticks(398,422,58,82,6,'#8a949c',1.6,.6),rect(346,54,5,10,bk,1,1.6),
       rect(214,92,12,5,AMB,1.2,1.5),text(120,86,'MR44',AMB,8,'bold','start',True),scratch((116,56,160,56),(240,60,320,60))]
    return ''.join(o)
def longview_top():
    gm,bk,st=G(GM),G(BK),G(ST); wd=G(('#6e5236','#35261a'))
    return ''.join([rect(10,-14,100,28,wd,3),cut(52,-7,34,14,7),rect(2,-15,10,30,bk,3),rect(108,-14,124,28,gm,4),hi(112,-12,116),rect(150,3,38,8,'#20262b',2,1.6),
       rect(110,-6,112,12,bk,1.5,2),ticks(114,218,-5,5,6,'#9aa4ac',1.3,.5),rect(120,-9,38,18,bk,2,1.8),
       rect(232,-14,96,28,gm,3),''.join(circ(244+i*14,0,3,'#0a0c0d',1) for i in range(6)),rect(326,-6,70,12,gm,2.2),rect(392,-14,34,28,bk,2.4),ticks(398,422,-13,13,6,'#8a949c',1.6,.6),rect(214,-14,12,5,AMB,1.2,1.5)])

def longview_side():
    # BULLPUP heavy marksman rifle: action runs back to the shoulder, mag sits BEHIND the grip
    gm,bk,st,wd=G(GM),G(BK),G(ST),G(('#6e5236','#35261a'))
    o=[poly('10,56 254,52 254,98 142,100 142,104 40,110 10,106',gm,4),hi(14,57,236),line(124,56,124,98,OL,1.2,.5),rect(2,56,10,50,bk,3),poly('36,46 112,44 112,54 36,56',bk,2),hi(40,47,70),   # rear shell + cheek riser
       rect(48,62,40,13,'#20262b',2,1.8),circ(140,62,2.4,st,1),
       rect(116,44,138,8,bk,1.5,2),ticks(120,250,45,51,7,'#9aa4ac',1.3,.5),poly('184,44 192,32 228,32 236,44',bk,2),rect(196,26,24,6,bk,1.5,1.8),  # top rail + sight riser
       poly('134,98 162,98 150,142 124,142',bk),stipple_poly('134,98 162,98 150,142 124,142'),rect(122,140,30,5,st,1.5,1.6),            # grip raked BACK like a real one, behind the trigger
       path('M176 98 q2 22 -14 20',sw=7.5),path('M176 98 q2 22 -14 20',stroke='#8b959c',sw=4),path('M169 98 Q164.5 105 169 112',sw=6.4),path('M169 98 Q164.5 105 169 112',stroke='#cfd5d9',sw=3.2),   # guard closes round the trigger; trigger AHEAD of the grip
       rect(76,98,42,8,bk,2,2),poly('80,100 114,100 110,142 76,142',bk),rect(74,138,40,6,st,1.5,1.8),rect(86,108,20,8,'#d6d2b4',1.5,1.4),   # mag well + magazine behind the grip
       rect(252,54,78,34,gm,3),''.join(circ(264+i*12,71,3,'#0a0c0d',1) for i in range(5)),hi(254,56,74),
       rect(328,64,50,12,gm,2.2),line(332,70,374,70,OL,1.4,.6),rect(374,56,34,28,bk,2.4),ticks(380,404,58,82,6,'#8a949c',1.6,.6),
       rect(236,98,12,5,AMB,1.2,1.5),text(136,90,'MR44',AMB,8,'bold','start',True),scratch((132,56,180,56),(260,60,320,60))]
    return ''.join(o)
def longview_top():
    gm,bk,st=G(GM),G(BK),G(ST); wd=G(('#6e5236','#35261a'))
    return ''.join([rect(10,-14,244,28,gm,4),hi(14,-12,236),line(124,-14,124,14,OL,1.2,.5),rect(2,-15,10,30,bk,3),rect(48,3,40,8,'#20262b',2,1.6),
       rect(116,-6,138,12,bk,1.5,2),ticks(120,250,-5,5,7,'#9aa4ac',1.3,.5),rect(184,-9,52,18,bk,2,1.8),
       rect(252,-14,78,28,gm,3),''.join(circ(264+i*12,0,3,'#0a0c0d',1) for i in range(5)),rect(328,-6,50,12,gm,2.2),rect(374,-14,34,28,bk,2.4),ticks(380,404,-13,13,6,'#8a949c',1.6,.6),rect(236,-14,12,5,AMB,1.2,1.5)])
def farsight_side():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(('#4b5440','#262c20'))
    o=[poly('10,62 100,56 112,58 112,96 96,102 60,114 10,110',pl),cut(26,70,56,24,9),path('M34 112 L30 134',sw=7),path('M34 112 L30 134',stroke='#aab3b9',sw=4),rect(22,134,16,5,bk,1.5,1.6),poly('44,56 100,54 100,62 44,64',bk,2)+hi(48,56,50),rect(2,62,10,50,bk,3),  # stock with raised cheek riser + pad
       rect(98,56,92,32,gm,4),hi(102,58,84),rect(162,60,32,14,'#20262b',2,1.8),                                                                  # action
       path('M128 70 L120 80',sw=7),path('M128 70 L120 80',stroke='#aab3b9',sw=4),circ(118,83,4.5,st,2),                                         # bolt handle with knob
       rect(100,48,92,8,bk,1.5,2),rect(118,36,16,14,bk,2,1.8),rect(170,36,16,14,bk,2,1.8),                                                       # scope rings
       rect(114,22,90,16,grad('#3a4046','#1d2226'),7,2.6),rect(198,20,12,20,gm,3,2.4),circ(204,30,5,'#7fd69a',1.4),rect(108,24,10,12,gm,3,2),hi(120,24,76),   # integral scope
       poly('112,88 134,88 124,126 100,126',pl),stipple_poly('112,88 134,88 124,126 100,126'),path('M148 88 q2 20 -12 18',sw=5.8),path('M148 88 q2 20 -12 18',stroke='#8b959c',sw=3.0),path('M141 88 Q136.5 95 141 102',sw=6.4),path('M141 88 Q136.5 95 141 102',stroke='#cfd5d9',sw=3.2),
       rect(172,86,36,8,bk,2,1.8),poly('176,88 204,88 204,112 176,112',bk),rect(178,108,24,5,st,1.5,1.6),rect(184,96,12,6,'#d6d2b4',1.2,1.2),                                                                   # box magazine
       rect(190,62,150,11,gm,2),rect(190,58,64,20,gm,3),ticks(196,248,60,76,6,OL,2,.4),ticks(262,330,63,72,10,OL,3,.35),rect(338,58,54,20,bk,2.4),ticks(344,388,60,76,8,'#8a949c',1.6,.6),rect(380,56,12,24,st,2),   # long fluted barrel + brake
       rect(212,66,14,5,AMB,1.2,1.5),text(138,84,'MR90',AMB,8,'bold','start',True),scratch((106,60,150,60),(200,66,320,66))]
    return ''.join(o)
def farsight_top():
    gm,bk,st=G(GM),G(BK),G(ST); pl=G(('#4b5440','#262c20'))
    return ''.join([rect(10,-10,96,20,pl,3),cut(26,-5,56,10,5),rect(2,-15,10,30,bk,3),rect(98,-13,92,26,gm,4),hi(102,-11,84),rect(162,3,32,8,'#20262b',2,1.6),
       path('M128 6 L128 24',sw=7),path('M128 6 L128 24',stroke='#aab3b9',sw=4),circ(128,27,5,st,2),
       rect(114,-9,90,18,grad('#3a4046','#1d2226'),7,2.6),rect(198,-11,12,22,gm,3,2.4),circ(204,0,5,'#7fd69a',1.4),rect(108,-8,10,16,gm,3,2),
       rect(190,-5,150,10,gm,2),rect(190,-9,64,18,gm,3),rect(338,-10,54,20,bk,2.4),ticks(344,388,-9,9,8,'#8a949c',1.6,.6),rect(160,-13,22,5,AMB,1.2,1.5)])
def longbolt_side():
    gm,bk,st=G(GM),G(BK),G(ST); pl=G(('#3a4450','#1c2229')); cy=grad('#9af0ff','#2a98c4')
    o=[poly('10,60 70,58 110,60 110,98 70,104 40,112 10,108',pl),rect(2,60,10,50,bk,3),rect(26,50,40,10,bk,2,2),                                 # shoulder rest with riser
       rect(106,50,132,50,gm,4),hi(110,52,124),
       rect(128,36,38,16,grad('#4a5560','#252b31'),5,2.4),rect(172,36,38,16,grad('#4a5560','#252b31'),5,2.4),rect(134,40,26,4,cy,1.5,1),rect(178,40,26,4,cy,1.5,1),   # capacitor cylinders w/ charge strip
       rect(116,92,40,12,bk,2,2),path('M120 104 q-30 22 -70 26 L16 128',sw=6),path('M120 104 q-30 22 -70 26 L16 128',stroke='#e0b234',sw=2.2,extra='stroke-dasharray="4 3"'),  # power cable to the rig
       poly('126,98 154,98 140,140 114,140',pl),stipple_poly('126,98 154,98 140,140 114,140'),path('M168 98 q2 22 -12 20',sw=5.8),path('M168 98 q2 22 -12 20',stroke='#8b959c',sw=3.0),path('M161 98 Q156.5 105 161 112',sw=6.4),path('M161 98 Q156.5 105 161 112',stroke='#cfd5d9',sw=3.2),
       rect(236,52,56,26,gm,3),''.join(rect(262,48,10,34,bk,2,1.8) for _ in (0,)),
       # twin rails with glowing coil rings along the gap
       rect(290,54,126,9,grad('#aeb7bd','#5b646b'),2.2),rect(290,70,126,9,grad('#aeb7bd','#5b646b'),2.2),
       ''.join(f'<rect x="{298+i*20}" y="50" width="8" height="33" rx="3" fill="#252b31" stroke="{OL}" stroke-width="2"/><rect x="{300+i*20}" y="57" width="4" height="13" fill="{CY}"/>' for i in range(6)),
       rect(412,50,14,33,bk,2.4),line(426,66,436,66,CY,3,1),
       rect(236,44,50,8,bk,1.5,2),rect(244,34,12,10,bk,1.5,1.8),circ(250,32,3,'#4fc3f7',1.2),                                                    # folding sight
       rect(222,96,14,5,AMB,1.2,1.5),text(122,90,'RG150',AMB,8,'bold','start',True),scratch((112,54,150,54),(240,56,288,56))]
    return ''.join(o)
def longbolt_top():
    gm,bk,st=G(GM),G(BK),G(ST); pl=G(('#3a4450','#1c2229'))
    return ''.join([rect(10,-14,100,28,pl,3),rect(2,-15,10,30,bk,3),rect(106,-15,132,30,gm,4),hi(110,-13,124),
       rect(128,-12,38,24,grad('#4a5560','#252b31'),5,2.4),rect(172,-12,38,24,grad('#4a5560','#252b31'),5,2.4),rect(134,-4,26,8,CY,1.5,1),rect(178,-4,26,8,CY,1.5,1),
       rect(236,-13,56,26,gm,3),rect(290,-12,126,8,grad('#aeb7bd','#5b646b'),2.2),rect(290,4,126,8,grad('#aeb7bd','#5b646b'),2.2),
       ''.join(f'<rect x="{298+i*20}" y="-16" width="8" height="32" rx="3" fill="#252b31" stroke="{OL}" stroke-width="2"/><rect x="{300+i*20}" y="-6" width="4" height="12" fill="{CY}"/>' for i in range(6)),
       rect(412,-16,14,32,bk,2.4),path('M120 14 q-30 10 -60 14',sw=6),path('M120 14 q-30 10 -60 14',stroke='#e0b234',sw=2.2,extra='stroke-dasharray="4 3"'),rect(222,-15,14,5,AMB,1.2,1.5)])
guns3.MOUNTS.update({
 'lancer':{'M':((418,72),(418,0)),'O':((150,34),(150,0)),'G':((262,92),(262,0)),'B':((177,118),(177,0))},
 'longview':{'M':((410,70),(410,0)),'O':((210,20),(210,0)),'G':((290,96),(290,0)),'B':((96,150),(96,0))},
 'farsight':{'M':((392,68),(392,0)),'O':((160,16),(160,0)),'G':((270,96),(270,0)),'B':((190,118),(190,0))}})
H=300;W=1180
def row(i,n,sub,sd,tp,hs,ht,g=None,ts=0.98,tx=520,ty=110):
    mk=lambda v: guns3.markers(g,v) if g else ''
    c=lab(18,24,'SIDE')+f'<g transform="translate(14,34) scale(0.98)">{sd}{mk("side")}{"".join(hand(x,y,l) for x,y,l in hs)}</g>'
    c+=lab(tx,24,'TOP-DOWN')+f'<g transform="translate({tx},{ty}) scale({ts})">{tp}{mk("top")}{"".join(hand(x,y,l) for x,y,l in ht)}</g>'
    c+=lab(960,24,'IN-GAME SIZE')+f'<g transform="translate(960,{ty}) scale({0.3*ts})">{tp}</g>'
    return card(10,10+i*(H+10),W-20,H,n,sub,c)
rows=[row(0,'MR31 Lancer','Marksman rifle · skeleton stock with cheek riser, M-LOK handguard, 20-round straight mag, slim long barrel. Rings: 1 trigger hand, 2 support hand.',lancer_side(),lancer_top(),[(124,112,'1'),(262,72,'2')],[(124,0,'1'),(262,0,'2')],'lancer'),
 row(1,'MR44 Longview','Heavy bullpup marksman rifle · action runs to the shoulder, mag behind the grip, cheek riser, sight riser, vented shroud, big brake.',longview_side(),longview_top(),[(140,120,'1'),(292,72,'2')],[(140,0,'1'),(292,0,'2')],'longview'),
 row(2,'MR90 Farsight','Bolt-action sniper rifle · skeleton stock with rear monopod, integral scope, bolt handle with knob, box mag, long fluted barrel, brake. Bolt action.',farsight_side(),farsight_top(),[(118,108,'1'),(222,70,'2')],[(118,0,'1'),(222,0,'2')],'farsight'),
 row(3,'RG150 Longbolt','Support railgun · twin rails with glowing coil rings, capacitor housings, power cable to its own rig. No attachments.',longbolt_side(),longbolt_top(),[(140,120,'1'),(262,74,'2')],[(140,0,'1'),(262,0,'2')],None,0.88,500,115)]
HH=10+4*(H+10)
open('sheet9.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{HH}">{defs()}<rect width="{W}" height="{HH}" fill="#0e1215"/>{"".join(rows)}</svg>')
