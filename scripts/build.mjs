import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
const root=process.cwd(), dist=path.join(root,"dist"), vendor=path.join(dist,"vendor/pdfjs");
await fs.rm(dist,{recursive:true,force:true});await fs.mkdir(vendor,{recursive:true});
async function copy(source,destination){await fs.mkdir(path.dirname(destination),{recursive:true});await fs.cp(source,destination,{recursive:true});}
for(const file of [".nojekyll","icon-192.png","icon-512.png","icon-maskable-512.png","apple-touch-icon.png","logo.png","jspdf.umd.min.js"])await copy(file,path.join(dist,file));
for(const file of ["index.html","reader.css","reader.mjs"]) await copy(path.join("reader",file),path.join(dist,file));
const pkg="node_modules/pdfjs-dist";
for(const file of ["LICENSE","build/pdf.min.mjs","build/pdf.worker.min.mjs","web/pdf_viewer.mjs","web/pdf_viewer.css","web/images","cmaps","standard_fonts","wasm","iccs"])await copy(path.join(pkg,file),path.join(vendor,file));
let converter=await fs.readFile("index.html","utf8");
converter=converter.replace("<title>SELpdf</title>","<title>SELpdf · Imágenes a PDF</title>");
converter=converter.replace('<p class="sub">Combina imágenes','<p><a href="./index.html" style="color:var(--accent);font-weight:600">← Volver al lector PDF</a></p><p class="sub">Combina imágenes');
converter=converter.replace('<input type="file" id="file" accept="image/*" multiple class="sr" tabindex="-1">','<input type="file" id="file" accept="image/*" multiple class="sr" tabindex="-1"><button class="btn" id="camera" type="button">Tomar fotografía</button><input type="file" id="cameraFile" accept="image/*" capture="environment" class="sr" tabindex="-1">');
converter=converter.replace('$("pick").addEventListener("click", () => $("file").click());','$("pick").addEventListener("click", () => $("file").click());\n  $("camera").addEventListener("click", () => $("cameraFile").click());\n  $("cameraFile").addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });');
await fs.writeFile(path.join(dist,"converter.html"),converter);
const manifest=JSON.parse(await fs.readFile("manifest.webmanifest","utf8"));
Object.assign(manifest,{description:"Lector y creador PDF local. Una App by Profesor Sel.",theme_color:"#16243a",background_color:"#e7ebf0",id:"./",start_url:"./",file_handlers:[{action:"./index.html",accept:{"application/pdf":[".pdf"]}}]});
await fs.writeFile(path.join(dist,"manifest.webmanifest"),JSON.stringify(manifest,null,2));
async function walk(folder){const result=[];for(const ent of await fs.readdir(folder,{withFileTypes:true})){const file=path.join(folder,ent.name);if(ent.isDirectory())result.push(...await walk(file));else result.push(file);}return result;}
const paths=(await walk(dist)).sort();
const hash=createHash("sha256");
for(const file of paths){hash.update(path.relative(dist,file));hash.update(await fs.readFile(file));}
const files=["./",...paths.map(f=>"./"+path.relative(dist,f).split(path.sep).join("/"))];
const template=await fs.readFile("reader/sw.template.js","utf8");
await fs.writeFile(path.join(dist,"sw.js"),template.replace("__BUILD_HASH__",hash.digest("hex").slice(0,16)).replace("__PRECACHE__",JSON.stringify(files)));
console.log("SELpdf construido:",files.length,"recursos locales");
