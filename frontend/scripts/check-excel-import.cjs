const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>',{url:'http://localhost'});
for(const name of ['window','document','HTMLElement','Node','localStorage','FormData'])global[name]=dom.window[name];
Object.defineProperty(global,'navigator',{value:dom.window.navigator,configurable:true});global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{createRoot}=require('react-dom/client'),{Simulate}=require('react-dom/test-utils');
const sourceRoot=path.resolve(__dirname,'../src'),cache=new Map();
let posts=0,patches=[],refreshed=0,busy=false,previewRows=[],failSave=false,expectedTarget='zh',cancelAt=0;
const axios={isAxiosError:error=>Boolean(error?.response),post:async(url,form)=>{posts++;assert.equal(form.get('target'),expectedTarget);return{data:{rows:previewRows}};},patch:async(url,body,config)=>{patches.push(body);if(failSave)throw{response:{status:409,data:{error:'Artikel sudah berubah.'}}};if(cancelAt===patches.length)return new Promise((resolve,reject)=>config.signal.addEventListener('abort',()=>reject(new Error('cancelled')),{once:true}));return{data:{}};}};
function load(file){
 if(!path.extname(file))file=['.ts','.tsx'].map(ext=>file+ext).find(fs.existsSync);if(cache.has(file))return cache.get(file).exports;
 const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));cache.set(file,mod);const original=mod.require.bind(mod);
 mod.require=name=>name==='axios'?{__esModule:true,default:axios}:name.startsWith('@/')?load(path.join(sourceRoot,name.slice(2))):name.startsWith('.')?load(path.resolve(path.dirname(file),name)):original(name);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);return mod.exports;
}
const Import=load(path.join(sourceRoot,'components/admin/ArticleExcelImport.tsx')).default;
const row={row:2,slug:'sample',id:'1',title:'Judul Indonesia',sourceVersion:'2026-12-22T00:00:00Z',values:{title:'中文标题',content:'<p>中文正文</p>',excerpt:'中文摘要'},status:'ready',error:'',replacesTranslation:true};
const button=text=>[...document.querySelectorAll('button')].find(element=>element.textContent.includes(text));
async function upload(){const file=new window.File(['xlsx'],'articles.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});await React.act(async()=>Simulate.change(document.querySelector('input[type="file"]'),{target:{files:[file]}}));await React.act(async()=>button('Lihat Pratinjau').click());}
async function main(){
 const root=createRoot(document.getElementById('root'));const props={disabled:false,onBusyChange:value=>{busy=value;},onImported:async()=>{refreshed++;}};
 await React.act(async()=>root.render(React.createElement(Import,props)));
 assert.ok(button('Lihat Pratinjau').disabled);previewRows=[row];await upload();assert.equal(posts,1);assert.equal(patches.length,0);assert.match(document.body.textContent,/akan mengganti/);assert.match(document.body.textContent,/中文标题/);
 await React.act(async()=>button('Terapkan Impor').click());assert.equal(patches.length,1);assert.equal(patches[0].target,'zh');assert.equal(patches[0].titleZh,'中文标题');assert.equal(patches[0].titleEn,undefined);assert.equal(patches[0].sourceVersion,row.sourceVersion);assert.equal(refreshed,1);assert.equal(busy,false);assert.match(document.body.textContent,/Tersimpan/);assert.ok(button('Terapkan Impor').disabled);
 previewRows=[{...row,status:'error',error:'Slug tidak ditemukan'}];await upload();assert.ok(button('Terapkan Impor').disabled);assert.match(document.querySelector('[role="alert"]').textContent,/Perbaiki/);
 previewRows=[row];failSave=true;await upload();await React.act(async()=>button('Terapkan Impor').click());assert.match(document.body.textContent,/Artikel sudah berubah/);assert.ok(button('Terapkan Impor').disabled);assert.equal(refreshed,2);
 failSave=false;expectedTarget='en';await React.act(async()=>Simulate.change(document.querySelector('select'),{target:{value:'en'}}));
 previewRows=[{...row,values:{title:'English title',content:'<p>English body</p>',excerpt:'English summary'}}];await upload();await React.act(async()=>button('Terapkan Impor').click());
 assert.equal(patches.at(-1).titleEn,'English title');assert.equal(patches.at(-1).titleZh,undefined);
 previewRows=[row,{...row,row:3,id:'2',slug:'second'},{...row,row:4,id:'3',slug:'third'}];cancelAt=patches.length+2;
 await upload();await React.act(async()=>button('Terapkan Impor').click());assert.equal(busy,true);await React.act(async()=>button('Hentikan').click());
 assert.equal(patches.length,cancelAt);assert.equal(busy,false);assert.match(document.body.textContent,/1 artikel berhasil disimpan, 0 gagal. Proses dihentikan/);assert.match(document.body.textContent,/Tersimpan/);
 await React.act(async()=>root.unmount());dom.window.close();console.log('PASS Excel preview before writes, EN/ZH isolation, overwrite notice, invalid-row blocking, repeat-save prevention, stale conflict, cancellation and list refresh');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
