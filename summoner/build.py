p=open('page.html').read()
art=open('sprites.js').read()+'\n'+open('sprites2.js').read()+'\n'+open('sprites3.js').read()+'\n'+open('sprites4.js').read()+'\n'+open('sprites5.js').read()+'\n'+open('sprites6.js').read()+'\n'+open('sprites7.js').read()+'\nObject.assign(ART, ART2, ART3, ART4, ART5, ART6, ART7);\n'
p=p.replace('/*SPRITES*/',art).replace('/*SIM*/',open('sim.js').read()).replace('/*ACT*/',open('story.js').read()+'\n'+open('act.js').read())
open('the-summoner.html','w').write(p)
head = ('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<style>:root{color-scheme:dark}body{margin:0}[hidden]{display:none!important}</style>\n')
open('index.html','w').write(head + p)
