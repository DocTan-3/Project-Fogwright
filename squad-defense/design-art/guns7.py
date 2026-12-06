from lib import *
import guns3, guns4, guns5
from guns2 import AMB
from guns4 import G,GM,BK,ST,card,lab
from guns5 import hand,CY
def cut(x,y,w,h,r=6): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="#161b1f" stroke="{OL}" stroke-width="2.2"/>'
OLV=('#58634a','#323a28'); WH=('#eceeed','#aeb4b7'); RED='#c94040'; GRN='#6dff9c'
def trencher_side():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(OLV)
    o=[rect(2,56,8,42,bk,2.5),path('M10 62 L84 62',sw=7),path('M10 62 L84 62',stroke='#aab3b9',sw=4),path('M10 94 L84 86',sw=7),path('M10 94 L84 86',stroke='#aab3b9',sw=4),   # folding wire stock
       rect(80,56,8,36,st,2,2),
       rect(86,54,124,36,gm,4),hi(90,56,116),rect(150,60,34,12,'#20262b',2,1.8),circ(98,64,2.2,st,1),
       rect(90,46,118,8,bk,1.5,2),ticks(94,204,47,53,8,'#9aa4ac',1.2,.5),rect(96,38,10,8,bk,1.5,1.6),rect(190,36,8,10,bk,1.5,1.6),   # top rail + iron sights
       poly('108,88 134,88 124,132 98,132',pl),stipple_poly('108,88 134,88 124,132 98,132'),path('M148 90 q2 22 -12 20',sw=5.6),path('M148 90 q2 22 -12 20',stroke='#8b959c',sw=2.8000000000000003),path('M141 90 Q136.5 97 141 104',sw=6.4),path('M141 90 Q136.5 97 141 104',stroke='#cfd5d9',sw=3.2),
       poly('161,90 187,90 189,146 163,146',bk),rect(161,142,28,6,st,1.5,1.8),''.join(line(165,100+i*10,185,100+i*10,'#566069',1.4,.7) for i in range(4)),   # 40-rd straight mag
       rect(208,56,56,30,gm,3),''.join(rect(216+i*12,62,7,18,'#0a0c0d',1.5,1.2) for i in range(4)),hi(210,58,52),
       poly('222,86 240,86 238,118 224,118',pl),stipple_poly('222,86 240,86 238,118 224,118'),                                                  # vertical foregrip
       rect(262,66,28,10,gm,2),rect(288,58,16,26,bk,2.4),ticks(292,302,60,82,4,'#8a949c',1.5,.6),
       rect(204,86,12,5,AMB,1.2,1.5),text(94,84,'SMG15',AMB,7,'bold','start',True),scratch((92,58,140,58),(212,60,260,60))]
    o+=[rect(90,40,12,6,st,1.5,1.6),circ(108,66,3.6,st,1.6),line(108,66,114,60,'#8b959c',2,1),''.join(circ(176,102+i*10,1.8,'#0a0c0d',.5) for i in range(4)),rect(158,86,36,7,bk,2,1.8),rect(96,128,34,4,bk,1.5,1.6),circ(112,126,0,'none'),rect(236,88,10,4,st,1.2,1.4),''.join(circ(214+i*0,0,0,'none') for i in range(1)),rect(122,56,24,6,'#20262b',1.5,1.4),''.join(line(130+i*5,56,130+i*5,62,'#566069',1,.7) for i in range(4)),rect(268,66,10,10,'#20262b',2,1.6),circ(240,70,2,st,1)]
    return ''.join(o)
def trencher_top():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(OLV)
    return ''.join([rect(2,-15,8,30,bk,2.5),path('M10 -11 L84 -11',sw=6),path('M10 11 L84 11',sw=6),path('M10 -11 L84 -11',stroke='#aab3b9',sw=3),path('M10 11 L84 11',stroke='#aab3b9',sw=3),rect(80,-14,8,28,st,2,2),
       rect(86,-14,124,28,gm,4),hi(90,-12,116),rect(150,3,34,8,'#20262b',2,1.6),rect(90,-5,118,10,bk,1.5,2),ticks(94,204,-4,4,8,'#9aa4ac',1.2,.5),
       rect(208,-14,56,28,gm,3),''.join(rect(216+i*12,-9,7,18,'#0a0c0d',1.5,1.2) for i in range(4)),
       rect(262,-5,28,10,gm,2),rect(288,-12,16,24,bk,2.4),ticks(292,302,-11,11,4,'#8a949c',1.5,.6),rect(204,-14,12,5,AMB,1.2,1.5)])
