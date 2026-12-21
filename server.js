const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {DatabaseSync}=require('node:sqlite');
/* FRETE PAUSADO: descomentar ao reativar a consulta por CEP.
const ambienteLocal=path.join(__dirname,'.env.local');
if(fs.existsSync(ambienteLocal))process.loadEnvFile(ambienteLocal);
const {criarCotador,validarFrete}=require('./frete');
const cotador=criarCotador({token:process.env.MELHOR_ENVIO_TOKEN,contato:process.env.MELHOR_ENVIO_CONTATO,sandbox:process.env.MELHOR_ENVIO_SANDBOX==='true'});
*/
const SENHA=process.env.ADMIN_SENHA||'', DIR=process.env.DATA_DIR||'/data', FOTOS=path.join(DIR,'fotos');
if(SENHA.length<8){console.error('Defina ADMIN_SENHA com 8 ou mais caracteres.');process.exit(1)}
fs.mkdirSync(FOTOS,{recursive:true});
const db=new DatabaseSync(path.join(DIR,'loja.db'));
db.exec('CREATE TABLE IF NOT EXISTS catalogo(id INTEGER PRIMARY KEY, dados TEXT NOT NULL)');
const pagina=path.join(__dirname,'public','index.html');
const inicial=JSON.parse(fs.readFileSync(pagina,'utf8').match(/id="dados">([\s\S]*?)<\/script>/)[1]);
const ler=()=>JSON.parse(db.prepare('SELECT dados FROM catalogo WHERE id=1').get().dados);
const gravar=d=>db.prepare('INSERT OR REPLACE INTO catalogo VALUES(1,?)').run(JSON.stringify(d));
if(!db.prepare('SELECT 1 FROM catalogo').get())
  gravar(inicial);
const legado=ler();
let migrado=false;
const atualizarPromocao=db.prepare('PRAGMA user_version').get().user_version<1;
// Atualiza a antiga promoção padrão; mantém promoções personalizadas.
if(atualizarPromocao&&legado.minimo===4&&(legado.pqtd===undefined||legado.pqtd===10)){
  legado.minimo=3;
  migrado=true;
}
if(!Array.isArray(legado.categorias)){
  legado.categorias=inicial.categorias;
  migrado=true;
}
const semCategoria=legado.produtos.filter(p=>!legado.categorias.some(c=>c.id===p.categoria));
if(semCategoria.length){
  if(!legado.categorias.some(c=>c.id==='roupas'))legado.categorias.push({id:'roupas',nome:'Roupas',pai:null});
  semCategoria.forEach(p=>p.categoria='roupas');
  migrado=true;
}
if(migrado){
  legado.v=Math.max(Date.now(),(legado.v||0)+1);
  gravar(legado);
}
if(atualizarPromocao)db.exec('PRAGMA user_version=1');

function validarCategorias(d){
  if(!Array.isArray(d.categorias))throw new Error('Informe as categorias do catálogo.');
  const categorias=new Map(), nomes=new Set();
  for(const c of d.categorias){
    if(!c||typeof c.id!=='string'||!/^[a-z0-9-]{1,100}$/.test(c.id)||categorias.has(c.id))throw new Error('Categoria inválida ou repetida.');
    if(typeof c.nome!=='string'||!c.nome.trim()||c.nome.trim().length>80)throw new Error('O nome da categoria deve ter de 1 a 80 caracteres.');
    c.nome=c.nome.trim();
    c.pai=c.pai||null;
    const chave=JSON.stringify([c.pai,c.nome.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR')]);
    if(nomes.has(chave))throw new Error('Já existe uma categoria com esse nome neste grupo.');
    nomes.add(chave);categorias.set(c.id,c);
  }
  for(const c of d.categorias){
    const vistos=new Set([c.id]);let pai=c.pai;
    while(pai){
      if(!categorias.has(pai)||vistos.has(pai))throw new Error('A categoria principal é inválida.');
      vistos.add(pai);pai=categorias.get(pai).pai;
    }
  }
  for(const p of d.produtos){
    if(p.disponivel!==undefined&&typeof p.disponivel!=='boolean')throw new Error('Informe se o produto está em estoque.');
    if(p.categoria==null||p.categoria===''){
      throw new Error('Escolha uma categoria para o produto.');
    }else if(!categorias.has(p.categoria))throw new Error('A categoria do produto não existe.');
  }
}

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
const atenderDividas=require('./dividas').criarControleDividas(db,{autorizado,enviar});
http.createServer((req,res)=>{
  const url=req.url.split('?')[0];
  if(atenderDividas(req,res,url))return;
  if(req.method==='GET'&&url==='/dividas.js')return enviar(res,200,fs.readFileSync(path.join(__dirname,'public','dividas.js')),'text/javascript; charset=utf-8','no-cache');
  if(req.method==='GET'&&(url==='/'||url==='/admin'||/^\/produto\/[^/]+$/.test(url)))return enviar(res,200,fs.readFileSync(pagina),'text/html; charset=utf-8');
  const estatico={'/vendor/toastify-1.12.0.js':'text/javascript; charset=utf-8','/vendor/toastify-1.12.0.css':'text/css; charset=utf-8','/favicon.ico':'image/x-icon','/whatsapp.png':'image/png','/app.js':'text/javascript; charset=utf-8','/style.css':'text/css; charset=utf-8'};
  if(req.method==='GET'&&Object.hasOwn(estatico,url)&&fs.existsSync(path.join(__dirname,'public',url)))
    return enviar(res,200,fs.readFileSync(path.join(__dirname,'public',url)),estatico[url],'no-cache');
  const asset=/^\/assets\/([a-z0-9-]+\.(jpg|png|webp|svg|woff2))$/.exec(url);
  if(req.method==='GET'&&asset){
    const arquivo=path.join(__dirname,'public','assets',asset[1]);
    if(fs.existsSync(arquivo))return enviar(res,200,fs.readFileSync(arquivo),{jpg:'image/jpeg',png:'image/png',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2'}[asset[2]],'no-cache');
  }
  if(req.method==='GET'&&url==='/api/catalogo')return enviar(res,200,ler());
  /* FRETE PAUSADO: descomentar ao reativar a consulta por CEP.
  if(req.method==='GET'&&url==='/api/frete')return enviar(res,200,{disponivel:cotador.disponivel(ler())});
  if(req.method==='POST'&&url==='/api/frete'){
    const partes=[];let tamanho=0;
    req.on('data',parte=>{tamanho+=parte.length;if(tamanho>16384)req.destroy();else partes.push(parte)});
    req.on('end',async()=>{
      try{
        const pedido=JSON.parse(Buffer.concat(partes));
        enviar(res,200,await cotador.calcular(ler(),pedido));
      }catch(e){enviar(res,e.status||400,{erro:e instanceof SyntaxError?'Confira os dados da consulta de frete.':e.message})}
    });
    return;
  }
  */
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
        validarCategorias(d);
        // FRETE PAUSADO: descomentar ao reativar a consulta por CEP.
        // validarFrete(d.frete);
        for(const p of d.produtos){p.fotos=(p.fotos||(p.foto?[p.foto]:[])).map(salvarFoto);delete p.foto}
        d.v=Math.max(Date.now(),(atual.v||0)+1);gravar(d);enviar(res,200,d);
      }catch(e){enviar(res,400,{erro:e.message||'Catálogo inválido.'})}
    });
    return;
  }
  enviar(res,404,{});
}).listen(Number(process.env.PORT||3000),function(){console.log('Catálogo na porta '+this.address().port)});
