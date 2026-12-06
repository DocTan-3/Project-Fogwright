from lib import *
import guns2, guns3
from guns2 import AMB
from guns4 import card,lab
BK=grad('#3c434a','#20262b'); ST=grad('#9aa4ac','#59626a'); DK=grad('#2a3036','#14181b'); RB=grad('#2a2a2a','#0e0e0e')
def leg_side(px,py,mx,my,fx,fy,shade=1.0):
    # upper tube (pivot->mid), release collar, thinner lower extension (mid->foot), spike foot
    import math
    def seg(x1,y1,x2,y2,w,fill):
        return path(f'M{x1} {y1} L{x2} {y2}',sw=w+3.2)+path(f'M{x1} {y1} L{x2} {y2}',stroke=fill,sw=w)
    return ''.join([seg(px,py,mx,my,9,'#aab3b9' if shade==1 else '#6f7880'),
        rect(mx-6,my-4,12,10,DK,2,1.8),
        seg(mx,my+3,fx,fy-5,6,'#c5ccd0' if shade==1 else '#848d94'),
        poly(f'{fx-7},{fy-6} {fx+7},{fy-6} {fx+10},{fy+3} {fx-10},{fy+3}',RB,1.8),
        f'<line x1="{px}" y1="{py+2}" x2="{mx-1}" y2="{my-2}" stroke="#fff" stroke-width="1" opacity=".35"/>'])
def bipod_deployed_side():
    # clamp on the underside rail of the handguard, pivot housing, spring, two legs (far leg drawn first, darker)
    o=[rect(256,94,40,8,DK,2,2),ticks(260,292,95,101,6,'#9aa4ac',1.2,.5),                # rail clamp
       leg_side(282,106,300,134,308,158,.6),
       rect(266,100,28,12,BK,3,2.4),circ(280,106,4.2,ST,1.8),circ(280,106,1.4,'#0a0c0d',.5),
       leg_side(276,108,290,136,294,160,1.0),
       rect(270,108,12,6,DK,2,1.8),rect(262,98,6,10,ST,1.5,1.8),circ(264,94,2,'#4fc3f7',1)]  # latch lug + status light
    return ''.join(o)
def bipod_folded_side():
    # legs swung forward and clipped along the underside of the handguard
    o=[rect(256,94,40,8,DK,2,2),rect(266,100,28,12,BK,3,2.4),circ(280,106,4.2,ST,1.8),
       path('M284 108 L330 108',sw=10.4),path('M284 108 L330 108',stroke='#aab3b9',sw=7),rect(300,104,10,8,DK,2,1.8),
       path('M312 108 L326 108',sw=7.4),path('M312 108 L326 108',stroke='#c5ccd0',sw=4.4),poly('324,102 334,103 334,113 324,114',RB,1.6),
       rect(318,98,6,12,ST,1.5,1.8)]  # retention clip
    return ''.join(o)
def bipod_deployed_top():
    o=[rect(252,-17,46,34,DK,3,2.4),rect(262,-12,30,24,BK,3,2.4),circ(277,0,5,ST,1.8),circ(277,0,1.8,'#0a0c0d',.5),rect(256,-16,8,6,ST,1.5,1.6),rect(256,10,8,6,ST,1.5,1.6)]
    for sgn in (-1,1):
        x0,y0=276,sgn*8; xm,ym=298,sgn*26; xf,yf=312,sgn*42
        o+=[path(f'M{x0} {y0} L{xm} {ym}',sw=13.2),path(f'M{x0} {y0} L{xm} {ym}',stroke='#aab3b9',sw=10),
            rect(xm-5,ym-4,10,8,DK,2,1.8),path(f'M{xm} {ym} L{xf} {yf}',sw=9.6),path(f'M{xm} {ym} L{xf} {yf}',stroke='#c5ccd0',sw=6.4),
            circ(xf,yf,5.5,RB,1.8)]
    return ''.join(o)
def card2(): pass
def vang(opts,extra):
    return guns2.vanguard(opts)+extra
W=1180;H=540
def build():
    ground='<line x1="-10" y1="164" x2="420" y2="164" stroke="#4a545b" stroke-width="2" stroke-dasharray="6 5"/>'
    c1=lab(18,24,'SIDE · DEPLOYED (standing still)')+f'<g transform="translate(14,30)">{ground}{guns2.vanguard({})}{bipod_deployed_side()}</g>'
    c1+=lab(520,24,'SIDE · FOLDED (moving)')+f'<g transform="translate(520,30)">{guns2.vanguard({})}{bipod_folded_side()}</g>'
    c1+=lab(18,236,'TOP-DOWN · DEPLOYED (legs splay out)')+f'<g transform="translate(14,300)">{guns3.top_vanguard({})}{bipod_deployed_top()}</g>'
    c1+=lab(520,236,'CLOSE-UP (side, deployed)')+'<clipPath id="cu"><rect x="520" y="244" width="620" height="226"/></clipPath>'
    c1+=f'<rect x="520" y="244" width="620" height="226" fill="#10151a" stroke="#2c343a"/><g clip-path="url(#cu)"><g transform="translate(-60,-30) scale(3.0)">{bipod_deployed_side()}</g></g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H+20}">{defs()}<rect width="{W}" height="{H+20}" fill="#0e1215"/>'+card(10,10,W-20,H,'BP6 Steady Bipod','Rail clamp, pivot housing, spring, telescoping legs with release collars, rubber feet. Deploys when you stand still, folds forward along the handguard when you move.',c1)+'</svg>'
open('sheet8.svg','w').write(build())
