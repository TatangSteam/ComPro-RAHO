const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<main class="home-scroll-snap"><div id="root"></div></main>',{url:'http://localhost'});
for(const name of ['window','document','HTMLElement','Node','localStorage','URL'])global[name]=dom.window[name];
Object.defineProperty(global,'navigator',{value:dom.window.navigator,configurable:true});global.IS_REACT_ACT_ENVIRONMENT=true;
process.env.NEXT_PUBLIC_API_URL='https://api.example.test/api';
localStorage.setItem('adminToken','test-token');
let nextBlob=0,pending=false;const revoked=[],requests=[],observers=[];
URL.createObjectURL=()=>`blob:mock-${++nextBlob}`;URL.revokeObjectURL=url=>revoked.push(url);
global.fetch=async(url,options)=>{requests.push({url,options});if(pending)return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}));return{ok:true,blob:async()=>({})};};
class Observer{constructor(callback,options){this.callback=callback;this.options=options;observers.push(this);}observe(target){this.target=target;}disconnect(){this.disconnected=true;}}
global.IntersectionObserver=window.IntersectionObserver=Observer;
const React=require('react'),{createRoot}=require('react-dom/client');
const sourceRoot=path.resolve(__dirname,'../src'),cache=new Map();
function load(file){if(!path.extname(file))file+='.ts';if(cache.has(file))return cache.get(file).exports;const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));cache.set(file,mod);const original=mod.require.bind(mod);mod.require=name=>name.startsWith('@/')?load(path.join(sourceRoot,name.slice(2))):original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);return mod.exports;}
const AuthImage=load(path.join(sourceRoot,'components/Shared/AuthImage.tsx')).default;
const container=document.getElementById('root');
(async()=>{
 let root=createRoot(container);
 const render=async props=>React.act(async()=>root.render(React.createElement(AuthImage,{alt:'Location photo',className:'photo',...props})));
 await render({src:'/api/files/one.png'});
 assert.equal(requests.length,0);assert.equal(document.querySelector('img').getAttribute('src'),null);assert.equal(document.querySelector('img').style.visibility,'hidden');assert.equal(observers[0].options.root,document.querySelector('main'));
 await React.act(async()=>observers[0].callback([{isIntersecting:false}]));assert.equal(requests.length,0);
 await React.act(async()=>observers[0].callback([{isIntersecting:true}]));assert.equal(requests.length,1);assert.equal(requests[0].url,'https://api.example.test/api/files/one.png');assert.equal(requests[0].options.headers.Authorization,'Bearer test-token');assert.equal(document.querySelector('img').getAttribute('src'),'blob:mock-1');assert.equal(document.querySelector('img').style.visibility,'');
 pending=true;await render({src:'/api/files/pending.png'});const pendingSignal=requests.at(-1).options.signal;
 pending=false;await render({src:'/api/files/new.png'});assert.equal(pendingSignal.aborted,true);assert.equal(document.querySelector('img').getAttribute('src'),'blob:mock-2');assert.ok(revoked.includes('blob:mock-1'));
 await React.act(async()=>root.unmount());assert.ok(revoked.includes('blob:mock-2'));
 root=createRoot(container);delete global.IntersectionObserver;delete window.IntersectionObserver;
 await render({src:'/api/files/fallback.png'});assert.equal(requests.at(-1).url,'https://api.example.test/api/files/fallback.png');await React.act(async()=>root.unmount());
 global.IntersectionObserver=window.IntersectionObserver=Observer;root=createRoot(container);const count=observers.length;
 await render({src:'/api/files/eager.png',loading:'eager'});assert.equal(requests.at(-1).url,'https://api.example.test/api/files/eager.png');assert.equal(observers.length,count);await React.act(async()=>root.unmount());
 dom.window.close();console.log('PASS authenticated images defer downloads offscreen, preserve authorization, cancel stale requests, revoke blobs and support eager/legacy-browser loading');
})().catch(error=>{console.error(error);process.exitCode=1;});
