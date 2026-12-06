from lib import *
# attachments drawn at the Vanguard mount points (same x axis)
def side(opts):
    o=[]; bk=grad('#3c434a','#20262b'); st=grad('#8a949c','#4a525a'); gm=grad('#6a747c','#3b434a')
    if opts.get('optic')=='eagle':
        o+=[rect(122,38,16,10,bk,1.5,2),rect(188,38,16,10,bk,1.5,2),                       # mounts
            rect(116,22,100,16,grad('#3a4046','#1d2226'),7,2.6),hi(124,24,84),
            rect(210,20,12,20,gm,3,2.4),circ(216,30,5,'#7fd69a',1.4),                       # front lens (green tint)
            rect(112,24,10,12,gm,3,2),rect(148,17,16,6,st,2,1.8),circ(156,17,0,'none')]     # rear eyepiece + adjuster
    if opts.get('muzzle')=='supp':
        o+=[rect(366,66,24,20,bk,2),rect(388,64,78,24,grad('#e8ece8','#9aa09c'),6,2.6),ticks(398,458,66,86,9,'#4a8a5a',2.2,.7),rect(452,62,10,28,'#3f7f4f',3,2),
            rect(392,66,34,3,'#fff',1,1),text(402,81,'+',"#c0392b",12,'bold')]
    if opts.get('muzzle')=='comp':
        o+=[rect(366,66,20,20,bk,2),rect(382,62,22,28,grad('#8fc3e6','#4d82a8'),4,2.4),ticks(388,400,64,88,6,OL,2.4,.7),rect(384,74,18,4,'#eef6fb',1,1)]
    if opts.get('grip')=='bipod':
        o+=[rect(262,96,22,8,bk,2,2),path('M268 104 L252 148 M280 104 L296 148',sw=5),path('M268 104 L252 148 M280 104 L296 148',stroke='#9aa4ac',sw=2),
            rect(246,146,12,6,'#20262b',2,1.8),rect(290,146,12,6,'#20262b',2,1.8),circ(274,98,2.4,'#4fc3f7',1)]
    return o
def top(opts):
    o=[]; bk=grad('#3c434a','#20262b'); gm=grad('#6a747c','#3b434a')
    if opts.get('optic')=='eagle':
        o+=[rect(116,-7,100,14,grad('#3a4046','#1d2226'),6,2.4),rect(210,-9,12,18,gm,3,2.2),circ(216,0,4.5,'#7fd69a',1.2),rect(112,-6,10,12,gm,3,1.8)]
    if opts.get('muzzle')=='supp':
        o+=[rect(364,-8,28,16,bk,2),rect(388,-11,78,22,grad('#e8ece8','#9aa09c'),6,2.4),ticks(398,458,-10,10,9,'#4a8a5a',2.2,.7),rect(452,-12,10,24,'#3f7f4f',3,2)]
    if opts.get('muzzle')=='comp':
        o+=[rect(366,-8,20,16,bk,2),rect(382,-11,22,22,grad('#8fc3e6','#4d82a8'),4,2.2),ticks(388,400,-10,10,6,OL,2.4,.7)]
    if opts.get('grip')=='bipod':
        # legs splayed out to the sides when deployed
        o+=[rect(262,-6,22,12,bk,2,1.8),path('M270 -5 L298 -28 M270 5 L298 28',sw=3.5),
            path('M270 -5 L298 -28 M270 5 L298 28',stroke='#9aa4ac',sw=1.4),rect(294,-32,10,8,'#20262b',2,1.6),rect(294,24,10,8,'#20262b',2,1.6)]
    return o
