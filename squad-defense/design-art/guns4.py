from lib import *
import guns3
from guns2 import AMB
GM=('#6a747c','#363e45'); BK=('#3c434a','#20262b'); ST=('#8a949c','#4a525a'); WD=('#9a5e34','#52301a')
def G(c): return grad(*c)
# ======================= LMG20 WARHORSE =======================
def warhorse_side():
    gm,bk,st=G(GM),G(BK),G(ST); pl=grad('#4d5846','#2b3226'); br=grad('#d7b25a','#8a6a22')
    o=[poly('10,62 62,58 100,60 100,96 70,100 40,110 10,106',pl),rect(2,60,10,48,bk,3),stipple(20,68,56,26,6),
       rect(100,52,136,46,gm,4),hi(104,54,128),
       rect(110,40,112,12,bk,2,2),ticks(114,218,41,51,6,'#9aa4ac',1.4,.5),           # top rail
       rect(128,46,70,10,grad('#59636b','#2f373d'),2,2),line(134,50,192,50,'#aab3b9',1,.4),circ(130,51,2.4,st,1),  # feed cover + hinge
       rect(150,100,64,38,grad('#556048','#2e3626'),3,2.6),rect(156,106,52,5,'#2a3024',1,1),ticks(160,204,114,134,8,'#1a1f17',2,.5),  # ammo box
       path('M196 100 q4 -14 14 -10',sw=5),path('M196 100 q4 -14 14 -10',stroke='#d7b25a',sw=2.4,extra='stroke-dasharray="3 2"'),  # belt into the feed tray
       poly('112,98 140,98 126,138 100,138',pl),stipple_poly('112,98 140,98 126,138 100,138'),path('M154 98 q2 22 -12 20',sw=5.8),path('M154 98 q2 22 -12 20',stroke='#8b959c',sw=3.0),path('M147 98 Q142.5 105 147 112',sw=6.4),path('M147 98 Q142.5 105 147 112',stroke='#cfd5d9',sw=3.2)]
    o+=[rect(234,56,92,34,gm,3),''.join(circ(244+i*13,64+(j*12),2.3,'#101418',.5) for i in range(7) for j in range(2)),hi(236,58,88),  # perforated shroud
        rect(322,68,64,14,gm,2.2),rect(382,62,26,26,bk,2),ticks(388,404,64,86,5,'#8a949c',1.6,.6),
        path('M300 56 Q318 36 336 56',sw=5),path('M300 56 Q318 36 336 56',stroke='#8a949c',sw=2),   # carry handle
        rect(358,56,5,12,bk,1,1.5)]
    # bipod DEPLOYED (loadout view): clamp under the shroud, pivot, two telescoping legs with release collars and rubber feet (folds back flat in play)
    import bipodparts as bp
    o+=[rect(262,90,40,8,bp.DK,2,2),bp.leg_side(284,100,292,124,296,152,.6),rect(272,96,24,10,bp.BK,3,2.4),circ(284,101,3.6,bp.ST,1.6),bp.leg_side(280,102,288,126,290,154,1.0)]
    o+=[text(118,92,'LMG20',AMB,8,'bold','start',True),rect(222,92,12,5,AMB,1.2,1.5),scratch((110,58,150,58),(240,60,300,60),(120,86,160,86))]
    return ''.join(o)
