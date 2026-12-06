OL='#14181b'
def P(pts,fill,sw=3): return f'<polygon points="{pts}" fill="{fill}" stroke="{OL}" stroke-width="{sw}" stroke-linejoin="round"/>'
def R(x,y,w,h,fill,r=3,sw=3): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{OL}" stroke-width="{sw}" stroke-linejoin="round"/>'
def L(x,y,w,h,c='rgba(255,255,255,.22)'): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{c}"/>'
def D(x,y,r,fill,sw=2): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{OL}" stroke-width="{sw}"/>'
def TX(x,y,s,c='#cfd6da',sz=15,w='normal',a='start'): return f'<text x="{x}" y="{y}" fill="{c}" font-family="DejaVu Sans, sans-serif" font-size="{sz}" font-weight="{w}" text-anchor="{a}">{s}</text>'
STEEL='#59626a';DARK='#2f353b';MID='#6d777f';OLIVE='#5a6448';AMB='#e0b234';TAN='#8a7c5a'
def vanguard():
    return ''.join([
     P('18,70 112,64 112,104 44,112 18,100',DARK),L(24,72,70,3),
     R(110,56,128,44,OLIVE),L(114,59,120,3),R(112,48,96,9,STEEL,2),
     ''.join(f'<rect x="{x}" y="44" width="3" height="6" fill="{OL}"/>' for x in range(118,206,12)),
     R(236,60,100,36,MID),''.join(f'<rect x="{x}" y="66" width="3" height="24" fill="{OL}" opacity=".55"/>' for x in range(248,330,12)),L(238,63,96,3),
     R(334,73,52,11,DARK),R(380,68,16,21,STEEL,2),R(346,60,5,13,DARK,1),
     P('168,100 204,100 212,142 188,150',DARK),L(172,104,6,36),
     P('120,100 148,100 138,138 116,138',DARK),
     '<path d="M150 100 q4 22 24 18" fill="none" stroke="'+OL+'" stroke-width="3"/>',
     R(214,64,24,8,AMB,2),R(126,60,20,6,STEEL,1)])
def garrison():
    return ''.join([
     P('20,84 84,76 84,92 20,92',DARK,3),R(8,76,16,24,MID,3),L(26,80,52,2),
     R(84,64,116,36,'#7a6f52'),L(88,67,108,3),R(88,54,70,9,STEEL,2),D(122,48,6,'#3a8ad8'),
     R(198,66,70,30,MID),''.join(f'<rect x="{x}" y="70" width="3" height="22" fill="{OL}" opacity=".55"/>' for x in range(208,262,10)),
     R(266,74,62,10,DARK),R(322,69,18,20,STEEL,2),R(290,64,5,10,DARK,1),
     P('144,100 168,100 172,150 150,150',DARK),L(148,104,4,38),
     P('96,100 118,100 110,134 92,134',DARK),R(200,64,14,8,AMB,2)])
def plainsman():
    return ''.join([
     R(60,40,170,34,MID,5),L(66,43,158,3),''.join(f'<rect x="{x}" y="48" width="3" height="22" fill="{OL}" opacity=".6"/>' for x in range(70,98,7)),
     R(224,48,18,18,DARK,3),R(70,36,12,6,DARK,1),R(210,34,10,7,DARK,1),
     P('60,72 150,72 150,86 124,92 124,140 70,140 78,92 60,86',DARK),
     R(88,86,50,10,'#454c52',2),L(86,100,4,36),
     '<path d="M130 96 q-6 -12 10 -12" fill="none" stroke="'+OL+'" stroke-width="3"/>',
     R(100,100,6,6,AMB,1)])
def scattergun():
    return ''.join([
     P('14,66 104,62 104,106 52,118 14,102','#7a4a2a'),L(20,70,76,3,'rgba(255,255,255,.18)'),
     R(102,56,70,40,DARK),L(106,59,60,3),R(172,62,150,16,MID),
     R(172,82,140,13,STEEL),R(258,76,60,24,'#7a4a2a',4),''.join(f'<rect x="{x}" y="80" width="3" height="16" fill="{OL}" opacity=".5"/>' for x in range(264,314,9)),
     R(316,62,64,14,DARK),R(374,59,14,20,STEEL,2),R(332,52,5,10,DARK,1),
     P('112,96 138,96 130,136 108,136',DARK),R(150,60,14,8,AMB,2)])
GUNS=[('AR98 Vanguard','Assault rifle · Basic Issue',vanguard(),'#1a1f22'),
      ('AR54 Garrison','Assault rifle · Basic Issue',garrison(),'#1a1f22'),
      ('PS12 Plainsman','Pistol · Basic Issue',plainsman(),'#1a1f22'),
      ('SG12 Scattergun','Shotgun · Shock Trooper',scattergun(),'#1a1f22')]
cells=[]
for i,(n,sub,art,bg) in enumerate(GUNS):
    x=(i%2)*440+20;y=(i//2)*250+20
    cells.append(f'<g transform="translate({x},{y})"><rect width="420" height="230" rx="4" fill="{bg}" stroke="#2c343a" stroke-width="2"/><g transform="translate(10,22)">{art}</g>{TX(16,192,n,"#f0f2f0",20,"bold")}{TX(16,214,sub,"#8e99a1",14)}</g>')
svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="520" viewBox="0 0 900 520"><rect width="900" height="520" fill="#101417"/>{"".join(cells)}</svg>'
open('sample.svg','w').write(svg)
