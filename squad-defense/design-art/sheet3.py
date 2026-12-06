from lib import *
import guns2, guns3, att
def card(x,y,w,h,title,sub,content):
    return f'<g transform="translate({x},{y})"><rect width="{w}" height="{h}" rx="4" fill="#161b1f" stroke="#2c343a" stroke-width="2"/>{content}{text(18,h-34,title,"#f0f2f0",20,"bold")}{text(18,h-14,sub,"#e0b234",13)}</g>'
def label(x,y,s): return text(x,y,s,'#8e99a1',12,'bold')
W=1180;H=300
rows=[('AR98 Vanguard','Side view with mount points  ·  top-down view  ·  in-game size','vanguard',guns2.vanguard(),guns3.top_vanguard()),
      ('AR54 Garrison','Side view  ·  top-down  ·  in-game size','garrison',guns2.garrison(),guns3.top_garrison()),
      ('PS12 Plainsman','Side view  ·  top-down  ·  in-game size','plainsman',guns2.plainsman(),guns3.top_plainsman()),
      ('SG12 Scattergun','Side view  ·  top-down  ·  in-game size','scattergun',guns2.scattergun(),guns3.top_scattergun())]
out=[]
for i,(n,sub,g,sd,tp) in enumerate(rows):
    c=''
    c+=label(18,24,'SIDE (loadout screen)')+f'<g transform="translate(14,34) scale(1.0)">{sd}<g transform="translate(0,0)">{guns3.markers(g,"side")}</g></g>'
    c+=label(520,24,'TOP-DOWN (mission, rotated to face aim)')+f'<g transform="translate(520,100) scale(1.0)">{tp}{guns3.markers(g,"top")}</g>'
    c+=label(960,24,'IN-GAME SIZE')+f'<g transform="translate(960,100) scale(0.33)">{tp}</g>'
    out.append(card(10,10+i*(H+10),W-20,H,n,sub,c))
HH=10+4*(H+10)
svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{HH}">{defs()}<rect width="{W}" height="{HH}" fill="#0e1215"/>{"".join(out)}</svg>'
open('sheet3.svg','w').write(svg)
# sheet 4: attachments on Vanguard
guns2.ATT_SIDE_VANGUARD=att.side
loads=[('Bare gun','No attachments: complete and balanced on its own',{}),
       ('Marksman build','LR4 Eagle Scope (optic)  +  SU7 Hushcap Suppressor (muzzle)  +  BP6 Steady Bipod (grip)',{'optic':'eagle','muzzle':'supp','grip':'bipod'}),
       ('Run-and-gun build','MZ3 Skyline Compensator (muzzle)  +  MG5 Quickdraw Mag (magazine)',{'muzzle':'comp','mag':'quick'})]
out=[]; H4=300
for i,(n,sub,o) in enumerate(loads):
    sd=guns2.vanguard(o); tp=guns3.top_vanguard(o)+''.join(att.top(o))
    c=label(18,24,'SIDE')+f'<g transform="translate(10,34) scale(1.0)">{sd}</g>'
    c+=label(500,24,'TOP-DOWN')+f'<g transform="translate(500,110) scale(1.0)">{tp}</g>'
    c+=label(1020,24,'IN-GAME')+f'<g transform="translate(1020,110) scale(0.26)">{tp}</g>'
    out.append(card(10,10+i*(H4+10),W-20,H4,n,sub,c))
HH=10+3*(H4+10)
svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{HH}">{defs()}<rect width="{W}" height="{HH}" fill="#0e1215"/>{"".join(out)}</svg>'
open('sheet4.svg','w').write(svg)
