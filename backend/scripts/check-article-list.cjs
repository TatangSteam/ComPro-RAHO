const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const file=path.resolve(__dirname,'../src/controllers/articleController.ts');
const queries=[];
const rows=[{id:'1',category:'kisah-pasien',published:true,contentZh:'正文'},{id:'2',category:'kisah-pasien',published:false},{id:'3',category:'umum',published:true},{id:'4',category:'kisah-pasien',published:true}];
const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));const original=mod.require.bind(mod);
mod.require=name=>name==='@prisma/client'?{PrismaClient:class{article={findMany:async(query)=>{queries.push(query);return rows.filter(row=>Object.entries(query.where||{}).every(([key,value])=>row[key]===value)).slice(0,query.take);}};}}:name==='../utils/fileUpload'?{}:original(name);
mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,file);
async function request(query){const result={status:200,headers:{}};await mod.exports.getAllArticles({query},{setHeader(key,value){result.headers[key]=value;},status(code){result.status=code;return this;},json(value){result.data=value;}});return result;}
(async()=>{
 const all=await request({});assert.equal(all.status,200);assert.deepEqual(all.data,rows);assert.deepEqual(queries[0],{orderBy:{createdAt:'desc'}});
 const selected=await request({category:'kisah-pasien',published:'true',limit:'1'});assert.deepEqual(selected.data,[rows[0]]);assert.equal(selected.data[0].contentZh,'正文');assert.equal(selected.headers['Cache-Control'],'no-store');assert.deepEqual(queries.at(-1),{orderBy:{createdAt:'desc'},where:{category:'kisah-pasien',published:true},take:1});
 const before=queries.length;for(const query of [{limit:'0'},{limit:'51'},{limit:'2x'},{limit:['2','3']},{published:'yes'},{category:['a','b']},{category:''}])assert.equal((await request(query)).status,400);assert.equal(queries.length,before);
 console.log('PASS unchanged default article listing, filtered published patient stories with complete translations, bounded limits and invalid-query rejection');
})().catch(error=>{console.error(error);process.exitCode=1;});
