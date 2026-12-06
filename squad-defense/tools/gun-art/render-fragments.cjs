const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const defs=fs.readFileSync('defs.txt','utf8');const man={};
fs.mkdirSync('png',{recursive:true});
for(const f of fs.readdirSync('svg').filter(x=>x.endsWith('.frag'))){
 const [id,view]=f.split('.');const frag=fs.readFileSync('svg/'+f,'utf8');
 const p=await b.newPage({viewport:{width:1400,height:700},deviceScaleFactor:2});
 await p.setContent(`<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" id="s" width="1400" height="700">${defs}<g id="g" transform="translate(500,350)">${frag}</g></svg></body>`);
 const bb=await p.evaluate(()=>{const r=document.getElementById('g').getBBox();return [r.x,r.y,r.width,r.height]});
 const pad=4;const x=500+bb[0]-pad,y=350+bb[1]-pad,w=bb[2]+2*pad,h=bb[3]+2*pad;
 await p.screenshot({path:`png/${id}.${view}.png`,clip:{x,y,width:w,height:h},omitBackground:true});
 man[id]=man[id]||{};man[id][view]={ox:bb[0]-pad,oy:bb[1]-pad,w,h};await p.close();}
fs.writeFileSync('man.json',JSON.stringify(man,null,1));await b.close();})();
