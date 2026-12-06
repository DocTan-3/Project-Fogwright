# Builds a one-file preview of world.html (inlines kit.js, bugs.js, base.js).
# Usage: python3 art/build-preview.py out.html
import os, re, sys
d = os.path.dirname(os.path.abspath(__file__)) + '/'
def mod(f, wrap=True):
    s = open(d + f).read()
    s = re.sub(r'^import \{[^}]*\} from [^;]*;\n', '', s, flags=re.M)
    names = re.findall(r'^export (?:const|function|let) (\w+)', s, flags=re.M)
    s = re.sub(r'^export ', '', s, flags=re.M)
    if not wrap: return s
    return 'const {%s} = (() => {\n%s\nreturn {%s};\n})();\n' % (','.join(names), s, ','.join(names))
lib = mod('kit.js', False) + '\n' + mod('bugs.js') + '\n' + mod('base.js')
h = open(d + 'world.html').read()
h = re.sub(r"import \{[^}]*\} from '\./bugs\.js';\nimport \{[^}]*\} from '\./base\.js';\n", lambda m: lib, h)
h = h.replace('<script type="module">', '<script>')
open(sys.argv[1], 'w').write(h)
