from lib import *
GM1,GM2='#6a747c','#3b434a'   # gunmetal
POLY1,POLY2='#58634a','#363e2c' # olive polymer
BLK1,BLK2='#3c434a','#20262b'
AMB='#e0b234'
ATT_SIDE_VANGUARD=lambda opts:[]
def vanguard(opts=None):
    opts=opts or {}
    gm=grad(GM1,GM2); pl=grad(POLY1,POLY2); bk=grad(BLK1,BLK2); st=grad('#8a949c','#4a525a')
    o=[]
    # buffer tube + stock
    o+=[rect(60,60,44,13,bk,2),poly('10,60 84,58 84,84 62,88 20,100 10,94',pl),rect(2,58,10,44,bk,3),
        path('M12 64 L80 62',sw=1.4,extra='opacity=".5"'),hi(12,56,70),stipple(22,66,48,22,6),
        rect(84,56,8,40,st,2,2)]
    # lower receiver + grip
    o+=[poly('108,86 214,86 214,106 196,106 196,112 108,112',pl),
        poly('122,106 150,106 132,148 106,148',pl),stipple_poly('122,106 150,106 132,148 106,148'),
        path('M160 108 q2 22 -12 20',sw=5.6),path('M160 108 q2 22 -12 20',stroke='#8b959c',sw=2.8000000000000003),path('M153 108 Q148.5 115 153 122',sw=6.4),path('M153 108 Q148.5 115 153 122',stroke='#cfd5d9',sw=3.2),  # trigger guard
        rect(180,96,10,5,st,1.5), # mag release
        circ(130,98,3.5,st,1.4),circ(204,96,3,st,1.2),rect(120,90,14,4,st,1)] # selector
    # magwell housing: guard ends flush against its rear wall (as on a real AR lower)
    o+=[rect(168,104,52,9,pl,2,2)]
    # magwell + mag
    if opts.get('mag')=='quick':
        o+=[poly('176,106 202,106 208,140 188,146 180,140',bk),rect(184,140,24,6,'#6fb6e8',1.5,1.8),path('M193 118 l5 -4 l5 4',sw=1.6,stroke='#e8eef0'),hi(178,108,3,24,.25)]
    else:
        o+=[poly('174,106 210,106 218,150 196,156 184,150',bk),rect(192,150,26,7,st,1.5),
        rect(182,114,22,8,'#d6d2b4',1.5,1.4),ticks(186,202,115.5,120.5,4,OL,1.2,.8),hi(178,108,3,30,.25)]
    # upper receiver
    o+=[rect(100,58,128,30,gm,3),hi(104,60,120),
        rect(150,66,42,10,'#252b31',2,1.8),rect(152,67,38,3.5,gm,1,1.2), # ejection port + cover
        rect(196,64,12,12,st,2,1.8),line(200,66,200,74,OL,1.2), # forward assist
        rect(98,60,14,10,st,2,1.8), # charging handle
        circ(124,74,2.2,st,1),circ(176,82,2,st,1)]
    # top rail + sights
    o+=[rect(110,48,112,10,bk,1.5,2),ticks(114,218,49,57,6,'#9aa4ac',1.4,.5),
        rect(112,38,16,10,gm,1.5,2),rect(116,34,8,5,bk,1,1.5),  # rear flip sight
        path('M118 36 h4',sw=1)]
    # handguard
    o+=[rect(226,60,96,32,pl,3),ticks(240,310,66,86,10,OL,5,.5),
        rect(226,92,96,7,bk,1.5,2),ticks(232,318,93,98,6,'#9aa4ac',1.2,.45),
        hi(228,62,90),rect(222,56,8,40,st,2)]
    # gas block, front sight, barrel, flash hider
    o+=[rect(318,56,14,22,gm,2),poly('322,44 328,44 328,56 322,56','#252b31',1.8),
        rect(330,69,40,9,gm,1.5,2)]
    if not opts.get('muzzle'): o+=[rect(366,62,24,22,bk,2),ticks(372,386,64,82,5,'#8a949c',1.6,.7),ticks(374,386,63,83,12,'#000',2,.6)]
    # gas tube line on barrel top
    o+=[line(232,63,318,63,'#9aa4ac',1.5,.4)]
    # amber stencil bands + wear
    o+=[rect(206,60,16,6,AMB,1.5,1.8),rect(172,118,3,16,AMB,1,1.2),
        text(140,82,'AR98',AMB,8,'bold','start',True),
        scratch((112,64,136,64),(236,90,262,90),(300,70,314,70),(150,80,176,80))]
    o+=ATT_SIDE_VANGUARD(opts)
    return ''.join(o)
