import puppeteer from 'puppeteer';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import {fileURLToPath} from 'node:url';
const [from,to]=[+process.argv[2],+process.argv[3]];
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const frames=path.join(root,'frames'); fs.mkdirSync(frames,{recursive:true});
const MIME={'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css'};
const srv=http.createServer((req,res)=>{
  const fp=path.join(root,decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(fp,(e,d)=>{if(e){res.writeHead(404);res.end();}
    else{res.writeHead(200,{'Content-Type':MIME[path.extname(fp)]||'application/octet-stream'});res.end(d);}});});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage',
  '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage();
await page.setViewport({width:720,height:1280,deviceScaleFactor:1});
page.on('pageerror',e=>console.error('PAGEERROR',e.message));
page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('PAGE',m.type(),m.text());});
await page.goto(`http://127.0.0.1:${srv.address().port}/web/index.html`,{waitUntil:'load',timeout:60000});
await page.waitForFunction(()=>window.__ready===true,{timeout:60000});
console.log('ready, rendering',from,to);
const t0=Date.now();
for(let f=from;f<to;f+=6){
  const batch=await page.evaluate((a,b)=>{const r=[];for(let i=a;i<b;i++)r.push(window.captureFrame(i));return r;},
    f,Math.min(to,f+6));
  batch.forEach((durl,i)=>fs.writeFileSync(
    path.join(frames,`f${String(f+i).padStart(5,'0')}.jpg`),
    Buffer.from(durl.split(',')[1],'base64')));
  console.log('frame',f,'elapsed',Math.round((Date.now()-t0)/1000));
}
await browser.close(); srv.close();
const out=path.join(root,`chunk-${from}-${to}.mp4`);
const r=spawnSync('ffmpeg',['-y','-framerate','30','-start_number',String(from),
  '-i',path.join(frames,'f%05d.jpg'),'-frames:v',String(to-from),
  '-vf','scale=1080:1920:flags=lanczos','-c:v','libx264','-crf','17','-preset','medium',
  '-pix_fmt','yuv420p','-r','30',out],{stdio:'inherit'});
if(r.status!==0)process.exit(r.status||1);
console.log('CHUNK',out,to-from);
