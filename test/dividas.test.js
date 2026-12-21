const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const raiz=path.resolve(__dirname,'..'),senha='senha-de-teste';
const hoje=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const compra=(campos={})=>({nome:'Fulano',telefone:'(98) 99999-9999',descricao:'Duas blusas',totalCentavos:30000,entradaCentavos:15000,dataCompra:'2020-01-01',vencimento:'2099-01-30',observacoes:'Traz o restante no dia 30.',...campos});

async function iniciar(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bela-vitta-dividas-'));
  let servidor,base;
  async function parar(){if(servidor&&servidor.exitCode===null){const fim=once(servidor,'exit');servidor.kill();await fim}}
  async function subir(){
    servidor=spawn(process.execPath,['server.js'],{cwd:raiz,env:{...process.env,ADMIN_SENHA:senha,DATA_DIR:dir,PORT:'0'},stdio:['ignore','pipe','pipe']});
    base=await new Promise((resolve,reject)=>{
      let saida='';
      const timer=setTimeout(()=>reject(new Error('Servidor não iniciou: '+saida)),10000);
      servidor.once('error',e=>{clearTimeout(timer);reject(e)});
      servidor.once('exit',()=>{clearTimeout(timer);reject(new Error('Servidor encerrou: '+saida))});
      servidor.stderr.on('data',d=>saida+=d);
      servidor.stdout.on('data',d=>{const m=/porta (\d+)/.exec(d.toString());if(m){clearTimeout(timer);resolve('http://127.0.0.1:'+m[1])}});
    });
  }
  t.after(async()=>{await parar();fs.rmSync(dir,{recursive:true,force:true})});
  await subir();
  return {
    dir,reiniciar:async()=>{await parar();await subir()},
    request:(rota='',method='GET',dados,autenticado=true)=>fetch(base+'/api/dividas'+rota,{method,headers:{'Content-Type':'application/json',...(autenticado?{'x-senha':encodeURIComponent(senha)}:{})},...(dados!==undefined?{body:JSON.stringify(dados)}:{})}),
    catalogo:()=>fetch(base+'/api/catalogo'),
    salvarCatalogo:d=>fetch(base+'/api/catalogo',{method:'PUT',headers:{'Content-Type':'application/json','x-senha':senha},body:JSON.stringify(d)}),
    pagina:()=>fetch(base+'/admin')
  };
}
async function resposta(p,status=200){const r=await p;const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));assert.equal(r.headers.get('cache-control'),'no-store');return d}

test('devedores: compras de R$ 300 com entrada de R$ 150 e R$ 100 sem entrada',async t=>{
  const api=await iniciar(t),catalogo=await (await api.catalogo()).json();
  assert.deepEqual(await resposta(api.request()),[]);
  let d=await resposta(api.request('','POST',compra()),201);
  assert.equal(d.totalCentavos,30000);assert.equal(d.recebidoCentavos,15000);assert.equal(d.saldoCentavos,15000);
  assert.equal(d.pagamentos.length,1);assert.equal(d.pagamentos[0].data,'2020-01-01');assert.equal(d.situacao,'pendente');
  const outro=await resposta(api.request('','POST',compra({nome:'Beltrano',totalCentavos:10000,entradaCentavos:0,vencimento:'2099-02-03'})),201);
  assert.equal(outro.recebidoCentavos,0);assert.equal(outro.saldoCentavos,10000);assert.deepEqual(outro.pagamentos,[]);
  assert.equal((await resposta(api.request())).length,2);
  assert.deepEqual(await resposta(api.request('/'+d.id)),d);
  d=await resposta(api.request('/'+d.id,'PUT',{...d,nome:'Fulano atualizado',vencimento:'2099-02-28',observacoes:'Combinou outro prazo.'}));
  assert.equal(d.nome,'Fulano atualizado');assert.equal(d.v,2);assert.equal(d.recebidoCentavos,15000);assert.equal(d.vencimento,'2099-02-28');
  await api.reiniciar();assert.deepEqual(await resposta(api.request('/'+d.id)),d);
  assert.deepEqual(await (await api.catalogo()).json(),catalogo);
  await resposta(api.request('/'+d.id,'DELETE',{v:d.v}));
  await resposta(api.request('/'+d.id),404);assert.equal((await resposta(api.request())).length,1);
  assert.equal((await api.salvarCatalogo({...catalogo,nomeloja:'Loja editada'})).status,200);
  assert.equal((await resposta(api.request()))[0].id,outro.id);
  const db=new DatabaseSync(path.join(api.dir,'loja.db'));
  assert.equal(db.prepare('SELECT count(*) AS n FROM dividas').get().n,1);db.close();
});

test('pagamentos: recebe parcelas, edita, exclui e recalcula a quitação e o atraso',async t=>{
  const api=await iniciar(t);
  let d=await resposta(api.request('','POST',compra({vencimento:'2020-01-30'})),201);
  assert.equal(d.situacao,'atrasada');
  d=await resposta(api.request(`/${d.id}/pagamentos`,'POST',{v:d.v,valorCentavos:5000,data:'2020-01-15',observacao:'Dinheiro'}),201);
  assert.equal(d.recebidoCentavos,20000);assert.equal(d.saldoCentavos,10000);
  const parcela=d.pagamentos[1];
  d=await resposta(api.request(`/${d.id}/pagamentos/${parcela.id}`,'PUT',{v:d.v,valorCentavos:7500,data:'2020-01-16',observacao:'Valor corrigido'}));
  assert.equal(d.recebidoCentavos,22500);assert.equal(d.saldoCentavos,7500);assert.equal(d.pagamentos[1].observacao,'Valor corrigido');
  d=await resposta(api.request(`/${d.id}/pagamentos`,'POST',{v:d.v,valorCentavos:7500,data:hoje()}),201);
  assert.equal(d.saldoCentavos,0);assert.equal(d.situacao,'quitada');
  await resposta(api.request(`/${d.id}/pagamentos`,'POST',{v:d.v,valorCentavos:1,data:hoje()}),400);
  const ultima=d.pagamentos[2];
  d=await resposta(api.request(`/${d.id}/pagamentos/${ultima.id}`,'DELETE',{v:d.v}));
  assert.equal(d.saldoCentavos,7500);assert.equal(d.situacao,'atrasada');
  await resposta(api.request(`/${d.id}/pagamentos/${ultima.id}`,'DELETE',{v:d.v}),404);
  d=await resposta(api.request(`/${d.id}/pagamentos/${parcela.id}`,'DELETE',{v:d.v}));
  assert.equal(d.recebidoCentavos,15000);assert.equal(d.pagamentos.length,1);
});