def hornet_side():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(OLV)
    o=[rect(50,54,112,24,gm,4),hi(54,56,104),ticks(122,156,56,62,6,'#9aa4ac',1.2,.5),rect(104,58,34,10,'#20262b',2,1.8),           # slide + serrations + port
       rect(46,62,10,8,bk,1.5,1.6),rect(150,46,8,8,bk,1.5,1.6),rect(60,46,8,8,bk,1.5,1.6),                                             # rear + front sight
       poly('50,78 150,78 150,88 98,88 98,94 50,94',pl),
       poly('52,92 84,92 78,130 46,134',pl),stipple_poly('52,92 84,92 78,130 46,134'),path('M98 92 q2 22 -12 20',sw=5.6),path('M98 92 q2 22 -12 20',stroke='#8b959c',sw=2.8000000000000003),path('M91 92 Q86.5 99 91 106',sw=6.4),path('M91 92 Q86.5 99 91 106',stroke='#cfd5d9',sw=3.2),   # raked grip + guard + trigger
       poly('50,132 74,128 68,168 44,172',bk),poly('41,170 72,166 73,173 42,177',st,1.5),''.join(line(51-(8+i*8)*.14,134+i*8,73-(8+i*8)*.14,130+i*8,'#566069',1.4,.7) for i in range(4)),   # 25-rd extended mag
       rect(160,56,22,18,bk,2.2),ticks(164,178,58,72,4,'#8a949c',1.5,.6),                                                            # compensator
       rect(130,78,28,5,AMB,1.2,1.5),text(58,72,'PS22',AMB,7,'bold','start',True)]
    o+=[circ(118,80,2.2,st,1.2),circ(86,94,2.4,st,1.2),rect(40,132,34,4,bk,1.5,1.6),circ(50,138,2.6,'#0a0c0d',1),''.join(circ(61-i*.5,142+i*10,1.7,'#0a0c0d',.5) for i in range(3)),ticks(112,150,80,86,6,'#9aa4ac',1.2,.5),''.join(line(60+i*5,54,60+i*5,74,'#566069',1.2,.7) for i in range(3)),rect(98,62,12,6,'#20262b',1.5,1.4),rect(158,60,6,10,'#20262b',1.5,1.4),circ(66,106,2,'#0a0c0d',.6)]
    return ''.join(o)
def hornet_top():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(OLV)
    return ''.join([rect(50,-12,112,24,gm,4),hi(54,-10,104),rect(104,3,34,8,'#20262b',2,1.6),rect(46,-4,10,8,bk,1.5,1.6),rect(150,-4,8,8,bk,1.5,1.6),
       rect(160,-9,22,18,bk,2.2),ticks(164,178,-8,8,4,'#8a949c',1.5,.6),rect(130,-12,28,5,AMB,1.2,1.5)])
def whisper_side():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(('#4c555d','#2b3238'))
    o=[rect(2,56,10,34,bk,3),rect(10,60,64,26,pl,4),hi(14,62,56),''.join(line(24+i*10,62,24+i*10,84,'#3d454c',1.4,.6) for i in range(5)),   # boxy telescoping stock
       rect(70,52,104,40,pl,4),hi(74,54,96),rect(112,60,34,12,'#0a0c0d',2,1.8),circ(84,62,2.2,st,1),                                 # boxy receiver
       rect(80,44,58,8,bk,1.5,2),ticks(84,134,45,51,6,'#9aa4ac',1.2,.5),                                                              # short top rail
       poly('88,92 114,92 106,136 80,136',pl),rect(86,106,26,8,'#e0b234',1.5,1.6),path('M128 94 q2 22 -12 20',sw=5.6),path('M128 94 q2 22 -12 20',stroke='#8b959c',sw=2.8000000000000003),path('M121 94 Q116.5 101 121 108',sw=6.4),path('M121 94 Q116.5 101 121 108',stroke='#cfd5d9',sw=3.2),   # grip + yellow band
       poly('138,92 164,92 166,134 140,134',bk),rect(138,130,28,6,st,1.5,1.8),
       rect(172,50,116,38,pl,10,2.6),hi(176,52,108),''.join(circ(188+i*10,62,1.7,'#0a0c0d',.4)+circ(188+i*10,76,1.7,'#0a0c0d',.4) for i in range(10)),   # fat perforated integral suppressor shroud
       rect(284,54,10,30,bk,3),rect(168,52,8,34,st,2,2),
       text(78,84,'SMG9',AMB,7,'bold','start',True)]
    o+=[rect(76,42,10,6,st,1.5,1.6),circ(92,70,3.6,st,1.6),line(92,70,98,64,'#8b959c',2,1),''.join(circ(152,100+i*9,1.8,'#0a0c0d',.5) for i in range(4)),rect(134,86,36,6,bk,2,1.8),ticks(284,296,56,82,3,'#3a444c',1.2,.6),rect(112,44,26,4,'#20262b',1,1.2),''.join(line(88+i*10,44,88+i*10,52,'#566069',1,.7) for i in range(5)),rect(76,96,10,4,st,1.2,1.4),rect(158,60,14,4,AMB,1,1.2)]
    return ''.join(o)