def warhorse_top():
    gm,bk,st=G(GM),G(BK),G(ST); pl=grad('#4d5846','#2b3226'); br=grad('#d7b25a','#8a6a22')
    import bipodparts as bp
    o=[bp.bipod_deployed_top(),rect(150,-19,64,38,grad('#556048','#2e3626'),3,2.4),ticks(160,204,-17,17,8,'#1a1f17',2,.5),   # ammo box clamps UNDER the feed tray: drawn first, its flanks peek out
       rect(10,-14,92,28,pl,3),rect(2,-15,10,30,bk,3),stipple(22,-10,64,20,6),
       rect(100,-15,136,30,gm,4),hi(104,-13,128),rect(110,-7,112,14,bk,2,2),ticks(114,218,-6,6,6,'#9aa4ac',1.4,.5),
       rect(128,-9,70,18,grad('#59636b','#2f373d'),2,2),rect(202,2,30,9,'#20262b',2,1.6),   # feed cover, ejection port (right)
       path('M196 -16 q6 6 12 8',sw=5),path('M196 -16 q6 6 12 8',stroke='#d7b25a',sw=2.4,extra='stroke-dasharray="3 2"'),
       rect(234,-14,92,28,gm,3),''.join(circ(244+i*13,0,2.3,'#101418',.5) for i in range(7)),
       rect(322,-6,64,12,gm,2.2),rect(382,-10,26,20,bk,2),rect(296,-8,44,16,st,3,1.8),rect(262,-12,40,24,bk,1.5,1.6)]
    return ''.join(o)
# ======================= RV50 MARSHAL (revolver) =======================
def marshal_side():
    gm,bk,st=G(GM),G(BK),G(ST); wd=grad('#9a5e34','#52301a')
    o=[poly('50,56 118,50 118,92 104,98 76,98 56,90',gm),     # slim frame
       poly('72,94 114,94 100,146 56,146',wd,2.4),stipple_poly('72,94 114,94 100,146 56,146'),rect(50,144,56,7,bk,2,2),
       rect(112,44,50,44,grad('#8a949c','#4f585f'),6,2.6),ticks(118,156,46,86,9,OL,2.6,.5),'''<ellipse cx="137" cy="66" rx="22" ry="22" fill="none"/>''',
       rect(150,52,106,12,gm,2.2),rect(150,64,100,10,gm,2),line(152,68,248,68,OL,1.2,.5),    # barrel + underlug
       rect(246,50,14,16,bk,2),rect(250,42,6,9,bk,1,1.6),                                       # front sight
       rect(250,76,6,8,st,1,1.5),line(200,82,256,82,'#9aa4ac',3.4,1),                          # ejector rod
       path('M54 58 q-16 -2 -12 14 l14 6 z',gm,2.4),                                           # hammer
       path('M118 96 q2 22 34 22 L164 100',sw=6),path('M118 96 q2 22 34 22 L164 100',stroke='#8b959c',sw=3),path('M139 98 Q134.5 105 139 112',sw=6.4),path('M139 98 Q134.5 105 139 112',stroke='#cfd5d9',sw=3.2),
       rect(60,44,12,8,bk,1.5,1.8),text(86,76,'RV50',AMB,8,'bold','start',True),rect(160,44,28,5,AMB,1.2,1.5),
       scratch((120,50,160,50),(70,60,110,60),(170,56,230,56))]
    return ''.join(o)
def marshal_top():
    gm,bk,st=G(GM),G(BK),G(ST); wd=grad('#9a5e34','#52301a')
    o=[rect(44,-9,106,18,gm,4),rect(112,-14,50,28,grad('#8a949c','#4f585f'),7,2.6),ticks(120,154,-13,13,9,OL,2.6,.5),
       rect(150,-6,106,12,gm,2.2),rect(246,-7,14,14,bk,2),circ(253,0,2,st,.8),rect(32,-5,18,10,gm,3,2.4),rect(54,-7,16,14,bk,1.5,1.8),
       rect(160,6,92,5,st,1.5,1.4),rect(160,-12,28,5,AMB,1.2,1.5)]
    return ''.join(o)
