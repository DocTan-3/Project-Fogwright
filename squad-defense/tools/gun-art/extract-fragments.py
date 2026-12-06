import sys, os, json, io, contextlib
os.chdir('/tmp/da/squad-defense/design-art'); sys.path.insert(0,'.')
import lib
with contextlib.redirect_stdout(io.StringIO()):
    import guns2, guns3, guns4, guns5, guns6, guns7, guns8, guns10
S={}
def add(id, side, top): S[id]=(side, top)
add('assault_rifle', guns2.vanguard(), guns3.top_vanguard())
add('carbine', guns2.garrison(), guns3.top_garrison())
add('sidearm', guns2.plainsman(), guns3.top_plainsman())
add('shotgun', guns2.scattergun(), guns3.top_scattergun())
add('lmg', guns4.warhorse_side(), guns4.warhorse_top())
add('magnum', guns8.marshal_side(), guns8.marshal_top())
add('flamer', guns4.cinder_side(), guns4.cinder_top())
add('breaching_shotgun', guns8.doorkicker_side(), guns8.doorkicker_top())
add('saber', guns5.saber_side(), guns5.saber_top())
add('hammer', guns4.pounder_side(), guns4.pounder_top())
add('shield', guns4.rampart_front(), guns4.rampart_top())
add('battle_rifle', guns6.lancer_side(), guns6.lancer_top())
add('marksman_rifle', guns6.longview_side(), guns6.longview_top())
add('sniper', guns6.farsight_side(), guns6.farsight_top())
add('railgun', guns6.longbolt_side(), guns6.longbolt_top())
add('smg', guns7.trencher_side(), guns7.trencher_top())
add('machine_pistol', guns7.hornet_side(), guns7.hornet_top())
add('smg_quiet', guns7.whisper_side(), guns7.whisper_top())
add('syringe', guns7.syringe_side(), guns7.syringe_top())
add('ar_compact', guns7.sparrow_side(), guns7.sparrow_top())
add('kestrel', guns10.kestrel_side(), guns10.kestrel_top())
add('grenade_launcher', guns10.thumper_side(), guns10.thumper_top())
add('rocket', guns10.pike_side(), guns10.pike_top())
add('eat', guns10.stub_side(), guns10.stub_top())
defs=lib.defs()
os.makedirs('/tmp/work/svg',exist_ok=True)
for k,(s,t) in S.items():
    for n,f in (('side',s),('top',t)):
        open(f'/tmp/work/svg/{k}.{n}.frag','w').write(f)
open('/tmp/work/defs.txt','w').write(defs)
print(list(S))
