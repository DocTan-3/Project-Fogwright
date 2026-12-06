OL='#12161a'
_g=[]
def grad(c1,c2,vert=True):
    i=f'g{len(_g)}'
    _g.append(f'<linearGradient id="{i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></linearGradient>')
    return f'url(#{i})'
def defs(): return '<defs>'+''.join(_g)+'</defs>'
def poly(pts,fill,sw=2.5): return f'<polygon points="{pts}" fill="{fill}" stroke="{OL}" stroke-width="{sw}" stroke-linejoin="round"/>'
def path(d,fill='none',sw=2.5,stroke=OL,extra=''): return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round" stroke-linecap="round" {extra}/>'
def rect(x,y,w,h,fill,r=2,sw=2.5): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{OL}" stroke-width="{sw}" stroke-linejoin="round"/>'
def line(x1,y1,x2,y2,c=OL,w=1.5,o=1): return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{c}" stroke-width="{w}" opacity="{o}" stroke-linecap="round"/>'
def circ(x,y,r,fill,sw=2): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{OL}" stroke-width="{sw}"/>'
def hi(x,y,w,h=1.6,o=.3): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff" opacity="{o}"/>'
def ticks(x0,x1,y0,y1,step,c=OL,w=1.4,o=.6): 
    out=[];x=x0
    while x<=x1: out.append(line(x,y0,x,y1,c,w,o)); x+=step
    return ''.join(out)
def stipple(x,y,w,h,step=5):
    out=[]
    for i in range(0,int(w),step):
        for j in range(0,int(h),step):
            out.append(f'<circle cx="{x+i+(j//step%2)*2}" cy="{y+j}" r="0.9" fill="#000" opacity=".45"/>')
    return ''.join(out)
def scratch(*pts): return ''.join(line(*p,c='#d9dee0',w=.9,o=.35) for p in pts)
def text(x,y,s,c='#cfd6da',sz=15,w='normal',a='start',mono=False):
    f='DejaVu Sans Mono, monospace' if mono else 'DejaVu Sans, sans-serif'
    return f'<text x="{x}" y="{y}" fill="{c}" font-family="{f}" font-size="{sz}" font-weight="{w}" text-anchor="{a}">{s}</text>'
def stipple_poly(pts,step=6,inset=3.2,r=1.0):
    P=[tuple(map(float,p.split(','))) for p in pts.split()]
    xs=[p[0] for p in P];ys=[p[1] for p in P]
    def inside(x,y):
        c=False;n=len(P)
        for i in range(n):
            x1,y1=P[i];x2,y2=P[(i+1)%n]
            if (y1>y)!=(y2>y) and x<(x2-x1)*(y-y1)/(y2-y1)+x1: c=not c
        return c
    def dist(x,y):
        d=1e9
        for i in range(len(P)):
            x1,y1=P[i];x2,y2=P[(i+1)%len(P)]
            dx,dy=x2-x1,y2-y1;L=dx*dx+dy*dy or 1
            t=max(0,min(1,((x-x1)*dx+(y-y1)*dy)/L))
            d=min(d,((x-x1-t*dx)**2+(y-y1-t*dy)**2)**.5)
        return d
    out=[];row=0;y=min(ys)+inset
    while y<max(ys)-inset:
        x=min(xs)+inset+(step/2 if row%2 else 0)
        while x<max(xs):
            if inside(x,y) and dist(x,y)>=inset: out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="#000" opacity=".5"/>')
            x+=step
        y+=step*0.87;row+=1
    return ''.join(out)
def guard_loop(xr,xf,yt,yb):
    """Closed trigger guard like the reference drawings: leaves the grip's front edge, squared loop under the trigger, front end flush on the magwell/receiver; one crescent trigger inside."""
    d=f"M{xr} {yt} L{xr-5} {yb-6} Q{xr-5} {yb} {xr+1} {yb} L{xf-6} {yb} Q{xf} {yb} {xf} {yb-6} L{xf} {yt-3}"
    tx=xr+(xf-xr)*0.38
    t=f"M{tx+1:.1f} {yt} Q{tx-3.5:.1f} {yt+7} {tx+1:.1f} {yt+14}"
    return path(d,sw=7.5)+path(d,stroke='#8b959c',sw=4)+path(t,sw=6.4)+path(t,stroke='#cfd5d9',sw=3.2)