# ======================= SP5 CINDER (spray / flamethrower) =======================
def cinder_side():
    gm,bk,st=G(GM),G(BK),G(ST); rd=grad('#c8482e','#6e2014'); br=grad('#d7b25a','#8a6a22'); pl=grad('#7a4a2a','#3c2312')
    o=[poly('10,66 60,62 100,64 100,100 56,104 28,112 10,106',pl),rect(2,62,10,46,bk,3),
       rect(100,56,110,42,gm,4),hi(104,58,102),circ(142,70,10,'#0e1215',2.4),circ(142,70,7,'#e8eef0',1),path('M142 70 l5 -4',sw=1.6),   # pressure gauge
       rect(116,46,28,10,bk,2,2),rect(162,64,40,14,'#20262b',2,1.8),
       poly('112,98 140,98 126,138 100,138',pl),stipple_poly('112,98 140,98 126,138 100,138'),path('M154 98 q2 22 -12 20',sw=5.8),path('M154 98 q2 22 -12 20',stroke='#8b959c',sw=3.0),path('M147 98 Q142.5 105 147 112',sw=6.4),path('M147 98 Q142.5 105 147 112',stroke='#cfd5d9',sw=3.2)]
    # pressure tank under barrel with straps, valve and hose
    o+=['<g transform="translate(20,0)">',rect(150,100,118,32,rd,16,2.8),hi(160,104,98,2,.3),rect(176,98,10,36,bk,2,1.8),rect(238,98,10,36,bk,2,1.8),
        rect(196,92,14,10,br,2,2),path('M203 92 q-2 -16 -26 -14 L172 78',sw=4),path('M203 92 q-2 -16 -26 -14 L172 78',stroke='#e0b234',sw=1.6,extra='stroke-dasharray="3 2"'),
        text(206,120,'FUEL',AMB,8,'bold','middle',True),'</g>']
    # barrel / nozzle with pilot flame
    o+=[rect(208,62,86,14,gm,2.2),rect(212,54,40,8,bk,2,1.8),rect(292,58,60,22,gm,3),ticks(298,346,60,78,7,OL,2.4,.5),
        poly('350,54 392,46 392,92 350,84',bk),rect(386,44,8,50,st,2),line(396,69,404,69,'#4fc3f7',2.6,1),circ(398,58,3,'#4fc3f7',1.2),   # nozzle + blue pilot
        rect(268,98,24,8,AMB,1.5,1.8),text(112,52,'SP5',AMB,8,'bold','start',True),scratch((110,60,150,60),(300,62,340,62),(160,110,260,110))]
    return ''.join(o)
def cinder_top():
    gm,bk,st=G(GM),G(BK),G(ST); rd=grad('#c8482e','#6e2014'); pl=grad('#7a4a2a','#3c2312')
    # tank hangs UNDER the barrel: draw it first so the receiver/barrel cover its middle; only its wider flanks + straps peek out either side
    o=['<g transform="translate(20,0)">',rect(150,-18,118,36,rd,17,2.8),rect(176,-20,10,40,bk,2,1.8),rect(238,-20,10,40,bk,2,1.8),'</g>',
       rect(10,-14,94,28,pl,3),rect(2,-15,10,30,bk,3),rect(100,-14,110,28,gm,4),hi(104,-12,102),rect(116,-8,28,16,bk,2,2),circ(142,0,7,'#e8eef0',1.4),
       rect(208,-7,86,14,gm,2.2),rect(292,-11,60,22,gm,3),ticks(298,346,-9,9,7,OL,2.4,.5),poly('350,-14 392,-22 392,22 350,14',bk),rect(386,-24,8,48,st,2),
       circ(398,8,3,'#4fc3f7',1.2)]
    return ''.join(o)