test('devedores e pagamentos exigem autenticação e não aparecem no catálogo público',async t=>{
  const api=await iniciar(t),d=await resposta(api.request('','POST',compra({nome:'Pessoa confidencial',observacoes:'Informação privada'})),201);
  const pid=d.pagamentos[0].id;
  for(const [rota,metodo,dados] of [['','GET'],['','POST',compra()],[`/${d.id}`,'GET'],[`/${d.id}`,'PUT',d],[`/${d.id}`,'DELETE',{v:d.v}],[`/${d.id}/pagamentos`,'POST',{v:d.v}],[`/${d.id}/pagamentos/${pid}`,'PUT',{v:d.v}],[`/${d.id}/pagamentos/${pid}`,'DELETE',{v:d.v}]]){
    await resposta(api.request(rota,metodo,dados,false),401);
  }
  assert.equal((await resposta(api.request())).length,1);
  const publico=await (await api.catalogo()).text(),html=await (await api.pagina()).text();
  for(const conteudo of [publico,html]){
    assert(!conteudo.includes('Pessoa confidencial'));assert(!conteudo.includes('Informação privada'));
  }
});

test('valida valores, datas e alterações sem perder registros já salvos',async t=>{
  const api=await iniciar(t);
  const invalidos=[{nome:' '},{nome:'x'.repeat(121)},{totalCentavos:0},{totalCentavos:-1},{totalCentavos:1.5},{totalCentavos:'30000'},{totalCentavos:1000000000},{entradaCentavos:30001},{entradaCentavos:-1},{dataCompra:'2020-02-30'},{dataCompra:'2020-2-01'},{dataCompra:'2099-01-01'},{vencimento:'2019-12-31'},{vencimento:'2023-02-29'},{observacoes:'x'.repeat(2001)}];
  for(const campos of invalidos)await resposta(api.request('','POST',compra(campos)),400);
  assert.deepEqual(await resposta(api.request()),[]);
  let d=await resposta(api.request('','POST',compra()),201);
  for(const campos of [{totalCentavos:14999},{dataCompra:'2020-01-02'}])await resposta(api.request('/'+d.id,'PUT',{...d,...campos}),400);
  for(const campos of [{valorCentavos:15001},{valorCentavos:0},{valorCentavos:0.5},{data:'2019-12-31'},{data:'2099-01-01'},{data:'2021-02-29'}])await resposta(api.request(`/${d.id}/pagamentos`,'POST',{v:d.v,valorCentavos:100,data:hoje(),...campos}),400);
  assert.deepEqual(await resposta(api.request('/'+d.id)),d);
  const antigo={...d};
  d=await resposta(api.request('/'+d.id,'PUT',{...d,telefone:'Novo contato'}));
  await resposta(api.request('/'+d.id,'PUT',{...antigo,nome:'Sobrescrita antiga'}),409);
  await resposta(api.request('/'+d.id,'DELETE',{v:antigo.v}),409);
  await resposta(api.request(`/${d.id}/pagamentos`,'POST',{v:antigo.v,valorCentavos:100,data:hoje()}),409);
  for(const metodo of ['PUT','DELETE'])await resposta(api.request(`/${d.id}/pagamentos/${d.pagamentos[0].id}`,metodo,{v:antigo.v,valorCentavos:100,data:hoje()}),409);
  assert.deepEqual(await resposta(api.request('/'+d.id)),d);
  await resposta(api.request('/'+d.id,'DELETE',{}),409);
  await resposta(api.request('/9999','DELETE',{v:1}),404);
  await resposta(api.request('','PUT',{}),405);
  await resposta(api.request('/abc'),404);
  await resposta(api.request('','POST',null),400);
  await resposta(api.request('','POST',compra({nome:'x'.repeat(17000)})),413);
});

test('centavos exatos, vencimento hoje, sem prazo e entrada que quita a compra',async t=>{
  const api=await iniciar(t);
  let d=await resposta(api.request('','POST',compra({totalCentavos:30,entradaCentavos:10,vencimento:hoje()})),201);
  assert.equal(d.situacao,'pendente');
  d=await resposta(api.request(`/${d.id}/pagamentos`,'POST',{v:d.v,valorCentavos:20,data:hoje()}),201);
  assert.equal(d.recebidoCentavos,30);assert.equal(d.saldoCentavos,0);assert.equal(d.situacao,'quitada');
  const semPrazo=await resposta(api.request('','POST',compra({vencimento:'',entradaCentavos:0})),201);
  assert.equal(semPrazo.situacao,'pendente');assert.equal(semPrazo.vencimento,'');
  const quitada=await resposta(api.request('','POST',compra({entradaCentavos:30000})),201);
  assert.equal(quitada.situacao,'quitada');assert.equal(quitada.saldoCentavos,0);
});
