from lib import *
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
    o=[rect(262,-10,30,20,BK,3,2.4)]  # mounts UNDER the handguard: drawn before the gun so the barrel/handguard covers it; only the splayed legs show
    for sgn in (-1,1):
        x0,y0=276,sgn*8; xm,ym=298,sgn*26; xf,yf=312,sgn*42
        o+=[path(f'M{x0} {y0} L{xm} {ym}',sw=13.2),path(f'M{x0} {y0} L{xm} {ym}',stroke='#aab3b9',sw=10),
            rect(xm-5,ym-4,10,8,DK,2,1.8),path(f'M{xm} {ym} L{xf} {yf}',sw=9.6),path(f'M{xm} {ym} L{xf} {yf}',stroke='#c5ccd0',sw=6.4),
            circ(xf,yf,5.5,RB,1.8)]
    return ''.join(o)
