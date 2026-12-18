const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');

const raiz=path.resolve(__dirname,'..'),senha='senha-de-teste';
async function iniciar(t,dados,versaoBanco=0){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bela-vitta-test-'));
  if(dados){
    const db=new DatabaseSync(path.join(dir,'loja.db'));
    db.exec('PRAGMA user_version='+versaoBanco);
    db.exec('CREATE TABLE catalogo(id INTEGER PRIMARY KEY, dados TEXT NOT NULL)');
    db.prepare('INSERT INTO catalogo VALUES(1,?)').run(JSON.stringify(dados));db.close();
  }
  const servidor=spawn(process.execPath,['server.js'],{cwd:raiz,env:{...process.env,ADMIN_SENHA:senha,DATA_DIR:dir,PORT:'0'},stdio:['ignore','pipe','pipe']});
  t.after(async()=>{
    if(servidor.exitCode===null){const fim=once(servidor,'exit');servidor.kill();await fim}
    fs.rmSync(dir,{recursive:true,force:true});
  });
  const base=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Servidor não iniciou.')),10000);
    servidor.once('error',reject);
    servidor.stdout.on('data',dados=>{
      const m=/porta (\d+)/.exec(dados.toString());
      if(m){clearTimeout(timer);resolve('http://127.0.0.1:'+m[1])}
    });
  });
  return {
    ler:async()=>await (await fetch(base+'/api/catalogo')).json(),
    salvar:(dados,autenticado=true)=>fetch(base+'/api/catalogo',{method:'PUT',headers:{'Content-Type':'application/json',...(autenticado?{'x-senha':senha}:{})},body:JSON.stringify(dados)})
  };
}

test('categorias: cadastro, edição, exclusão e validação da API',async t=>{
  const api=await iniciar(t);
  let atual=await api.ler();
  assert.deepEqual(atual.categorias.map(c=>c.nome),['Roupas','Masculino','Feminino','Calçados','Acessórios','Perfumes','Relógios']);
  assert(atual.produtos.every(p=>p.categoria==='roupas-femininas'));
  const salvar=async dados=>{
    const resposta=await api.salvar(dados);assert.equal(resposta.status,200);
    atual=await resposta.json();assert.deepEqual(await api.ler(),atual);
  };
  const recusar=async(mudar,mensagem)=>{
    const dados=structuredClone(atual);mudar(dados);
    const resposta=await api.salvar(dados);assert.equal(resposta.status,400);
    assert.match((await resposta.json()).erro,mensagem);
    assert.deepEqual(await api.ler(),atual);
  };
  await t.test('somente o administrador pode alterar categorias',async()=>{
    assert.equal((await api.salvar(atual,false)).status,401);
  });
  await t.test('cria categoria, subcategoria e produto vinculado',async()=>{
    const dados=structuredClone(atual);
    dados.categorias.push({id:'bolsas',nome:'Bolsas',pai:'acessorios'});
    dados.produtos.push({id:999,titulo:'Bolsa de teste',preco:50,categoria:'bolsas',fotos:[]});
    await salvar(dados);
  });
  await t.test('renomeia e move categoria mantendo os produtos vinculados',async()=>{
    const dados=structuredClone(atual);
    Object.assign(dados.categorias.find(c=>c.id==='bolsas'),{nome:'Bolsas e mochilas',pai:null});
    await salvar(dados);
    assert.equal(atual.produtos.find(p=>p.id===999).categoria,'bolsas');
  });
  await t.test('exige categoria em novos produtos e impede referências inexistentes',async()=>{
    await recusar(d=>d.produtos.push({id:1000,titulo:'Sem categoria',preco:10}),/Escolha uma categoria/);
    await recusar(d=>d.produtos[0].categoria='inexistente',/não existe/);
    await recusar(d=>d.produtos[0].categoria=null,/Escolha uma categoria/);
    await recusar(d=>d.produtos[0].categoria='',/Escolha uma categoria/);
    await recusar(d=>delete d.produtos[0].categoria,/Escolha uma categoria/);
  });
  await t.test('rejeita nomes duplicados, nomes vazios, pais ausentes e ciclos',async()=>{
    await recusar(d=>d.categorias.push({id:'duplicada',nome:' relogios ',pai:null}),/Já existe/);
    await recusar(d=>d.categorias[0].nome=' ',/nome da categoria/);
    await recusar(d=>d.categorias[0].pai='inexistente',/principal é inválida/);
    await recusar(d=>d.categorias[0].pai='roupas-femininas',/principal é inválida/);
    await recusar(d=>d.categorias[0].pai='roupas',/principal é inválida/);
    await recusar(d=>d.categorias.push({...d.categorias[0]}),/repetida/);
  });
  await t.test('categoria usada só pode ser excluída após mover seus produtos',async()=>{
    await recusar(d=>d.categorias=d.categorias.filter(c=>c.id!=='bolsas'),/não existe/);
    const dados=structuredClone(atual),quantidade=dados.produtos.length;
    dados.produtos.find(p=>p.id===999).categoria='acessorios';
    dados.categorias=dados.categorias.filter(c=>c.id!=='bolsas');
    await salvar(dados);assert.equal(atual.produtos.length,quantidade);
  });
  await t.test('exclui grupo e subcategorias preservando todos os produtos',async()=>{
    const dados=structuredClone(atual),quantidade=dados.produtos.length;
    const ids=new Set(['roupas','roupas-masculinas','roupas-femininas']);
    dados.produtos.forEach(p=>{if(ids.has(p.categoria))p.categoria='acessorios'});
    dados.categorias=dados.categorias.filter(c=>!ids.has(c.id));
    await salvar(dados);assert.equal(atual.produtos.length,quantidade);
  });
  await t.test('salva disponibilidade e rejeita valores inválidos',async()=>{
    await recusar(d=>d.produtos[0].disponivel='sim',/em estoque/);
    const dados=structuredClone(atual);dados.produtos[0].disponivel=false;
    await salvar(dados);assert.equal(atual.produtos[0].disponivel,false);
  });
  await t.test('impede sobrescrita por outra versão do catálogo',async()=>{
    assert.equal((await api.salvar({...atual,v:0})).status,409);
  });
});

