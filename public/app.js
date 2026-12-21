const $=id=>document.getElementById(id);
const admin=location.pathname==='/admin'||location.hash==='#admin';
let d=JSON.parse($('dados').textContent), cart={}, editando=null, fotos=[];
let senha=sessionStorage.getItem('senha')||'', fila=Promise.resolve();
let categoriaAtiva='', categoriaEditando=null, categoriaExcluindo=null;
// FRETE PAUSADO: descomentar ao reativar a consulta por CEP.
// let freteDisponivel=false,cotacaoFrete=null,consultaFrete=null,timerFrete=null;
const rotaProduto=/^\/produto\/([^/]+)$/.exec(location.pathname);
try{cart=JSON.parse(sessionStorage.getItem('carrinho')||'{}');if(!cart||typeof cart!=='object'||Array.isArray(cart))cart={}}catch{cart={}}
const disponivel=p=>p.disponivel!==false;
const linkProduto=p=>'/produto/'+encodeURIComponent(p.id);
function salvarCarrinho(){sessionStorage.setItem('carrinho',JSON.stringify(cart))}
const R=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function el(tag,txt,fn,cls){const e=document.createElement(tag);if(txt)e.textContent=txt;if(fn)e.onclick=fn;if(cls)e.className=cls;return e}
function guardar(){
  return fila=fila.then(async()=>{
    const r=await fetch('/api/catalogo',{method:'PUT',headers:{'Content-Type':'application/json','x-senha':encodeURIComponent(senha)},body:JSON.stringify(d)});
    if(r.status===409)throw new Error('O catálogo foi alterado em outro aparelho.');
    if(!r.ok){const erro=await r.json();throw new Error(erro.erro||'Não foi possível salvar.')}
    const novo=await r.json();
    d.v=novo.v;
    novo.produtos.forEach(n=>{const p=d.produtos.find(x=>x.id===n.id);if(p){p.fotos=n.fotos;delete p.foto}});
    return true;
  }).catch(e=>{alert(e.message+' A página será recarregada.');location.reload();return false});
}