def garrison():
    gm=grad('#7a7f6c','#464b3d'); tn=grad('#9a8d68','#5c5238'); bk=grad(BLK1,BLK2); st=grad('#8a949c','#4a525a')
    o=[]
    # folding skeleton stock
    o+=[path('M104 70 L34 70 M104 90 L34 90',sw=5.5),path('M104 70 L34 70 M104 90 L34 90',stroke='#6f7870',sw=2.4),
        rect(26,66,12,28,bk,2),rect(98,64,12,32,st,2,2),circ(104,80,3,'#aab3b9',1.4)]
    # receiver
    o+=[rect(110,56,112,40,gm,4),hi(114,58,104),
        rect(160,64,34,12,'#252b31',2,1.8),rect(190,62,10,8,st,1.5,1.8), # ejection + charging knob on side
        rect(122,60,24,12,tn,2,1.8),  # fixed rear housing
        circ(130,86,2.2,st,1),circ(210,70,2.2,st,1)]
    # carry handle + sight
    o+=[rect(132,32,86,9,bk,2,2),rect(134,40,10,18,gm,1.5,2),rect(206,40,10,18,gm,1.5,2),
        circ(139,46,3,'#0a0c0d',1.2),hi(136,33,80,1.4,.3),rect(180,24,8,8,bk,1.2,1.5)]
    # lower + grip + mag (straight steel mag)
    o+=[poly('112,92 220,92 220,108 112,108',tn),
        poly('124,104 150,104 132,144 108,144',tn),stipple_poly('124,104 150,104 132,144 108,144'),
        path('M160 104 q2 20 -12 18',sw=5.6),path('M160 104 q2 20 -12 18',stroke='#8b959c',sw=2.8000000000000003),path('M153 104 Q148.5 111 153 118',sw=6.4),path('M153 104 Q148.5 111 153 118',stroke='#cfd5d9',sw=3.2),
        poly('172,106 204,106 206,150 174,150',grad('#8a949c','#4a525a'),2.5),
        ticks(178,200,114,146,6,OL,1.2,.35),rect(170,148,38,6,bk,1.5,2),circ(188,128,2,'#1a1d1f',1)]
    # gas piston above barrel + heavy handguard
    o+=[rect(222,58,86,30,tn,4),ticks(232,300,64,84,8,OL,4.5,.5),hi(224,60,80),
        path('M222 52 H324',sw=5),path('M222 52 H324',stroke='#8a949c',sw=2.2),  # op rod
        rect(306,50,20,10,st,2,1.8)]
    # barrel + muzzle brake
    o+=[rect(306,66,38,10,gm,1.5,2),rect(342,60,34,22,bk,2),rect(350,56,6,6,st,1,1.5),
        ticks(350,372,62,80,8,'#000',2,.55),rect(354,66,14,4,'#0a0c0d',1,1)]
    o+=[rect(208,92,14,6,AMB,1.5,1.8),text(138,98,'AR54',AMB,8,'bold','start',True),
        scratch((120,62,140,62),(230,86,258,86),(122,98,150,98))]
    return ''.join(o)
def plainsman():
    gm=grad('#80898f','#444c53'); bk=grad(BLK1,BLK2); st=grad('#aab3b9','#5a636a'); pl=grad('#4b5440','#2a3024')
    o=[]
    # frame + dust cover rail
    o+=[poly('60,70 216,70 216,86 190,86 190,92 158,92 158,98 134,98 122,152 68,152 84,98 60,92',bk),
        rect(176,86,38,8,'#2a3036',1.5,1.8),ticks(182,212,88,92,6,'#9aa4ac',1.2,.5)]
    # grip panel with texture
    o+=[poly('88,98 132,98 121,148 72,148',pl,2.2),stipple_poly('88,98 132,98 121,148 72,148'),
        rect(70,146,54,8,st,2,2),circ(66,150,3.5,'none',1.6)]  # base plate + lanyard ring
    # mag well + mag base
    o+=[]
    # trigger guard + trigger
    d='M136 98 L136 120 Q136 126 142 126 L170 126 Q176 126 176 120 L176 93'   # squared loop moulded into the frame: rear on the grip front, front flush under the dust cover
    o+=[path(d,sw=7.5),path(d,stroke='#8b959c',sw=4),path('M156 98 Q151.5 105 156 112',sw=6.4),path('M156 98 Q151.5 105 156 112',stroke='#cfd5d9',sw=3.2)]
    # slide
    o+=[rect(56,44,178,34,gm,4),hi(60,46,166),
        rect(150,50,40,12,'#20262b',2,1.8),rect(152,52,34,4,gm,1,1.2), # ejection port + extractor
        ticks(64,86,48,74,6,OL,1.8,.7),ticks(204,224,48,74,6,'#000',1.8,.5), # serrations rear/front
        rect(60,36,12,8,bk,1.5,1.8),rect(70,38,6,4,'#d8dde0',1,1), # rear sight w/ dots
        rect(222,36,10,8,bk,1.5,1.8),circ(227,39,1.6,'#d8dde0',.5)]
    # barrel bushing + muzzle
    o+=[rect(228,52,16,20,st,3,2),circ(240,62,3,'#0a0c0d',1)]
    # safety + hammer
    o+=[rect(112,60,10,5,st,1.5,1.5),path('M56 62 q-8 -4 -6 8',sw=2.2,fill=gm)]
    o+=[rect(192,52,16,5,AMB,1.2,1.5),text(110,121,'PS12',AMB,8,'bold','start',True),
        scratch((66,52,92,52),(150,70,200,70),(130,104,146,104),(92,130,116,130))]
    return ''.join(o)
