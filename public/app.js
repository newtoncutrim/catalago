const $=id=>document.getElementById(id);
const admin=location.pathname==='/admin'||location.hash==='#admin';
let d=JSON.parse($('dados').textContent), cart={}, editando=null, fotos=[];
let senha=sessionStorage.getItem('senha')||'', fila=Promise.resolve();
const R=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function el(tag,txt,fn,cls){const e=document.createElement(tag);if(txt)e.textContent=txt;if(fn)e.onclick=fn;if(cls)e.className=cls;return e}
function guardar(){
  fila=fila.then(async()=>{
    const r=await fetch('/api/catalogo',{method:'PUT',headers:{'Content-Type':'application/json','x-senha':encodeURIComponent(senha)},body:JSON.stringify(d)});
    if(r.status===409)throw new Error('O catálogo foi alterado em outro aparelho.');
    if(!r.ok)throw new Error('Não foi possível salvar.');
    const novo=await r.json();
    d.v=novo.v;
    novo.produtos.forEach(n=>{const p=d.produtos.find(x=>x.id===n.id);if(p){p.fotos=n.fotos;delete p.foto}});
  }).catch(e=>{alert(e.message+' A página será recarregada.');location.reload()});
}
const lista=p=>p.fotos||(p.foto?[p.foto]:[]);
function carrossel(p,abrir){
  const c=el('div','',abrir,'car');
  const fs=lista(p);
  if(!fs.length)c.append(el('div','',null,'sem'));
  for(const f of fs){const i=el('img');i.src=f;i.alt=p.titulo;c.append(i)}
  return c;
}
const cheio=p=>p.antigo>p.preco?p.antigo:p.preco;
const valor=p=>d.geral?Math.min(p.preco,Math.round(cheio(p)*(100-d.geral))/100):p.preco;
const emOferta=p=>valor(p)<cheio(p);
function preco(p){const e=el('div');if(emOferta(p))e.append(el('s',R(cheio(p))));e.append(el('b',R(valor(p))));return e}
const cfg=()=>({nomeloja:'Bela Vitta Store',frase:'Moda em Cajari, MA. Escolha as peças e envie o pedido pelo WhatsApp.',pvista:5,pqtd:10,minimo:4,mostrar:true,mtitulo:'Descontos para você',mtexto:'',mbotao:'Ver as peças',...d});
function resumo(){
  const q=escolhidos().reduce((s,p)=>s+cart[p.id],0),sub=total();
  const c=cfg();
  const pct=Math.max(q>=c.minimo?c.pqtd:0,$('pagamento').value==='vista'?c.pvista:0);
  const desc=Math.round(sub*pct)/100;
  return{sub,pct,desc,final:sub-desc};
}
function comSetas(p){
  const c=carrossel(p),q=el('div','',null,'quadro');
  q.append(c);
  const n=c.children.length;
  if(n<2)return q;
  const ir=d=>{const i=(Math.round(c.scrollLeft/c.clientWidth)+d+n)%n;c.scrollTo({left:i*c.clientWidth,behavior:'smooth'})};
  for(const [txt,d,cls,nome] of [['<',-1,'ant','Foto anterior'],['>',1,'prox','Próxima foto']]){
    const b=el('button',txt,()=>ir(d),'seta '+cls);
    b.setAttribute('aria-label',nome);q.append(b);
  }
  return q;
}
function ver(p){
  const x=el('button','Fechar',()=>$('ver').close());
  $('ver').replaceChildren(x,el('h2',p.titulo),comSetas(p),el('p',lista(p).length>1?'Use as setas ou deslize para ver mais fotos':''),preco(p),el('p',p.desc),
    el('button','Adicionar ao carrinho',()=>{mudar(p.id,1);$('ver').close()},'p'));
  $('ver').showModal();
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
$('apagar').onclick=()=>emMassa(m=>{d.produtos=d.produtos.filter(p=>!sel.has(p.id));m.forEach(p=>delete cart[p.id]);sel.clear()},'Remover de vez?');

const oficial=new Image();
oficial.alt='';oficial.width=oficial.height=56;
oficial.onload=()=>{$('duvidas').replaceChildren(oficial);$('duvidas').style.background='transparent'};
oficial.src='/whatsapp.png';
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
  document.title=$('h-titulo').textContent=c.nomeloja;
  $('h-frase').textContent=c.frase;
  const i=d.info||{};
  const linhas=[['Localização',i.endereco||'Cajari, MA'],['Horário',i.horario],['Formas de pagamento',i.formas],['Instagram',i.instagram&&'@'+i.instagram]];
  const mapa=el('a','Ver no mapa');
  mapa.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(c.nomeloja+' '+(i.endereco||'Cajari MA'));
  $('rodape').replaceChildren(el('h2',c.nomeloja),...linhas.filter(l=>l[1]).map(l=>el('p',l[0]+': '+l[1])),mapa);
  $('duvidas').hidden=!d.zap||admin;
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
}
$('entendi').onclick=()=>$('promo').close();

