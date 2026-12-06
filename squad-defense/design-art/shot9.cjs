const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1180,height:1250},deviceScaleFactor:1.6});
await p.goto('file:///home/claude/fw/squad-defense/design-art/sheet9.svg');await p.screenshot({path:'/home/claude/fw/squad-defense/design-art/sheet9.png'});await b.close();})();
