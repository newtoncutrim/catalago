const {test}=require('node:test');
const assert=require('node:assert/strict');
const {criarCotador,validarFrete,prepararCotacao}=require('../frete');

const catalogo=()=>({
  produtos:[{id:1,titulo:'Peça',preco:100,antigo:120}],
  frete:{ativo:true,cep:'65210-000',peso:0.3,altura:4,largura:20,comprimento:30}
});
const pedido=(quantidade=1,pagamento='pix')=>({cep:'01001-000',pagamento,itens:[{id:1,quantidade}]});
const credenciais={token:'token-de-teste',contato:'teste@example.com'};
const resposta=dados=>({ok:true,json:async()=>dados});

test('cotação usa CEPs normalizados, medidas e preços do catálogo, com os descontos da sacola',()=>{
  const dados=catalogo();
  const entrada={...pedido(),preco:1,desconto:99};
  let corpo=prepararCotacao(dados,entrada);
  assert.equal(corpo.from.postal_code,'65210000');
  assert.equal(corpo.to.postal_code,'01001000');
  assert.equal(corpo.services,'1,2');
  assert.deepEqual(corpo.products[0],{id:'1',width:20,height:4,length:30,weight:0.3,insurance_value:95,quantity:1});
  assert.equal(prepararCotacao(dados,pedido(2,'cartao_parcelado')).products[0].insurance_value,100);
  assert.equal(prepararCotacao(dados,pedido(3,'cartao_parcelado')).products[0].insurance_value,90);
  assert.equal(prepararCotacao(dados,pedido(3,'cartao_vista')).products[0].insurance_value,90);
  dados.geral=25;
  corpo=prepararCotacao(dados,pedido(3));
  assert.equal(corpo.products[0].insurance_value,81);
  assert.equal(corpo.products[0].quantity,3);
});

test('recusa CEPs inválidos, sacola vazia, quantidades adulteradas e produtos indisponíveis',()=>{
  for(const cep of ['abc12345','00000000','123','010010000'])assert.throws(()=>prepararCotacao(catalogo(),{...pedido(),cep}),/CEP/);
  for(const quantidade of [0,-1,1.5,'2',1000])assert.throws(()=>prepararCotacao(catalogo(),pedido(quantidade)),/quantidades/);
  assert.throws(()=>prepararCotacao(catalogo(),{...pedido(),itens:[]}),/Adicione/);
  assert.throws(()=>prepararCotacao(catalogo(),{...pedido(),itens:[{id:1,quantidade:1},{id:'1',quantidade:1}]}),/quantidades/);
  assert.throws(()=>prepararCotacao(catalogo(),pedido(1,'invalido')),/pagamento/);
  const dados=catalogo();dados.produtos[0].disponivel=false;
  assert.throws(()=>prepararCotacao(dados,pedido()),/não está mais disponível/);
});

test('não ativa consultas sem credenciais ou sem configuração válida de envio',async()=>{
  const cotador=criarCotador({consultar:()=>assert.fail('Não deve consultar sem credenciais')});
  assert.equal(cotador.disponivel(catalogo()),false);
  await assert.rejects(cotador.calcular(catalogo(),pedido()),{status:503});
  const ativo=criarCotador(credenciais);
  assert.equal(ativo.disponivel(catalogo()),true);
  for(const valor of [null,-1,Infinity,'0.3',0]){
    const dados=catalogo();dados.frete.peso=valor;
    assert.throws(()=>validarFrete(dados.frete),/peso/);
    assert.equal(ativo.disponivel(dados),false);
  }
  assert.doesNotThrow(()=>validarFrete(undefined));
  assert.equal(ativo.disponivel({}),false);
});

test('envia token somente ao provedor e exibe preços/prazos customizados de PAC e Sedex',async()=>{
  const cotador=criarCotador({...credenciais,consultar:async(url,opcoes)=>{
    assert.equal(url,'https://melhorenvio.com.br/api/v2/me/shipment/calculate');
    assert.equal(opcoes.headers.Authorization,'Bearer token-de-teste');
    assert.match(opcoes.headers['User-Agent'],/teste@example.com/);
    assert.equal(JSON.parse(opcoes.body).services,'1,2');
    assert(opcoes.signal instanceof AbortSignal);
    return resposta([
      {id:1,price:'20.00',custom_price:'22.50',delivery_range:{min:4,max:6},custom_delivery_time:8},
      {id:2,price:'35.00',delivery_range:{min:2,max:3}},
      {id:3,price:'10.00'},
      {id:1,error:'Indisponível'},
      {id:2,price:'inválido'}
    ]);
  }});
  const dados=await cotador.calcular(catalogo(),pedido());
  assert.deepEqual(dados.opcoes,[
    {id:'1',nome:'PAC',preco:22.5,prazo:{minimo:8,maximo:8}},
    {id:'2',nome:'Sedex',preco:35,prazo:{minimo:2,maximo:3}}
  ]);
  assert.equal(dados.estimativa,true);
  assert.equal(dados.teste,false);
  assert(!JSON.stringify(dados).includes(credenciais.token));
});

test('cache depende do CEP, produtos e descontos; não reutiliza cotação de outro pedido',async()=>{
  let chamadas=0;
  const cotador=criarCotador({...credenciais,consultar:async()=>{chamadas++;return resposta([{id:1,price:'20.00',delivery_time:4}])}});
  await cotador.calcular(catalogo(),pedido());
  await cotador.calcular(catalogo(),pedido());
  assert.equal(chamadas,1);
  await cotador.calcular(catalogo(),pedido(2));
  await cotador.calcular(catalogo(),{...pedido(),cep:'20040002'});
  await cotador.calcular(catalogo(),pedido(1,'cartao_parcelado'));
  assert.equal(chamadas,4);
});

test('retorna indisponibilidade sem inventar preços nem revelar erros ou credenciais do provedor',async()=>{
  for(const consultar of [async()=>({ok:false,status:401}),async()=>{throw new Error('token-de-teste')},async()=>resposta({erro:'token-de-teste'})]){
    const cotador=criarCotador({...credenciais,consultar});
    await assert.rejects(cotador.calcular(catalogo(),pedido()),erro=>erro.status===502&&!erro.message.includes(credenciais.token));
  }
  const vazio=criarCotador({...credenciais,consultar:async()=>resposta([{id:1,error:'Sem cobertura'}])});
  assert.deepEqual((await vazio.calcular(catalogo(),pedido())).opcoes,[]);
});

test('identifica cotações de sandbox para impedir exibição como preço real',async()=>{
  const cotador=criarCotador({...credenciais,sandbox:true,consultar:async url=>{
    assert.equal(url,'https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate');
    return resposta([{id:2,price:'12.00'}]);
  }});
  assert.equal((await cotador.calcular(catalogo(),pedido())).teste,true);
});
