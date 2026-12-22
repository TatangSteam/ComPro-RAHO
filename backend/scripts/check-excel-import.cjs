const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const source = {id:'article-1',slug:'sample',title:'Judul Indonesia',content:'Isi Indonesia',excerpt:'Ringkasan Indonesia',titleEn:'Manual English',contentEn:'Existing English',excerptEn:'English summary',titleZh:null,contentZh:null,excerptZh:null,updatedAt:new Date('2026-12-22T00:00:00.000Z'),published:true};
let articles = [source];
function load(relative) {
  const file=path.resolve(__dirname,relative); const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file)); const original=mod.require.bind(mod);
  mod.require=name=>name==='@prisma/client'?{PrismaClient:class{article={findMany:async()=>articles};}}:name.startsWith('../utils/')?load('../src/utils/'+name.split('/').at(-1)+'.ts'):name==='./articleTranslation'?load('../src/utils/articleTranslation.ts'):original(name);
  mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,file);return mod.exports;
}
const {readArticleExcel,validateWorkbookArchive}=load('../src/utils/articleExcelImport.ts');
const {previewArticleExcelImport}=load('../src/controllers/articleExcelImportController.ts');
const {uploadArticleExcel}=load('../src/middleware/articleExcelUpload.ts');
const headers=['slug','sourceVersion','titleEn','excerptEn','contentEn','titleZh','excerptZh','contentZh'];
const data=['sample',source.updatedAt.toISOString(),'English title','English summary','<p>English content</p>','中文标题','中文摘要','<h2>中文内容</h2><p>正文</p>'];
async function workbook(rows=[data],columns=headers,name='Articles') {const book=new ExcelJS.Workbook();const sheet=book.addWorksheet(name);sheet.addRow(columns);for(const row of rows)sheet.addRow(row);return Buffer.from(await book.xlsx.writeBuffer());}
async function preview(buffer,target='zh') {const result={status:200};await previewArticleExcelImport({body:{target},file:buffer?{buffer}:undefined},{status(code){result.status=code;return this;},json(value){result.data=value;return this;}});return result;}
async function main(){
 const before=JSON.stringify(source);const valid=await workbook();const rows=await readArticleExcel(valid,'zh');assert.equal(rows[0].values.title,'中文标题');assert.match(rows[0].values.content,/<h2>/);
 const good=await preview(valid);assert.equal(good.status,200);assert.equal(good.data.rows[0].status,'ready');assert.equal(good.data.rows[0].id,source.id);assert.equal(JSON.stringify(source),before);
 const en=await preview(valid,'en');assert.equal(en.data.rows[0].values.title,'English title');assert.equal(en.data.rows[0].replacesTranslation,true);
 console.log('PASS real XLSX reading, EN/ZH column selection, slug matching, overwrite preview and read-only database behavior');
 const alternateBook=new ExcelJS.Workbook();const alternateSheet=alternateBook.addWorksheet('Articles');alternateSheet.addRow(headers);
 const literal='<p>Genes &amp; cells; literal &lt;sample&gt;</p>';
 alternateSheet.addRow([...data.slice(0,1),source.updatedAt,...data.slice(2,7),literal]);
 alternateSheet.addTable({name:'ArticleImport',ref:'A1',headerRow:true,columns:headers.map(name=>({name})),rows:[[...data.slice(0,1),source.updatedAt,...data.slice(2,7),literal]]});
 const zip=await JSZip.loadAsync(await alternateBook.xlsx.writeBuffer());
 for(const entry of Object.values(zip.files))if(/^xl\/.*\.xml$/.test(entry.name)){
  let xml=await entry.async('string');
  if(entry.name.includes('/worksheets/'))xml=xml.replace(/<c r="H2"[^>]*>[\s\S]*?<\/c>/,'<c r="H2" t="str"><v>&lt;p&gt;Genes &amp;amp; cells; literal &amp;lt;sample&amp;gt;&lt;/p&gt;</v></c>');
  xml=xml.replace('xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"','xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"').replace(/<(\/?)([A-Za-z_][\w.-]*)(?=[\s/>])/g,'<$1x:$2');
  zip.file(entry.name,xml);
 }
 const rel=zip.file('xl/worksheets/_rels/sheet1.xml.rels');zip.file(rel.name,(await rel.async('string')).replace('../tables/table1.xml','/xl/tables/table1.xml'));
 const alternate=await readArticleExcel(await zip.generateAsync({type:'nodebuffer'}),'zh');
 assert.equal(alternate[0].sourceVersion,source.updatedAt.toISOString());assert.equal(alternate[0].values.content,literal);
 console.log('PASS namespaced SpreadsheetML, absolute table relationships, Excel date versions and literal HTML entity preservation');
 assert.equal((await preview(valid,'ja')).status,400);assert.equal((await preview(null)).status,400);
 await assert.rejects(()=>readArticleExcel(Buffer.from('invalid'),'zh'));
 await assert.rejects(()=>readArticleExcel(valid.subarray(0,20),'zh'));
 for(const invalid of [
  await workbook([data],headers,'01 Homepage'),
  await workbook([data,data]),
  await workbook([data],['wrong',...headers.slice(1)]),
  await workbook([[...data.slice(0,5),{formula:'1+1',result:'Example'},...data.slice(6)]]),
  await workbook([[...data.slice(0,1),'invalid-date',...data.slice(2)]]),
  await workbook([[...data.slice(0,7),'<p><br></p>']]),
 ])assert.equal((await preview(invalid)).status,400);
 const oversized=Buffer.from(valid);const eocd=oversized.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));const central=oversized.readUInt32LE(eocd+16);oversized.writeUInt32LE(26*1024*1024,central+24);assert.throws(()=>validateWorkbookArchive(oversized),/terlalu besar/);
 console.log('PASS invalid archive, missing Articles/header, duplicate slug, formula cells, invalid version, empty body and oversized archive rejection');
 articles=[];assert.equal((await preview(valid)).data.rows[0].status,'error');
 articles=[{...source,updatedAt:new Date('2026-12-22T01:00:00Z')}];assert.equal((await preview(valid)).data.rows[0].status,'error');
 const withSource=await workbook([[...data,source.title,source.content,source.excerpt]],[...headers,'titleId','contentId','excerptId']);
 assert.equal((await preview(withSource)).data.rows[0].status,'ready');
 const lineEndings=await workbook([[...data,source.title,source.content+'\nLine two\nLine three',source.excerpt]],[...headers,'titleId','contentId','excerptId']);
 articles=[{...articles[0],content:source.content+'\r\nLine two\rLine three'}];assert.equal((await preview(lineEndings)).data.rows[0].status,'ready');
 articles=[{...articles[0],content:'Sumber baru'}];assert.equal((await preview(withSource)).data.rows[0].status,'error');
 articles=[{...source,titleZh:data[5],excerptZh:data[6],contentZh:data[7],updatedAt:new Date('2026-12-22T01:00:00Z')}];assert.equal((await preview(valid)).data.rows[0].status,'unchanged');
 articles=[source];const missingExcerpt=await workbook([[...data.slice(0,6),'',data[7]]]);assert.match((await preview(missingExcerpt)).data.rows[0].error,/Ringkasan/);
 console.log('PASS unknown article and stale source detection, repeat-import idempotence, and required summary validation');
 const express=require('express');const app=express();app.post('/preview',uploadArticleExcel,previewArticleExcelImport);
 const server=await new Promise(resolve=>{const server=app.listen(0,'127.0.0.1',()=>resolve(server));});
 try{
  const url=`http://127.0.0.1:${server.address().port}/preview`;
  const form=(name='articles.xlsx',bytes=valid,extra=false)=>{const body=new FormData();body.append('target','zh');body.append('file',new Blob([bytes]),name);if(extra)body.append('extra','invalid');return body;};
  const uploaded=await fetch(url,{method:'POST',body:form()});assert.equal(uploaded.status,200);assert.equal((await uploaded.json()).rows[0].status,'ready');
  assert.equal((await fetch(url,{method:'POST',body:form('articles.txt')})).status,400);
  assert.equal((await fetch(url,{method:'POST',body:form('articles.xlsx',Buffer.alloc(8*1024*1024+1))})).status,400);
  assert.equal((await fetch(url,{method:'POST',body:form('articles.xlsx',valid,true)})).status,400);
  console.log('PASS real multipart upload accepts target plus file and rejects wrong extension, oversized file and excess fields');
 }finally{await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
