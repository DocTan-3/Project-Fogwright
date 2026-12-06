const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();
for(const f of fs.readdirSync('.').filter(x=>/^sheet\d+\.svg$/.test(x))){
 const t=fs.readFileSync(f,'utf8');const w=+t.match(/width="(\d+)"/)[1],h=+t.match(/height="(\d+)"/)[1];
 const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1.6});
 await p.goto('file://'+process.cwd()+'/'+f);await p.screenshot({path:f.replace('svg','png')});await p.close();console.log(f,w,h);}
await b.close();})();