const categorias=()=>d.categorias||[];
function caminhoCategoria(id){
  const nomes=[],vistos=new Set();
  while(id&&!vistos.has(id)){
    vistos.add(id);
    const c=categorias().find(c=>c.id===id);
    if(!c)break;
    nomes.unshift(c.nome);id=c.pai;
  }
  return nomes.join(' › ');
}
function descendentes(id){
  const ids=new Set([id]);
  for(let tamanho=0;tamanho!==ids.size;){
    tamanho=ids.size;
    categorias().forEach(c=>{if(ids.has(c.pai))ids.add(c.id)});
  }
  return ids;
}
function categoriasOrdenadas(pai=null){
  return categorias().filter(c=>(c.pai||null)===pai).flatMap(c=>[c,...categoriasOrdenadas(c.id)]);
}
function opcoesCategorias(select,vazio,excluir=new Set()){
  const valor=select.value;
  const opcao=(id,nome)=>{const o=el('option',nome);o.value=id;return o};
  select.replaceChildren(opcao('',vazio),...categoriasOrdenadas().filter(c=>!excluir.has(c.id)).map(c=>opcao(c.id,caminhoCategoria(c.id))));
  select.value=[...select.options].some(o=>o.value===valor)?valor:'';
}
function limparCategoria(){
  categoriaEditando=null;
  $('categoria-nome').value='';
  opcoesCategorias($('categoria-pai'),'Nenhuma (categoria principal)');
  $('categoria-pai').value='';
  $('salvar-categoria').textContent='Adicionar categoria';
}
function editarCategoria(c){
  categoriaEditando=c.id;
  $('categoria-nome').value=c.nome;
  opcoesCategorias($('categoria-pai'),'Nenhuma (categoria principal)',descendentes(c.id));
  $('categoria-pai').value=c.pai||'';
  $('salvar-categoria').textContent='Salvar categoria';
  $('categoria-nome').focus();
}
function excluirCategoria(c){
  const ids=descendentes(c.id),quantidade=d.produtos.filter(p=>ids.has(p.categoria)).length;
  categoriaExcluindo=c.id;
  $('excluir-categoria-texto').textContent=`Excluir “${caminhoCategoria(c.id)}”${ids.size>1?' e suas subcategorias':''}? ${quantidade?quantidade+' produto(s) precisam ser movidos para outra categoria.':'Nenhum produto será removido.'}`;
  $('destino-categoria-label').hidden=!quantidade;
  opcoesCategorias($('destino-categoria'),'Selecione a categoria de destino',ids);
  $('destino-categoria').value='';
  $('excluir-categoria-erro').textContent=quantidade&&categorias().length===ids.size?'Crie outra categoria antes de excluir esta, para receber os produtos.':'';
  $('confirmar-excluir-categoria').disabled=!!quantidade&&categorias().length===ids.size;
  $('excluir-categoria').showModal();
}
$('cancelar-categoria').onclick=limparCategoria;
$('salvar-categoria').onclick=async()=>{
  const nome=$('categoria-nome').value.trim(),pai=$('categoria-pai').value||null;
  if(!nome||nome.length>80){alert('Informe um nome de até 80 caracteres para a categoria.');return}
  if(categorias().some(c=>c.id!==categoriaEditando&&(c.pai||null)===pai&&c.nome.localeCompare(nome,'pt-BR',{sensitivity:'base'})===0)){
    alert('Já existe uma categoria com esse nome neste grupo.');return;
  }
  const c={id:categoriaEditando||'cat-'+crypto.randomUUID(),nome,pai};
  const i=categorias().findIndex(x=>x.id===c.id);
  if(i<0)d.categorias.push(c);else d.categorias[i]=c;
  $('salvar-categoria').disabled=true;
  if(await guardar()){limparCategoria();render()}
  $('salvar-categoria').disabled=false;
};
$('cancelar-excluir-categoria').onclick=()=>$('excluir-categoria').close();
$('confirmar-excluir-categoria').onclick=async()=>{
  if(!categoriaExcluindo)return;
  const ids=descendentes(categoriaExcluindo),produtos=d.produtos.filter(p=>ids.has(p.categoria));
  const destino=$('destino-categoria').value;
  if(produtos.length&&(!destino||ids.has(destino)||!categorias().some(c=>c.id===destino))){
    $('excluir-categoria-erro').textContent='Escolha uma categoria para receber os produtos.';return;
  }
  produtos.forEach(p=>p.categoria=destino);
  d.categorias=categorias().filter(c=>!ids.has(c.id));
  if(ids.has(categoriaEditando))limparCategoria();
  if(ids.has($('categoria').value))$('categoria').value=destino;
  $('confirmar-excluir-categoria').disabled=true;
  if(await guardar()){$('excluir-categoria').close();categoriaExcluindo=null;render()}
  $('confirmar-excluir-categoria').disabled=false;
};
function renderCategorias(){
  opcoesCategorias($('categoria'),'Selecione uma categoria');
  opcoesCategorias($('categoria-massa'),'Selecione uma categoria');
  opcoesCategorias($('importar-categoria'),'Selecione para importar produtos sem categoria');
  opcoesCategorias($('categoria-pai'),'Nenhuma (categoria principal)',categoriaEditando?descendentes(categoriaEditando):new Set());
  $('categorias-admin').replaceChildren(...categoriasOrdenadas().map(c=>{
    const r=el('div','',null,'row');
    const qtd=d.produtos.filter(p=>descendentes(c.id).has(p.categoria)).length;
    r.append(el('span',caminhoCategoria(c.id)+' ('+qtd+')'),el('button','Editar',()=>editarCategoria(c)),el('button','Excluir',()=>excluirCategoria(c)));
    return r;
  }));
  if(categoriaAtiva&&!categorias().some(c=>c.id===categoriaAtiva))categoriaAtiva='';
  opcoesCategorias($('filtro-categoria'),'Todas as categorias');
  $('filtro-categoria').value=categoriaAtiva;
  const principais=categorias().filter(c=>!c.pai);
  const botaoCategoria=(id,nome,rolar=false)=>{
    const b=el('button',nome,()=>{
      categoriaAtiva=id;$('filtro-categoria').value=id;
      renderProdutos();
      if(rolar)$('catalogo').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    });
    b.type='button';b.dataset.categoria=id;b.setAttribute('aria-pressed',String(categoriaAtiva===id));
    return b;
  };
  $('categorias-loja').replaceChildren(botaoCategoria('','Toda a coleção',true),...principais.map(c=>botaoCategoria(c.id,c.nome,true)));
  $('categorias-abas').replaceChildren(botaoCategoria('','Todas as peças'),...principais.map(c=>botaoCategoria(c.id,c.nome)));
}
const normalizarBusca=texto=>String(texto||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
$('busca').oninput=()=>renderProdutos();
$('ordenacao').onchange=()=>renderProdutos();
$('filtro-categoria').onchange=()=>{categoriaAtiva=$('filtro-categoria').value;renderProdutos()};
$('filtros-catalogo').onsubmit=e=>{e.preventDefault();renderProdutos()};
$('limpar-busca').onclick=()=>{$('busca').value='';renderProdutos();$('busca').focus()};
const lista=p=>p.fotos||(p.foto?[p.foto]:[]);
const fotosExemplo=['vestido','blusa','jeans','saia','linho','camisa','short','macacao','body','jaqueta'];
const produtoExemplo=p=>lista(p).length>0&&lista(p).every(f=>f.startsWith('data:image/svg+xml,')&&f.includes('foto%20de%20teste'));
const fotosVitrine=p=>produtoExemplo(p)?['/assets/exemplo-'+fotosExemplo[(Number(p.id)-1)%fotosExemplo.length||0]+'.jpg']:lista(p);
function carrossel(p,abrir){
  const c=el('div','',abrir,'car');
  const fs=fotosVitrine(p);
  if(!fs.length)c.append(el('div','',null,'sem'));
  for(const f of fs){const i=el('img');i.src=f;i.alt=produtoExemplo(p)?'Foto ilustrativa de '+p.titulo:p.titulo;i.loading='lazy';i.decoding='async';i.width=600;i.height=800;c.append(i)}
  return c;
}
const cheio=p=>p.antigo>p.preco?p.antigo:p.preco;
const valor=p=>d.geral?Math.min(p.preco,Math.round(cheio(p)*(100-d.geral))/100):p.preco;
const emOferta=p=>valor(p)<cheio(p);
function preco(p){const e=el('div','',null,'produto-preco');if(emOferta(p))e.append(el('s',R(cheio(p))));e.append(el('b',R(valor(p))));return e}
const cfg=()=>({nomeloja:'Bela Vitta Store',frase:'Moda em Cajari, MA. Escolha as peças e envie o pedido pelo WhatsApp.',pvista:5,pqtd:10,minimo:3,mostrar:false,mtitulo:'Descontos para você',mtexto:'',mbotao:'Ver as peças',...d});
function resumo(){
  const q=escolhidos().reduce((s,p)=>s+cart[p.id],0),sub=total();
  const c=cfg();
  const aVista=['pix','cartao_vista'].includes($('pagamento').value);
  const pct=Math.max(q>=c.minimo?c.pqtd:0,aVista?c.pvista:0);
  const desc=Math.round(sub*pct)/100;
  return{sub,pct,desc,final:sub-desc};
}
function paginaProduto(){
  if(!rotaProduto)return;
  $('catalogo').hidden=true;
  const pagina=$('pagina-produto');pagina.hidden=false;
  const p=d.produtos.find(p=>String(p.id)===decodeURIComponent(rotaProduto[1]));
  const voltar=el('a','Produtos');voltar.href='/';
  const caminho=el('nav','',null,'produto-caminho');caminho.setAttribute('aria-label','Navegação');
  caminho.append(voltar,document.createTextNode(' / '+(p?p.titulo:'Produto não encontrado')));
  if(!p){pagina.replaceChildren(caminho,el('h2','Produto não encontrado'),el('p','Este produto pode ter sido removido do catálogo.'));document.title='Produto não encontrado | '+cfg().nomeloja;return}
  document.title=p.titulo+' | '+cfg().nomeloja;
  const galeria=el('div','',null,'produto-galeria'),miniaturas=el('div','',null,'produto-miniaturas');
  const quadro=el('div','',null,'produto-foto'),imagem=el('img'),contador=el('span','',null,'foto-contador');
  imagem.alt=p.titulo;
  const fotos=fotosVitrine(p);let indice=0;
  const mostrar=n=>{
    indice=(n+fotos.length)%fotos.length;imagem.src=fotos[indice];
    contador.textContent=(indice+1)+'/'+fotos.length;
    [...miniaturas.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===indice)));
  };
  fotos.forEach((src,i)=>{
    const b=el('button','',()=>mostrar(i)),img=el('img');b.type='button';
    b.setAttribute('aria-label','Ver foto '+(i+1));img.src=src;img.alt='';b.append(img);miniaturas.append(b);
  });
  if(fotos.length){
    quadro.append(imagem,contador);mostrar(0);
    if(fotos.length>1){
      for(const [texto,passo,cls,nome] of [['‹',-1,'foto-anterior','Foto anterior'],['›',1,'foto-proxima','Próxima foto']]){
        const b=el('button',texto,()=>mostrar(indice+passo),'foto-seta '+cls);b.setAttribute('aria-label',nome);quadro.append(b);
      }
    }
  }else quadro.append(el('p','Foto indisponível'));
  if(produtoExemplo(p))quadro.append(el('span','Foto ilustrativa',null,'foto-ilustrativa'));
  galeria.append(miniaturas,quadro);
  const info=el('div','',null,'produto-info'),status=el('p',disponivel(p)?'● Em estoque':'● Esgotado',null,'estoque '+(disponivel(p)?'disponivel':'esgotado'));
  const compra=el('form','',null,'produto-compra'),controle=el('div','',null,'produto-quantidade');
  const quantidade=el('input');quantidade.type='number';quantidade.min='1';quantidade.max='999';quantidade.step='1';quantidade.value='1';quantidade.id='produto-quantidade';
  quantidade.setAttribute('aria-label','Quantidade');
  const menos=el('button','−',()=>{quantidade.value=String(Math.max(1,(Number(quantidade.value)||1)-1))});menos.type='button';menos.setAttribute('aria-label','Diminuir quantidade');
  const mais=el('button','+',()=>{quantidade.value=String(Math.min(999,(Number(quantidade.value)||1)+1))});mais.type='button';mais.setAttribute('aria-label','Aumentar quantidade');
  const adicionar=el('button',disponivel(p)?'Adicionar ao carrinho':'Produto esgotado',null,'p');adicionar.type='submit';
  [quantidade,menos,mais,adicionar].forEach(e=>e.disabled=!disponivel(p));
  controle.append(menos,quantidade,mais);compra.append(controle,adicionar);
  const mensagem=el('p','',null,'produto-mensagem');mensagem.setAttribute('role','status');
  compra.onsubmit=e=>{
    e.preventDefault();const n=Number(quantidade.value);
    if(!Number.isInteger(n)||n<1||n>999){quantidade.reportValidity();return}
    if(mudar(p.id,n,true))mensagem.textContent=n+' unidade(s) adicionada(s) ao carrinho.';
  };
  info.append(el('p',caminhoCategoria(p.categoria),null,'produto-categoria'),el('h1',p.titulo),preco(p),status,el('label','Quantidade'));
  info.lastChild.htmlFor=quantidade.id;info.append(compra,mensagem);
  const layout=el('div','',null,'produto-layout');layout.append(galeria,info);
  const descricao=el('section','',null,'produto-descricao');descricao.append(el('h2','Descrição'),el('p',p.desc||'Este produto ainda não possui descrição.'));
  pagina.replaceChildren(caminho,layout,descricao);
}
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)setInterval(()=>{
  if(document.querySelector('dialog[open]'))return;
  for(const c of document.querySelectorAll('#lista .car')){
    if(c.children.length<2)continue;
    const n=(Math.round(c.scrollLeft/c.clientWidth)+1)%c.children.length;
    c.scrollTo({left:n*c.clientWidth,behavior:'smooth'});
  }
},3500);