function render(){
  loja();
  $('lista').replaceChildren(...d.produtos.map(p=>{
    const a=el('article');
    const h=el('h3',p.titulo,()=>ver(p));
    h.tabIndex=0;h.onkeydown=e=>{if(e.key==='Enter')ver(p)};
    const tags=el('div','',null,'tags');
    if(emOferta(p))tags.append(el('span',d.geral?d.geral+'% OFF na loja':'Oferta'));
    if(p.ultimas)tags.append(el('span','Últimas peças'));
    a.append(tags,carrossel(p,()=>ver(p)),h,el('p',p.desc),preco(p),el('button','Adicionar ao carrinho',()=>mudar(p.id,1)));
    return a;
  }));
  $('itens').replaceChildren(...d.produtos.map(p=>{
    const r=el('div','',null,'row');
    const k=el('input');k.type='checkbox';k.className='sel';k.checked=sel.has(p.id);
    k.setAttribute('aria-label','Selecionar '+p.titulo);k.onchange=()=>k.checked?sel.add(p.id):sel.delete(p.id);
    const mini=el('img');mini.alt='';mini.src=lista(p)[0]||'';mini.hidden=!lista(p)[0];
    r.append(k,mini,el('span',p.titulo+(p.antigo>p.preco?' (em oferta)':'')),el('button','Editar',()=>editar(p)),el('button','Remover',()=>{
      if(!confirm('Remover '+p.titulo+'?'))return;
      d.produtos=d.produtos.filter(x=>x!==p);delete cart[p.id];
      if(editando===p.id)limpar();
      guardar();render();
    }));
    return r;
  }));
  carrinho();
}
function mudar(id,n){cart[id]=(cart[id]||0)+n;if(cart[id]<1)delete cart[id];carrinho()}
function escolhidos(){return d.produtos.filter(p=>cart[p.id])}
function total(){return escolhidos().reduce((s,p)=>s+valor(p)*cart[p.id],0)}
function carrinho(){
  const q=Object.values(cart).reduce((a,b)=>a+b,0);
  $('abrir').hidden=!q;
  $('abrir').textContent=`Ver carrinho (${q}): ${R(total())}`;
  $('linhas').replaceChildren(...escolhidos().map(p=>{
    const r=el('div','',null,'row');
    r.append(el('span',`${p.titulo} ${R(valor(p)*cart[p.id])}`),el('button','−',()=>mudar(p.id,-1)),el('span',String(cart[p.id])),el('button','+',()=>mudar(p.id,1)));
    return r;
  }));
  const t=resumo();
  $('totais').replaceChildren(el('p','Subtotal: '+R(t.sub)),el('p',t.pct?`Desconto de ${t.pct}%: -${R(t.desc)}`:''),el('h3','Total: '+R(t.final)));
}
$('abrir').onclick=()=>$('cart').showModal();
$('fechar').onclick=()=>$('cart').close();
$('enviar').onclick=()=>{
  if(!escolhidos().length){$('aviso').textContent='O carrinho está vazio.';return}
  if(!d.zap){$('aviso').textContent='A loja ainda não cadastrou o número de WhatsApp.';return}
  const msg=[`Olá, ${cfg().nomeloja}! Quero fazer este pedido:`,...escolhidos().map(p=>`${cart[p.id]}x ${p.titulo} - ${R(valor(p)*cart[p.id])}`),'Subtotal: '+R(resumo().sub),'Desconto: '+resumo().pct+'%','Total: '+R(resumo().final),'Pagamento: '+$('pagamento').selectedOptions[0].text,'Nome: '+$('nome').value,'Observação: '+$('obs').value].join('\n');
  location.href=`https://wa.me/${d.zap}?text=${encodeURIComponent(msg)}`;
};

function limpar(){editando=null;fotos=[];$('qtd').textContent='';$('ultimas').checked=false;for(const i of ['titulo','desc','preco','antigo','foto'])$(i).value=''}
function editar(p){limpar();editando=p.id;fotos=lista(p);$('ultimas').checked=!!p.ultimas;$('qtd').textContent=fotos.length+' foto(s) salvas. Escolher novas substitui todas.';for(const i of ['titulo','desc','preco','antigo'])$(i).value=p[i]||'';$('titulo').focus()}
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
    if(!confirm('Substituir os produtos atuais pelos do arquivo?'))return;
    d={...n,v:d.v};cart={};guardar();preencher();render();
  }catch(x){alert('Este arquivo não é um catálogo válido.')}
};
$('salvar').onclick=()=>{
  const p={id:editando||Date.now(),titulo:$('titulo').value.trim(),desc:$('desc').value.trim(),preco:+$('preco').value,antigo:+$('antigo').value,ultimas:$('ultimas').checked,fotos};
  if(!p.titulo||!(p.preco>0)){alert('Preencha o título e o preço.');return}
  const i=d.produtos.findIndex(x=>x.id===p.id);
  if(i<0)d.produtos.push(p);else d.produtos[i]=p;
  guardar();limpar();render();
};
addEventListener('hashchange',()=>location.reload());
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
  if(ok)for(const e of document.querySelectorAll('header,main,#faixa,#rodape'))e.style.display='none';
  preencher();
  render();
  if(!admin&&cfg().mostrar&&(cfg().mtexto||cfg().pvista||cfg().pqtd)&&!sessionStorage.getItem('promo')){$('promo').showModal();sessionStorage.setItem('promo','1')}
}
iniciar();