def whisper_top():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(('#4c555d','#2b3238'))
    return ''.join([rect(2,-14,10,28,bk,3),rect(10,-11,64,22,pl,4),rect(70,-15,104,30,pl,4),hi(74,-13,96),rect(112,3,34,8,'#0a0c0d',2,1.6),rect(80,-5,58,10,bk,1.5,2),ticks(84,134,-4,4,6,'#9aa4ac',1.2,.5),
       rect(172,-16,116,32,pl,10,2.6),hi(176,-14,108),''.join(circ(188+i*10,-8,1.7,'#0a0c0d',.4)+circ(188+i*10,8,1.7,'#0a0c0d',.4) for i in range(10)),rect(284,-14,10,28,bk,3),rect(168,-15,8,30,st,2,2)])
def syringe_side():
    bk,st,pl=G(BK),G(ST),G(WH)
    o=[rect(50,54,112,22,pl,5),hi(54,56,104),rect(60,56,60,18,'#d9dcdc',3,1.4),                                                      # white slide/body
       rect(70,38,70,18,'#1c2a22',6,2.4),rect(74,41,62,12,grad('#7bffae','#1f9b57'),4,1),rect(74,41,62,4,'#d6ffe6',2,0),f'<rect x="70" y="38" width="70" height="18" rx="6" fill="{GRN}" opacity=".15"/>',   # clear dart chamber, glowing green fluid
       rect(60,48,8,8,bk,1.5,1.6),rect(144,48,8,8,bk,1.5,1.6),
       poly('50,76 150,76 150,84 96,84 96,90 50,90',pl),
       poly('52,88 84,88 78,128 46,132',pl),rect(56,100,18,18,'#f6f6f6',2,1.4),rect(63,102,4,14,RED,0.5,0)+rect(58,107,14,4,RED,0.5,0),   # grip with cross
       path('M98 90 q2 22 -12 20',sw=5.6),path('M98 90 q2 22 -12 20',stroke='#8b959c',sw=2.8000000000000003),path('M91 90 Q86.5 97 91 104',sw=6.4),path('M91 90 Q86.5 97 91 104',stroke='#cfd5d9',sw=3.2),
       poly('50,132 74,128 68,164 44,168',bk),poly('41,166 72,162 73,169 42,173',st,1.5),poly('50,140 69,137 67,148 48,151',grad('#7bffae','#1f9b57'),1.4),                      # dart magazine
       rect(160,58,40,12,bk,2),ticks(166,196,59,69,6,'#8a949c',1.4,.6),rect(198,56,6,16,st,1.5,1.8),                                  # short ribbed barrel
       rect(124,76,28,5,RED,1.2,1.5),text(100,70,'PS18',RED,7,'bold','start',True)]
    o+=[rect(64,36,8,20,st,1.8,1.8),rect(138,36,8,20,st,1.8,1.8),''.join(line(78+i*6,38,78+i*6,42,'#0b4a2a',1.2,.8) for i in range(9)),rect(44,58,8,8,st,1.5,1.6),circ(48,62,1.6,'#0a0c0d',.4),circ(132,64,2.2,'#6dff9c',1),circ(86,94,2.4,st,1.2),rect(40,128,34,4,'#8b959c',1.5,1.6),''.join(line(52+i*5,98,50+i*5,120,'#cfd4d6',1,.5) for i in range(4)),circ(100,80,2,st,1.2),rect(160,56,6,16,st,1.5,1.6)]
    return ''.join(o)
