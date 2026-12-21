// Controle privado de contas a receber. Valores monetários são inteiros em centavos.
const {randomUUID}=require('node:crypto');
const hoje=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function erro(mensagem,status=400){throw Object.assign(new Error(mensagem),{status})}
function texto(valor,nome,max,obrigatorio=false){
  if(typeof valor!=='string'||valor.trim().length>max||(obrigatorio&&!valor.trim()))erro(`Confira o campo ${nome} (até ${max} caracteres).`);
  return valor.trim();
}
function data(valor,nome,opcional=false){
  if(opcional&&valor==='')return '';
  if(typeof valor!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(valor)||valor<'1900-01-01'||valor>'9999-12-31')erro(`Informe uma data válida para ${nome}.`);
  const d=new Date(valor+'T12:00:00Z');
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==valor)erro(`Informe uma data válida para ${nome}.`);
  return valor;
}
function dinheiro(valor,nome,zero=false){
  if(!Number.isSafeInteger(valor)||valor<(zero?0:1)||valor>999999999)erro(`Informe um valor válido para ${nome}, com até duas casas decimais.`);
  return valor;
}
function campos(d){
  const resultado={nome:texto(d.nome,'nome',120,true),telefone:texto(d.telefone??'','telefone',40),descricao:texto(d.descricao??'','descrição da compra',500),observacoes:texto(d.observacoes??'','observações',2000),totalCentavos:dinheiro(d.totalCentavos,'total da compra'),dataCompra:data(d.dataCompra,'a compra'),vencimento:data(d.vencimento??'','o vencimento',true)};
  if(resultado.dataCompra>hoje())erro('A data da compra não pode estar no futuro.');
  if(resultado.vencimento&&resultado.vencimento<resultado.dataCompra)erro('O vencimento não pode ser anterior à compra.');
  return resultado;
}
function pagamento(d,compra){
  const resultado={valorCentavos:dinheiro(d.valorCentavos,'pagamento'),data:data(d.data,'o pagamento'),observacao:texto(d.observacao??'','observação do pagamento',500)};
  if(resultado.data<compra||resultado.data>hoje())erro('A data do pagamento deve estar entre a compra e hoje.');
  return resultado;
}
function detalhar(d){
  const recebidoCentavos=d.pagamentos.reduce((s,p)=>s+p.valorCentavos,0),saldoCentavos=d.totalCentavos-recebidoCentavos;
  return {...d,recebidoCentavos,saldoCentavos,situacao:!saldoCentavos?'quitada':d.vencimento&&d.vencimento<hoje()?'atrasada':'pendente'};
}
function criarControleDividas(db,{autorizado,enviar}){
  db.exec('CREATE TABLE IF NOT EXISTS dividas(id INTEGER PRIMARY KEY AUTOINCREMENT, dados TEXT NOT NULL)');
  const listar=db.prepare('SELECT id, dados FROM dividas ORDER BY id DESC'),buscar=db.prepare('SELECT id, dados FROM dividas WHERE id=?');
  const converter=r=>({...JSON.parse(r.dados),id:r.id});
  return function atender(req,res,url){
    if(url!=='/api/dividas'&&!url.startsWith('/api/dividas/'))return false;
    if(!autorizado(req)){enviar(res,401,{erro:'Entre no painel para acessar os devedores.'});return true}
    const rota=/^\/api\/dividas(?:\/([1-9]\d*)(?:\/pagamentos(?:\/([a-f0-9-]{36}))?)?)?$/.exec(url);
    if(!rota){enviar(res,404,{erro:'Registro não encontrado.'});return true}
    const id=rota[1]?Number(rota[1]):null,pagamentoId=rota[2],ehPagamento=url.includes('/pagamentos');
    if(id!==null&&!Number.isSafeInteger(id)){enviar(res,404,{erro:'Registro não encontrado.'});return true}
    if(req.method==='GET'&&!ehPagamento){
      if(!id)enviar(res,200,listar.all().map(r=>detalhar(converter(r))));
      else{const r=buscar.get(id);enviar(res,r?200:404,r?detalhar(converter(r)):{erro:'Dívida não encontrada.'})}
      return true;
    }
    const permitido=(!id&&req.method==='POST')||(id&&!ehPagamento&&['PUT','DELETE'].includes(req.method))||(ehPagamento&&(!pagamentoId?req.method==='POST':['PUT','DELETE'].includes(req.method)));
    if(!permitido){enviar(res,405,{erro:'Método não permitido.'});return true}
    const partes=[];let tamanho=0,grande=false;
    req.on('data',parte=>{
      tamanho+=parte.length;
      if(tamanho>16384){if(!grande){grande=true;enviar(res,413,{erro:'O registro excede o tamanho permitido.'})}return}
      partes.push(parte);
    });
    req.on('end',()=>{
      if(grande)return;
      try{
        const dados=JSON.parse(Buffer.concat(partes).toString());
        if(!dados||typeof dados!=='object'||Array.isArray(dados))erro('Informe os dados do registro.');
        const agora=new Date().toISOString();
        if(!id){
          const d={...campos(dados),v:1,criadoEm:agora,atualizadoEm:agora,pagamentos:[]};
          const entrada=dinheiro(dados.entradaCentavos??0,'valor já pago',true);
          if(entrada>d.totalCentavos)erro('O valor já pago não pode ultrapassar o total da compra.');
          if(entrada)d.pagamentos.push({id:randomUUID(),valorCentavos:entrada,data:d.dataCompra,observacao:'Pagamento inicial',criadoEm:agora});
          const insercao=db.prepare('INSERT INTO dividas(dados) VALUES(?)').run(JSON.stringify(d));
          enviar(res,201,detalhar({...d,id:Number(insercao.lastInsertRowid)}));return;
        }
        const registro=buscar.get(id);
        if(!registro)erro('Dívida não encontrada.',404);
        const atual=converter(registro);
        if(dados.v!==atual.v)erro('Este registro foi alterado em outro aparelho. Abra a edição novamente para usar os dados atualizados.',409);
        if(!ehPagamento&&req.method==='DELETE'){
          db.prepare('DELETE FROM dividas WHERE id=?').run(id);enviar(res,200,{ok:true});return;
        }
        if(ehPagamento){
          const i=atual.pagamentos.findIndex(p=>p.id===pagamentoId);
          if(pagamentoId&&i<0)erro('Pagamento não encontrado.',404);
          if(req.method==='DELETE')atual.pagamentos.splice(i,1);
          else{
            const p=pagamento(dados,atual.dataCompra);
            const restante=atual.totalCentavos-atual.pagamentos.reduce((s,p,j)=>s+(j===i?0:p.valorCentavos),0);
            if(p.valorCentavos>restante)erro('O pagamento não pode ultrapassar o saldo pendente.');
            if(pagamentoId)atual.pagamentos[i]={...atual.pagamentos[i],...p,atualizadoEm:agora};
            else atual.pagamentos.push({...p,id:randomUUID(),criadoEm:agora});
          }
        }else{
          Object.assign(atual,campos(dados));
          if(atual.totalCentavos<atual.pagamentos.reduce((s,p)=>s+p.valorCentavos,0))erro('O total da compra não pode ser menor que os pagamentos registrados.');
          if(atual.pagamentos.some(p=>p.data<atual.dataCompra))erro('A compra não pode ser posterior a um pagamento registrado.');
        }
        atual.v++;atual.atualizadoEm=agora;
        db.prepare('UPDATE dividas SET dados=? WHERE id=?').run(JSON.stringify(atual),id);
        enviar(res,req.method==='POST'?201:200,detalhar(atual));
      }catch(e){enviar(res,e.status||400,{erro:e instanceof SyntaxError?'Dados inválidos.':e.message})}
    });
    return true;
  };
}
module.exports={criarControleDividas};