const sel=new Set();
const marcados=()=>d.produtos.filter(p=>sel.has(p.id));
function atualizarSelecao(){
  const n=marcados().length;
  $('selecao-produtos').textContent=n+' de '+d.produtos.length+' produto(s) selecionado(s)';
  $('apagar').disabled=!n;
  $('apagar').textContent=n?'Excluir selecionados ('+n+')':'Excluir selecionados';
}
function marcar(teste){sel.clear();d.produtos.filter(teste).forEach(p=>sel.add(p.id));render()}
function emMassa(acao,pergunta){
  const m=marcados();
  if(!m.length){alert('Selecione pelo menos um produto.');return}
  if(!confirm(pergunta+' ('+m.length+' produtos)'))return;
  acao(m);limpar();guardar();render();
}
$('todos').onclick=()=>marcar(()=>true);
$('ofertas').onclick=()=>marcar(p=>p.antigo>p.preco);
$('nenhum').onclick=()=>marcar(()=>false);
$('aplicar').onclick=()=>{
  const x=+$('pct').value;
  if(!(x>=1&&x<=90)){alert('Informe um desconto entre 1 e 90.');return}
  emMassa(m=>m.forEach(p=>{p.antigo=p.antigo>p.preco?p.antigo:p.preco;p.preco=Math.round(p.antigo*(100-x))/100}),'Aplicar '+x+'% de desconto?');
};
$('tirar').onclick=()=>emMassa(m=>m.forEach(p=>{if(p.antigo>p.preco)p.preco=p.antigo;p.antigo=0}),'Voltar ao preço normal?');
$('apagar').onclick=()=>emMassa(m=>{d.produtos=d.produtos.filter(p=>!sel.has(p.id));m.forEach(p=>delete cart[p.id]);sel.clear()},'Excluir os produtos selecionados permanentemente?');
$('mover-categoria').onclick=()=>{
  const id=$('categoria-massa').value;
  if(!categorias().some(c=>c.id===id)){alert('Escolha a categoria de destino.');return}
  emMassa(m=>m.forEach(p=>p.categoria=id),'Mover para '+caminhoCategoria(id)+'?');
};

