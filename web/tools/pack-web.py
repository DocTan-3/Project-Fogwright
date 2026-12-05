#!/usr/bin/env python3
"""Build a hosted copy of web/ for hosts that cannot serve .glb: writes assets/chars/pack.js (base64 glbs)
and a play.html that loads it. Usage: python3 tools/pack-web.py OUTDIR"""
import base64, glob, os, shutil, sys
src = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1]
shutil.copytree(src, out, ignore=shutil.ignore_patterns('tools', 'README.md', 'armour.html', '*.glb'))
pack = {os.path.basename(f): base64.b64encode(open(f, 'rb').read()).decode() for f in glob.glob(src + '/assets/chars/*.glb')}
with open(out + '/assets/chars/pack.js', 'w') as f:
    f.write('window.FW_PACK={' + ','.join(f'"{k}":"{v}"' for k, v in pack.items()) + '};')
h = open(out + '/play.html').read().replace('<script>window.FW_PLAY = 1;</script>', '<script>window.FW_PLAY = 1;</script>\n<script src="assets/chars/pack.js"></script>')
open(out + '/index.html', 'w').write(h)
os.remove(out + '/play.html')