# ======================= SG8 DOORKICKER (breaching double barrel) =======================
def doorkicker_side():
    gm,bk,st=G(GM),G(BK),G(ST); wd=grad('#8a5a34','#4a2c18')
    o=[poly('30,72 96,66 130,66 130,98 96,100 60,108 30,100',wd),rect(22,70,10,32,bk,3),path('M36 80 q30 -6 80 -8 M36 90 q30 -3 70 -4',sw=1,stroke='#2a160b',extra='opacity=".55"'),
       rect(126,58,74,38,gm,4),hi(130,60,66),rect(136,50,44,8,bk,2,2),circ(168,76,3,st,1.2),                     # receiver + top lever
       poly('130,92 160,92 144,130 120,130',wd,2.4),stipple_poly('130,92 160,92 144,130 120,130'),path('M174 94 q2 20 -12 18',sw=5.8),path('M174 94 q2 20 -12 18',stroke='#8b959c',sw=3.0),path('M167 94 Q162.5 101 167 108',sw=6.4),path('M167 94 Q162.5 101 167 108',stroke='#cfd5d9',sw=3.2),
       rect(198,58,112,30,gm,3),line(200,73,308,73,OL,2.6,.9),hi(200,60,108),rect(196,56,10,34,bk,2),         # barrels (one seen, the other behind) + hinge block
       rect(210,88,60,8,grad('#9a5e34','#52301a'),3,2),ticks(216,264,89,95,8,'#2a160b',2,.6),                    # forend
       rect(306,54,22,38,bk,2),''.join(f'<polygon points="{326},{58+i*8} {334},{62+i*8} {326},{66+i*8}" fill="#8a949c" stroke="{OL}" stroke-width="1.6"/>' for i in range(4)),   # serrated breaching crown
       rect(160,50,16,5,AMB,1.2,1.5),text(138,92,'SG8',AMB,8,'bold','start',True),scratch((140,64,190,64),(210,60,300,60))]
    return ''.join(o)
def doorkicker_top():
    gm,bk,st=G(GM),G(BK),G(ST); wd=grad('#8a5a34','#4a2c18')
    o=[rect(30,-14,102,28,wd,3),rect(22,-15,10,30,bk,3),rect(126,-15,74,30,gm,4),hi(130,-13,66),rect(142,-4,34,8,bk,2,2),
       rect(198,-15,112,13,gm,2.4),rect(198,2,112,13,gm,2.4),rect(198,-3,112,6,st,1,1.2),rect(196,-17,10,34,bk,2),rect(210,-12,60,24,wd,5,2),
       rect(306,-18,22,36,bk,2),''.join(f'<polygon points="{326},{-16+i*8} {334},{-12+i*8} {326},{-8+i*8}" fill="#8a949c" stroke="{OL}" stroke-width="1.6"/>' for i in range(4)),
       rect(160,-17,16,5,AMB,1.2,1.5)]
    return ''.join(o)
# ======================= SW30 SABER (arming sword, secondary melee) =======================
def saber_side():
    st=G(ST); bk=G(BK); sv=grad('#dfe5e8','#8e979c'); lt=grad('#6a4a2a','#33210f')
    o=[poly('150,60 368,66 392,70 368,74 150,80',sv,2.6),line(156,70,380,70,'#7d8790',1.6,.9),hi(156,62,210,1.4,.5),     # blade with fuller
       rect(124,44,22,50,st,4,2.8),circ(135,52,3,'#12161a',1),circ(135,86,3,'#12161a',1),                                # crossguard
       rect(60,60,66,20,lt,4,2.6),''.join(line(68+i*9,60,66+i*9,80,'#1a1008',2,.7) for i in range(6)),                    # leather-wrapped grip
       circ(48,70,13,st,2.8),circ(48,70,4,'#12161a',1),text(300,64,'SW30',AMB,8,'bold','start',True)]
    return ''.join(o)
def saber_top():
    st=G(ST); sv=grad('#dfe5e8','#8e979c'); lt=grad('#6a4a2a','#33210f')
    o=[rect(150,-3,218,6,sv,2,2),poly('366,-3 392,0 366,3',sv,1.6),rect(124,-24,14,48,st,4,2.6),rect(60,-8,66,16,lt,4,2.6),circ(48,0,11,st,2.8)]
    return ''.join(o)
