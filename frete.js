const cep=valor=>String(valor||'').replace(/[\s-]/g,'');
const cepValido=valor=>/^\d{8}$/.test(cep(valor))&&!/^0{8}$/.test(cep(valor));
function validarFrete(config){
  if(config===undefined)return;
  if(!config||typeof config!=='object'||Array.isArray(config)||typeof config.ativo!=='boolean')throw new Error('Configuração de frete inválida.');
  if(!config.ativo)return;
  if(!cepValido(config.cep))throw new Error('Informe o CEP de origem com 8 dígitos.');
  for(const [campo,max] of [['peso',30],['altura',100],['largura',100],['comprimento',100]]){
    if(typeof config[campo]!=='number'||!Number.isFinite(config[campo])||config[campo]<=0||config[campo]>max)throw new Error('Confira o peso (kg) e as medidas (cm) para estimar o frete.');
  }
  config.cep=cep(config.cep);
}
function prepararCotacao(catalogo,pedido){
  const config=catalogo.frete;
  if(!config?.ativo)throw Object.assign(new Error('A consulta de frete ainda não está disponível. Combine a entrega com a loja.'),{status:503});
  validarFrete(config);
  if(!pedido||!cepValido(pedido.cep))throw new Error('Informe um CEP de destino com 8 dígitos.');
  if(!['pix','cartao_vista','cartao_parcelado'].includes(pedido.pagamento))throw new Error('Selecione uma forma de pagamento válida.');
  if(!Array.isArray(pedido.itens)||!pedido.itens.length||pedido.itens.length>100)throw new Error('Adicione produtos à sacola antes de calcular o frete.');
  const vistos=new Set();
  const itens=pedido.itens.map(item=>{
    if(!item||!['string','number'].includes(typeof item.id)||!Number.isInteger(item.quantidade)||item.quantidade<1||item.quantidade>999||vistos.has(String(item.id)))throw new Error('Confira os produtos e as quantidades da sacola.');
    vistos.add(String(item.id));
    const produto=catalogo.produtos.find(p=>String(p.id)===String(item.id));
    if(!produto||produto.disponivel===false)throw new Error('Um produto da sacola não está mais disponível. Atualize a página.');
    return{produto,quantidade:item.quantidade};
  });
  const quantidade=itens.reduce((s,i)=>s+i.quantidade,0);
  const desconto=Math.max(quantidade>=(catalogo.minimo??3)?(catalogo.pqtd??10):0,pedido.pagamento!=='cartao_parcelado'?(catalogo.pvista??5):0);
  return{
    from:{postal_code:config.cep},to:{postal_code:cep(pedido.cep)},services:'1,2',
    products:itens.map(({produto:p,quantidade})=>{
      const cheio=p.antigo>p.preco?p.antigo:p.preco;
      const valor=catalogo.geral?Math.min(p.preco,Math.round(cheio*(100-catalogo.geral))/100):p.preco;
      return{id:String(p.id),width:config.largura,height:config.altura,length:config.comprimento,weight:config.peso,insurance_value:Math.round(valor*(100-desconto))/100,quantity:quantidade};
    }),
    options:{receipt:false,own_hand:false}
  };
}
function criarCotador({token='',contato='',sandbox=false,consultar=fetch}={}){
  const credenciais=!!token&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contato);
  const cache=new Map();
  return{
    disponivel(catalogo){
      try{validarFrete(catalogo.frete);return credenciais&&catalogo.frete?.ativo===true}catch{return false}
    },
    async calcular(catalogo,pedido){
      const corpo=prepararCotacao(catalogo,pedido);
      if(!credenciais)throw Object.assign(new Error('A consulta de frete ainda não está disponível. Combine a entrega com a loja.'),{status:503});
      const chave=JSON.stringify(corpo),anterior=cache.get(chave);
      if(anterior&&anterior.ate>Date.now())return anterior.dados;
      let resposta,dados;
      try{
        resposta=await consultar(`https://${sandbox?'sandbox.':''}melhorenvio.com.br/api/v2/me/shipment/calculate`,{
          method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/json','Content-Type':'application/json','User-Agent':`Bela Vitta Store (${contato})`},
          body:JSON.stringify(corpo),signal:AbortSignal.timeout(12000)
        });
        if(!resposta.ok)throw new Error('Falha na cotação');
        dados=await resposta.json();
        if(!Array.isArray(dados))throw new Error('Resposta inválida');
      }catch{throw Object.assign(new Error('Não foi possível consultar o frete agora. Tente novamente ou combine a entrega pelo WhatsApp.'),{status:502})}
      const opcoes=dados.filter(o=>o&&!o.error&&[1,2].includes(Number(o.id))).flatMap(o=>{
        const preco=o.custom_price??o.price;
        if(preco===null||preco===''||!Number.isFinite(Number(preco))||Number(preco)<0)return[];
        const prazo=o.custom_delivery_range??(o.custom_delivery_time!=null?{min:o.custom_delivery_time,max:o.custom_delivery_time}:o.delivery_range);
        const dias=Number(o.custom_delivery_time??o.delivery_time);
        const minimo=Number(prazo?.min??dias),maximo=Number(prazo?.max??dias);
        return[{id:String(o.id),nome:Number(o.id)===1?'PAC':'Sedex',preco:Math.round(Number(preco)*100)/100,
          prazo:Number.isInteger(minimo)&&Number.isInteger(maximo)&&minimo>=0&&maximo>=minimo?{minimo,maximo}:null}];
      });
      const resultado={cep:corpo.to.postal_code,opcoes,estimativa:true,teste:sandbox,validade:900};
      if(opcoes.length){
        if(cache.size>=200)cache.delete(cache.keys().next().value);
        cache.set(chave,{ate:Date.now()+60000,dados:resultado});
      }
      return resultado;
    }
  };
}
module.exports={criarCotador,validarFrete,prepararCotacao};