def scattergun():
    gm=grad('#6a747c','#363e45'); bk=grad(BLK1,BLK2); st=grad('#8a949c','#4a525a'); wd=grad('#9a5e34','#52301a'); rd=grad('#d6402e','#7a1d14'); cv=grad('#4b5a45','#2b3626')
    o=[]
    # wooden stock: top line slopes toward the butt, butt pad, grain
    o+=[poly('14,70 60,62 106,58 106,100 66,106 38,116 14,114',wd),rect(4,66,10,50,bk,3),
        path('M20 80 q40 -8 84 -12 M20 92 q40 -6 80 -8 M24 104 q30 -2 64 -6',sw=1,stroke='#2a160b',extra='opacity=".55"'),hi(20,72,80,1.6,.2)]
    # receiver (longer: loading gate, ejection port, side-saddle carrier on the same side)
    o+=[rect(104,50,110,50,gm,4),hi(108,52,102),
        rect(170,58,38,16,'#20262b',2,1.8),rect(180,60,16,5,gm,1,1.2),
        rect(168,82,34,9,bk,2,1.8),circ(185,86.5,2,st,1),
        circ(114,60,2.4,st,1),circ(206,92,2.4,st,1),
        path('M162 100 q2 22 -12 20',sw=5.8),path('M162 100 q2 22 -12 20',stroke='#8b959c',sw=3.0),path('M155 100 Q150.5 107 155 114',sw=6.4),path('M155 100 Q150.5 107 155 114',stroke='#cfd5d9',sw=3.2),
        poly('122,98 150,98 134,138 110,138',wd,2.4),stipple_poly('122,98 150,98 134,138 110,138')]
    # side-saddle: shell carrier strap on the receiver side, shells standing in loops
    o+=[rect(110,62,56,20,cv,3,2.2),line(112,64,164,64,'#8fa088',1,.5)]
    for i in range(4):
        x=116+i*13
        o+=[rect(x,60,10,16,rd,2,1.5),rect(x,70,10,7,'#c9a24a',1,1.2),rect(x+.5,60,9,4,'#d8dde0',1,1),line(x-1.5,66,x+11.5,66,OL,2,.9)]
    # barrel + magazine tube + vent rib + bead sight
    o+=[rect(212,54,156,13,gm,2.2),hi(214,56,152),rect(212,70,128,12,st,2.2),
        rect(210,52,10,32,bk,2),rect(322,66,14,20,bk,2,2),
        rect(366,52,8,15,bk,1.5,2),circ(370,56,2.2,'#0a0c0d',1),
        rect(354,43,7,10,bk,1.2,1.5),circ(357.5,43,2.5,'#d8dde0',1)]
    # pump forend with ribs
    o+=[rect(226,68,96,18,wd,5,2.6),ticks(236,314,72,84,9,'#2a160b',2.4,.7),hi(232,70,84,1.4,.2)]
    o+=[rect(206,94,10,5,AMB,1.2,1.5),text(124,50,'SG12',AMB,8,'bold','start',True),
        scratch((110,54,160,54),(230,56,300,56),(232,88,300,88))]
    return ''.join(o)
GUNS=[('AR98 Vanguard','Assault rifle · Basic Issue','Modular gas-operated rifle: top rail, forward assist, 30-round mag',vanguard()),
      ('AR54 Garrison','Assault rifle · Basic Issue','Short-stroke piston carbine: carry-handle sight, folding stock, steel mag',garrison()),
      ('PS12 Plainsman','Pistol · Basic Issue','Slide-fed service pistol: serrated slide, rail frame, lanyard ring',plainsman()),
      ('SG12 Scattergun','Shotgun · Shock Trooper','Pump-action: tube magazine, side-saddle shells, vent rib, wood stock',scattergun())]
cells=[]
W,H=560,330
for i,(n,sub,desc,art) in enumerate(GUNS):
    x=(i%2)*(W+20)+20;y=(i//2)*(H+20)+20
    cells.append(f'<g transform="translate({x},{y})"><rect width="{W}" height="{H}" rx="4" fill="#161b1f" stroke="#2c343a" stroke-width="2"/>'
      f'<g transform="translate(18,14) scale(1.36)">{art}</g>'
      f'<line x1="16" y1="246" x2="{W-16}" y2="246" stroke="#2c343a" stroke-width="2"/>'
      f'{text(20,276,n,"#f0f2f0",22,"bold")}{text(20,298,sub,"#e0b234",14)}{text(20,318,desc,"#8e99a1",12)}</g>')
svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="720" viewBox="0 0 1200 720">{defs()}<rect width="1200" height="720" fill="#0e1215"/>{"".join(cells)}</svg>'
open('sheet2.svg','w').write(svg)
