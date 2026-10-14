const { spawn, spawnSync } = require('child_process');
const { watch } = require('fs');
const path = require('path');
const root=path.resolve(__dirname,'..');let server,timer,closing=false;
function rebuild(){const r=spawnSync(process.execPath,['build-site.js'],{cwd:root,stdio:'inherit'});return r.status===0;}
function start(){if(closing)return;server=spawn(process.execPath,['serve-cards.js'],{cwd:root,stdio:'inherit'});}
function refresh(restart){clearTimeout(timer);timer=setTimeout(()=>{if(!rebuild())return;if(restart&&server&&!server.killed){server.once('exit',start);server.kill()}else if(!server)start();},200);}
if(rebuild())start();
for(const dir of ['site-src','lib','engine'])watch(path.join(root,dir),{recursive:true},()=>refresh(dir!=='site-src'));
for(const file of ['serve-cards.js','simulate.js','rules.js','build-site.js'])watch(path.join(root,file),()=>refresh(true));
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{closing=true;server?.kill();process.exit()});
