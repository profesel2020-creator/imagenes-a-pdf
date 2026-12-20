import {test,expect} from "@playwright/test";
import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import fs from "node:fs/promises";
async function fixture(name="Informe.pdf",text="Informe de biodiversidad"){
  const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica);
  const page=pdf.addPage([595,842]);page.drawText(text,{x:55,y:760,font,size:20});
  page.drawText("Campo de observaciones",{x:55,y:685,font,size:14});
  const form=pdf.getForm();const field=form.createTextField("observaciones");field.addToPage(page,{x:55,y:635,width:240,height:30,borderColor:rgb(.2,.3,.4)});
  const second=pdf.addPage([595,842]);second.drawText("Registro de Araneae",{x:55,y:760,font,size:20});
  return {name,mimeType:"application/pdf",buffer:Buffer.from(await pdf.save())};
}
const upload=(page,file)=>page.locator("#files").setInputFiles(file);
async function ready(page){await expect(page.locator(".doc-view:not([hidden]) .page[data-page-number='1'] canvas").first()).toBeVisible({timeout:15000});}
test("apertura local, navegación, búsqueda y pestañas",async({page})=>{
  await page.goto("/");await upload(page,await fixture());await ready(page);
  await expect(page.locator("#total")).toHaveText("/ 2");
  await page.locator("#next").click();await expect(page.locator("#page")).toHaveValue("2");
  await page.locator("#search-toggle").click();await page.locator("#query").fill("Araneae");await expect(page.locator("#matches")).toHaveText("1 / 1");
  await upload(page,await fixture("Segundo.pdf","Segunda muestra"));await ready(page);
  await expect(page.getByRole("tab",{name:"Segundo.pdf"})).toHaveAttribute("aria-selected","true");
  await page.getByRole("tab",{name:"Informe.pdf"}).click();await expect(page.locator("#page")).toHaveValue("2");await expect(page.locator("#query")).toHaveValue("Araneae");
  await page.getByRole("button",{name:"Cerrar Segundo.pdf"}).click();await expect(page.getByRole("tab")).toHaveCount(1);
});
test("rellenar AcroForm, guardar copia y conservar el original",async({page})=>{
  await page.goto("/");await upload(page,await fixture());await ready(page);
  const field=page.locator("input[name=observaciones]");await expect(field).toBeVisible();await field.fill("Registro confirmado");await field.press("Tab");
  const downloadPromise=page.waitForEvent("download");await page.locator("#save").click();const download=await downloadPromise;
  const bytes=await fs.readFile(await download.path());const saved=await PDFDocument.load(bytes);
  expect(saved.getForm().getTextField("observaciones").getText()).toBe("Registro confirmado");
  expect(saved.getPageCount()).toBe(2);
});
test("anotación de texto persistida como PDF",async({page})=>{
  await page.goto("/");await upload(page,await fixture());await ready(page);
  await page.locator("#text").click();await expect(page.locator("#text")).toHaveAttribute("aria-pressed","true");
  const layer=page.locator(".doc-view:not([hidden]) .page[data-page-number='1'] .annotationEditorLayer");
  await layer.click({position:{x:100,y:280}});
  const editor=page.locator(".freeTextEditor [contenteditable=true]").first();await expect(editor).toBeVisible();await editor.fill("Nota de revisión");
  await page.locator("#read").click();
  const downloadPromise=page.waitForEvent("download");await page.locator("#save").click();const download=await downloadPromise;
  const saved=await PDFDocument.load(await fs.readFile(await download.path()));
  const annots=saved.getPage(0).node.Annots();expect(annots.size()).toBeGreaterThan(1);
});
test("PWA móvil: abre PDF sin conexión tras instalación de caché; conversor disponible",async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"allow"});
  const page=await context.newPage();
  await page.goto("/");await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);await page.reload();await expect(page.locator("#open-welcome")).toBeVisible();await upload(page,await fixture());await ready(page);
  await expect(page.locator("#total")).toHaveText("/ 2");
  await expect(page.locator("#offline")).toHaveText("Sin conexión");
  await page.locator("#sidebar-toggle").click();await expect(page.getByRole("button",{name:"Ir a página 2"})).toBeVisible();await page.getByRole("button",{name:"Ir a página 2"}).click();await expect(page.locator("#page")).toHaveValue("2");
  await page.getByRole("link",{name:"Imágenes a PDF",exact:true}).click();await expect(page.locator("#camera")).toBeVisible();await expect(page.locator("#make")).toBeVisible();
  await context.close();
});
test("PDF dañado no cierra el visor ni deja bloqueada la carga",async({page})=>{
  await page.goto("/");await upload(page,{name:"roto.pdf",mimeType:"application/pdf",buffer:Buffer.from("no es PDF")});await expect(page.locator("#status")).toContainText("roto.pdf");await expect(page.locator("#open")).toBeEnabled();
  await upload(page,await fixture());await ready(page);
});
test("impresión prepara todas las páginas y no modifica el PDF",async({page})=>{
  await page.addInitScript(()=>{window.print=()=>{window.__printed = document.querySelectorAll("#print-pages canvas").length;};});
  await page.goto("/");await upload(page,await fixture());await ready(page);await page.locator("#print").click();
  await expect.poll(()=>page.evaluate(()=>window.__printed)).toBe(2);
  await expect(page.locator("#status")).toHaveText("Impresión preparada.");
});
test("conversor histórico conserva la generación de PDF y enlace de retorno",async({page})=>{
  await page.goto("/converter.html");await expect(page.locator("#camera")).toBeVisible();
  const downloadPromise=page.waitForEvent("download");await page.locator("#make").click();const download=await downloadPromise;
  const pdf=await PDFDocument.load(await fs.readFile(await download.path()));expect(pdf.getPageCount()).toBe(3);
  await page.getByRole("link",{name:"Volver al lector PDF",exact:false}).click();await expect(page.locator("#open-welcome")).toBeVisible();
});