def syringe_top():
    bk,st,pl=G(BK),G(ST),G(WH)
    return ''.join([rect(50,-11,112,22,pl,5),hi(54,-9,104),rect(70,-8,70,16,'#1c2a22',6,2.4),rect(74,-5,62,10,grad('#7bffae','#1f9b57'),4,1),rect(160,-6,40,12,bk,2),ticks(166,196,-5,5,6,'#8a949c',1.4,.6),rect(198,-8,6,16,st,1.5,1.8),rect(124,-11,28,5,RED,1.2,1.5)])
def sparrow_side():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(WH)
    o=[rect(2,56,10,40,bk,3),rect(6,60,6,32,'#f4f4f4',1.5,1.6),rect(7,70,4,12,RED,0,0),rect(7,74,4,4,RED,0,0),                       # butt plate with red cross
       path('M12 62 L84 62',sw=5),path('M12 62 L84 62',stroke='#cfd4d6',sw=2.6),path('M12 92 L84 80',sw=5),path('M12 92 L84 80',stroke='#cfd4d6',sw=2.6),path('M30 62 L30 91',sw=3.4),path('M30 62 L30 91',stroke='#cfd4d6',sw=1.6),   # thin folding skeleton stock
       rect(80,54,10,32,st,2,2),circ(85,70,3,'#0a0c0d',1),                                                                             # fold hinge
       rect(88,52,128,36,pl,4),hi(92,54,120),rect(150,60,34,12,'#20262b',2,1.8),
       rect(92,44,110,8,bk,1.5,2),ticks(96,198,45,51,8,'#9aa4ac',1.2,.5),poly('164,44 170,38 192,38 198,44',bk,2),
       poly('108,88 134,88 124,130 98,130',bk),stipple_poly('108,88 134,88 124,130 98,130'),path('M148 90 q2 22 -12 20',sw=5.6),path('M148 90 q2 22 -12 20',stroke='#8b959c',sw=2.8000000000000003),path('M141 90 Q136.5 97 141 104',sw=6.4),path('M141 90 Q136.5 97 141 104',stroke='#cfd5d9',sw=3.2),
       poly('164,88 190,88 198,128 170,132',bk),rect(166,128,30,6,st,1.5,1.8),                                                       # 25-rd curved mag
       rect(216,56,82,28,pl,3),''.join(rect(224+i*13,62,7,16,'#0a0c0d',1.5,1.2) for i in range(5)),hi(218,58,78),
       rect(94,64,38,22,grad('#9aa06f','#5b6039'),3,2.2),rect(96,64,34,6,'#6e7449',2,1.6),rect(104,70,14,12,'#d6d2b4',1.5,1.4),     # side mag pouch with flap
       rect(296,66,28,10,gm,2),rect(322,58,16,26,bk,2.4),ticks(326,336,60,82,4,'#8a949c',1.5,.6),
       rect(206,86,12,5,AMB,1.2,1.5),text(142,84,'AR31',AMB,7,'bold','start',True),scratch((96,56,150,56),(220,60,290,60))]
    o+=[rect(94,42,12,6,st,1.5,1.6),circ(110,66,3.6,st,1.6),line(110,66,116,60,'#8b959c',2,1),''.join(circ(180,98+i*9,1.8,'#0a0c0d',.5) for i in range(4)),rect(160,86,38,7,bk,2,1.8),rect(112,126,0,0,bk),rect(300,66,22,8,'#20262b',1.5,1.4),rect(100,86,40,4,'#d8dcde',1,1),''.join(line(224+i*13,62,224+i*13,78,'#8a949c',.8,.5) for i in range(5)),rect(176,44,10,4,st,1,1.2)]
    return ''.join(o)
