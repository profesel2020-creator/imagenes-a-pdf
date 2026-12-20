import * as pdfjs from "./vendor/pdfjs/build/pdf.min.mjs";
const { PDFViewer, PDFLinkService, PDFFindController, EventBus, DownloadManager, LinkTarget, FindState } = await import("./vendor/pdfjs/web/pdf_viewer.mjs");
const local = path => new URL(path, import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = local("./vendor/pdfjs/build/pdf.worker.min.mjs");
const $ = id => document.getElementById(id);
const E = pdfjs.AnnotationEditorType;
const modes = {read:E.NONE,highlight:E.HIGHLIGHT,text:E.FREETEXT,ink:E.INK};
const documents = [];
let active = null, opening = false, busy = false, sidebarEpoch = 0, thumbObserver = null;
const status = message => { $("status").textContent = message; };
const pdfName = name => name.replace(/\.pdf$/i,"") + ".pdf";
const editedName = name => name.replace(/\.pdf$/i,"") + " - SELpdf.pdf";
function enable(){
  for(const el of document.querySelectorAll("[data-doc]")) el.disabled = !active || busy;
  for(const el of document.querySelectorAll("[data-edit]")) el.disabled = !active?.ready || active.viewer.annotationEditorMode === E.DISABLE || busy;
  $("open").disabled=opening || busy; $("open-welcome").disabled=opening || busy;
  $("share").hidden = !navigator.canShare || !navigator.share;
  if(active){ $("prev").disabled ||= active.viewer.currentPageNumber<=1; $("next").disabled ||= active.viewer.currentPageNumber>=active.doc.numPages; }
}
function update(){
  if(!active){$("page").value=1;$("total").textContent="/ 0"; $("matches").textContent="";}
  else {
    $("page").value=active.viewer.currentPageNumber; $("page").max=active.doc.numPages; $("total").textContent="/ "+active.doc.numPages;
    const val=String(active.viewer.currentScaleValue);
    const choices=[...$("zoom").options].map(o=>o.value);
    $("zoom").value=choices.includes(val)?val:"custom";
    $("zoom").querySelector('[value="custom"]').textContent=Math.round(active.viewer.currentScale*100)+" %";
    for(const [id,mode] of Object.entries(modes)) $(id).setAttribute("aria-pressed",String(active.viewer.annotationEditorMode===mode));
    $("matches").textContent=active.matches || "";
  }
  enable();
}
function renderTabs(){
  $("tabs").hidden=!documents.length;
  $("tabs").replaceChildren();
  for(const state of documents){
    const item=document.createElement("div"); item.className="tab-item"+(state===active?" active":"");
    const tab=document.createElement("button"); tab.setAttribute("role","tab"); tab.setAttribute("aria-selected",String(state===active)); tab.textContent=(state.dirty?"* ":"")+state.name; tab.title=state.name;
    tab.onclick=()=>activate(state);
    const close=document.createElement("button");close.className="close-tab";close.textContent="×";close.setAttribute("aria-label","Cerrar "+state.name);close.onclick=()=>closeDocument(state);
    item.append(tab,close);$("tabs").append(item);
  }
}
function activate(state){
  if(busy || state===active) return;
  active?.editor?.commitOrRemove();
  if(active){active.container.hidden=true;active.query=$("query").value;}
  active=state;
  $("welcome").hidden=!!state;
  $("query").value=state?.query||"";
  if(state){state.container.hidden=false; if(state.ready){state.viewer.update(); if(state.viewer.currentScaleValue==="page-width")state.viewer.currentScaleValue="page-width";} status(state.name);}
  else{status("SELpdf · procesamiento local");showSidebar(false);$("searchbar").hidden=true;$("search-toggle").setAttribute("aria-expanded","false");}
  renderTabs();update();if(!$("sidebar").hidden)buildSidebar();
}
async function closeDocument(state){
  if(busy || opening) return;
  state.editor?.commitOrRemove();
  if(state.dirty&&!confirm("Hay cambios sin guardar en "+state.name+". ¿Cerrar de todas formas?"))return;
  const i=documents.indexOf(state);documents.splice(i,1);
  if(active===state)activate(documents[Math.min(i,documents.length-1)]||null);
  state.viewer.setDocument(null);state.link.setDocument(null);state.abort.abort();state.container.remove();
  await state.task.destroy().catch(()=>{});renderTabs();update();
}
function promptPassword(updatePassword, reason, task){
  const d=$("password-dialog");$("password-label").textContent=reason===pdfjs.PasswordResponses.INCORRECT_PASSWORD?"Contraseña incorrecta. Inténtalo de nuevo.":"Introduce la contraseña del documento.";
  $("password").value="";d.returnValue="cancel";
  d.addEventListener("close",()=>{if(d.returnValue==="ok")updatePassword($("password").value);else task.destroy().catch(()=>{});$("password").value="";},{once:true});d.showModal();
}
async function openOne(file){
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),cMapUrl:local("./vendor/pdfjs/cmaps/"),cMapPacked:true,standardFontDataUrl:local("./vendor/pdfjs/standard_fonts/"),wasmUrl:local("./vendor/pdfjs/wasm/"),iccUrl:local("./vendor/pdfjs/iccs/"),isEvalSupported:false,enableXfa:false});
  task.onPassword=(fn,reason)=>promptPassword(fn,reason,task);
  let doc;
  try{doc=await task.promise;}catch(error){await task.destroy().catch(()=>{});throw error;}
  const container=document.createElement("div");container.className="doc-view";container.hidden=true;container.tabIndex=0;
  const layer=document.createElement("div");layer.className="pdfViewer";container.append(layer);$("workspace").append(container);
  const abort=new AbortController(), bus=new EventBus(), link=new PDFLinkService({eventBus:bus,externalLinkTarget:LinkTarget.BLANK,externalLinkRel:"noopener noreferrer nofollow"});
  const find=new PDFFindController({eventBus:bus,linkService:link});
  const viewer=new PDFViewer({container,viewer:layer,eventBus:bus,linkService:link,findController:find,downloadManager:new DownloadManager(),annotationMode:pdfjs.AnnotationMode.ENABLE_FORMS,annotationEditorMode:E.NONE,enablePermissions:true,enableAutoLinking:false,imageResourcesPath:local("./vendor/pdfjs/web/images/"),maxCanvasPixels:12*1024*1024,abortSignal:abort.signal});
  link.setViewer(viewer);
  const state={doc,task,container,bus,viewer,link,abort,name:pdfName(file.name),dirty:false,ready:false,matches:"",query:""};
  const mark=()=>{state.dirty=true;renderTabs();};
  doc.annotationStorage.onSetModified=mark;
  bus.on("annotationeditoruimanager",({uiManager})=>{state.editor=uiManager;});
  bus.on("pagesinit",()=>{state.ready=true;viewer.currentScaleValue=innerWidth<=720?"page-width":"auto";if(active===state){update();status(state.name);}});
  bus.on("pagechanging",()=>{if(active===state){update();markCurrentPage();}});
  bus.on("scalechanging",()=>{if(active===state)update();});
  bus.on("annotationeditormodechanged",()=>{if(active===state)update();});
  const count=({matchesCount,state:findState})=>{state.matches=findState===FindState.NOT_FOUND?"Sin coincidencias":matchesCount?.total?matchesCount.current+" / "+matchesCount.total:"";if(active===state)$("matches").textContent=state.matches;};
  bus.on("updatefindmatchescount",count);bus.on("updatefindcontrolstate",count);
  documents.push(state);activate(state);viewer.setDocument(doc);link.setDocument(doc);
}
async function openFiles(files){
  if(opening||busy)return;
  const list=[...files].filter(f=>f.type==="application/pdf"||/\.pdf$/i.test(f.name));
  if(!list.length){status("Selecciona un archivo PDF.");return;}
  opening=true;enable();const errors=[];
  for(const file of list){
    if(documents.length>=8){errors.push("Máximo 8 documentos abiertos");break;}
    status("Abriendo "+file.name+"…");
    try{await openOne(file);}catch(error){errors.push(file.name+": "+(error.name==="InvalidPDFException"?"PDF no válido":error.message||"No se pudo abrir"));}
  }
  opening=false;enable();if(errors.length)status(errors.join(" · "));
}
$("open").onclick=$("open-welcome").onclick=()=>$("files").click();
$("files").onchange=e=>{openFiles(e.target.files);e.target.value="";};
window.addEventListener("dragover",e=>{if(e.dataTransfer?.types.includes("Files")){e.preventDefault();document.body.classList.add("dragging");}});
window.addEventListener("dragleave",e=>{if(!e.relatedTarget)document.body.classList.remove("dragging");});
window.addEventListener("drop",e=>{e.preventDefault();document.body.classList.remove("dragging");if(e.dataTransfer?.files.length)openFiles(e.dataTransfer.files);});
$("prev").onclick=()=>active?.viewer.previousPage();
$("next").onclick=()=>active?.viewer.nextPage();
$("page").onchange=()=>{if(active){active.viewer.currentPageNumber=Math.max(1,Math.min(active.doc.numPages,Number($("page").value)||1));update();}};
$("zoom").onchange=()=>{if(active)active.viewer.currentScaleValue=$("zoom").value;};
$("minus").onclick=()=>active?.viewer.decreaseScale();
$("plus").onclick=()=>active?.viewer.increaseScale();
$("rotate").onclick=()=>{if(active)active.viewer.pagesRotation=(active.viewer.pagesRotation+90)%360;};
for(const [id,mode] of Object.entries(modes)) $(id).onclick=()=>{if(!active?.ready)return;try{active.viewer.annotationEditorMode={mode};status({read:"Modo lectura",highlight:"Selecciona el texto que deseas resaltar",text:"Toca una zona de la página para añadir texto",ink:"Dibuja sobre la página"}[id]);}catch(error){status(error.message);}};
function find(type="",previous=false){
  if(!active)return;
  const query=$("query").value;
  active.query=query;
  active.bus.dispatch("find",{source:$("query"),type,query,caseSensitive:false,entireWord:false,highlightAll:true,findPrevious:previous,matchDiacritics:false});
}
$("search-toggle").onclick=()=>{if(!active)return;const show=$("searchbar").hidden;$("searchbar").hidden=!show;$("search-toggle").setAttribute("aria-expanded",String(show));if(show)$("query").focus();else active.bus.dispatch("findbarclose",{source:$("searchbar")});};
$("query").oninput=()=>find();
$("searchbar").onsubmit=e=>{e.preventDefault();find("again");};
$("find-prev").onclick=()=>find("again",true);
function markCurrentPage(){for(const btn of $("page-list").children)btn.setAttribute("aria-current",String(+btn.dataset.page===active?.viewer.currentPageNumber));}
function showSidebar(show){thumbObserver?.disconnect();$("sidebar").hidden=!show;$("sidebar-toggle").setAttribute("aria-expanded",String(show));sidebarEpoch++;if(show)buildSidebar();}
$("sidebar-toggle").onclick=()=>showSidebar($("sidebar").hidden);$("side-close").onclick=()=>showSidebar(false);
async function buildSidebar(){
  const state=active, token=++sidebarEpoch, list=$("page-list"), out=$("outline");list.replaceChildren();out.replaceChildren();if(!state)return;
  thumbObserver?.disconnect();const observer=thumbObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;const btn=entry.target;observer.unobserve(btn);const pageNum=+btn.dataset.page;(async()=>{try{const page=await state.doc.getPage(pageNum);if(token!==sidebarEpoch)return;const vp=page.getViewport({scale:1}),thumb=page.getViewport({scale:Math.min(75/vp.width,95/vp.height)});const canvas=document.createElement("canvas");canvas.className="page-thumb";canvas.width=Math.ceil(thumb.width);canvas.height=Math.ceil(thumb.height);await page.render({canvas,viewport:thumb}).promise;if(token===sidebarEpoch)btn.prepend(canvas);}catch{}})();}},{root:$("sidebar"),rootMargin:"100px"});
  for(let i=1;i<=state.doc.numPages;i++){const btn=document.createElement("button");btn.dataset.page=i;btn.textContent=String(i);btn.setAttribute("aria-label","Ir a página "+i);btn.onclick=()=>{state.viewer.currentPageNumber=i;if(innerWidth<=720)showSidebar(false);};list.append(btn);observer.observe(btn);}
  markCurrentPage();
  try{
    const outline=await state.doc.getOutline();if(token!==sidebarEpoch)return;
    const append=(items,depth=0)=>{for(const entry of items||[]){const btn=document.createElement("button");btn.textContent=entry.title||"Marcador";btn.style.paddingLeft=(8+Math.min(depth,5)*10)+"px";btn.disabled=!entry.dest;btn.onclick=()=>{state.link.goToDestination(entry.dest);if(innerWidth<=720)showSidebar(false);};out.append(btn);append(entry.items,depth+1);}};
    if(outline?.length)append(outline);else out.textContent="Sin marcadores.";
  }catch{if(token===sidebarEpoch)out.textContent="No se pudieron leer los marcadores.";}
}
async function savedBytes(state){state.editor?.commitOrRemove();return state.doc.annotationStorage.size?state.doc.saveDocument():state.doc.getData();}
function download(blob,name){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);}
async function action(fn){if(!active||busy)return;const state=active;busy=true;state.container.inert=true;enable();try{await fn(state);}catch(error){if(error.name!=="AbortError")status("No se pudo completar: "+error.message);}finally{state.container.inert=false;busy=false;enable();}}
$("save").onclick=()=>action(async state=>{status("Guardando una copia…");const bytes=await savedBytes(state);download(new Blob([bytes],{type:"application/pdf"}),editedName(state.name));state.dirty=false;renderTabs();status("Copia generada. El original no se modificó.");});
$("share").onclick=()=>action(async state=>{const bytes=await savedBytes(state);const files=[new File([bytes],editedName(state.name),{type:"application/pdf"})];if(!navigator.canShare({files}))throw new Error("Este dispositivo no permite compartir PDF; usa Guardar copia.");await navigator.share({files});status("Documento compartido.");});
$("print").onclick=()=>action(async state=>{
  const target=$("print-pages");target.replaceChildren();
  if(state.doc.numPages>80)throw new Error("Para más de 80 páginas, guarda una copia e imprímela desde el sistema.");
  const bytes=await savedBytes(state);
  const task=pdfjs.getDocument({data:bytes,standardFontDataUrl:local("./vendor/pdfjs/standard_fonts/"),cMapUrl:local("./vendor/pdfjs/cmaps/"),cMapPacked:true,wasmUrl:local("./vendor/pdfjs/wasm/"),isEvalSupported:false});
  try{
    const doc=await task.promise;
    for(let i=1;i<=doc.numPages;i++){status("Preparando impresión "+i+" / "+doc.numPages);const page=await doc.getPage(i);const vp=page.getViewport({scale:1.5,rotation:page.rotate});const canvas=document.createElement("canvas");canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);canvas.style.width=(vp.width/1.5*25.4/72)+"mm";await page.render({canvas,viewport:vp,annotationMode:pdfjs.AnnotationMode.ENABLE}).promise;target.append(canvas);}
    window.addEventListener("afterprint",()=>target.replaceChildren(),{once:true});window.print();status("Impresión preparada.");
  }finally{await task.destroy().catch(()=>{});}
});
window.addEventListener("beforeunload",e=>{if(documents.some(d=>d.dirty)){e.preventDefault();e.returnValue="";}});
window.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="o"){e.preventDefault();if(!opening&&!busy)$("files").click();}if(active&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="f"){e.preventDefault();$("searchbar").hidden=false;$("search-toggle").setAttribute("aria-expanded","true");$("query").focus();}});
const network=()=>{$("offline").textContent=navigator.onLine?"":"Sin conexión";};window.addEventListener("offline",network);window.addEventListener("online",network);network();update();
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>status("Modo sin conexión no disponible en este navegador."));
if("launchQueue" in window && "LaunchParams" in window){
  window.launchQueue.setConsumer(async params=>{try{const files=await Promise.all(params.files.map(handle=>handle.getFile()));if(files.length)await openFiles(files);}catch(error){status("No se pudo abrir el archivo del sistema: "+error.message);}});
}

let deferredInstall=null;
function refreshInstall(){ $("install").hidden=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true; }
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e;});
window.addEventListener("appinstalled",()=>{deferredInstall=null;refreshInstall();});
$("install").onclick=async()=>{if(deferredInstall){const e=deferredInstall;deferredInstall=null;try{await e.prompt();await e.userChoice;}catch{$("install-dialog").showModal();}}else $("install-dialog").showModal();};
refreshInstall();
