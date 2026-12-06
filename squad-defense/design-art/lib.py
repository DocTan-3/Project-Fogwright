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