test('migra catálogo antigo sem perder produtos, fotos, configurações ou descontos',async t=>{
  const antigo={v:15,nomeloja:'Loja existente',zap:'5598999999999',geral:10,produtos:[{id:42,titulo:'Produto antigo',preco:25,antigo:30,foto:'/fotos/teste.jpeg'}]};
  const api=await iniciar(t,antigo),atual=await api.ler();
  assert.equal(atual.categorias.length,7);
  assert(atual.v>antigo.v);
  assert.deepEqual(atual.produtos,[{...antigo.produtos[0],categoria:'roupas'}]);
  for(const k of ['nomeloja','zap','geral'])assert.equal(atual[k],antigo[k]);
  atual.nomeloja='Loja atualizada';
  let resposta=await api.salvar(atual);assert.equal(resposta.status,200);
  const atualizado=await resposta.json();
  atualizado.produtos[0].categoria='perfumes';
  resposta=await api.salvar(atualizado);assert.equal(resposta.status,200);
  assert.equal((await api.ler()).produtos[0].categoria,'perfumes');
});

test('não recria categorias que já foram excluídas',async t=>{
  const api=await iniciar(t,{v:20,categorias:[],produtos:[]});
  assert.deepEqual(await api.ler(),{v:20,categorias:[],produtos:[]});
});

test('atualiza a antiga promoção padrão para 10% a partir de 3 peças',async t=>{
  const api=await iniciar(t,{v:20,categorias:[],produtos:[],minimo:4,pqtd:10,pvista:5});
  const atual=await api.ler();
  assert.equal(atual.minimo,3);
  assert.equal(atual.pqtd,10);
  assert.equal(atual.pvista,5);
  assert(atual.v>20);
});

test('preserva descontos por quantidade personalizados',async t=>{
  const api=await iniciar(t,{v:20,categorias:[],produtos:[],minimo:4,pqtd:15});
  assert.deepEqual(await api.ler(),{v:20,categorias:[],produtos:[],minimo:4,pqtd:15});
});

test('não reaplica a migração após o administrador alterar a promoção',async t=>{
  const dados={v:20,categorias:[],produtos:[],minimo:4,pqtd:10};
  const api=await iniciar(t,dados,1);
  assert.deepEqual(await api.ler(),dados);
});

test('classifica produtos antigos sem categoria mesmo com categorias já cadastradas',async t=>{
  const api=await iniciar(t,{v:20,categorias:[{id:'perfumes',nome:'Perfumes',pai:null}],produtos:[{id:1,titulo:'Vestido antigo',preco:30,categoria:null},{id:2,titulo:'Perfume',preco:50,categoria:'perfumes'}]});
  const atual=await api.ler();
  assert.equal(atual.produtos[0].categoria,'roupas');
  assert.equal(atual.produtos[1].categoria,'perfumes');
  assert(atual.produtos.every(p=>atual.categorias.some(c=>c.id===p.categoria)));
  atual.produtos[0].categoria=null;
  assert.equal((await api.salvar(atual)).status,400);
});