# ======================= HM90 POUNDER (power hammer, primary melee) =======================
def pounder_side():
    st,bk,gm=G(ST),G(BK),G(GM); lt=grad('#6a4a2a','#33210f'); cy=grad('#7fe3ff','#2a8fb8')
    o=[rect(10,66,300,14,lt,5,2.8),''.join(line(24+i*18,66,20+i*18,80,'#1a1008',2,.55) for i in range(14)),rect(4,60,16,26,bk,4),      # long haft with grip wrap + butt cap
       rect(290,56,20,34,st,3),                                                                                                                # collar
       rect(306,22,84,102,gm,6,2.8),hi(310,26,76),rect(318,36,40,76,grad('#2d343a','#171b1f'),4,2.2),                                          # head block
       rect(330,44,16,60,cy,6,2),line(338,48,338,100,'#eafcff',2,.7),                                                                          # power coil
       rect(386,30,16,86,st,4,2.8),ticks(390,398,36,110,10,OL,1.6,.5),                                                                         # striking face
       poly('306,40 280,56 306,60',st,2.4),poly('306,100 280,84 306,90',st,2.4),                                                                # back spike braces
       rect(300,66,12,14,AMB,1.5,1.8),text(354,126,'HM90',AMB,8,'bold','middle',True),scratch((310,30,380,30),(310,116,380,116))]
    return ''.join(o)
def pounder_top():
    st,bk,gm=G(ST),G(BK),G(GM); lt=grad('#6a4a2a','#33210f'); cy=grad('#7fe3ff','#2a8fb8')
    o=[rect(10,-7,300,14,lt,5,2.8),rect(4,-10,16,20,bk,4),rect(290,-9,20,18,st,3),
       rect(306,-34,84,68,gm,6,2.8),rect(318,-24,40,48,grad('#2d343a','#171b1f'),4,2.2),rect(330,-8,16,16,cy,5,2),rect(386,-36,16,72,st,4,2.8),
       poly('306,-12 280,-4 306,-2',st,2.4),poly('306,12 280,4 306,2',st,2.4)]
    return ''.join(o)
# ======================= SH100 RAMPART (held shield) =======================
def rampart_front():
    st,bk,gm=G(ST),G(BK),G(GM); sv=grad('#7a838a','#3d454b'); gl=grad('#46b9e6','#14516f')
    o=[path('M70 10 H190 Q214 10 214 34 V176 Q214 204 190 210 H70 Q46 204 46 176 V34 Q46 10 70 10 Z',sv,3.2),
       path('M60 22 H200 Q204 22 204 36 V174 Q204 196 190 200 H70 Q56 196 56 174 V36 Q56 22 60 22 Z','none',1.6,'#2d343a'),
       rect(76,34,108,26,gl,8,2.6),line(84,42,176,42,'#d9f5ff',2,.7),
       poly('130,76 190,106 130,136 70,106',grad('#e0b234','#a07c14'),2.6),poly('130,110 176,132 130,154 84,132',grad('#e0b234','#a07c14'),2.6),   # amber chevrons
       ''.join(circ(x,y,3.2,st,1.2) for x in (62,198) for y in (24,100,190)),rect(104,170,52,18,bk,3,2),text(130,183,'SH100',AMB,8,'bold','middle',True),
       scratch((74,70,100,70),(160,170,196,170),(60,120,60,150))]
    return ''.join(o)
def rampart_top():
    st=G(ST); sv=grad('#7a838a','#3d454b')
    o=['<path d="M20 -78 Q80 -20 20 78 L36 78 Q96 -20 36 -78 Z" fill="'+sv+'" stroke="'+OL+'" stroke-width="3" stroke-linejoin="round"/>',
       rect(34,-14,40,28,G(BK),4,2.4),rect(52,-6,34,12,st,3,2.2)]    # handle bar + arm strap behind the arc
    return ''.join(o)
def card(x,y,w,h,title,sub,content):
    return f'<g transform="translate({x},{y})"><rect width="{w}" height="{h}" rx="4" fill="#161b1f" stroke="#2c343a" stroke-width="2"/>{content}{text(18,h-34,title,"#f0f2f0",20,"bold")}{text(18,h-14,sub,"#e0b234",13)}</g>'
