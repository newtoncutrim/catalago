function iniciarDividas(senha){
  const $=id=>document.getElementById(id),secao=$('secao-dividas'),modal=$('divida-pagamento');
  const moeda=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const hoje=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const data=d=>d?d.split('-').reverse().join('/'):'Sem prazo combinado';
  const normalizar=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
  const centavos=id=>Math.round(Number($(id).value)*100);
  const elemento=(tag,texto,classe)=>{const e=document.createElement(tag);e.textContent=texto;if(classe)e.className=classe;return e};
  const botao=(texto,acao,classe)=>{const b=elemento('button',texto,classe);b.type='button';b.onclick=acao;return b};
  let dividas=[],editando=null,recebendo=null,ocupado=false,carregou=false;

  async function api(caminho='',metodo='GET',dados){
    let r;
    try{r=await fetch('/api/dividas'+caminho,{method:metodo,cache:'no-store',headers:{'Content-Type':'application/json','x-senha':encodeURIComponent(senha)},...(dados?{body:JSON.stringify(dados)}:{})})}
    catch{throw new Error('Não foi possível conectar. Confira a conexão e atualize a lista antes de tentar novamente.')}
    const corpo=await r.json();
    if(!r.ok)throw Object.assign(new Error(corpo.erro||'Não foi possível concluir a operação.'),{status:r.status});
    return corpo;
  }
  function aviso(texto,erro=false){$('dividas-status').textContent=texto;$('dividas-status').classList.toggle('dividas-erro',erro)}
  async function executar(acao){
    if(ocupado)return;
    ocupado=true;
    const controles=[...secao.querySelectorAll('button,input,textarea,select')].filter(e=>!e.disabled);
    controles.forEach(e=>e.disabled=true);
    secao.setAttribute('aria-busy','true');
    try{await acao()}
    catch(e){
      aviso(e.message,true);
      if(modal.open)$('divida-pagamento-erro').textContent=e.message;
      if(e.status===409){try{await carregar()}catch{}}
    }finally{
      ocupado=false;controles.forEach(e=>e.disabled=false);secao.removeAttribute('aria-busy');
    }
  }
  async function carregar(){dividas=await api();carregou=true;renderizar()}
  function atualizarSaldo(){
    const saldo=centavos('divida-total')-centavos('divida-entrada');
    $('divida-saldo').textContent=Number.isFinite(saldo)?moeda(saldo):moeda(0);
    $('divida-saldo').classList.toggle('dividas-erro',saldo<0);
  }
  function limpar(){
    editando=null;$('divida-form').reset();$('divida-data').value=hoje();$('divida-data').max=hoje();
    $('divida-entrada').readOnly=false;$('divida-entrada-label').textContent='Já pagou (R$)';
    $('divida-entrada-ajuda').textContent='O valor já pago será registrado na data da compra. Depois, você pode corrigir a data no histórico.';
    $('divida-form-titulo').textContent='Nova dívida';$('divida-salvar').textContent='Cadastrar dívida';$('divida-cancelar').textContent='Limpar';atualizarSaldo();
  }
  function editar(d){
    editando={...d};
    for(const [id,chave] of [['nome','nome'],['telefone','telefone'],['descricao','descricao'],['data','dataCompra'],['vencimento','vencimento'],['observacoes','observacoes']])$('divida-'+id).value=d[chave];
    $('divida-total').value=(d.totalCentavos/100).toFixed(2);$('divida-entrada').value=(d.recebidoCentavos/100).toFixed(2);$('divida-entrada').readOnly=true;
    $('divida-entrada-label').textContent='Total já recebido (R$)';
    $('divida-entrada-ajuda').textContent='Para alterar o valor recebido, registre, edite ou exclua um pagamento no histórico desta dívida.';
    $('divida-form-titulo').textContent='Editar dívida de '+d.nome;$('divida-salvar').textContent='Salvar alterações';$('divida-cancelar').textContent='Cancelar edição';
    atualizarSaldo();$('divida-form-titulo').scrollIntoView({block:'start',behavior:'smooth'});$('divida-nome').focus({preventScroll:true});
  }
  function guardarRegistro(d){
    const i=dividas.findIndex(x=>x.id===d.id);
    if(i<0)dividas.unshift(d);else dividas[i]=d;
    renderizar();
  }
  function abrirPagamento(d,p=null){
    recebendo={divida:d,pagamento:p};$('divida-pagamento-form').reset();$('divida-pagamento-erro').textContent='';
    $('divida-pagamento-titulo').textContent=p?'Editar pagamento':'Registrar pagamento';
    $('divida-pagamento-resumo').textContent=d.nome+' · Falta pagar: '+moeda(d.saldoCentavos);
    $('divida-pagamento-valor').max=((d.saldoCentavos+(p?.valorCentavos||0))/100).toFixed(2);
    $('divida-pagamento-valor').value=((p?.valorCentavos??d.saldoCentavos)/100).toFixed(2);
    $('divida-pagamento-data').min=d.dataCompra;$('divida-pagamento-data').max=hoje();$('divida-pagamento-data').value=p?.data||hoje();
    $('divida-pagamento-observacao').value=p?.observacao||'';modal.showModal();
  }
  function excluirPagamento(d,p){
    if(!confirm(`Excluir o pagamento de ${moeda(p.valorCentavos)} de ${d.nome}? O saldo pendente será recalculado.`))return;
    executar(async()=>{guardarRegistro(await api(`/${d.id}/pagamentos/${p.id}`,'DELETE',{v:d.v}));aviso('Pagamento excluído e saldo atualizado.')});
  }
  function excluirDivida(d){
    if(!confirm(`Excluir a dívida de ${d.nome} e todo o histórico de pagamentos? Esta exclusão não pode ser desfeita.`))return;
    executar(async()=>{
      await api('/'+d.id,'DELETE',{v:d.v});dividas=dividas.filter(x=>x.id!==d.id);
      if(editando?.id===d.id)limpar();renderizar();aviso('Dívida excluída.');
    });
  }
  function cartao(d){
    const card=elemento('article','','divida-card'),cabecalho=elemento('div','','divida-cabecalho');
    const identificacao=elemento('div','');identificacao.append(elemento('h4',d.nome),elemento('p',d.telefone||'Telefone não informado'));
    const situacao=d.situacao==='quitada'?'Quitada':d.situacao==='atrasada'?'Atrasada':d.vencimento===hoje()?'Vence hoje':'Em aberto';
    cabecalho.append(identificacao,elemento('span',situacao,'divida-situacao '+d.situacao));card.append(cabecalho);
    if(d.descricao)card.append(elemento('p',d.descricao,'divida-texto'));
    const valores=elemento('dl','','divida-valores');
    for(const [titulo,valor] of [['Total da compra',d.totalCentavos],['Já recebeu',d.recebidoCentavos],['Falta pagar',d.saldoCentavos]]){
      const grupo=elemento('div','');grupo.append(elemento('dt',titulo),elemento('dd',moeda(valor)));valores.append(grupo);
    }
    card.append(valores,elemento('p','Compra: '+data(d.dataCompra)+' · Prazo: '+data(d.vencimento)));
    if(d.observacoes)card.append(elemento('p',d.observacoes,'divida-texto'));
    const acoes=elemento('div','','divida-acoes');
    if(d.saldoCentavos>0)acoes.append(botao('Registrar pagamento',()=>abrirPagamento(d), 'p'));
    acoes.append(botao('Editar dívida',()=>editar(d)),botao('Excluir dívida',()=>excluirDivida(d),'dividas-excluir'));card.append(acoes);
    const historico=elemento('details','','divida-historico');historico.append(elemento('summary',`Histórico de pagamentos (${d.pagamentos.length})`));
    if(!d.pagamentos.length)historico.append(elemento('p','Nenhum pagamento registrado.'));
    for(const p of [...d.pagamentos].sort((a,b)=>b.data.localeCompare(a.data)||b.criadoEm.localeCompare(a.criadoEm))){
      const linha=elemento('div','','divida-pagamento-linha'),info=elemento('div','');
      info.append(elemento('strong',moeda(p.valorCentavos)+' · '+data(p.data)));
      if(p.observacao)info.append(elemento('p',p.observacao,'divida-texto'));
      const controles=elemento('div','','divida-acoes');
      controles.append(botao('Editar pagamento',()=>abrirPagamento(d,p)),botao('Excluir pagamento',()=>excluirPagamento(d,p),'dividas-excluir'));
      linha.append(info,controles);historico.append(linha);
    }
    card.append(historico);return card;
  }
  function renderizar(){
    const resumo=$('dividas-resumo');resumo.replaceChildren();
    for(const [rotulo,chave,teste] of [['Vendido a prazo','totalCentavos',()=>true],['Total recebido','recebidoCentavos',()=>true],['A receber','saldoCentavos',()=>true],['Em atraso','saldoCentavos',d=>d.situacao==='atrasada']]){
      const bloco=elemento('div','');bloco.append(elemento('span',rotulo),elemento('strong',moeda(dividas.filter(teste).reduce((s,d)=>s+d[chave],0))));resumo.append(bloco);
    }
    const busca=normalizar($('dividas-busca').value.trim()),filtro=$('dividas-filtro').value;
    const lista=dividas.filter(d=>{
      const corresponde=normalizar([d.nome,d.telefone,d.descricao,d.observacoes].join(' ')).includes(busca);
      return corresponde&&(filtro==='todas'||(filtro==='pendentes'?d.saldoCentavos>0:filtro==='hoje'?d.saldoCentavos>0&&d.vencimento===hoje():d.situacao===filtro));
    }).sort((a,b)=>Number(a.situacao==='quitada')-Number(b.situacao==='quitada')||(a.vencimento||'9999-12-31').localeCompare(b.vencimento||'9999-12-31')||b.id-a.id);
    $('dividas-contagem').textContent=`${lista.length} de ${dividas.length} registro(s). Os totais acima consideram todas as dívidas.`;
    $('dividas-lista').replaceChildren(...(lista.length?lista.map(cartao):[elemento('p',dividas.length?'Nenhuma dívida para esta busca ou situação.':'Nenhuma dívida cadastrada. Use o formulário acima.','dividas-vazio')]));
  }
  $('divida-form').onsubmit=e=>{
    e.preventDefault();
    const dados={nome:$('divida-nome').value,telefone:$('divida-telefone').value,descricao:$('divida-descricao').value,totalCentavos:centavos('divida-total'),entradaCentavos:centavos('divida-entrada'),dataCompra:$('divida-data').value,vencimento:$('divida-vencimento').value,observacoes:$('divida-observacoes').value};
    const anterior=editando;
    executar(async()=>{
      const d=await api(anterior?'/'+anterior.id:'',anterior?'PUT':'POST',{...dados,...(anterior?{v:anterior.v}:{})});
      guardarRegistro(d);limpar();aviso(anterior?'Dívida atualizada.':'Dívida cadastrada.');
    });
  };
  $('divida-pagamento-form').onsubmit=e=>{
    e.preventDefault();const {divida:d,pagamento:p}=recebendo;
    const dados={v:d.v,valorCentavos:centavos('divida-pagamento-valor'),data:$('divida-pagamento-data').value,observacao:$('divida-pagamento-observacao').value};
    executar(async()=>{
      guardarRegistro(await api(`/${d.id}/pagamentos${p?'/'+p.id:''}`,p?'PUT':'POST',dados));
      modal.close();aviso(p?'Pagamento atualizado.':'Pagamento registrado e saldo atualizado.');
    });
  };
  $('divida-pagamento-cancelar').onclick=()=>modal.close();
  $('divida-cancelar').onclick=limpar;
  $('divida-total').oninput=$('divida-entrada').oninput=atualizarSaldo;
  $('dividas-busca').oninput=$('dividas-filtro').onchange=renderizar;
  $('dividas-atualizar').onclick=()=>executar(async()=>{await carregar();aviso('Lista atualizada.')});
  secao.addEventListener('toggle',e=>{if(e.target===secao&&secao.open&&!carregou)executar(carregar)});
  limpar();
}