const oficial=new Image();
oficial.alt='';oficial.width=oficial.height=56;
oficial.onload=()=>{$('duvidas').replaceChildren(oficial);$('duvidas').style.background='transparent'};
function aviso(c){
  $('m-titulo').textContent=c.mtitulo;
  $('m-texto').textContent=c.mtexto;
  $('entendi').textContent=c.mbotao;
  $('m-vista').textContent=!c.mtexto&&c.pvista?`${c.pvista}% OFF no total em compras à vista.`:'';
  $('m-qtd').textContent=!c.mtexto&&c.pqtd?`${c.pqtd}% OFF no total a partir de ${c.minimo} peças.`:'';
  $('m-nota').hidden=!!c.mtexto||!(c.pvista&&c.pqtd);
}
$('testar').onclick=()=>{
  aviso({...cfg(),mtitulo:$('mtitulo').value,mtexto:$('mtexto').value,mbotao:$('mbotao').value||'Ver as peças'});
  $('promo').showModal();
};
function loja(){
  const c=cfg();
  aviso(c);
  $('promocao-quantidade').hidden=admin||!c.pqtd;
  $('promocao-quantidade').replaceChildren(el('strong',`A partir de ${c.minimo} peças, ganhe ${c.pqtd}% de desconto!`),el('span','Desconto automático na sacola. Não acumula com o desconto à vista.'),Object.assign(el('a','Seja afiliado · Ganhe 20% de comissão'),{href:'/#afiliados'}));
  $('afiliados').hidden=admin;
  $('afiliados-whatsapp').hidden=!d.zap||admin;
  $('afiliados-sem-contato').hidden=!!d.zap;
  if(d.zap)$('afiliados-whatsapp').href=`https://wa.me/${d.zap}?text=${encodeURIComponent(`Olá, ${c.nomeloja}! Quero ser afiliado da loja e saber como participar do programa com 20% de comissão por indicação.`)}`;
  document.title=$('h-titulo').textContent=c.nomeloja;
  $('h-frase').textContent=c.frase;
  const i=d.info||{};
  const linhas=[['Onde estamos',i.endereco||'Cajari, Maranhão'],['Horário',i.horario],['Pagamento',i.formas]];
  const mapa=el('a','Ver no mapa');
  mapa.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(c.nomeloja+' '+(i.endereco||'Cajari MA'));
  mapa.target='_blank';mapa.rel='noopener';
  const marca=el('div','',null,'rodape-marca');marca.append(el('span','BV',null,'rodape-monograma'),el('h2',c.nomeloja),el('p','Seu estilo. Sua essência.'));
  const contatos=el('div','',null,'rodape-contatos');contatos.append(el('h3','Vamos nos encontrar'),...linhas.filter(l=>l[1]).map(l=>{const p=el('p');p.append(el('span',l[0]),document.createTextNode(l[1]));return p}),mapa);
  const atalhos=el('div','',null,'rodape-atalhos');atalhos.append(el('h3','Explore a Bela Vitta'));
  for(const [texto,href] of [['A coleção','/#catalogo'],['Sobre a loja','/#sobre'],['Seja afiliado','/#afiliados']]){const a=el('a',texto);a.href=href;atalhos.append(a)}
  if(i.instagram){const a=el('a','Instagram ↗');a.href='https://www.instagram.com/'+encodeURIComponent(i.instagram.replace(/^@/,''))+'/';a.target='_blank';a.rel='noopener';atalhos.append(a)}
  if(d.zap){const a=el('a','Fale pelo WhatsApp ↗');a.href='https://wa.me/'+d.zap;a.target='_blank';a.rel='noopener';atalhos.append(a)}
  $('rodape').replaceChildren(marca,contatos,atalhos);
  $('ano-atual').textContent=new Date().getFullYear();
  $('duvidas').hidden=!d.zap||admin;
  if(d.zap&&!admin&&!oficial.getAttribute('src'))oficial.src='/whatsapp.png';
  $('duvidas').href=`https://wa.me/${d.zap}?text=${encodeURIComponent(`Olá, ${c.nomeloja}! Tenho uma dúvida.`)}`;
  $('faixa').hidden=!d.geral;
  $('faixa').textContent=`Toda a loja com ${d.geral}% OFF`;
}
$('pagamento').onchange=carrinho;
document.querySelectorAll('.salvarloja').forEach(b=>b.onclick=()=>{
  const n=id=>+$(id).value, t=id=>$(id).value.trim();
  if(![n('geral'),n('pvista'),n('pqtd')].every(x=>x>=0&&x<=90)||n('minimo')<2){alert('Confira os descontos (0 a 90) e a quantidade (2 ou mais).');return}
  Object.assign(d,{geral:n('geral'),pvista:n('pvista'),pqtd:n('pqtd'),minimo:n('minimo'),nomeloja:t('nomeloja')||'Bela Vitta Store',frase:t('frase'),zap:t('zap').replace(/\D/g,''),mostrar:$('mostrar').checked,mtitulo:t('mtitulo')||'Descontos para você',mtexto:t('mtexto'),mbotao:t('mbotao')||'Ver as peças'});
  d.info={endereco:t('endereco'),horario:t('horario'),formas:t('formas'),instagram:t('instagram').replace('@','')};
  guardar();preencher();render();alert('Salvo!');
});
function preencher(){
  const c=cfg();
  for(const k of ['nomeloja','frase','pvista','pqtd','minimo','zap','mtitulo','mtexto','mbotao'])$(k).value=c[k];
  $('mostrar').checked=c.mostrar;
  $('geral').value=c.geral||0;
  for(const k of ['endereco','horario','formas','instagram'])$(k).value=(c.info||{})[k]||'';
  /* FRETE PAUSADO: descomentar ao reativar a consulta por CEP.
  $('frete-ativo').checked=!!c.frete?.ativo;
  $('frete-origem').value=c.frete?.cep||'65210000';
  for(const campo of ['peso','altura','largura','comprimento'])$('frete-'+campo).value=c.frete?.[campo]||'';
  */
}
/* FRETE PAUSADO: descomentar ao reativar a consulta por CEP.
$('salvar-frete').onclick=async()=>{
  const config={ativo:$('frete-ativo').checked,cep:$('frete-origem').value.replace(/\D/g,'')};
  for(const campo of ['peso','altura','largura','comprimento'])config[campo]=Number($('frete-'+campo).value);
  if(config.ativo){
    if(!/^\d{8}$/.test(config.cep)||config.cep==='00000000'){alert('Informe o CEP de origem com 8 dígitos.');return}
    for(const campo of ['peso','altura','largura','comprimento']){
      const input=$('frete-'+campo);
      if(!input.value){alert('Informe o peso e todas as medidas para estimar o frete.');input.focus();return}
      if(!input.reportValidity())return;
    }
  }
  $('salvar-frete').disabled=true;
  d.frete=config;
  if(await guardar()){preencher();render();await carregarFrete()}
  $('salvar-frete').disabled=false;
};
*/
$('entendi').onclick=()=>$('promo').close();

