const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {DatabaseSync}=require('node:sqlite');
const SENHA=process.env.ADMIN_SENHA||'', DIR=process.env.DATA_DIR||'/data', FOTOS=path.join(DIR,'fotos');
if(SENHA.length<8){console.error('Defina ADMIN_SENHA com 8 ou mais caracteres.');process.exit(1)}
fs.mkdirSync(FOTOS,{recursive:true});
const db=new DatabaseSync(path.join(DIR,'loja.db'));
db.exec('CREATE TABLE IF NOT EXISTS catalogo(id INTEGER PRIMARY KEY, dados TEXT NOT NULL)');
const pagina=path.join(__dirname,'public','index.html');
const ler=()=>JSON.parse(db.prepare('SELECT dados FROM catalogo WHERE id=1').get().dados);
const gravar=d=>db.prepare('INSERT OR REPLACE INTO catalogo VALUES(1,?)').run(JSON.stringify(d));
if(!db.prepare('SELECT 1 FROM catalogo').get())
  gravar(JSON.parse(fs.readFileSync(pagina,'utf8').match(/id="dados">([\s\S]*?)<\/script>/)[1]));

const hash=t=>crypto.createHash('sha256').update(String(t)).digest();
const autorizado=req=>{let s='';try{s=decodeURIComponent(req.headers['x-senha']||'')}catch{}return crypto.timingSafeEqual(hash(s),hash(SENHA))};
const enviar=(res,cod,corpo,tipo='application/json',cache='no-store')=>{
  res.writeHead(cod,{'Content-Type':tipo,'Cache-Control':cache,'X-Content-Type-Options':'nosniff'});
  res.end(tipo==='application/json'?JSON.stringify(corpo):corpo);
};
function salvarFoto(f){
  const m=/^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(f);
  if(!m)return f;
  const bin=Buffer.from(m[2],'base64');
  const nome=hash(bin).toString('hex').slice(0,24)+'.'+m[1];
  fs.writeFileSync(path.join(FOTOS,nome),bin);
  return '/fotos/'+nome;
}
http.createServer((req,res)=>{
  const url=req.url.split('?')[0];
  if(req.method==='GET'&&(url==='/'||url==='/admin'))return enviar(res,200,fs.readFileSync(pagina),'text/html; charset=utf-8');
  const estatico={'/whatsapp.png':'image/png','/app.js':'text/javascript; charset=utf-8','/style.css':'text/css; charset=utf-8'};
  if(req.method==='GET'&&Object.hasOwn(estatico,url)&&fs.existsSync(path.join(__dirname,'public',url)))
    return enviar(res,200,fs.readFileSync(path.join(__dirname,'public',url)),estatico[url],'no-cache');
  if(req.method==='GET'&&url==='/api/catalogo')return enviar(res,200,ler());
  const foto=/^\/fotos\/([a-f0-9]{24}\.(jpeg|png|webp))$/.exec(url);
  if(req.method==='GET'&&foto){
    const arq=path.join(FOTOS,foto[1]);
    if(!fs.existsSync(arq))return enviar(res,404,{});
    return enviar(res,200,fs.readFileSync(arq),'image/'+foto[2],'public, max-age=31536000, immutable');
  }
  if(req.method==='POST'&&url==='/api/login'){
    const ok=autorizado(req);
    return setTimeout(()=>enviar(res,ok?200:401,{}),ok?0:1500);
  }
  if(req.method==='PUT'&&url==='/api/catalogo'){
    if(!autorizado(req))return enviar(res,401,{});
    const partes=[];let tam=0;
    req.on('data',c=>{tam+=c.length;if(tam>60e6)req.destroy();else partes.push(c)});
    req.on('end',()=>{
      try{
        const d=JSON.parse(Buffer.concat(partes));
        if(!Array.isArray(d.produtos))throw 0;
        const atual=ler();
        if(d.v!==atual.v)return enviar(res,409,{});
        for(const p of d.produtos){p.fotos=(p.fotos||(p.foto?[p.foto]:[])).map(salvarFoto);delete p.foto}
        d.v=Date.now();gravar(d);enviar(res,200,d);
      }catch{enviar(res,400,{})}
    });
    return;
  }
  enviar(res,404,{});
}).listen(3000,()=>console.log('Catálogo na porta 3000'));