def lab(x,y,s): return text(x,y,s,'#8e99a1',12,'bold')
# mount points (side),(top)
guns3.MOUNTS.update({
 'warhorse':{'M':((408,74),(408,0)),'O':((166,40),(166,0)),'G':((282,110),(282,0)),'B':((182,136),(182,0))},
 'marshal':{'M':((266,58),(266,0)),'O':((104,26),(104,0)),'B':((68,152),(68,0))},
 'cinder':{'M':((394,70),(394,0)),'G':((130,138),(130,0)),'B':((228,116),(228,0))},
 'doorkicker':{'M':((350,72),(350,0)),'G':((260,108),(260,0))}})
import guns8
marshal_side,marshal_top,doorkicker_side,doorkicker_top=guns8.marshal_side,guns8.marshal_top,guns8.doorkicker_side,guns8.doorkicker_top
ROWS=[('LMG20 Warhorse','Light machine gun · Shock Trooper · belt-fed, ammo box, perforated shroud, folding bipod','warhorse',warhorse_side(),warhorse_top(),1.0,1.0),
      ('RV50 Marshal','Revolver · Shock Trooper · six-shot cylinder, ejector rod, hammer','marshal',marshal_side(),marshal_top(),1.0,1.0),
      ('SP5 Cinder','Spray (flamethrower) · Shock Trooper · pressure tank, gauge, pilot flame','cinder',cinder_side(),cinder_top(),1.0,1.0),
      ('SG8 Doorkicker','Shotgun · Shock Trooper · breaking double barrel, serrated breaching crown','doorkicker',doorkicker_side(),doorkicker_top(),1.0,1.0)]
W=1180;H=300;out=[]
for i,(n,sub,g,sd,tp,ss,ts) in enumerate(ROWS):
    c=lab(18,24,'SIDE (loadout screen)')+f'<g transform="translate(14,34) scale({ss*0.98})">{sd}{guns3.markers(g,"side")}</g>'
    c+=lab(520,24,'TOP-DOWN (mission)')+f'<g transform="translate(520,110) scale({ts*0.98})">{tp}{guns3.markers(g,"top")}</g>'
    c+=lab(960,24,'IN-GAME SIZE')+f'<g transform="translate(960,110) scale({0.33*ts})">{tp}</g>'
    out.append(card(10,10+i*(H+10),W-20,H,n,sub,c))
HH=10+4*(H+10)
open('sheet5.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{HH}">{defs()}<rect width="{W}" height="{HH}" fill="#0e1215"/>{"".join(out)}</svg>')
# melee + shield sheet
out=[]
def row(i,n,sub,sd,tp,sl,tl,ss=1.0,ts=1.0,tx=520,ty=110):
    c=lab(18,24,sl)+f'<g transform="translate(14,34) scale({ss})">{sd}</g>'+lab(tx,24,tl)+f'<g transform="translate({tx},{ty}) scale({ts})">{tp}</g>'+lab(960,24,'IN-GAME SIZE')+f'<g transform="translate(960,{ty}) scale({0.3*ts})">{tp}</g>'
    return card(10,10+i*(H+10),W-20,H,n,sub,c)
out.append(row(0,'SW30 Saber','Secondary melee · Shock Trooper · arming sword: fullered blade, crossguard, wrapped grip, pommel (no attachments)',saber_side(),saber_top(),'SIDE (flat of the blade)','TOP-DOWN (edge-on)',1.0,1.0,520,120))
out.append(row(1,'HM90 Pounder','Primary melee · Shock Trooper · power hammer: striking face, power coil, back spikes (no attachments)',pounder_side(),pounder_top(),'SIDE','TOP-DOWN',0.95,0.95,500,120))
out.append(row(2,'SH100 Rampart','Held shield · Shock Trooper · viewport, amber chevrons, bolted plate (no attachments)',rampart_front(),rampart_top(),'FRONT VIEW (what you see in the loadout)','TOP-DOWN (arc held in front of you)',1.0,0.9,620,130))
HH=10+3*(H+10)
open('sheet6.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{HH}">{defs()}<rect width="{W}" height="{HH}" fill="#0e1215"/>{"".join(out)}</svg>')