def sparrow_top():
    gm,bk,st,pl=G(GM),G(BK),G(ST),G(WH)
    return ''.join([rect(2,-15,10,30,bk,3),rect(6,-7,6,14,'#f4f4f4',1.5,1.6),path('M12 -12 L84 -12',sw=4.4),path('M12 12 L84 12',sw=4.4),path('M12 -12 L84 -12',stroke='#cfd4d6',sw=2),path('M12 12 L84 12',stroke='#cfd4d6',sw=2),rect(80,-14,10,28,st,2,2),
       rect(88,-14,128,28,pl,4),hi(92,-12,120),rect(150,3,34,8,'#20262b',2,1.6),rect(92,-5,110,10,bk,1.5,2),ticks(96,198,-4,4,8,'#9aa4ac',1.2,.5),rect(164,-8,34,16,bk,2,1.6),
       rect(216,-14,82,28,pl,3),''.join(rect(224+i*13,-9,7,18,'#0a0c0d',1.5,1.2) for i in range(5)),
       rect(94,14,38,14,grad('#9aa06f','#5b6039'),3,2.2),rect(296,-5,28,10,gm,2),rect(322,-12,16,24,bk,2.4),ticks(326,336,-11,11,4,'#8a949c',1.5,.6),rect(206,-14,12,5,AMB,1.2,1.5)])
guns3.MOUNTS.update({
 'trencher':{'M':((304,71),(304,0)),'O':((150,38),(150,0)),'G':((232,118),(232,0)),'B':((175,148),(175,0))},
 'hornet':{'M':((182,65),(182,0)),'O':((104,40),(104,0)),'B':((56,180),(56,0))},
 'whisper':{'M':((294,69),(294,0)),'O':((108,40),(108,0)),'G':((230,92),(230,0)),'B':((152,138),(152,0))},
 'syringe':{'M':((204,65),(204,0)),'O':((105,32),(105,0)),'B':((56,176),(56,0))},
 'sparrow':{'M':((338,71),(338,0)),'O':((180,34),(180,0)),'G':((270,92),(270,0)),'B':((184,136),(184,0))}})
H=290;W=1180
def row(i,n,sub,sd,tp,hs,ht,g=None,ts=0.98,tx=520,ty=110,sx=14,sc=0.98):
    mk=lambda v: guns3.markers(g,v) if g else ''
    c=lab(18,24,'SIDE')+f'<g transform="translate({sx},34) scale({sc})">{sd}{mk("side")}{"".join(hand(x,y,l) for x,y,l in hs)}</g>'
    c+=lab(tx,24,'TOP-DOWN')+f'<g transform="translate({tx},{ty}) scale({ts})">{tp}{mk("top")}{"".join(hand(x,y,l) for x,y,l in ht)}</g>'
    c+=lab(960,24,'IN-GAME SIZE')+f'<g transform="translate(960,{ty}) scale({0.3*ts})">{tp}</g>'
    return card(10,10+i*(H+10),W-20,H,n,sub,c)
rows=[row(0,'SMG15 Trencher','Engineers SMG · folding wire stock, top rail with iron sights, 40-round straight mag, slotted shroud, vertical foregrip. Rings: 1 trigger, 2 support.',trencher_side(),trencher_top(),[(120,110,'1'),(232,98,'2')],[(120,0,'1'),(232,0,'2')],'trencher'),
 row(1,'PS22 Hornet','Engineers machine pistol (one-handed) · extended 25-round mag, compensator, raked grip. Ring: 1 trigger hand only.',hornet_side(),hornet_top(),[(66,112,'1')],[(66,0,'1')],'hornet',1.4,560,100,40,0.95),
 row(2,'SMG9 Whisper','Engineers quiet SMG · boxy matte-black body, fat perforated integral suppressor shroud, short rail, yellow grip band. Rings: 1 trigger, 2 support.',whisper_side(),whisper_top(),[(100,114,'1'),(228,70,'2')],[(100,0,'1'),(228,0,'2')],'whisper'),
 row(3,'PS18 Syringe','Medical dart pistol (one-handed) · clear dart chamber with glowing green fluid, cross on grip, short ribbed barrel. Ring: 1 trigger hand only.',syringe_side(),syringe_top(),[(66,112,'1')],[(66,0,'1')],'syringe',1.4,560,100,40,0.95),
 row(4,'AR31 Sparrow','Medical compact AR · off-white carbine, thin folding skeleton stock with red cross plate, spare-mag pouch on the right side of the receiver. Rings: 1 trigger, 2 support.',sparrow_side(),sparrow_top(),[(120,110,'1'),(262,72,'2')],[(120,0,'1'),(262,0,'2')],'sparrow')]
HH=10+5*(H+10)
open('sheet10.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{HH}">{defs()}<rect width="{W}" height="{HH}" fill="#0e1215"/>{"".join(rows)}</svg>')