function renderProdutos(){
  document.querySelectorAll('[data-categoria]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.categoria===categoriaAtiva)));
  const busca=$('busca').value.trim(),termos=normalizarBusca(busca).split(/\s+/).filter(Boolean);
  const ids=categoriaAtiva?descendentes(categoriaAtiva):null;
  const produtos=d.produtos.filter(p=>{
    if(ids&&!ids.has(p.categoria))return false;
    const texto=normalizarBusca([p.titulo,p.desc,caminhoCategoria(p.categoria)].join(' '));
    return termos.every(termo=>texto.includes(termo));
  });
  const ordem=$('ordenacao').value;
  if(ordem==='menor-preco')produtos.sort((a,b)=>valor(a)-valor(b));
  if(ordem==='maior-preco')produtos.sort((a,b)=>valor(b)-valor(a));
  $('limpar-busca').hidden=!$('busca').value;
  $('resultado-categoria').textContent=(caminhoCategoria(categoriaAtiva)||'Todos os produtos')+' · '+produtos.length+' '+(produtos.length===1?'produto':'produtos')+(busca?' para “'+busca+'”':'');
  $('catalogo-vazio').hidden=!!produtos.length;
  $('catalogo-vazio').textContent=busca?(categoriaAtiva?'Nenhum produto encontrado nesta categoria. Tente outra pesquisa ou selecione “Todas as categorias”.':'Nenhum produto encontrado. Tente outro nome ou termo.'):(categoriaAtiva?'Nenhum produto nesta categoria.':'Nenhum produto disponível no momento.');
  $('lista').replaceChildren(...produtos.map(p=>{
    const a=el('article');
    const h=el('h3'),link=el('a',p.titulo);link.href=linkProduto(p);h.append(link);
    const tags=el('div','',null,'tags');
    if(emOferta(p))tags.append(el('span','−'+Math.round((1-valor(p)/cheio(p))*100)+'%'));
    if(p.ultimas)tags.append(el('span','Últimas peças'));
    const fotoLink=el('a','',null,'produto-imagem');fotoLink.href=linkProduto(p);fotoLink.setAttribute('aria-label','Ver '+p.titulo);fotoLink.append(carrossel(p),tags);
    if(produtoExemplo(p))fotoLink.append(el('span','Foto ilustrativa',null,'foto-ilustrativa'));
    const comprar=el('button',disponivel(p)?'Adicionar à sacola':'Esgotado',()=>mudar(p.id,1,true),'adicionar-produto');comprar.disabled=!disponivel(p);comprar.setAttribute('aria-label',disponivel(p)?'Adicionar '+p.titulo+' ao carrinho':p.titulo+' esgotado');
    const corpo=el('div','',null,'produto-card-info');
    corpo.append(el('p',caminhoCategoria(p.categoria),null,'produto-categoria'),h,preco(p));
    if(!disponivel(p))corpo.append(el('p','Esgotado',null,'estoque esgotado'));
    a.append(fotoLink,corpo,comprar);
    return a;
  }));
}
function render(){
  loja();
  renderCategorias();
  renderProdutos();
  $('itens').replaceChildren(...d.produtos.map(p=>{
    const r=el('div','',null,'row');
    const k=el('input');k.type='checkbox';k.className='sel';k.checked=sel.has(p.id);
    k.setAttribute('aria-label','Selecionar '+p.titulo);k.onchange=()=>{if(k.checked)sel.add(p.id);else sel.delete(p.id);atualizarSelecao()};
    const mini=el('img');mini.alt='';mini.src=fotosVitrine(p)[0]||'';mini.hidden=!lista(p)[0];
    const nome=el('span',p.titulo+(p.antigo>p.preco?' (em oferta)':''));
    nome.append(el('small',caminhoCategoria(p.categoria)+' · '+(disponivel(p)?'Em estoque':'Esgotado')));
    r.append(k,mini,nome,el('button','Editar',()=>editar(p)),el('button','Remover',()=>{
      if(!confirm('Remover '+p.titulo+'?'))return;
      d.produtos=d.produtos.filter(x=>x!==p);delete cart[p.id];
      if(editando===p.id)limpar();
      guardar();render();
    }));
    return r;
  }));
  atualizarSelecao();
  paginaProduto();
  carrinho();
}
let ultimoToast=null;
function notificarAdicao(p,n){
  if(ultimoToast)ultimoToast.hideToast();
  ultimoToast=Toastify({text:n+' '+(n===1?'peça adicionada':'peças adicionadas')+' à sacola: '+p.titulo,duration:3500,close:true,gravity:'top',position:'right',offset:{y:100},stopOnFocus:true,escapeMarkup:true,ariaLive:'polite',className:'aviso-carrinho',style:{background:'#20201d',color:'#fff9e9'}}).showToast();
  ultimoToast.toastElement.querySelector('.toast-close').setAttribute('aria-label','Fechar notificação');
}
function mudar(id,n,notificar=false){
  const p=d.produtos.find(p=>p.id===id);if(!p||!disponivel(p))return false;
  const antes=cart[id]||0;
  cart[id]=Math.min(999,antes+n);if(cart[id]<1)delete cart[id];
  salvarCarrinho();carrinho();
  const adicionados=(cart[id]||0)-antes;
  if(notificar&&adicionados>0)notificarAdicao(p,adicionados);
  return adicionados!==0;
}
function escolhidos(){return d.produtos.filter(p=>cart[p.id])}
function total(){return escolhidos().reduce((s,p)=>s+valor(p)*cart[p.id],0)}
/* FRETE PAUSADO: descomentar ao reativar a consulta por CEP.
const cepEntrega=()=>$('frete-cep').value.replace(/\D/g,'');
const chaveFrete=()=>JSON.stringify([d.v,escolhidos().map(p=>[String(p.id),cart[p.id],valor(p)]),$('pagamento').value,cepEntrega()]);
function freteSelecionado(){
  return cotacaoFrete&&cotacaoFrete.chave===chaveFrete()&&cotacaoFrete.expira>Date.now()?cotacaoFrete.opcoes.find(o=>o.id===cotacaoFrete.escolha):null;
}
function limparCotacao(mensagem=''){
  if(consultaFrete)consultaFrete.controller.abort();
  consultaFrete=null;cotacaoFrete=null;clearTimeout(timerFrete);
  $('frete-resultados').replaceChildren();$('frete-opcoes').hidden=true;
  $('frete-status').textContent=mensagem;
  $('calcular-frete').disabled=!freteDisponivel||!escolhidos().length;
}
async function carregarFrete(){
  try{
    const resposta=await fetch('/api/frete',{cache:'no-store'});
    if(!resposta.ok)throw new Error();
    freteDisponivel=(await resposta.json()).disponivel===true;
  }catch{freteDisponivel=false}
  limparCotacao(freteDisponivel?'Informe seu CEP para consultar PAC e Sedex.':'Consulte a entrega com a loja pelo WhatsApp.');
  $('frete-config-status').textContent=freteDisponivel?'Consulta de frete disponível.':'Para disponibilizar a consulta, ative o frete, preencha o CEP/peso/medidas e configure MELHOR_ENVIO_TOKEN e MELHOR_ENVIO_CONTATO no servidor.';
  carrinho();
}
$('frete-cep').value=sessionStorage.getItem('cepEntrega')||'';
$('frete-cep').oninput=()=>{
  $('frete-cep').value=cepEntrega().slice(0,8).replace(/^(\d{5})(\d)/,'$1-$2');
  sessionStorage.setItem('cepEntrega',$('frete-cep').value);
  carrinho();
};
$('frete-cep').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(!$('calcular-frete').disabled)$('calcular-frete').click()}};
$('calcular-frete').onclick=async()=>{
  if(!escolhidos().length)return;
  if(cepEntrega().length!==8||cepEntrega()==='00000000'){$('frete-status').textContent='Informe um CEP com 8 dígitos.';$('frete-cep').focus();return}
  limparCotacao('Consultando PAC e Sedex…');carrinho();
  const consulta={controller:new AbortController(),chave:chaveFrete()};consultaFrete=consulta;
  $('calcular-frete').disabled=true;
  try{
    const resposta=await fetch('/api/frete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cep:cepEntrega(),pagamento:$('pagamento').value,itens:escolhidos().map(p=>({id:p.id,quantidade:cart[p.id]}))}),signal:consulta.controller.signal});
    const resultado=await resposta.json();
    if(consultaFrete!==consulta||consulta.chave!==chaveFrete())return;
    if(!resposta.ok)throw new Error(resultado.erro||'Não foi possível consultar o frete agora.');
    if(resultado.teste){$('frete-status').textContent='A consulta está em teste. Confirme o frete diretamente com a loja.';return}
    if(!resultado.opcoes.length){$('frete-status').textContent='PAC e Sedex não disponíveis para este CEP ou pacote. Combine a entrega com a loja.';return}
    cotacaoFrete={chave:consulta.chave,opcoes:resultado.opcoes,escolha:null,expira:Date.now()+resultado.validade*1000};
    const opcao=(id,texto)=>{
      const label=el('label','',null,'frete-opcao'),radio=el('input');radio.type='radio';radio.name='opcao-frete';radio.value=id;radio.checked=!id;
      radio.onchange=()=>{if(cotacaoFrete){cotacaoFrete.escolha=id;$('frete-status').textContent=id?'Frete incluído no total estimado. Confirme o valor e o prazo com a loja.':'Entrega a combinar com a loja.';carrinho()}};
      label.append(radio,el('span',texto));return label;
    };
    const prazo=o=>o.prazo?(o.prazo.minimo===o.prazo.maximo?`${o.prazo.maximo} ${o.prazo.maximo===1?'dia útil':'dias úteis'}`:`${o.prazo.minimo} a ${o.prazo.maximo} dias úteis`):'prazo a confirmar';
    $('frete-resultados').replaceChildren(...resultado.opcoes.map(o=>opcao(o.id,`${o.nome} · ${R(o.preco)} · ${prazo(o)}`)),opcao('','Combinar entrega com a loja'));
    $('frete-opcoes').hidden=false;
    $('frete-status').textContent='Selecione um envio para ver o total estimado com frete.';
    timerFrete=setTimeout(()=>{limparCotacao('A estimativa venceu. Calcule o frete novamente.');carrinho()},resultado.validade*1000);
  }catch(e){if(consultaFrete===consulta&&e.name!=='AbortError')$('frete-status').textContent=e instanceof TypeError||e instanceof SyntaxError?'Não foi possível consultar o frete agora. Tente novamente ou combine a entrega pelo WhatsApp.':e.message||'Não foi possível consultar o frete. Tente novamente.'}
  finally{if(consultaFrete===consulta){consultaFrete=null;$('calcular-frete').disabled=!freteDisponivel||!escolhidos().length}}
};
*/
function carrinho(){
  const foco=document.activeElement,produtoFoco=foco.dataset?.produto,acaoFoco=foco.dataset?.acao;
  for(const id of Object.keys(cart)){const p=d.produtos.find(p=>String(p.id)===id);if(!p||!disponivel(p)||!Number.isInteger(cart[id])||cart[id]<1)delete cart[id];else cart[id]=Math.min(999,cart[id])}
  salvarCarrinho();
  /* FRETE PAUSADO: descomentar ao reativar a consulta por CEP.
  const chave=chaveFrete();
  if((cotacaoFrete&&(cotacaoFrete.chave!==chave||cotacaoFrete.expira<=Date.now()))||(consultaFrete&&consultaFrete.chave!==chave))limparCotacao('A sacola ou o CEP mudou. Calcule o frete novamente.');
  $('calcular-frete').disabled=!freteDisponivel||!escolhidos().length||!!consultaFrete;
  */
  const q=Object.values(cart).reduce((a,b)=>a+b,0);
  $('abrir').hidden=admin;
  $('carrinho-contador').textContent=String(q);
  $('abrir').setAttribute('aria-label','Abrir carrinho, '+q+' '+(q===1?'peça':'peças'));
  $('carrinho-resumo').textContent=q?q+' '+(q===1?'peça escolhida':'peças escolhidas'):'Seu carrinho está vazio.';
  $('enviar').disabled=!q;
  $('aviso').textContent='';
  $('linhas').replaceChildren(...escolhidos().map(p=>{
    const r=el('div','',null,'row');
    r.className='carrinho-item';
    const titulo=el('a',p.titulo);titulo.href=linkProduto(p);
    const dados=el('div','',null,'carrinho-item-info');dados.append(titulo,el('b',R(valor(p)*cart[p.id])));
    const controles=el('div','',null,'carrinho-item-controles');
    const botao=(texto,acao,fn)=>{const b=el('button',texto,fn);b.type='button';b.dataset.produto=String(p.id);b.dataset.acao=acao;b.setAttribute('aria-label',acao+' '+p.titulo);return b};
    controles.append(botao('−','Diminuir quantidade de',()=>mudar(p.id,-1)),el('span',String(cart[p.id])),botao('+','Aumentar quantidade de',()=>mudar(p.id,1)),botao('Remover','Remover',()=>mudar(p.id,-cart[p.id])));
    r.append(dados,controles);
    return r;
  }));
  if(produtoFoco&&$('cart').open){const proximo=[...$('linhas').querySelectorAll('button')].find(b=>b.dataset.produto===produtoFoco&&b.dataset.acao===acaoFoco);(proximo||$('fechar-carrinho')).focus()}
  const t=resumo();
  const c=cfg();
  $('carrinho-promocao').hidden=!c.pqtd;
  $('carrinho-promocao').textContent=q>=c.minimo?`Você ganhou ${c.pqtd}% de desconto por levar ${c.minimo} peças ou mais! Vale o maior desconto, sem acumular com o desconto à vista.`:`A partir de ${c.minimo} peças, ganhe ${c.pqtd}% de desconto! Faltam ${c.minimo-q} ${c.minimo-q===1?'peça':'peças'} para aproveitar. Não acumula com o desconto à vista.`;
  $('totais').replaceChildren(el('p','Subtotal: '+R(t.sub)),el('p',t.pct?`Desconto de ${t.pct}%: -${R(t.desc)}`:''),el('h3','Total: '+R(t.final)));
  /* FRETE PAUSADO: descomentar ao reativar a consulta por CEP.
  const envio=freteSelecionado();
  if(envio)$('totais').append(el('p',`Frete estimado (${envio.nome}): ${R(envio.preco)}`),el('h3','Total estimado com frete: '+R(t.final+envio.preco)));
  else $('totais').append(el('p','Frete a combinar com a loja.'));
  */
}
let fechandoCarrinho=false;
function abrirCarrinho(){
  if($('cart').open||admin)return;
  if(ultimoToast)ultimoToast.hideToast();
  carrinho();$('cart').showModal();document.body.classList.add('carrinho-aberto');
  $('abrir').setAttribute('aria-expanded','true');
}
async function fecharCarrinho(){
  if(!$('cart').open||fechandoCarrinho)return;
  fechandoCarrinho=true;
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)await $('cart').animate([{transform:'translateX(0)'},{transform:'translateX(100%)'}],{duration:180,easing:'ease-in'}).finished.catch(()=>{});
  $('cart').close();document.body.classList.remove('carrinho-aberto');$('abrir').setAttribute('aria-expanded','false');fechandoCarrinho=false;
}
$('abrir').onclick=()=>{if($('cart').open)fecharCarrinho();else abrirCarrinho()};
$('fechar').onclick=fecharCarrinho;
$('fechar-carrinho').onclick=fecharCarrinho;
$('cart').addEventListener('cancel',e=>{e.preventDefault();fecharCarrinho()});
$('cart').addEventListener('close',()=>{document.body.classList.remove('carrinho-aberto');$('abrir').setAttribute('aria-expanded','false');$('abrir').focus()});
$('cart').addEventListener('click',e=>{const r=$('cart').getBoundingClientRect();if(e.target===$('cart')&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))fecharCarrinho()});
$('enviar').onclick=()=>{
  if(!escolhidos().length){$('aviso').textContent='O carrinho está vazio.';return}
  if(!d.zap){$('aviso').textContent='A loja ainda não cadastrou o número de WhatsApp.';return}
  /* FRETE PAUSADO: descomentar a mensagem com frete e remover a mensagem simples abaixo ao reativar.
  const envio=freteSelecionado(),t=resumo();
  const msg=[`Olá, ${cfg().nomeloja}! Quero fazer este pedido:`,...escolhidos().map(p=>`${cart[p.id]}x ${p.titulo} - ${R(valor(p)*cart[p.id])}`),'Subtotal: '+R(t.sub),'Desconto: '+t.pct+'%','Total dos produtos: '+R(t.final),...(cepEntrega()?['CEP de entrega: '+$('frete-cep').value]:[]),...(envio?[`Frete estimado (${envio.nome}): ${R(envio.preco)}`,'Total estimado com frete: '+R(t.final+envio.preco),'Confirmar valor e prazo de entrega com a loja.']:['Frete: a combinar com a loja.']),'Pagamento: '+$('pagamento').selectedOptions[0].text,'Nome: '+$('nome').value,'Observação: '+$('obs').value].join('\n');
  */
  const t=resumo();
  const msg=[`Olá, ${cfg().nomeloja}! Quero fazer este pedido:`,...escolhidos().map(p=>`${cart[p.id]}x ${p.titulo} - ${R(valor(p)*cart[p.id])}`),'Subtotal: '+R(t.sub),'Desconto: '+t.pct+'%','Total: '+R(t.final),'Pagamento: '+$('pagamento').selectedOptions[0].text,'Nome: '+$('nome').value,'Observação: '+$('obs').value].join('\n');
  location.href=`https://wa.me/${d.zap}?text=${encodeURIComponent(msg)}`;
};

