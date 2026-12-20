import {createServer} from "node:http";
import {readFile,stat} from "node:fs/promises";
import {resolve,extname,join} from "node:path";
const root=resolve("dist");
const mime={".html":"text/html; charset=utf-8",".css":"text/css",".mjs":"text/javascript",".js":"text/javascript",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",".png":"image/png",".wasm":"application/wasm",".json":"application/json"};
createServer(async(req,res)=>{
  try{
    let file=resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));
    if(file!==root&&!file.startsWith(root+"/")){res.writeHead(403).end();return;}
    if((await stat(file)).isDirectory())file=join(file,"index.html");
    const body=await readFile(file);res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream"});res.end(body);
  }catch{res.writeHead(404).end("Not found");}
}).listen(Number(process.env.PORT||4173),"127.0.0.1",()=>console.log("SELpdf http://127.0.0.1:"+(process.env.PORT||4173)));