function limpar(){editando=null;fotos=[];$('qtd').textContent='';$('ultimas').checked=false;$('disponivel').value='true';for(const i of ['titulo','categoria','desc','preco','antigo','foto'])$(i).value=''}
function editar(p){limpar();editando=p.id;fotos=lista(p);$('disponivel').value=String(disponivel(p));$('categoria').value=p.categoria||'';$('ultimas').checked=!!p.ultimas;$('qtd').textContent=fotos.length+' foto(s) salvas. Escolher novas substitui todas.';for(const i of ['titulo','desc','preco','antigo'])$(i).value=p[i]||'';$('titulo').focus()}
$('limpar').onclick=limpar;
function reduzir(f){return new Promise((ok,erro)=>{
  const img=new Image();
  img.onload=()=>{
    const c=document.createElement('canvas'),k=Math.min(1,600/img.width);
    c.width=img.width*k;c.height=img.height*k;
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    URL.revokeObjectURL(img.src);ok(c.toDataURL('image/jpeg',.7));
  };
  img.onerror=erro;img.src=URL.createObjectURL(f);
})}
$('foto').onchange=async e=>{
  const fs=[...e.target.files].slice(0,4);if(!fs.length)return;
  $('salvar').disabled=true;
  try{fotos=await Promise.all(fs.map(reduzir));$('qtd').textContent=fotos.length+' foto(s) prontas'}
  catch(x){alert('Não consegui ler uma das fotos. Use JPG ou PNG.')}
  $('salvar').disabled=false;
};
$('importar').onchange=async e=>{
  try{
    const t=await e.target.files[0].text();
    const n=JSON.parse(new DOMParser().parseFromString(t,'text/html').getElementById('dados').textContent);
    if(!Array.isArray(n.produtos))throw new Error('Catálogo inválido.');
    n.categorias=Array.isArray(n.categorias)?n.categorias:structuredClone(categorias());
    const semCategoria=n.produtos.filter(p=>!n.categorias.some(c=>c.id===p.categoria));
    if(semCategoria.length){
      const destino=$('importar-categoria').value;
      if(!destino){alert('Escolha a categoria para os produtos sem categoria antes de importar.');return}
      let id=destino;
      while(id){
        const c=categorias().find(c=>c.id===id);
        if(!n.categorias.some(x=>x.id===id))n.categorias.push({...c});
        id=c.pai;
      }
      semCategoria.forEach(p=>p.categoria=destino);
    }
    if(!confirm('Substituir os produtos atuais pelos do arquivo?'))return;
    d={...n,v:d.v};cart={};sel.clear();limpar();limparCategoria();guardar();preencher();render();
  }catch(x){alert('Este arquivo não é um catálogo válido.')}
};
$('salvar').onclick=()=>{
  const p={id:editando||Date.now(),categoria:$('categoria').value,titulo:$('titulo').value.trim(),desc:$('desc').value.trim(),preco:+$('preco').value,antigo:+$('antigo').value,ultimas:$('ultimas').checked,disponivel:$('disponivel').value==='true',fotos};
  if(!p.titulo||!(p.preco>0)){alert('Preencha o título e o preço.');return}
  if(!p.categoria||!categorias().some(c=>c.id===p.categoria)){alert('Escolha uma categoria para o produto.');$('categoria').focus();return}
  const i=d.produtos.findIndex(x=>x.id===p.id);
  if(i<0)d.produtos.push(p);else d.produtos[i]=p;
  guardar();limpar();render();
};
addEventListener('hashchange',()=>{if((location.hash==='#admin')!==admin&&location.pathname!=='/admin')location.reload()});
async function iniciar(){
  try{d=await (await fetch('/api/catalogo',{cache:'no-store'})).json()}
  catch(e){alert('Não consegui carregar o catálogo. Tente recarregar.');return}
  let ok=false;
  if(admin){
    senha=senha||prompt('Senha do painel')||'';
    ok=(await fetch('/api/login',{method:'POST',headers:{'x-senha':encodeURIComponent(senha)}})).ok;
    if(ok)sessionStorage.setItem('senha',senha);else{sessionStorage.removeItem('senha');alert('Senha incorreta.')}
  }
  $('admin').hidden=!ok;
  document.body.classList.toggle('modo-admin',ok);
  document.body.classList.toggle('modo-produto',!!rotaProduto);
  if(ok)for(const e of document.querySelectorAll('header,main,#faixa,footer,#inicio-loja,#sobre,.aviso-topo'))e.style.display='none';
  preencher();
  render();
  // FRETE PAUSADO: descomentar ao reativar a consulta por CEP.
  // carregarFrete();
  if(ok)iniciarDividas(senha);
  if(!admin&&!rotaProduto&&cfg().mostrar&&(cfg().mtexto||cfg().pvista||cfg().pqtd)&&!sessionStorage.getItem('promo')){$('promo').showModal();sessionStorage.setItem('promo','1')}
}
iniciar();
