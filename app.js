/* Bov Control — app.js · Created by A.F. de Souza */
'use strict';
{
const VERSAO_APP='22/12/2026 v4.1'; // data da publicação e número da versão: trocar a cada atualização, junto com o ?v= do app.js no fim do index.html (evita abrir a tela nova com o app.js antigo guardado)
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ST=['Ativo','Vendido','Morto','Transferido'];
const CATS=['MATRIZ','ENGORDA','MAMANDO','NOVILHA','BEZERRO(A)','RECRIA','TOURO'];
const RACAS=['Nelore','Girolando','Gir','Holandesa','Angus','Brahman','Senepol','Tabapuã','Jersey','Guzerá','Sindi','Mestiça'];
const RTIPOS=['IATF','FIV','IA','Monta natural','Diagnóstico','Parto'];
const RRES=['Pendente','Gestante','Não gestante','Vazia','Aborto','Nascido vivo','Natimorto'];
const CATD=['Mão de obra','Encargos e impostos','Alimentação (ração e sal)','Veterinária','Pasto e arrendamento','Construção','Máquinas e combustível','Energia','Compra e frete de gado','Outros'],SEMC='Sem categoria';
const VIAS=['Subcutânea','Intramuscular','Oral','Pour-on (dorso)','Intravenosa','Outra'];
const NIV={admin:'Administrador',gerente:'Gerente',operador:'Operador',consulta:'Consulta'};
let db=null,eu=null,fazendas=[],fazId=null,nivelAtual=null,meusNiveis={},perfis=[],acessosAll=[],maxU=8,ultCarga=0,
  animais=[],despesas=[],PES=[],MOV=[],REP=[],LOTES=[],PASTOS=[],PMOV=[],MEDS=[],APL=[],ESTQ=[],CONTAS=[],METAS=[],
  byP={},byM={},byR={},byPM={},byA={},orig=null,erros=[],ultimoOk=null,fazenda='',cur=null,sortK='brinco',sortD=1,sel=new Set(),rEdit=null,dEdit=null,tab='painel',
  fila=[],semRede=!navigator.onLine,cacheMode=false,dadosTs=0,rtOk=false,NOMES={};

const hoje=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const dias=(a,b)=>{const p=s=>{const [y,m,d]=String(s).split('-').map(Number);return Date.UTC(y,m-1,d)};return Math.round((p(b)-p(a))/864e5)};
const addD=(s,n)=>{const [y,m,d]=s.split('-').map(Number);const t=new Date(Date.UTC(y,m-1,d+n));return t.toISOString().slice(0,10)};
const fD=s=>{if(!s)return '';const p=String(s).slice(0,10).split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:String(s)};
const fDH=t=>{const d=new Date(t);return isNaN(d)?'':d.toLocaleDateString('pt-BR')+' '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})};
const fN=(v,d=0)=>Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const fR=v=>'R$ '+fN(v,2);
const fQ=v=>fN(v,Number(v)%1?2:0);
const sg=(v,d=0)=>v>0?`<span class="pos">+${fN(v,d)}</span>`:v<0?`<span class="neg">${fN(v,d)}</span>`:fN(v,d);
const opts=(a,first)=>(first!=null?`<option value="">${esc(first)}</option>`:'')+a.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');
const optsId=(a,first)=>(first!=null?`<option value="">${esc(first)}</option>`:'')+a.map(x=>`<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('');
const uniq=a=>[...new Set(a.filter(Boolean))].sort((x,y)=>String(x).localeCompare(String(y),'pt-BR',{numeric:true}));
const ordNome=a=>a.slice().sort((x,y)=>String(x.nome).localeCompare(String(y.nome),'pt-BR',{numeric:true}));
const uid=()=>window.crypto&&crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return (c==='x'?r:(r&3|8)).toString(16)});
const quem=id=>id?(NOMES[id]||(eu&&id===eu.id?(eu.nome||eu.email):'')||'pessoa removida'):'';
const nomePasto=id=>id?((PASTOS.find(p=>p.id===id)||{}).nome||''):'';
const nomeMed=id=>id?((MEDS.find(m=>m.id===id)||{}).nome||'medicamento removido'):'';
const nomeFaz=id=>(fazendas.find(f=>f.id===id)||{}).nome||'';
/* ---------- permissões: exceção da pessoa > nível editado pelo dono > padrão do nível ----------
   O banco usa a mesma regra (supabase/04_permissoes.sql, funções perm_padrao e tem_perm). Se mudar aqui, mude lá. */
const T4=['admin','gerente','operador','consulta'],T3=['admin','gerente','operador'],T2=['admin','gerente'],T1=['admin'];
const PERMS=[
  ['Geral',[['painel','Ver o Painel e o Resumo por lote',T4],['exportar','Exportar Excel',T4],['hist_ver','Ver o Histórico de alterações',T1]]],
  ['Animais e pesagem',[['animais_editar','Cadastrar e alterar animais',T2],['animais_excluir','Excluir animais',T2],['pesagem_lancar','Lançar pesagens',T3],['pesagem_excluir','Apagar pesagens',T2]]],
  ['Lotes e pastos',[['mover','Mudar animais de lote e de pasto',T3],['transferir','Transferir animais para outra fazenda',T2,'mover'],['lotes','Criar, alterar e excluir lotes e pastos',T2]]],
  ['Reprodução',[['repro_ver','Ver Reprodução',T4],['repro_lancar','Lançar e alterar reprodução',T3,'repro_ver'],['repro_excluir','Apagar reprodução',T2,'repro_ver']]],
  ['Veterinária',[['vet_ver','Ver Veterinária e estoque',T4],['vet_lancar','Lançar aplicações, medicamentos e estoque',T2,'vet_ver']]],
  ['Despesas',[['desp_ver','Ver Despesas',['admin','gerente','consulta']],['desp_editar','Lançar, alterar e excluir despesas',T2,'desp_ver']]],
  ['Administração',[['acessos','Liberar pessoas e escolher o nível',T1],['fazendas','Criar, editar e excluir fazendas',T1]]]];
const PADRAO={},DEP={},PK=[];for(const [,L] of PERMS)for(const [k,,p,d] of L){PADRAO[k]=p;PK.push(k);if(d)DEP[k]=d}
let permNiv={},permAtivo=false,sigPerm='';
const permBase=(niv,k,cfg=permNiv)=>{const c=(cfg[niv]||{})[k];return typeof c==='boolean'?c:PADRAO[k].includes(niv)};
const permRaw=(niv,k,pp)=>{const x=(pp||{})[k];return typeof x==='boolean'?x:permBase(niv,k)};
const permDe=(niv,k,pp)=>!!niv&&permRaw(niv,k,pp)&&(!DEP[k]||permRaw(niv,DEP[k],pp));
const temEm=(fid,k)=>!!eu&&(!!eu.dono||permDe((meusNiveis||{})[fid],k,eu.permissoes));
const tem=k=>temEm(fazId,k);
const temAlguma=k=>!!eu&&(!!eu.dono||Object.keys(meusNiveis||{}).some(f=>temEm(f,k)));
const podeDesp=()=>tem('desp_ver');
/* campo de data no formato dd/mm/aaaa (o input type=date original continua guardando o valor aaaa-mm-dd) */
const isoOk=v=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v||'');if(!m)return false;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCFullYear()==+m[1]&&d.getUTCMonth()==+m[2]-1&&d.getUTCDate()==+m[3]&&+m[1]>1900};
function dataBR(inp){
  const lb=inp.closest('label');let txt=lb?[...lb.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim():'';
  if(lb){const d=document.createElement('div');d.className='lab';while(lb.firstChild)d.appendChild(lb.firstChild);lb.replaceWith(d)}
  txt=txt||inp.getAttribute('aria-label')||'Data';
  const w=document.createElement('div');w.className='dbr';
  w.innerHTML=`<button type="button" class="dnav" data-d="-1" aria-label="Dia anterior">‹</button><input type="text" inputmode="numeric" placeholder="dd/mm/aaaa" maxlength="10" autocomplete="off" aria-label="${esc(txt)} (dd/mm/aaaa)"><span class="dcal" title="Abrir calendário"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></span><button type="button" class="dnav" data-d="1" aria-label="Próximo dia">›</button>`;
  inp.parentNode.insertBefore(w,inp);w.querySelector('.dcal').appendChild(inp);inp.classList.add('dnat');inp.setAttribute('aria-label','Abrir calendário');inp.removeAttribute('style');
  const t=w.querySelector('input[type=text]'),P=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
  Object.defineProperty(inp,'value',{configurable:true,get(){return P.get.call(this)},set(v){P.set.call(this,v);t.value=fD(P.get.call(this));t.classList.remove('inv')}});
  const poe=v=>{inp.value=v;inp.dispatchEvent(new Event('input',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}))};
  t.addEventListener('input',()=>{const d=t.value.replace(/\D/g,'').slice(0,8);let o=d.slice(0,2);if(d.length>2)o+='/'+d.slice(2,4);if(d.length>4)o+='/'+d.slice(4);t.value=o;
    if(d.length===8){const iso=d.slice(4)+'-'+d.slice(2,4)+'-'+d.slice(0,2);if(isoOk(iso)){t.classList.remove('inv');if(iso!==inp.value)poe(iso)}else t.classList.add('inv')}else t.classList.remove('inv')});
  t.addEventListener('blur',()=>{t.value=fD(inp.value);t.classList.remove('inv')});
  t.addEventListener('focus',()=>setTimeout(()=>t.select(),0));
  inp.addEventListener('input',()=>{t.value=fD(P.get.call(inp))});
  inp.addEventListener('click',()=>{try{inp.showPicker()}catch(e){}});
  for(const b of w.querySelectorAll('.dnav'))b.addEventListener('click',()=>poe(addD(isoOk(inp.value)?inp.value:hoje(),+b.dataset.d)));
  t.value=fD(inp.value);
}
for(const i of $$('input.dbr-src'))dataBR(i);
function msg(t){const m=$('#msg');m.textContent=t;m.classList.add('on');clearTimeout(msg.t);msg.t=setTimeout(()=>m.classList.remove('on'),3800)}
function tiraLoad(){const l=$('#load');if(l&&!l.classList.contains('fora')){l.classList.add('fora');setTimeout(()=>l.remove(),500)}}
function armar(b,t){b.dataset.t=b.textContent;b.classList.add('armado');b.textContent=t;setTimeout(()=>desarmar(b),4000)}
function desarmar(b,t){b.classList.remove('armado');if(t||b.dataset.t)b.textContent=t||b.dataset.t}

/* ---------- armazenamento no aparelho (IndexedDB) ---------- */
const KV=(()=>{let p=null;
  const open=()=>p=p||new Promise((ok,no)=>{const r=indexedDB.open('bovcontrol',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const tx=async(m,f)=>{const d=await open();return new Promise((ok,no)=>{const t=d.transaction('kv',m);const q=f(t.objectStore('kv'));t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>no(t.error)})};
  return {get:k=>tx('readonly',s=>s.get(k)).catch(()=>null),set:(k,v)=>tx('readwrite',s=>s.put(v,k)).catch(()=>{}),del:k=>tx('readwrite',s=>s.delete(k)).catch(()=>{})}})();
const temTokenSalvo=()=>{try{return Object.keys(localStorage).some(k=>/^sb-.*-auth-token$/.test(k))}catch(e){return false}};

/* ---------- situação da conexão e do envio ---------- */
function sync(c,t){if(c!=='wait')tiraLoad();$('#sync').className='sync '+c;$('#sync span').textContent=t}
function atualizaSync(){
  if(semRede||cacheMode)sync('off','Sem internet'+(dadosTs?' · dados de '+fDH(dadosTs):''));
  else if(rtOk)sync('ok','Sincronizado em tempo real');else sync('wait','Conectando…')}
function stSalvo(){const el=$('#salvo'),n=fila.length;
  if(erros.length){el.className='salvo err';el.textContent=(erros.length>1?erros.length+' lançamentos não foram aceitos':'1 lançamento não foi aceito')+' · toque para ver'}
  else if(n){el.className='salvo wait';el.textContent=semRede?`${n} ${n===1?'lançamento aguardando':'lançamentos aguardando'} internet`:`Enviando… (${n})`}
  else if(ultimoOk){el.className='salvo ok';el.textContent='Tudo salvo às '+ultimoOk.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}
  else el.className='salvo'}
$('#salvo').addEventListener('click',()=>{if(!erros.length)return;abreGm('Lançamentos não aceitos','O servidor recusou o que está abaixo. A tela foi atualizada com os dados do servidor.',`<ul>${erros.map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`);erros=[];stSalvo()});
function traduz(e){const m=String(e&&(e.message||e.msg)||e||''),c=e&&e.code;
  if(c==='42501'||/row-level security|Sem permiss/i.test(m))return 'Sem permissão'+(/fazenda|Administrador|Gerente/.test(m)&&!/row-level/.test(m)?': '+m:'.');
  if(c==='23505')return /brinco/.test(m)?'Já existe um animal com esse brinco nesta fazenda.':'Já existe um cadastro com esse nome.';
  if(c==='23503')return 'Ligado a um registro que não existe mais.';
  if(/Limite de/.test(m))return m;
  return m||'erro desconhecido'}
function falha(e,txt){msg(txt+' '+traduz(e))}
const eRede=e=>!e||e instanceof TypeError||(!e.code&&/fetch|network|Load failed|timed? ?out|aborted|offline/i.test(String(e.message||e)))||/JWT expired|PGRST301/.test(String((e&&(e.message||e.code))||''));

/* ---------- tabelas: nomes no banco x no app ---------- */
const DBCOLS={animais:['id','brinco','status','categoria','sexo','raca','mae','pai','nascimento','entrada','lote','pasto','pesoEntrada','valorCompra','origem','obs','dataVenda','valorVenda','fazenda'],
  pesagens:['id','aid','fazenda','data','peso','obs'],movs:['id','aid','fazenda','data','de','para','fazDe','fazPara','obs'],
  repro:['id','aid','fazenda','tipo','data','resultado','diag','touro','semen','doadora','previsao','obs'],
  despesas:['id','fazenda','data','tipo','valor','lote','brinco','obs','categoria'],
  contas:['id','fazenda','descricao','valor','vencimento','categoria','lote','despesa'],metas:['id','fazenda','categoria','valor'],
  lotes:['id','fazenda','nome','obs'],pastos:['id','fazenda','nome','areaHa','forrageira','obs'],
  pasto_movs:['id','aid','fazenda','data','pastoDe','pastoPara','obs'],
  medicamentos:['id','fazenda','nome','principio','unidade','dosePadrao','obs'],
  aplicacoes:['id','aid','fazenda','data','tipo','medicamento','dose','via','procedimento','responsavel','pesagem','despesa','obs'],
  estoque_movs:['id','fazenda','medicamento','data','quantidade','motivo','despesa','obs']};
const REN={pesoEntrada:'peso_entrada',valorCompra:'valor_compra',dataVenda:'data_venda',valorVenda:'valor_venda',aid:'animal',de:'lote_de',para:'lote_para',fazDe:'faz_de',fazPara:'faz_para',
  areaHa:'area_ha',pastoDe:'pasto_de',pastoPara:'pasto_para',dosePadrao:'dose_padrao',criadoPor:'criado_por',carenciaDias:'carencia_dias'};
const INV=Object.fromEntries(Object.entries(REN).map(([a,b])=>[b,a]));
const NUMF=['peso','valor','pesoEntrada','valorCompra','valorVenda','areaHa','dosePadrao','dose','quantidade'];
function toDb(t,o,upd){const r={};for(const k of DBCOLS[t]){if(!(k in o)||(upd&&k==='id'))continue;let v=o[k];if(v===''||v===undefined)v=null;r[REN[k]||k]=v}
  if(upd&&['animais','repro','despesas','contas','metas'].includes(t))r.atualizado_em=new Date().toISOString();return r}
function fromDb(t,r){const o={id:r.id};for(const [k,v] of Object.entries(r)){if(k==='id')continue;const n=INV[k]||k;o[n]=v==null?'':(NUMF.includes(n)?Number(v):v)}
  o.criado=r.criado_em?Date.parse(r.criado_em):0;
  if(o.aid!==undefined){const a=animais.find(x=>x.id===o.aid);o.brinco=a?a.brinco:''}return o}
const ARR={animais:[()=>animais,v=>{animais=v}],pesagens:[()=>PES,v=>{PES=v}],movs:[()=>MOV,v=>{MOV=v}],repro:[()=>REP,v=>{REP=v}],despesas:[()=>despesas,v=>{despesas=v}],contas:[()=>CONTAS,v=>{CONTAS=v}],metas:[()=>METAS,v=>{METAS=v}],
  lotes:[()=>LOTES,v=>{LOTES=v}],pastos:[()=>PASTOS,v=>{PASTOS=v}],pasto_movs:[()=>PMOV,v=>{PMOV=v}],medicamentos:[()=>MEDS,v=>{MEDS=v}],aplicacoes:[()=>APL,v=>{APL=v}],estoque_movs:[()=>ESTQ,v=>{ESTQ=v}]};
const FILHOS=['pesagens','movs','repro','pasto_movs','aplicacoes'];

/* ---------- dados locais ---------- */
let rafP=0;function agenda(){if(rafP)return;rafP=requestAnimationFrame(()=>{rafP=0;recalc();renderAll();salvaSnap()})}
function poe(t,o){const [g,s]=ARR[t];const L=g().slice(),i=L.findIndex(x=>x.id===o.id);
  if(o.aid&&!o.brinco){const a=animais.find(x=>x.id===o.aid);if(a)o.brinco=a.brinco}
  if(i>=0)L[i]={...L[i],...o};else L.push(o);s(L);
  if(t==='aplicacoes')sintEstq(L[i>=0?i:L.length-1]);
  if(t==='estoque_movs'&&o.aplicacao)ESTQ=ESTQ.filter(x=>x.id!=='loc-'+o.aplicacao);
  agenda()}
function tira(t,id){const [g,s]=ARR[t];s(g().filter(x=>x.id!==id));
  if(t==='animais')for(const f of FILHOS)ARR[f][1](ARR[f][0]().filter(x=>x.aid!==id));
  if(t==='despesas')CONTAS=CONTAS.map(c=>c.despesa===id?{...c,despesa:''}:c); // o banco faz o mesmo: a conta volta a ficar pendente
  if(t==='aplicacoes')ESTQ=ESTQ.filter(x=>x.aplicacao!==id);
  agenda()}
function sintEstq(a){ESTQ=ESTQ.filter(x=>x.id!=='loc-'+a.id);
  if(!a.medicamento||!(+a.dose>0)||ESTQ.some(x=>x.aplicacao===a.id))return;
  ESTQ.push({id:'loc-'+a.id,fazenda:a.fazenda,medicamento:a.medicamento,data:a.data,quantidade:-a.dose,motivo:'Aplicação',aplicacao:a.id,criado:Date.now(),criadoPor:a.criadoPor})}
let recT=0;function recargaDepois(){clearTimeout(recT);recT=setTimeout(()=>{if(!semRede&&!fila.length)trocaFazenda(fazId)},1500)}
function aplica(t,ev,row){if(!ARR[t]||!row)return;
  if(ev==='DELETE'){if(ARR[t][0]().some(x=>x.id===row.id))tira(t,row.id);return}
  if(row.fazenda&&row.fazenda!==fazId){if(ARR[t][0]().some(x=>x.id===row.id))tira(t,row.id);return}
  if(t==='animais'&&ev==='UPDATE'&&!animais.some(x=>x.id===row.id))recargaDepois();
  if(t==='lotes'&&ev==='UPDATE')recargaDepois();
  poe(t,fromDb(t,row))}
let snapT=0;
function salvaSnap(){clearTimeout(snapT);snapT=setTimeout(()=>{if(!fazId||!nivelAtual)return;const s={ts:dadosTs,nivel:nivelAtual};
  for(const t in ARR)s[t]=ARR[t][0]().filter(x=>!String(x.id).startsWith('loc-')).map(({_,...r})=>r);KV.set('snap:'+fazId,s)},1200)}

/* ---------- fila de lançamentos (funciona sem internet) ---------- */
const opIns=(t,o,label)=>({op:'ins',t,o:{id:uid(),fazenda:fazId,...o},label});
const opUpd=(t,id,o,label)=>({op:'upd',t,id,o,label});
const opDel=(t,id,label)=>({op:'del',t,id,label});
const opMover=(p,label)=>({op:'mover',p:{mov_id:uid(),pmov_id:uid(),data:hoje(),...p},label});
const opRpc=(fn,args,label)=>({op:'rpc',fn,args,label});
const RPCLOCAL={pagar_conta:a=>{const c=CONTAS.find(x=>x.id===a.p_id);if(!c)return;poe('despesas',{id:a.p_despesa,fazenda:fazId,data:a.p_data,tipo:'Gasto',valor:a.p_valor,lote:c.lote||'',brinco:'',obs:c.descricao,categoria:c.categoria,criado:Date.now(),criadoPor:eu&&eu.id});poe('contas',{...c,despesa:a.p_despesa})},
  renomear_lote:a=>{const l=LOTES.find(x=>x.id===a.p_id);if(!l)return;const de=l.nome,para=a.p_nome.trim();poe('lotes',{...l,nome:para});for(const x of animais.filter(x=>x.lote===de))poe('animais',{...x,lote:para})}};
function moverLocal(p){const a=animais.find(x=>x.id===p.animal);if(!a)return;
  if(p.fazenda&&p.fazenda!==a.fazenda){tira('animais',a.id);return}
  const nl='lote' in p?(p.lote||''):a.lote,np='pasto' in p?(p.pasto||''):(a.pasto||'');
  const base={aid:a.id,brinco:a.brinco,fazenda:fazId,data:p.data,obs:p.obs||'',criado:Date.now(),criadoPor:eu&&eu.id};
  if(nl!==a.lote)poe('movs',{...base,id:p.mov_id,de:a.lote,para:nl,fazDe:fazenda,fazPara:fazenda});
  if(np!==(a.pasto||''))poe('pasto_movs',{...base,id:p.pmov_id,pastoDe:a.pasto||'',pastoPara:np});
  poe('animais',{...a,lote:nl,pasto:np})}
function aplicaOp(op){if(op.faz!==fazId)return;
  if(op.op==='ins')poe(op.t,{criado:Date.now(),criadoPor:eu&&eu.id,...op.o});
  else if(op.op==='upd'){const x=ARR[op.t][0]().find(y=>y.id===op.id);if(x)poe(op.t,{...x,...op.o})}
  else if(op.op==='del')tira(op.t,op.id);
  else if(op.op==='mover')moverLocal(op.p);
  else if(op.op==='rpc'&&RPCLOCAL[op.fn])RPCLOCAL[op.fn](op.args)}
async function enfileira(ops){if(!Array.isArray(ops))ops=[ops];
  for(const op of ops){op.faz=op.faz||fazId;op.qid=uid();op.em=Date.now();fila.push(op);aplicaOp(op)}
  await KV.set('fila',fila);stSalvo();processa()}
async function envia(op){
  if(op.op==='ins'){const {error}=await db.from(op.t).insert(toDb(op.t,op.o));if(error&&!(error.code==='23505'&&/_pkey/.test(error.message)))throw error}
  else if(op.op==='upd'){const {data,error}=await db.from(op.t).update(toDb(op.t,op.o,true)).eq('id',op.id).select('id');if(error)throw error;if(!data||!data.length)throw {code:'42501',message:'registro não encontrado ou sem permissão'}}
  else if(op.op==='del'){const {error}=await db.from(op.t).delete().eq('id',op.id);if(error)throw error}
  else if(op.op==='mover'){const {data,error}=await db.rpc('mover_animal',{p:op.p});if(error)throw error;if(data&&data.animal)aplica('animais','UPDATE',data.animal)}
  else if(op.op==='rpc'){const {error}=await db.rpc(op.fn,op.args);if(error)throw error}}
let proc=false;
async function processa(){if(proc||!db||!fila.length||!eu)return;proc=true;let recusou=false;
  try{
    const {data:{session}}=await db.auth.getSession().catch(()=>({data:{}}));
    if(!session){semRede=true;return}
    while(fila.length){const op=fila[0];
      try{await envia(op);if(semRede){semRede=false;atualizaSync()}ultimoOk=new Date()}
      catch(e){if(eRede(e)){semRede=true;if(/JWT|PGRST301/.test(String(e.message||e.code)))await db.auth.refreshSession().catch(()=>{});break}
        erros.push((op.label||'Lançamento')+': '+traduz(e));recusou=true;
        try{const d=(await KV.get('recusados'))||[];d.push({...op,erro:String(e.message||e)});KV.set('recusados',d.slice(-100))}catch(_){}}
      fila.shift();await KV.set('fila',fila);stSalvo()}}
  finally{proc=false;stSalvo();atualizaSync();if(recusou&&!fila.length&&!semRede)trocaFazenda(fazId)}}
async function volta(){if(!db||!eu)return;
  try{const {data:{session}}=await db.auth.getSession();if(!session){if(!temTokenSalvo())location.reload();return}
    const {error}=await db.from('fazendas').select('id').limit(1);if(error)throw error;
    const estava=semRede||cacheMode;semRede=false;
    if(estava){await carregaNomes();await recarregaFazendas()}else{atualizaSync();processa()}}
  catch(e){semRede=true;atualizaSync();stSalvo()}}
window.addEventListener('online',volta);
window.addEventListener('offline',()=>{semRede=true;atualizaSync();stSalvo()});
setInterval(()=>{if((semRede||cacheMode)&&navigator.onLine)volta();else if(fila.length)processa()},25000);

function calc(a){
  const ps=(byP[a.id]||[]).filter(p=>p.data&&+p.peso).slice().sort((x,y)=>x.data.localeCompare(y.data)||(x.criado||0)-(y.criado||0));
  const f=ps[0],l=ps[ps.length-1];let ganho=0,gmd=null;
  let gmdR=null,dR=0,gR=0;if(ps.length>=2){ganho=l.peso-f.peso;const d=dias(f.data,l.data);gmd=d>0?ganho/d:0;
    const pv=ps[ps.length-2];dR=dias(pv.data,l.data);gR=l.peso-pv.peso;gmdR=dR>0?gR/dR:null}
  return {ps,peso:l?+l.peso:(+a.pesoEntrada||0),ganho,gmd,gmdR,dR,gR,ult:l?l.data:'',n:ps.length};
}
function agrupa(L){const g={};for(const x of L)(g[x.aid]=g[x.aid]||[]).push(x);return g}
function recalc(){for(const L of [PES,MOV,REP,PMOV,APL])for(const x of L)if(!x.brinco){const a=animais.find(y=>y.id===x.aid);if(a)x.brinco=a.brinco}
  byP=agrupa(PES);byM=agrupa(MOV);byR=agrupa(REP);byPM=agrupa(PMOV);byA=agrupa(APL);for(const a of animais)a._=calc(a)}
const ativos=()=>animais.filter(a=>a.status==='Ativo');
function stats(list){const peso=list.reduce((t,a)=>t+a._.peso,0);const g=list.filter(a=>a._.gmd!=null),r=list.filter(a=>a._.gmdR!=null);return {n:list.length,peso,medio:list.length?peso/list.length:0,gmd:g.length?g.reduce((t,a)=>t+a._.gmd,0)/g.length:null,ng:g.length,gmdR:r.length?r.reduce((t,a)=>t+a._.gmdR,0)/r.length:null}}
const lotesNomes=()=>uniq(LOTES.map(l=>l.nome));
const estoque=id=>ESTQ.filter(x=>x.medicamento===id).reduce((t,x)=>t+ +x.quantidade,0);

/* ---------- janela genérica ---------- */
function abreGm(t,s,html){$('#gmT').textContent=t;$('#gmS').textContent=s||'';$('#gmB').innerHTML=html;$('#gm').classList.add('on');document.body.style.overflow='hidden'}
function fechaGm(){$('#gm').classList.remove('on');if(!$('#ov').classList.contains('on'))document.body.style.overflow='';gmCtx=null}
let gmCtx=null;
$('#gmFechar').addEventListener('click',fechaGm);
$('#gm').addEventListener('click',e=>{if(e.target.id==='gm')fechaGm()});

/* ---------- cabeçalho ---------- */
function mostraEu(){const nm=eu.nome||eu.email||'';$('#euN').textContent=$('#euN2').textContent=nm;$('#euI').textContent=$('#euI2').textContent=nm.split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase()}
function renderHead(){
  $('#faz').textContent=fazenda||'Fazenda';
  $('#euF').textContent=(fazenda?fazenda+' · ':'')+(eu&&eu.dono?'Dono do sistema':NIV[nivelAtual]||'');$('#euF2').textContent=eu&&eu.dono?'Dono do sistema':NIV[nivelAtual]||'';
  const lotes=uniq([...lotesNomes(),...animais.map(a=>a.lote)]);
  $('#dlLotes').innerHTML=lotes.map(l=>`<option value="${esc(l)}">`).join('');
  $('#dlCats').innerHTML=uniq([...CATS,...animais.map(a=>a.categoria)]).map(l=>`<option value="${esc(l)}">`).join('');
  $('#dlDonos').innerHTML=uniq(animais.map(a=>a.origem)).map(l=>`<option value="${esc(l)}">`).join('');
  $('#dlRacas').innerHTML=uniq([...RACAS,...animais.map(a=>a.raca)]).map(l=>`<option value="${esc(l)}">`).join('');
  $('#dlBrincos').innerHTML=animais.slice().sort((x,y)=>(x.status==='Ativo'?0:1)-(y.status==='Ativo'?0:1)).map(a=>`<option value="${esc(a.brinco)}">`).join('');
  const pl=ordNome(PASTOS);
  for(const [id,html,vals] of [['#fLote',opts(lotes,'Todos os lotes'),lotes],['#fCat',opts(uniq(animais.map(a=>a.categoria)),'Todas as categorias'),uniq(animais.map(a=>a.categoria))],
    ['#fPasto',`<option value="">Todos os pastos</option><option value="-">Sem pasto</option>`+optsId(pl),['-',...pl.map(p=>p.id)]],
    ['#selLote',opts(lotesNomes(),'Lote: manter'),lotesNomes()],['#selPasto',`<option value="">Pasto: manter</option><option value="-">Tirar do pasto</option>`+optsId(pl),['-',...pl.map(p=>p.id)]]]){
    const el=$(id),v=el.value;el.innerHTML=html;el.value=vals.includes(v)?v:''}
}

/* ---------- rebanho ---------- */
const COLS=[['brinco','Brinco'],['categoria','Categoria'],['sexo','Sexo'],['lote','Lote'],['pasto','Pasto'],['peso','Peso atual'],['ganho','Ganho'],['gmd','GMD'],['ult','Últ. pesagem'],['origem','Dono'],['status','Situação']];
function filtrados(){
  const q=$('#q').value.trim().toLowerCase(),l=$('#fLote').value,c=$('#fCat').value,s=$('#fSexo').value,st=$('#fSt').value,pa=$('#fPasto').value;
  const r=animais.filter(a=>(!l||a.lote===l)&&(!c||a.categoria===c)&&(!s||a.sexo===s)&&(!st||a.status===st)&&(!pa||(pa==='-'?!a.pasto:a.pasto===pa))&&(!q||[a.brinco,a.mae,a.pai,a.origem,a.obs,a.raca].some(v=>String(v||'').toLowerCase().includes(q))));
  const val=a=>['peso','ganho','gmd','ult'].includes(sortK)?a._[sortK]??-1e9:sortK==='pasto'?nomePasto(a.pasto):a[sortK]||'';
  return r.sort((x,y)=>{const a=val(x),b=val(y);return (typeof a==='number'?a-b:String(a).localeCompare(String(b),'pt-BR',{numeric:true}))*sortD});
}
function renderRebanho(){
  const f=filtrados();contaFiltros();
  $('#contagem').textContent=`${f.length} de ${animais.length} animais · ${fN(f.reduce((t,a)=>t+a._.peso,0))} kg`;
  if(!animais.length){$('#lista').innerHTML=`<div class="vazio"><b>Nenhum animal cadastrado</b>Toque em “+ Novo animal” para começar.</div>`;renderSel();return}
  if(!f.length){$('#lista').innerHTML=`<div class="vazio"><b>Nenhum animal encontrado</b>Ajuste a busca ou os filtros.</div>`;renderSel();return}
  const all=f.every(a=>sel.has(a.id));
  $('#lista').innerHTML=`<table class="stack" id="tbA"><thead><tr><th><input type="checkbox" id="selAll" aria-label="Selecionar todos" ${all?'checked':''}></th>${COLS.map(([k,t])=>`<th data-s="${k}" class="${['peso','ganho','gmd'].includes(k)?'num':''}">${t}${sortK===k?(sortD>0?' ▲':' ▼'):''}</th>`).join('')}</tr></thead><tbody>`+
  f.map(a=>`<tr data-id="${esc(a.id)}"><td><input type="checkbox" class="ck" aria-label="Selecionar ${esc(a.brinco)}" ${sel.has(a.id)?'checked':''}></td><td class="br">${esc(a.brinco)}</td><td>${esc(a.categoria)}</td><td>${esc(a.sexo)}</td><td>${esc(a.lote)}</td><td>${esc(nomePasto(a.pasto))}</td><td class="num">${a._.peso?fN(a._.peso)+' kg':''}</td><td class="num">${a._.n>1?sg(a._.ganho):''}</td><td class="num">${a._.gmd!=null?sg(a._.gmd,3):''}</td><td>${fD(a._.ult)}</td><td>${esc(a.origem)}</td><td><span class="tag">${esc(a.status)}</span></td></tr>`).join('')+'</tbody></table>';
  renderSel();
}
function renderSel(){for(const id of [...sel])if(!animais.some(a=>a.id===id))sel.delete(id);$('#selBar').classList.toggle('on',sel.size>0);$('#selN').textContent=sel.size+(sel.size===1?' animal selecionado':' animais selecionados')}
$('#lista').addEventListener('click',e=>{
  const th=e.target.closest('th[data-s]');if(th){const k=th.dataset.s;sortD=sortK===k?-sortD:1;sortK=k;renderRebanho();return}
  if(e.target.id==='selAll'){for(const a of filtrados())e.target.checked?sel.add(a.id):sel.delete(a.id);renderRebanho();return}
  const tr=e.target.closest('tr[data-id]');if(!tr)return;
  if(e.target.classList.contains('ck')){e.target.checked?sel.add(tr.dataset.id):sel.delete(tr.dataset.id);renderSel();return}
  if(e.target.closest('td:first-child'))return;
  abrir(animais.find(a=>a.id===tr.dataset.id));
});
for(const id of ['#q','#fLote','#fCat','#fSexo','#fSt','#fPasto'])$(id).addEventListener('input',renderRebanho);
$('#selLimpar').addEventListener('click',()=>{sel.clear();renderRebanho()});
$('#selMover').addEventListener('click',async()=>{
  const l=$('#selLote').value,pv=$('#selPasto').value;if(!l&&!pv){msg('Escolha o lote e/ou o pasto de destino.');return}
  const ops=[];
  for(const id of sel){const a=animais.find(x=>x.id===id);if(!a)continue;const p={animal:id,obs:'Movimentação em grupo'};
    if(l&&l!==a.lote)p.lote=l;if(pv){const np=pv==='-'?'':pv;if(np!==(a.pasto||''))p.pasto=np}
    if('lote' in p||'pasto' in p)ops.push(opMover(p,'Movimentação do '+a.brinco))}
  if(!ops.length){msg('Os animais selecionados já estão nesse lote/pasto.');return}
  await enfileira(ops);msg(ops.length+(ops.length===1?' animal movido.':' animais movidos.'));sel.clear();$('#selLote').value='';$('#selPasto').value='';renderRebanho();
});

/* ---------- ficha do animal ---------- */
const CAMPOS=['brinco','status','categoria','sexo','raca','lote','pasto','mae','pai','nascimento','entrada','pesoEntrada','valorCompra','origem','dataVenda','valorVenda','obs'];
const NUMS=['pesoEntrada','valorCompra','valorVenda'];
function fichaSelects(a){const f=$('#fa');const lotes=uniq([...lotesNomes(),...(a&&a.lote?[a.lote]:[])]);
  f.lote.innerHTML=opts(lotes,'(sem lote)');f.pasto.innerHTML=optsId(ordNome(PASTOS),'(sem pasto)')}
function abrir(a,limpo){
  if(!a)a=null;cur=a?a.id:null;const f=$('#fa');f.reset();$('#faErro').textContent='';desarmar($('#excluir'),'Excluir animal');
  fichaSelects(a);
  const v=a||{status:'Ativo',sexo:'Fêmea',lote:limpo?'':$('#fLote').value,categoria:limpo?'':$('#fCat').value,entrada:hoje(),pasto:''};
  for(const k of CAMPOS)f[k].value=v[k]??'';
  orig=a?Object.fromEntries(CAMPOS.map(k=>[k,f[k].value])):null;delete f.dataset.conf;
  $('#excluir').hidden=!a;$('#aHist').hidden=!a;$('#salvar').textContent=a?'Salvar cadastro':'Salvar e cadastrar outro';
  const ed=tem('animais_editar'),mv=tem('mover');f.lote.disabled=!ed||(!!a&&!mv);f.pasto.disabled=!ed||!mv;if(!limpo)$('#faUlt').hidden=true;
  $('#aAlt').innerHTML='<button type="button" id="aAltB">Ver quem alterou este animal</button>';
  renderFicha();
  fechaMenu();$('#ov').classList.add('on');document.body.style.overflow='hidden';$('#ov').scrollTop=0;
}
const tb=(cab,linhas,vazio)=>linhas.length?`<table class="stack"><thead><tr>${cab.map(c=>`<th${c[0]==='#'?' class="num"':''}>${c.replace(/^#/,'')}</th>`).join('')}</tr></thead><tbody>${linhas.join('')}</tbody></table>`:`<p class="mute">${vazio}</p>`;
function renderFicha(){
  const a=animais.find(x=>x.id===cur);
  if(!a){$('#pnT').textContent=cur?'Animal removido ou transferido':'Novo animal';$('#pnS').textContent='';return}
  $('#pnT').textContent='Brinco '+a.brinco;
  if(orig){const f=$('#fa');for(const k of CAMPOS){const nv=String(a[k]??'');if(f[k].value===orig[k]&&nv!==orig[k]&&document.activeElement!==f[k]){if(k==='lote'&&![...f.lote.options].some(o=>o.value===nv))fichaSelects(a);f[k].value=nv;orig[k]=nv}}}
  $('#pnS').textContent=[a.categoria,a.lote,nomePasto(a.pasto),a._.peso?fN(a._.peso)+' kg':'',a._.gmd!=null?'GMD '+fN(a._.gmd,3)+' kg/dia':''].filter(Boolean).join(' · ');
  const ps=a._.ps;
  $('#aPes').innerHTML=tb(['Data','#Peso','#Ganho','#GMD do intervalo','Observação','Lançado por',''],ps.map((p,i)=>{const pr=ps[i-1],g=pr?p.peso-pr.peso:null,d=pr?dias(pr.data,p.data):0;return `<tr><td>${fD(p.data)}</td><td class="num">${fN(p.peso,p.peso%1?1:0)} kg</td><td class="num">${g==null?'':sg(g)}</td><td class="num">${g==null||!d?'':sg(g/d,3)}</td><td class="mute">${esc(p.obs)}</td><td class="mute">${esc(quem(p.criadoPor))}</td><td><div class="act so-pesagem_excluir"><button type="button" data-dp="${esc(p.id)}">Apagar</button></div></td></tr>`}).reverse(),'Nenhuma pesagem registrada.');
  chart(ps);
  const mv=(byM[a.id]||[]).slice().sort((x,y)=>String(y.data).localeCompare(String(x.data)));
  $('#aMov').innerHTML=tb(['Data','Lote anterior','Novo lote','Observação','Por'],mv.map(m=>`<tr><td>${m.data?fD(m.data):'<span class="mute">sem data</span>'}</td><td>${esc(m.de)}${m.fazDe&&m.fazDe!==m.fazPara?`<br><small class="mute">${esc(m.fazDe)}</small>`:''}</td><td><b>${esc(m.para)}</b>${m.fazPara&&m.fazDe!==m.fazPara?`<br><small class="mute">${esc(m.fazPara)}</small>`:''}</td><td class="mute">${esc(m.obs)}</td><td class="mute">${esc(quem(m.criadoPor))}</td></tr>`),'Nenhuma movimentação.');
  const pm=(byPM[a.id]||[]).slice().sort((x,y)=>String(y.data).localeCompare(String(x.data))||(y.criado||0)-(x.criado||0));
  $('#aPas').innerHTML=tb(['Data','Saiu de','Entrou em','Observação','Por'],pm.map(m=>`<tr><td>${fD(m.data)}</td><td>${esc(nomePasto(m.pastoDe)||'—')}</td><td><b>${esc(nomePasto(m.pastoPara)||'—')}</b></td><td class="mute">${esc(m.obs)}</td><td class="mute">${esc(quem(m.criadoPor))}</td></tr>`),a.pasto?'Está no pasto '+nomePasto(a.pasto)+'.':'Nenhum pasto registrado.');
  const ap=(byA[a.id]||[]).slice().sort((x,y)=>String(y.data).localeCompare(String(x.data)));
  $('#aVet').innerHTML=tb(['Data','O quê','#Dose','Via','Responsável','Lançado por'],ap.map(x=>{const m=MEDS.find(y=>y.id===x.medicamento);return `<tr><td>${fD(x.data)}</td><td>${x.tipo==='Medicamento'?esc(nomeMed(x.medicamento)):'<b>'+esc(x.procedimento)+'</b>'}</td><td class="num">${x.dose?fQ(x.dose)+' '+esc(m?m.unidade:''):''}</td><td>${esc(x.via)}</td><td>${esc(x.responsavel)}</td><td class="mute">${esc(quem(x.criadoPor))}</td></tr>`}),'Nenhuma aplicação ou procedimento.')+`<button type="button" id="aNovaV" class="so-vet_lancar" style="margin-top:10px">+ Aplicação ou procedimento</button>`;
  const rp=(byR[a.id]||[]).slice().sort((x,y)=>String(y.data).localeCompare(String(x.data)));
  $('#aRep').innerHTML=tb(['Data','Tipo','Resultado','Touro / sêmen','Previsão de parto'],rp.map(r=>`<tr><td>${fD(r.data)}</td><td>${esc(r.tipo)}</td><td><span class="tag ${esc(r.resultado)}">${esc(r.resultado)}</span></td><td>${esc([r.touro,r.semen].filter(Boolean).join(' · '))}</td><td>${fD(r.previsao)}</td></tr>`),'Nenhum registro.')+`<button type="button" id="aNovoR" class="so-repro_lancar" style="margin-top:10px">+ Registro de reprodução</button>`;
  const dp=despesas.filter(d=>d.brinco&&d.brinco===a.brinco);
  $('#aDesp').innerHTML=dp.length?`<table><tbody>${dp.map(d=>`<tr><td>${fD(d.data)}</td><td>${esc(d.obs)}</td><td class="num">${fR(d.valor)}</td></tr>`).join('')}</tbody></table>`:'<p class="mute">Nenhuma despesa lançada com este brinco.</p>';
  $('#aPor').textContent=a.criadoPor?`Cadastrado por ${quem(a.criadoPor)}${a.criado?' em '+fDH(a.criado):''}.`:'';
}
function chart(ps){
  const svg=$('#aChart');if(ps.length<2){svg.style.display='none';return}svg.style.display='';
  const W=svg.clientWidth||600,H=160,p=28,mn=Math.min(...ps.map(x=>+x.peso)),mx=Math.max(...ps.map(x=>+x.peso)),r=mx-mn||1,t0=dias(ps[0].data,ps[ps.length-1].data)||1;
  const pt=ps.map(x=>[p+dias(ps[0].data,x.data)/t0*(W-2*p),H-p-(x.peso-mn)/r*(H-2*p)]);
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  svg.innerHTML=`<polyline points="${pt.map(q=>q.join(',')).join(' ')}" fill="none" stroke="#478933" stroke-width="3"/>`+pt.map((q,i)=>`<circle cx="${q[0]}" cy="${q[1]}" r="5" fill="#fcb12a"/><text x="${q[0]}" y="${q[1]-10}" font-size="12" text-anchor="${i===0?'start':i===pt.length-1?'end':'middle'}" fill="currentColor">${fN(ps[i].peso)} kg</text><text x="${q[0]}" y="${H-6}" font-size="11" text-anchor="${i===0?'start':i===pt.length-1?'end':'middle'}" fill="currentColor" opacity=".6">${esc(fD(ps[i].data).slice(0,5))}</text>`).join('');
}
function fechar(){$('#ov').classList.remove('on');document.body.style.overflow='';cur=null}
$('#fechar').addEventListener('click',fechar);
$('#ov').addEventListener('click',e=>{if(e.target.id==='ov')fechar()});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if($('#gm').classList.contains('on'))fechaGm();else if($('#pm').classList.contains('on'))pmFecha();else if($('#vm').classList.contains('on'))vmFecha();else if($('#ov').classList.contains('on'))fechar()});
$('#novo').addEventListener('click',()=>abrir(null));$('#novo2').addEventListener('click',()=>abrir(null));$('#pqNovo').addEventListener('click',()=>abrir(null));
$('#faUlt').addEventListener('click',e=>{const b=e.target.closest('[data-ult]');if(b)abrir(animais.find(x=>x.id===b.dataset.ult))});
$('#aHist').addEventListener('click',async e=>{
  const a=animais.find(x=>x.id===cur);
  if(e.target.id==='aNovoR'){fechar();location.hash='reproducao';rReset();recolhe($('#rf'),true);$('#rf').brinco.value=a?a.brinco:'';$('#rf').tipo.focus();return}
  if(e.target.id==='aPesar'&&a){abrePesagem({animal:a.id});return}
  if(e.target.id==='aNovaV'&&a){abreVet(a.id);return}
  if(e.target.id==='aAltB'&&a){carregaAltAnimal(a);return}
  const b=e.target.closest('[data-dp]');if(!b)return;
  if(!b.classList.contains('armado')){armar(b,'Confirmar');return}
  await enfileira(opDel('pesagens',b.dataset.dp,'Exclusão de pesagem'+(a?' do '+a.brinco:'')));msg('Pesagem apagada.');
});

$('#fa').addEventListener('submit',async e=>{
  e.preventDefault();
  const f=e.target,d={};for(const k of CAMPOS){const v=f[k].value.trim();d[k]=NUMS.includes(k)?(v?Number(v):''):v}
  d.categoria=d.categoria.toUpperCase();if(!d.brinco){$('#faErro').textContent='Informe o brinco.';return}
  const dup=animais.find(a=>a.brinco.toLowerCase()===d.brinco.toLowerCase()&&a.id!==cur);
  if(dup){$('#faErro').textContent='Já existe um animal com o brinco '+d.brinco+'.';return}
  if(d.dataVenda&&d.status==='Ativo')d.status='Vendido';
  const a=animais.find(x=>x.id===cur);
  if(a&&orig){
    const mud={};for(const k of CAMPOS)if(String(d[k]??'')!==orig[k])mud[k]=d[k];
    if(!Object.keys(mud).length){$('#faErro').textContent='Nada foi alterado.';return}
    const conf=Object.keys(mud).filter(k=>String(a[k]??'')!==orig[k]);
    if(conf.length&&!f.dataset.conf){f.dataset.conf='1';$('#faErro').textContent='Atenção: outro aparelho alterou '+conf.map(k=>f[k].closest('label').firstChild.textContent.trim()+' (agora: '+((k==='pasto'?nomePasto(a[k]):a[k])||'vazio')+')').join(', ')+' enquanto você editava. Toque em Salvar de novo para gravar o seu valor.';return}
    delete f.dataset.conf;$('#faErro').textContent='';
    const outros={...mud};delete outros.lote;delete outros.pasto;const ops=[];
    if(Object.keys(outros).length)ops.push(opUpd('animais',a.id,outros,'Cadastro do '+a.brinco));
    if('lote' in mud||'pasto' in mud){const p={animal:a.id,obs:'Alteração feita pelo cadastro do animal'};if('lote' in mud)p.lote=mud.lote;if('pasto' in mud)p.pasto=mud.pasto;ops.push(opMover(p,'Movimentação do '+a.brinco))}
    await enfileira(ops);for(const k in mud)orig[k]=String(mud[k]??'');msg('Cadastro salvo.');return}
  $('#faErro').textContent='';
  const pasto=d.pasto;delete d.pasto;
  const op=opIns('animais',{...d,pasto:''},'Cadastro do '+d.brinco);const ops=[op];
  if(d.pesoEntrada&&tem('pesagem_lancar'))ops.push(opIns('pesagens',{aid:op.o.id,data:d.entrada||hoje(),peso:d.pesoEntrada,obs:'Peso de entrada'},'Peso de entrada do '+d.brinco));
  if(pasto)ops.push(opMover({animal:op.o.id,pasto,data:d.entrada||hoje(),obs:'Entrada do animal'},'Pasto do '+d.brinco));
  await enfileira(ops);
  // cadastro novo salvo: limpa tudo e deixa pronto para o próximo animal
  recalc();abrir(null,true);
  $('#faUlt').innerHTML=`<span>✓ Animal <b>${esc(d.brinco)}</b> cadastrado. Pode lançar o próximo.</span><button type="button" data-ult="${esc(op.o.id)}">Abrir ficha</button>`;$('#faUlt').hidden=false;
  f.brinco.focus({preventScroll:true});
});
$('#excluir').addEventListener('click',async()=>{
  const b=$('#excluir');if(!b.classList.contains('armado')){armar(b,'Toque de novo para excluir');return}
  const a=animais.find(x=>x.id===cur);if(!a)return;
  await enfileira(opDel('animais',a.id,'Exclusão do '+a.brinco));fechar();msg('Animal '+a.brinco+' excluído.');
});

/* ---------- cadastrar pesagem (tela própria) ---------- */
let pmSeq=null,pmIdx=0,pmLoteNome='';
async function cadastrosDe(fid){
  if(fid===fazId)return {lotes:LOTES,pastos:PASTOS};
  if(!semRede){try{const [l,p]=await Promise.all(['lotes','pastos'].map(t=>db.from(t).select('*').eq('fazenda',fid)));if(l.error||p.error)throw l.error||p.error;return {lotes:l.data.map(r=>fromDb('lotes',r)),pastos:p.data.map(r=>fromDb('pastos',r))}}catch(e){}}
  const s=await KV.get('snap:'+fid);return s?{lotes:s.lotes||[],pastos:s.pastos||[]}:{lotes:[],pastos:[]}}
function pmAnimal(){const v=$('#pmF').brinco.value.trim().toLowerCase();return v?animais.find(a=>a.brinco.toLowerCase()===v):null}
function abrePesagem(o={}){
  const f=$('#pmF');f.reset();$('#pmErro').textContent='';$('#pmMeds').innerHTML='';
  f.data.value=o.data||hoje();pmSeq=o.seq||null;pmIdx=0;pmLoteNome=o.lote||'';
  const fz=fazendas.filter(x=>x.id===fazId||(tem('transferir')&&temEm(x.id,'mover')));
  f.fazenda.innerHTML=fz.map(x=>`<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('');f.fazenda.value=fazId;
  f.fazenda.disabled=fz.length<2;f.lote.disabled=f.pasto.disabled=!tem('mover');f.fazenda.closest('label').title=fz.length<2&&!tem('transferir')?'Você não tem permissão para transferir animal de fazenda':'';
  $('#pmPular').hidden=!pmSeq;$('#pmProx').hidden=!!pmSeq;$('#pmSalvar').textContent=pmSeq?'Salvar e próximo':'Salvar';
  $('#pm').classList.add('on');document.body.style.overflow='hidden';
  pmCarrega(pmSeq?pmSeq[0]:(o.animal||null));
}
function pmFecha(){$('#pm').classList.remove('on');if(!$('#ov').classList.contains('on'))document.body.style.overflow='';pmSeq=null;renderAll()}
function pmCarrega(id){const f=$('#pmF'),a=id?animais.find(x=>x.id===id):null;
  f.brinco.value=a?a.brinco:'';f.peso.value='';f.obs.value='';$('#pmMeds').innerHTML='';$('#pmMedS').textContent='Nenhum';$('#pmErro').textContent='';f.fazenda.value=fazId;
  pmSync();setTimeout(()=>(a?f.peso:f.brinco).focus(),60)}
function pmSync(){const a=pmAnimal(),f=$('#pmF');
  $('#pmS').textContent=pmSeq?`Lote ${pmLoteNome}: animal ${pmIdx+1} de ${pmSeq.length}`:'';$('#pmProg').hidden=!pmSeq;if(pmSeq)$('#pmProg i').style.width=(pmIdx/pmSeq.length*100)+'%';
  $('#pmA').innerHTML=a?`<div class="acard"><small>${esc([a.categoria,a.sexo,a.raca,a.lote].filter(Boolean).join(' · '))}${a.status!=='Ativo'?' · <b class="neg">'+esc(a.status)+'</b>':''}</small><small>${a._.n?`Último peso: <b>${fN(a._.peso,a._.peso%1?1:0)} kg</b> em ${fD(a._.ult)} · ${a._.n} ${a._.n===1?'pesagem':'pesagens'}`:'Nenhuma pesagem anterior'}</small></div>`:(f.brinco.value.trim()?'<p class="erro" style="margin:0">Brinco não encontrado nesta fazenda.</p>':'');
  f.fazenda.value=fazId;pmLocais();pmCalc()}
async function pmLocais(){const f=$('#pmF'),a=pmAnimal(),fid=f.fazenda.value||fazId,mesma=fid===fazId;
  const c=await cadastrosDe(fid);if((f.fazenda.value||fazId)!==fid)return;
  const cl=mesma&&a?a.lote:'',lotes=uniq([...c.lotes.map(l=>l.nome),...(cl?[cl]:[])]);
  f.lote.innerHTML=opts(lotes,'(sem lote)');f.lote.value=mesma&&a?a.lote:(a&&lotes.includes(a.lote)?a.lote:'');
  f.pasto.innerHTML=optsId(ordNome(c.pastos),'(sem pasto)');f.pasto.value=mesma&&a?(a.pasto||''):'';
  if(!mesma&&!c.lotes.length&&semRede)$('#pmMov').textContent='Sem internet: os lotes da outra fazenda só aparecem se ela já foi aberta neste aparelho.';
  pmMovTxt()}
function pmMovTxt(){const f=$('#pmF'),a=pmAnimal();$('#pmLocS').textContent=[f.fazenda.value!==fazId?nomeFaz(f.fazenda.value):'','Lote '+(f.lote.value||'(sem)'),'Pasto '+(f.pasto.value?(f.pasto.selectedOptions[0]||{}).textContent:'(sem)')].filter(Boolean).join(' · ');if(!a){$('#pmMov').textContent='';return}
  const transf=f.fazenda.value!==fazId,ch=[];
  if(transf)ch.push('transferir para '+nomeFaz(f.fazenda.value));
  if(transf||f.lote.value!==a.lote)ch.push('lote '+(a.lote||'(sem)')+' → '+(f.lote.value||'(sem)'));
  if(transf?!!a.pasto||!!f.pasto.value:f.pasto.value!==(a.pasto||''))ch.push('pasto '+(nomePasto(a.pasto)||'(sem)')+' → '+(f.pasto.value?(f.pasto.selectedOptions[0]||{}).textContent:'(sem)'));
  $('#pmMov').innerHTML=ch.length?'<b>Ao salvar:</b> '+esc(ch.join(' · ')):''}
function pmCalc(){const f=$('#pmF'),a=pmAnimal(),v=+f.peso.value,d=f.data.value;
  if(!a||!d){$('#pmR').innerHTML='';return}
  const ps=a._.ps,ant=ps.filter(p=>p.data<d),dup=ps.filter(p=>p.data===d),prim=ps[0],pr=ant[ant.length-1];let h='';
  if(v>0&&pr){const dd=dias(pr.data,d),g=v-pr.peso,gt=prim&&prim.data<d?(v-prim.peso)/dias(prim.data,d):null;
    h=`<div class="res3"><div><b>${sg(g,1)} kg</b><span>ganho desde ${fD(pr.data)} (${dd} dias)</span></div><div><b>${dd>0?sg(g/dd,3):'—'}</b><span>GMD do intervalo (kg/dia)</span></div><div><b>${gt!=null&&prim!==pr?sg(gt,3):dd>0?sg(g/dd,3):'—'}</b><span>GMD desde a 1ª pesagem (${fD(prim.data)})</span></div></div>`;
    if(Math.abs(g)/pr.peso>0.3)h+='<p class="erro" style="margin:8px 0 0">Peso muito diferente do anterior (mais de 30%). Confira antes de salvar.</p>'}
  else if(v>0)h='<p class="mute" style="margin:0;font-size:13px">Não há pesagem anterior a esta data: o GMD aparece a partir da próxima pesagem.</p>';
  if(dup.length)h+=`<p class="erro" style="margin:8px 0 0">Atenção: este animal já tem pesagem em ${fD(d)} (${dup.map(p=>fN(p.peso,p.peso%1?1:0)+' kg').join(', ')}). Se salvar, a nova será somada ao histórico.</p>`;
  $('#pmR').innerHTML=h}
function medLinha(){const div=document.createElement('div');div.className='medrow';
  div.innerHTML=`<label>Medicamento<select data-m="med">${optsId(ordNome(MEDS),MEDS.length?'Escolha…':'Nenhum cadastrado')}</select></label><label><span data-m="un">Dose</span><input data-m="dose" type="number" step="0.01" min="0" inputmode="decimal"></label><label>Via<select data-m="via">${opts(VIAS,'—')}</select></label><button type="button" data-m="rm" aria-label="Remover">✕</button>`;return div}
const medSel=row=>{const m=MEDS.find(x=>x.id===row.querySelector('[data-m=med]').value);row.querySelector('[data-m=un]').textContent=m?`Dose (${m.unidade}) · estoque ${fQ(estoque(m.id))}`:'Dose';if(m&&m.dosePadrao&&!row.querySelector('[data-m=dose]').value)row.querySelector('[data-m=dose]').value=m.dosePadrao};
const pmMedCont=()=>{const n=$$('#pmMeds .medrow').length;$('#pmMedS').textContent=n?n+(n===1?' medicamento':' medicamentos'):'Nenhum'};
$('#pmAddMed').addEventListener('click',()=>{if(!MEDS.length){msg('Nenhum medicamento cadastrado. Cadastre na aba Veterinária.');return}const r=medLinha();$('#pmMeds').appendChild(r);pmMedCont();r.querySelector('select').focus()});
$('#pmMeds').addEventListener('change',e=>{const r=e.target.closest('.medrow');if(r&&e.target.dataset.m==='med')medSel(r)});
$('#pmMeds').addEventListener('click',e=>{if(e.target.dataset.m==='rm'){e.target.closest('.medrow').remove();pmMedCont()}});
$('#pmF').brinco.addEventListener('input',pmSync);
$('#pmF').brinco.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(pmAnimal())$('#pmF').peso.focus()}});
$('#pmF').peso.addEventListener('input',pmCalc);
$('#pmF').data.addEventListener('input',pmCalc);
$('#pmF').fazenda.addEventListener('change',pmLocais);
$('#pmF').lote.addEventListener('change',pmMovTxt);
$('#pmF').pasto.addEventListener('change',pmMovTxt);
$('#pmFechar').addEventListener('click',pmFecha);
$('#pm').addEventListener('click',e=>{if(e.target.id==='pm')pmFecha()});
$('#pmF').addEventListener('submit',e=>{e.preventDefault();pmSalva(!!pmSeq)});
$('#pmProx').addEventListener('click',()=>pmSalva(true));
$('#pmPular').addEventListener('click',()=>pmAvanca());
function pmAvanca(){const d=$('#pmF').data.value;pmIdx++;
  while(pmIdx<pmSeq.length){const a=animais.find(x=>x.id===pmSeq[pmIdx]);if(a&&!a._.ps.some(p=>p.data===d))break;pmIdx++}
  if(pmIdx>=pmSeq.length){const n=pmSeq.length;pmFecha();msg('Lote '+pmLoteNome+' concluído ('+n+' animais).');return}
  pmCarrega(pmSeq[pmIdx])}
async function pmSalva(prox){
  const f=$('#pmF'),a=pmAnimal(),peso=Number(String(f.peso.value).replace(',','.')),d=f.data.value,er=$('#pmErro');er.textContent='';
  if(!a){er.textContent='Informe um brinco cadastrado nesta fazenda.';f.brinco.focus();return}
  if(!(peso>0)){er.textContent='Informe o peso.';f.peso.focus();return}
  if(!d){er.textContent='Informe a data.';return}
  const meds=[];for(const r of $$('#pmMeds .medrow')){const m=r.querySelector('[data-m=med]').value,dose=+r.querySelector('[data-m=dose]').value;if(!m)continue;if(!(dose>0)){er.textContent='Informe a dose de '+nomeMed(m)+'.';return}meds.push({m,dose,via:r.querySelector('[data-m=via]').value})}
  const ops=[],pop=opIns('pesagens',{aid:a.id,data:d,peso,obs:f.obs.value.trim()},'Pesagem do '+a.brinco);ops.push(pop);
  for(const x of meds)ops.push(opIns('aplicacoes',{aid:a.id,data:d,tipo:'Medicamento',medicamento:x.m,dose:x.dose,via:x.via,pesagem:pop.o.id,obs:'Aplicado na pesagem'},'Medicamento no '+a.brinco));
  const fid=f.fazenda.value||fazId,transf=fid!==fazId,p={animal:a.id,data:d,obs:'Alterado na pesagem'};
  if(transf){p.fazenda=fid;p.lote=f.lote.value;p.pasto=f.pasto.value}
  else{if(f.lote.value!==a.lote)p.lote=f.lote.value;if(f.pasto.value!==(a.pasto||''))p.pasto=f.pasto.value}
  if(transf||'lote' in p||'pasto' in p)ops.push(opMover(p,(transf?'Transferência':'Movimentação')+' do '+a.brinco));
  await enfileira(ops);
  msg(`Pesagem do ${a.brinco} salva: ${fN(peso,peso%1?1:0)} kg`+(meds.length?` · ${meds.length} medicamento(s)`:'')+(transf?' · transferido para '+nomeFaz(fid):''));
  if(pmSeq){pmAvanca();return}
  if(prox)pmCarrega(null);else pmFecha()}

/* ---------- aba Pesagem ---------- */
let pLotePend=null;
function renderPesagem(){
  if(!$('#pData').value)$('#pData').value=hoje();if(!$('#pDia').value)$('#pDia').value=hoje();
  const lotes=uniq(ativos().map(a=>a.lote)),el=$('#pLote'),v=pLotePend??el.value;pLotePend=null;el.innerHTML=opts(lotes);el.value=lotes.includes(v)?v:(lotes[0]||'');
  const L=ativos().filter(a=>a.lote===el.value),d=$('#pData').value,n=L.filter(a=>a._.ps.some(p=>p.data===d)).length;
  $('#pLoteBar').style.width=(L.length?n/L.length*100:0)+'%';$('#pLoteInfo').textContent=el.value?`${L.length} animais ativos no lote · ${n} já pesados em ${fD(d)} · faltam ${L.length-n}`:'Nenhum lote com animais ativos.';
  const dia=$('#pDia').value,P=PES.filter(p=>p.data===dia).map(p=>({p,a:animais.find(x=>x.id===p.aid)})).filter(x=>x.a).sort((x,y)=>(y.p.criado||0)-(x.p.criado||0));
  const t=P.reduce((s,x)=>s+ +x.p.peso,0);
  $('#pDiaRes').textContent=P.length?`${P.length} ${P.length===1?'animal pesado':'animais pesados'} · média ${fN(t/P.length,1)} kg · total ${fN(t)} kg`:'';
  $('#pDiaL').innerHTML=P.length?P.map(({p,a})=>{const ps=a._.ps,i=ps.findIndex(x=>x.id===p.id),pr=i>0?ps[i-1]:null,dd=pr?dias(pr.data,p.data):0;
    return `<button type="button" class="pitem" data-id="${esc(a.id)}"><span class="br">${esc(a.brinco)}</span><span><small>${esc([a.lote,nomePasto(a.pasto)].filter(Boolean).join(' · '))}</small><small>${pr&&dd?'GMD '+sg((p.peso-pr.peso)/dd,3)+' kg/dia':'primeira pesagem'}${p.criadoPor?' · '+esc(quem(p.criadoPor)):''}</small></span><span class="num"><b>${fN(p.peso,p.peso%1?1:0)} kg</b><small>${pr?sg(p.peso-pr.peso,1)+' kg':''}</small></span></button>`}).join(''):'<p class="mute" style="margin:0">Nenhuma pesagem nesta data.</p>';
  renderPHist();
}
function renderPHist(){
  const g={};for(const a of animais)for(const p of a._.ps){(g[p.data]=g[p.data]||{n:0,t:0,l:new Set()});g[p.data].n++;g[p.data].t+= +p.peso;g[p.data].l.add(a.lote)}
  const ds=Object.keys(g).sort().reverse();
  $('#pHist').innerHTML=ds.length?`<table class="stack dens"><thead><tr><th>Data</th><th class="num">Animais pesados</th><th class="num">Peso médio</th><th class="num">Peso total</th><th>Lotes</th></tr></thead><tbody>${ds.map(d=>`<tr data-d="${d}" style="cursor:pointer"><td><b>${fD(d)}</b></td><td class="num">${g[d].n}</td><td class="num">${fN(g[d].t/g[d].n,1)} kg</td><td class="num">${fN(g[d].t)} kg</td><td class="mute">${esc(uniq([...g[d].l]).join(', '))}</td></tr>`).join('')}</tbody></table>`:'<p class="mute">Nenhuma pesagem ainda.</p>';
}
$('#pHist').addEventListener('click',e=>{const tr=e.target.closest('tr[data-d]');if(!tr)return;$('#pDia').value=tr.dataset.d;renderPesagem();$('#pDia').scrollIntoView({behavior:'smooth',block:'center'})});
$('#pDiaL').addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(b)abrir(animais.find(a=>a.id===b.dataset.id))});
for(const id of ['#pLote','#pData','#pDia'])$(id).addEventListener('input',renderPesagem);
$('#pNova').addEventListener('click',()=>abrePesagem({}));
$('#pIr').addEventListener('click',()=>{const l=$('#pLote').value,d=$('#pData').value||hoje();if(!l){msg('Escolha o lote.');return}
  const seq=ativos().filter(a=>a.lote===l&&!a._.ps.some(p=>p.data===d)).sort((x,y)=>x.brinco.localeCompare(y.brinco,'pt-BR',{numeric:true})).map(a=>a.id);
  if(!seq.length){msg('Todos os animais ativos do lote '+l+' já foram pesados em '+fD(d)+'.');return}
  abrePesagem({seq,data:d,lote:l})});

/* ---------- lotes e pastos ---------- */
let lpModo='lotes';
$('#lpSeg').addEventListener('click',e=>{const b=e.target.closest('[data-lp]');if(!b)return;lpModo=b.dataset.lp;for(const x of $$('#lpSeg button'))x.classList.toggle('on',x===b);renderLotes()});
function pastoInfo(p){const L=ativos().filter(a=>a.pasto===p.id),peso=L.reduce((t,a)=>t+a._.peso,0),ua=peso/450,lot=p.areaHa?ua/p.areaHa:null;
  const mv=PMOV.filter(m=>m.pastoPara===p.id||m.pastoDe===p.id);let st;
  if(L.length){const ents=L.map(a=>{const ms=(byPM[a.id]||[]).filter(m=>m.pastoPara===p.id).map(m=>m.data).sort();return ms[ms.length-1]}).filter(Boolean).sort();
    const dd=ents.length?dias(ents[0],hoje()):null;st={c:'ocup',t:dd==null?'Ocupado':dd<=0?'Ocupado desde hoje':`Ocupado há ${dd} ${dd===1?'dia':'dias'} (desde ${fD(ents[0])})`}}
  else{const s=mv.filter(m=>m.pastoDe===p.id).map(m=>m.data).sort(),u=s[s.length-1];const dd=u?dias(u,hoje()):null;st={c:'desc',t:dd==null?'Vazio, sem registro de uso':dd<=0?'Em descanso desde hoje':`Em descanso há ${dd} ${dd===1?'dia':'dias'} (desde ${fD(u)})`}}
  return {L,peso,ua,lot,st,lotes:uniq(L.map(a=>a.lote)),mv}}
function renderLotes(){
  $('#lpLotes').hidden=lpModo!=='lotes';$('#lpPastos').hidden=lpModo!=='pastos';
  if(lpModo==='lotes'){
    const nomes=uniq([...lotesNomes(),...ativos().map(a=>a.lote)]);
    $('#loteL').innerHTML=nomes.length?nomes.map(nm=>{const l=LOTES.find(x=>x.nome===nm),L=ativos().filter(a=>a.lote===nm),s=stats(L),pas=uniq(L.map(a=>nomePasto(a.pasto)||'sem pasto'));
      return `<div class="card"><h3>${esc(nm)}</h3>${l?'':'<span class="tag desc">Lote sem cadastro</span>'}<div class="kv"><span><b>${s.n}</b> animais ativos</span><span>Peso médio <b>${fN(s.medio,1)} kg</b></span><span>GMD <b>${s.gmd==null?'—':fN(s.gmd,3)}</b></span></div><div class="kv"><span>Pastos: <b>${esc(pas.join(', ')||'—')}</b></span></div>${l&&l.obs?`<div class="kv">${esc(l.obs)}</div>`:''}<div class="act" style="flex-wrap:wrap"><button type="button" data-lver="${esc(nm)}">Ver animais</button>${l?`<button type="button" class="so-lotes" data-lren="${esc(l.id)}">Renomear</button><button type="button" class="so-lotes" data-ldel="${esc(l.id)}">Excluir</button>`:`<button type="button" class="so-lotes" data-lcad="${esc(nm)}">Cadastrar</button>`}</div></div>`}).join(''):'<div class="vazio"><b>Nenhum lote</b>Crie o primeiro lote acima.</div>';
    return}
  const P=ordNome(PASTOS),inf=P.map(p=>[p,pastoInfo(p)]),area=P.reduce((t,p)=>t+(+p.areaHa||0),0),uaT=inf.reduce((t,[,i])=>t+i.ua,0),comArea=inf.filter(([p,i])=>p.areaHa&&i.L.length),semP=ativos().filter(a=>!a.pasto).length;
  const aOc=comArea.reduce((t,[p])=>t+ +p.areaHa,0),uaOc=comArea.reduce((t,[,i])=>t+i.ua,0);
  $('#pastoK').innerHTML=`<div class="hl"><b>${P.length}</b><span>pastos · ${fN(area,1)} ha</span></div><div><b>${inf.filter(([,i])=>i.L.length).length}</b><span>ocupados · ${inf.filter(([,i])=>!i.L.length).length} em descanso</span></div><div><b>${fN(uaT,1)} UA</b><span>nos pastos</span></div><div><b>${aOc?fN(uaOc/aOc,2):'—'}</b><span>UA/ha nos pastos ocupados</span></div><div><b class="${semP?'neg':''}">${semP}</b><span>animais ativos sem pasto</span></div>`;
  $('#pastoL').innerHTML=P.length?inf.map(([p,i])=>`<button type="button" class="card" data-pasto="${esc(p.id)}"><h3>${esc(p.nome)}</h3><span class="tag ${i.st.c}">${esc(i.st.t)}</span><div class="kv"><span>Área <b>${p.areaHa?fN(p.areaHa,2)+' ha':'—'}</b></span><span>Capim <b>${esc(p.forrageira||'—')}</b></span></div><div class="kv"><span><b>${i.L.length}</b> animais</span><span><b>${fN(i.ua,1)}</b> UA</span><span>Lotação <b>${i.lot==null?(i.L.length&&!p.areaHa?'informe a área':'—'):fN(i.lot,2)+' UA/ha'}</b></span></div>${i.lotes.length?`<div class="kv"><span>Lotes: <b>${esc(i.lotes.join(', '))}</b></span></div>`:''}</button>`).join(''):'<div class="vazio"><b>Nenhum pasto cadastrado</b>Cadastre os pastos da fazenda acima.</div>';
}
$('#loteF').addEventListener('submit',async e=>{e.preventDefault();const f=e.target,nome=f.nome.value.trim();if(!nome)return;
  if(LOTES.some(l=>l.nome.toLowerCase()===nome.toLowerCase())){msg('Já existe o lote '+nome+'.');return}
  await enfileira(opIns('lotes',{nome,obs:f.obs.value.trim()},'Lote '+nome));f.reset();msg('Lote '+nome+' criado.')});
$('#loteL').addEventListener('click',async e=>{
  const v=e.target.closest('[data-lver]');if(v){$('#fLote').value=v.dataset.lver;$('#fSt').value='Ativo';location.hash='rebanho';renderRebanho();return}
  const c=e.target.closest('[data-lcad]');if(c){await enfileira(opIns('lotes',{nome:c.dataset.lcad},'Lote '+c.dataset.lcad));msg('Lote cadastrado.');return}
  const r=e.target.closest('[data-lren]');if(r){const l=LOTES.find(x=>x.id===r.dataset.lren);if(!l)return;gmCtx={lote:l.id};
    abreGm('Renomear lote',l.nome,`<form class="rform" id="lrenF" style="grid-template-columns:minmax(0,1fr) auto"><label>Novo nome<input name="nome" required maxlength="60" value="${esc(l.nome)}"></label><button class="pri" type="submit" style="align-self:end">Salvar</button><label class="full">Observação<input name="obs" value="${esc(l.obs)}"></label><p class="mute full" style="margin:0;font-size:13px">Os animais do lote passam para o novo nome. As movimentações antigas continuam com o nome antigo.</p></form>`);return}
  const d=e.target.closest('[data-ldel]');if(d){const l=LOTES.find(x=>x.id===d.dataset.ldel);if(!l)return;
    if(animais.some(a=>a.lote===l.nome)){msg('O lote '+l.nome+' ainda tem animais (inclusive vendidos/mortos). Mova-os antes de excluir.');return}
    if(!d.classList.contains('armado')){armar(d,'Confirmar');return}
    await enfileira(opDel('lotes',l.id,'Exclusão do lote '+l.nome));msg('Lote '+l.nome+' excluído.')}});

function abrePasto(id){const p=PASTOS.find(x=>x.id===id);if(!p)return;gmCtx={pasto:id};const i=pastoInfo(p);
  const lotesFora=uniq(ativos().filter(a=>a.pasto!==p.id).map(a=>a.lote));
  const grupos={};for(const m of i.mv.slice().sort((x,y)=>String(y.data).localeCompare(String(x.data))||(y.criado||0)-(x.criado||0))){const ent=m.pastoPara===p.id,k=m.data+'|'+(ent?'e':'s')+'|'+(ent?m.pastoDe:m.pastoPara);
    const g=grupos[k]=grupos[k]||{data:m.data,ent,outro:ent?m.pastoDe:m.pastoPara,n:0,lotes:new Set(),por:new Set()};g.n++;const a=animais.find(x=>x.id===m.aid);if(a)g.lotes.add(a.lote);if(m.criadoPor)g.por.add(quem(m.criadoPor))}
  const porLote={};for(const a of i.L)(porLote[a.lote||'(sem lote)']=porLote[a.lote||'(sem lote)']||[]).push(a);
  abreGm('Pasto '+p.nome,[p.areaHa?fN(p.areaHa,2)+' ha':'',p.forrageira,i.st.t].filter(Boolean).join(' · '),`
    <div class="mini" style="margin:0"><div class="hl"><b>${i.L.length}</b><span>animais ativos</span></div><div><b>${fN(i.ua,1)}</b><span>UA (${fN(i.peso)} kg)</span></div><div><b>${i.lot==null?'—':fN(i.lot,2)}</b><span>UA/ha</span></div></div>
    <form class="rform so-lotes" id="pastoEd"><label>Nome *<input name="nome" required value="${esc(p.nome)}"></label><label>Área (ha)<input name="areaHa" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(p.areaHa)}"></label><label>Forrageira / capim<input name="forrageira" list="dlForr" value="${esc(p.forrageira)}"></label><label>Observação<input name="obs" value="${esc(p.obs)}"></label><div class="racoes full"><button class="pri" type="submit">Salvar pasto</button><button type="button" id="pastoDel" style="color:var(--erro)">Excluir pasto</button></div></form>
    <div class="so-mover"><h3>Colocar animais neste pasto</h3><form class="rform" id="pastoMv" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto"><label>Lote inteiro<select name="lote">${opts(lotesFora,'Escolha o lote…')}</select></label><label>Data<input name="data" type="date" value="${hoje()}"></label><button class="pri" type="submit" style="align-self:end">Mover lote</button></form>
      <p class="mute" style="font-size:13px;margin:8px 0 0">Para mover só alguns animais, marque-os no Rebanho e escolha este pasto na barra verde.</p>${i.L.length?`<button type="button" id="pastoTira" style="margin-top:10px">Tirar todos os ${i.L.length} animais deste pasto</button>`:''}</div>
    <div><h3>Animais no pasto</h3>${Object.keys(porLote).length?Object.entries(porLote).sort().map(([l,A])=>`<p style="margin:0 0 6px"><b>${esc(l)}</b> <span class="mute">(${A.length})</span><br><span class="mute" style="font-size:13px">${A.map(a=>esc(a.brinco)).sort((x,y)=>x.localeCompare(y,'pt-BR',{numeric:true})).join(', ')}</span></p>`).join(''):'<p class="mute">Nenhum animal agora.</p>'}</div>
    <div><h3>Histórico de ocupação</h3>${Object.values(grupos).length?`<table class="stack"><thead><tr><th>Data</th><th>Movimento</th><th>Lotes</th><th>Por</th></tr></thead><tbody>${Object.values(grupos).map(g=>`<tr><td>${fD(g.data)}</td><td><span class="tag ${g.ent?'ocup':'desc'}">${g.ent?'Entraram':'Saíram'} ${g.n}</span> <span class="mute">${g.ent?(g.outro?'vindos de '+esc(nomePasto(g.outro)||'outro pasto'):''):(g.outro?'para '+esc(nomePasto(g.outro)||'outro pasto'):'sem pasto')}</span></td><td>${esc(uniq([...g.lotes]).join(', '))}</td><td class="mute">${esc([...g.por].join(', '))}</td></tr>`).join('')}</tbody></table>`:'<p class="mute">Nenhuma entrada ou saída registrada.</p>'}</div>`)}
$('#pastoL').addEventListener('click',e=>{const b=e.target.closest('[data-pasto]');if(b)abrePasto(b.dataset.pasto)});
$('#pastoF').addEventListener('submit',async e=>{e.preventDefault();const f=e.target,nome=f.nome.value.trim();if(!nome)return;
  if(PASTOS.some(p=>p.nome.toLowerCase()===nome.toLowerCase())){msg('Já existe o pasto '+nome+'.');return}
  await enfileira(opIns('pastos',{nome,areaHa:f.areaHa.value?+f.areaHa.value:'',forrageira:f.forrageira.value.trim(),obs:f.obs.value.trim()},'Pasto '+nome));f.reset();msg('Pasto '+nome+' criado.')});

/* ações dentro da janela genérica (lote, pasto, medicamento, estoque) */
$('#gmB').addEventListener('submit',async e=>{e.preventDefault();const f=e.target;if(!gmCtx)return;
  if(f.id==='lrenF'){const l=LOTES.find(x=>x.id===gmCtx.lote);if(!l)return;const nome=f.nome.value.trim(),ops=[];
    if(nome!==l.nome){if(LOTES.some(x=>x.id!==l.id&&x.nome.toLowerCase()===nome.toLowerCase())){msg('Já existe um lote com esse nome.');return}ops.push(opRpc('renomear_lote',{p_id:l.id,p_nome:nome},'Renomear lote '+l.nome))}
    if(f.obs.value.trim()!==(l.obs||''))ops.push(opUpd('lotes',l.id,{obs:f.obs.value.trim()},'Lote '+nome));
    if(ops.length)await enfileira(ops);fechaGm();msg('Lote salvo.');return}
  if(f.id==='pastoEd'){const p=PASTOS.find(x=>x.id===gmCtx.pasto);if(!p)return;const nome=f.nome.value.trim();
    if(PASTOS.some(x=>x.id!==p.id&&x.nome.toLowerCase()===nome.toLowerCase())){msg('Já existe um pasto com esse nome.');return}
    await enfileira(opUpd('pastos',p.id,{nome,areaHa:f.areaHa.value?+f.areaHa.value:'',forrageira:f.forrageira.value.trim(),obs:f.obs.value.trim()},'Pasto '+nome));msg('Pasto salvo.');abrePasto(p.id);return}
  if(f.id==='pastoMv'){const p=PASTOS.find(x=>x.id===gmCtx.pasto),l=f.lote.value;if(!p||!l){msg('Escolha o lote.');return}
    const A=ativos().filter(a=>a.lote===l&&a.pasto!==p.id);
    await enfileira(A.map(a=>opMover({animal:a.id,pasto:p.id,data:f.data.value||hoje(),obs:'Lote '+l+' levado ao pasto '+p.nome},'Pasto do '+a.brinco)));
    msg(A.length+' animais do lote '+l+' colocados no pasto '+p.nome+'.');abrePasto(p.id);return}
  if(f.id==='medEstF')return salvaEstoque(f);
});
$('#gmB').addEventListener('click',async e=>{if(!gmCtx)return;
  if(e.target.id==='pastoDel'){const p=PASTOS.find(x=>x.id===gmCtx.pasto);if(!p)return;
    if(animais.some(a=>a.pasto===p.id)){msg('Tire os animais do pasto antes de excluir.');return}
    if(!e.target.classList.contains('armado')){armar(e.target,'Toque de novo para excluir');return}
    await enfileira(opDel('pastos',p.id,'Exclusão do pasto '+p.nome));fechaGm();msg('Pasto '+p.nome+' excluído.');return}
  if(e.target.id==='pastoTira'){const p=PASTOS.find(x=>x.id===gmCtx.pasto);if(!p)return;
    if(!e.target.classList.contains('armado')){armar(e.target,'Confirmar: tirar todos');return}
    const A=ativos().filter(a=>a.pasto===p.id);await enfileira(A.map(a=>opMover({animal:a.id,pasto:'',obs:'Retirados do pasto '+p.nome},'Pasto do '+a.brinco)));msg(A.length+' animais retirados do pasto.');abrePasto(p.id);return}
  const dm=e.target.closest('[data-estdel]');if(dm){const x=ESTQ.find(y=>y.id===dm.dataset.estdel);if(!x)return;
    if(!dm.classList.contains('armado')){armar(dm,'Confirmar');return}
    const ops=[opDel('estoque_movs',x.id,'Exclusão de movimento de estoque')];if(x.despesa&&despesas.some(d=>d.id===x.despesa))ops.push(opDel('despesas',x.despesa,'Despesa da compra'));
    await enfileira(ops);msg('Movimento apagado'+(ops.length>1?' (e a despesa da compra).':'.'));abreMovs(x.medicamento);return}
  if(e.target.id==='medEstTipo'||e.target.closest('#medEstTipo'))return;
});

/* ---------- veterinária ---------- */
let vtModo='apl',medEdit=null;
$('#vtSeg').addEventListener('click',e=>{const b=e.target.closest('[data-vt]');if(!b)return;vtModo=b.dataset.vt;for(const x of $$('#vtSeg button'))x.classList.toggle('on',x===b);renderVet()});
const mesN=m=>{const [y,mm]=m.split('-');return ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][+mm-1]+'/'+y.slice(2)};
function renderVet(){
  $('#vtApl').hidden=vtModo!=='apl';$('#vtMed').hidden=vtModo!=='med';
  const mes=hoje().slice(0,7),am=APL.filter(x=>String(x.data).startsWith(mes)),neg=MEDS.filter(m=>estoque(m.id)<=0);
  $('#vtK').innerHTML=`<div class="hl"><b>${am.length}</b><span>lançamentos neste mês</span></div><div><b>${uniq(am.map(x=>x.aid)).length}</b><span>animais tratados neste mês</span></div><div><b>${MEDS.length}</b><span>medicamentos cadastrados</span></div><div><b class="${neg.length?'neg':''}">${neg.length}</b><span>sem estoque ou negativo</span></div>`;
  if(vtModo==='apl'){
    const meses=uniq(APL.map(x=>String(x.data).slice(0,7))).reverse(),mv=$('#vtMes').value;
    $('#vtMes').innerHTML=opts(meses.map(mesN),'Todos os meses');[...$('#vtMes').options].forEach((o,i)=>{if(i)o.value=meses[i-1]});$('#vtMes').value=meses.includes(mv)?mv:'';
    const q=$('#vtQ').value.trim().toLowerCase(),m=$('#vtMes').value,t=$('#vtTipo').value;
    const L=APL.filter(x=>(!m||String(x.data).startsWith(m))&&(!t||x.tipo===t)&&(!q||[x.brinco,nomeMed(x.medicamento),x.procedimento,x.responsavel].some(v=>String(v||'').toLowerCase().includes(q)))).sort((a,b)=>String(b.data).localeCompare(String(a.data))||(b.criado||0)-(a.criado||0));
    $('#vtTab').innerHTML=L.length?`<table class="stack"><thead><tr><th>Data</th><th>Brinco</th><th>O quê</th><th class="num">Dose</th><th>Via</th><th>Responsável</th><th>Lançado por</th><th></th></tr></thead><tbody>${L.slice(0,500).map(x=>{const md=MEDS.find(y=>y.id===x.medicamento);return `<tr><td>${fD(x.data)}</td><td class="br">${esc(x.brinco)}</td><td>${x.tipo==='Medicamento'?esc(nomeMed(x.medicamento)):'<b>'+esc(x.procedimento)+'</b>'}${x.pesagem?' <span class="tag">na pesagem</span>':''}</td><td class="num">${x.dose?fQ(x.dose)+' '+esc(md?md.unidade:''):''}</td><td>${esc(x.via)}</td><td>${esc(x.responsavel)}</td><td class="mute">${esc(quem(x.criadoPor))}</td><td><div class="act so-vet_lancar"><button type="button" data-apdel="${esc(x.id)}">Apagar</button></div></td></tr>`}).join('')}</tbody></table>${L.length>500?'<p class="mute">Mostrando os 500 mais recentes. Use a busca ou o filtro de mês.</p>':''}`:'<div class="vazio"><b>Nenhum lançamento</b>'+(tem('vet_lancar')?'Toque em “+ Registrar aplicação ou procedimento”.':'')+'</div>';
    return}
  const M=ordNome(MEDS);
  $('#medTab').innerHTML=M.length?`<table class="stack"><thead><tr><th>Medicamento</th><th>Unidade</th><th class="num">Dose padrão</th><th class="num">Estoque</th><th class="num">Aplicações</th><th>Último uso</th><th></th></tr></thead><tbody>${M.map(m=>{const e=estoque(m.id),ap=APL.filter(x=>x.medicamento===m.id),u=ap.map(x=>x.data).sort().pop();
    return `<tr><td><b>${esc(m.nome)}</b>${m.principio?`<br><small class="mute">${esc(m.principio)}</small>`:''}</td><td>${esc(m.unidade)}</td><td class="num">${m.dosePadrao?fQ(m.dosePadrao):''}</td><td class="num"><b class="${e<=0?'neg':''}">${fQ(e)}</b></td><td class="num">${ap.length}</td><td>${fD(u)}</td><td><div class="act" style="flex-wrap:wrap"><button type="button" class="so-vet_lancar" data-ment="${esc(m.id)}">Entrada / ajuste</button><button type="button" data-mmov="${esc(m.id)}">Movimentos</button><button type="button" class="so-vet_lancar" data-med="${esc(m.id)}">Editar</button><button type="button" class="so-vet_lancar" data-mdel="${esc(m.id)}">Excluir</button></div></td></tr>`}).join('')}</tbody></table>`:'<div class="vazio"><b>Nenhum medicamento cadastrado</b>'+(tem('vet_lancar')?'Use o formulário acima.':'')+'</div>';
}
for(const id of ['#vtQ','#vtMes','#vtTipo'])$(id).addEventListener('input',renderVet);
$('#vtTab').addEventListener('click',async e=>{const b=e.target.closest('[data-apdel]');if(!b)return;const x=APL.find(y=>y.id===b.dataset.apdel);if(!x)return;
  if(!b.classList.contains('armado')){armar(b,'Confirmar');return}
  await enfileira(opDel('aplicacoes',x.id,'Exclusão de aplicação do '+x.brinco));msg('Lançamento apagado'+(x.medicamento?'; a dose voltou ao estoque.':'.')+(x.despesa?' A despesa ligada continua em Despesas.':''))});
function medReset(){medEdit=null;$('#medF').reset();$('#medSalvar').textContent='Cadastrar medicamento';$('#medCancelar').hidden=true;$('#medErro').textContent=''}
$('#medCancelar').addEventListener('click',medReset);
$('#medF').addEventListener('submit',async e=>{e.preventDefault();const f=e.target,o={nome:f.nome.value.trim(),principio:f.principio.value.trim(),unidade:f.unidade.value,dosePadrao:f.dosePadrao.value?+f.dosePadrao.value:'',obs:f.obs.value.trim()};
  if(!o.nome)return;if(MEDS.some(m=>m.id!==medEdit&&m.nome.toLowerCase()===o.nome.toLowerCase())){$('#medErro').textContent='Já existe um medicamento com esse nome.';return}
  await enfileira(medEdit?opUpd('medicamentos',medEdit,o,'Medicamento '+o.nome):opIns('medicamentos',o,'Medicamento '+o.nome));msg(medEdit?'Medicamento salvo.':'Medicamento '+o.nome+' cadastrado. Dê entrada no estoque em “Entrada / ajuste”.');medReset()});
$('#medTab').addEventListener('click',async e=>{
  const ed=e.target.closest('[data-med]');if(ed){const m=MEDS.find(x=>x.id===ed.dataset.med);if(!m)return;medEdit=m.id;const f=$('#medF');for(const k of ['nome','principio','unidade','dosePadrao','obs'])f[k].value=m[k]??'';$('#medSalvar').textContent='Salvar alteração';$('#medCancelar').hidden=false;mostraForm(f);return}
  const dl=e.target.closest('[data-mdel]');if(dl){const m=MEDS.find(x=>x.id===dl.dataset.mdel);if(!m)return;
    if(APL.some(x=>x.medicamento===m.id)||ESTQ.some(x=>x.medicamento===m.id)){msg(m.nome+' já tem aplicações ou movimentos de estoque e não pode ser excluído.');return}
    if(!dl.classList.contains('armado')){armar(dl,'Confirmar');return}await enfileira(opDel('medicamentos',m.id,'Exclusão de '+m.nome));msg(m.nome+' excluído.');return}
  const en=e.target.closest('[data-ment]');if(en){abreEstoque(en.dataset.ment);return}
  const mv=e.target.closest('[data-mmov]');if(mv)abreMovs(mv.dataset.mmov)});
function abreEstoque(id){const m=MEDS.find(x=>x.id===id);if(!m)return;gmCtx={med:id};
  abreGm('Estoque: '+m.nome,`Estoque atual: ${fQ(estoque(id))} ${m.unidade}`,`<form class="rform" id="medEstF"><label>Tipo<select name="tipo"><option value="Compra">Compra (entrada)</option><option value="Ajuste+">Ajuste para mais</option><option value="Ajuste-">Ajuste para menos</option><option value="Perda">Perda / vencido</option></select></label><label>Quantidade (${esc(m.unidade)}) *<input name="qtd" type="number" step="0.01" min="0" inputmode="decimal" required></label><label>Data<input name="data" type="date" value="${hoje()}" required></label><label class="so-desp_editar" id="medEstV">Valor total (R$), vira despesa<input name="valor" type="number" step="0.01" min="0" inputmode="decimal"></label><label class="full">Observação<input name="obs" placeholder="Ex.: nota fiscal, fornecedor, lote do frasco"></label><div class="racoes full"><button class="pri" type="submit">Lançar</button></div></form>`);
  const f=$('#medEstF');f.tipo.addEventListener('change',()=>{$('#medEstV').hidden=f.tipo.value!=='Compra'})}
async function salvaEstoque(f){const m=MEDS.find(x=>x.id===gmCtx.med);if(!m)return;const q=+f.qtd.value,t=f.tipo.value;if(!(q>0)){msg('Informe a quantidade.');return}
  const quantidade=t==='Compra'||t==='Ajuste+'?q:-q,motivo=t==='Compra'?'Compra':t==='Perda'?'Perda':'Ajuste',ops=[];let despesa='';
  const valor=t==='Compra'&&tem('desp_editar')?+f.valor.value:0;
  if(valor>0){const d=opIns('despesas',{data:f.data.value,tipo:'Gasto',valor,lote:'',brinco:'',categoria:'Veterinária',obs:`Veterinária: compra de ${m.nome} (${fQ(q)} ${m.unidade})`},'Despesa da compra de '+m.nome);ops.push(d);despesa=d.o.id}
  ops.push(opIns('estoque_movs',{medicamento:m.id,data:f.data.value,quantidade,motivo,despesa,obs:f.obs.value.trim()},'Estoque de '+m.nome));
  await enfileira(ops);fechaGm();msg(`${motivo} lançada: ${quantidade>0?'+':''}${fQ(quantidade)} ${m.unidade}`+(valor?' · despesa de '+fR(valor)+' lançada':''))}
function abreMovs(id){const m=MEDS.find(x=>x.id===id);if(!m)return;gmCtx={med:id};
  const L=ESTQ.filter(x=>x.medicamento===id).sort((a,b)=>String(b.data).localeCompare(String(a.data))||(b.criado||0)-(a.criado||0));
  abreGm('Movimentos: '+m.nome,`Estoque atual: ${fQ(estoque(id))} ${m.unidade}`,L.length?`<table class="stack"><thead><tr><th>Data</th><th>Motivo</th><th class="num">Quantidade</th><th>Detalhe</th><th>Por</th><th></th></tr></thead><tbody>${L.map(x=>{const ap=x.aplicacao?APL.find(y=>y.id===x.aplicacao):null,dp=x.despesa?despesas.find(d=>d.id===x.despesa):null;
    return `<tr><td>${fD(x.data)}</td><td>${esc(x.motivo)}</td><td class="num">${sg(x.quantidade,Number(x.quantidade)%1?2:0)}</td><td class="mute">${ap?'brinco '+esc(ap.brinco):''}${dp?esc(fR(dp.valor)):''}${x.obs?' '+esc(x.obs):''}</td><td class="mute">${esc(quem(x.criadoPor))}</td><td>${x.motivo!=='Aplicação'?`<div class="act so-vet_lancar"><button type="button" data-estdel="${esc(x.id)}">Apagar</button></div>`:''}</td></tr>`}).join('')}</tbody></table>`:'<p class="mute">Nenhum movimento.</p>')}

/* janela de aplicação / procedimento */
let vmTipo='Medicamento',vmAlvo='brincos',vmBrs=[];
function abreVet(pre){const f=$('#vmF');f.reset();$('#vmErro').textContent='';f.data.value=hoje();vmBrs=pre?[pre]:[];
  f.medicamento.innerHTML=optsId(ordNome(MEDS).map(m=>({id:m.id,nome:`${m.nome} (estoque ${fQ(estoque(m.id))} ${m.unidade})`})),MEDS.length?'Escolha…':'Nenhum cadastrado');
  f.lote.innerHTML=opts(uniq(ativos().map(a=>a.lote)),'Escolha o lote…');
  setSeg('#vmTipo','Medicamento');setSeg('#vmAlvo','brincos');vmTipo='Medicamento';vmAlvo='brincos';vmUi();
  $('#vm').classList.add('on');document.body.style.overflow='hidden';setTimeout(()=>f.brinco.focus(),60)}
function vmFecha(){$('#vm').classList.remove('on');if(!$('#ov').classList.contains('on'))document.body.style.overflow=''}
function setSeg(sel,v){for(const b of $$(sel+' button'))b.classList.toggle('on',b.dataset.v===v)}
function vmAnimais(){return vmAlvo==='lote'?ativos().filter(a=>a.lote===$('#vmF').lote.value):vmBrs.map(id=>animais.find(a=>a.id===id)).filter(Boolean)}
function vmUi(){const f=$('#vmF');$('#vmBr').hidden=vmAlvo!=='brincos';$('#vmLote').hidden=vmAlvo!=='lote';$('#vmMed').hidden=vmTipo!=='Medicamento';$('#vmProc').hidden=vmTipo!=='Procedimento';
  $('#vmChips').innerHTML=vmBrs.map(id=>{const a=animais.find(x=>x.id===id);return a?`<button type="button" data-rm="${esc(id)}">${esc(a.brinco)} ✕</button>`:''}).join('');
  const A=vmAnimais(),m=MEDS.find(x=>x.id===f.medicamento.value),dose=+f.dose.value;let t='';
  if(A.length){t=`<b>${A.length}</b> ${A.length===1?'animal':'animais'}`;if(vmTipo==='Medicamento'&&m&&dose>0){const tot=A.length*dose,e=estoque(m.id);t+=` · total <b>${fQ(tot)} ${esc(m.unidade)}</b> · estoque ${fQ(e)} → <b class="${e-tot<0?'neg':''}">${fQ(e-tot)}</b>`+(e-tot<0?'<br>O estoque vai ficar negativo. Confira se a compra foi lançada.':'')}}
  $('#vmRes').hidden=!t;$('#vmRes').innerHTML=t}
$('#vmTipo').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;vmTipo=b.dataset.v;setSeg('#vmTipo',vmTipo);vmUi()});
$('#vmAlvo').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;vmAlvo=b.dataset.v;setSeg('#vmAlvo',vmAlvo);vmUi()});
function vmAdd(){const f=$('#vmF');const vals=f.brinco.value.split(/[,;\s]+/).map(s=>s.trim()).filter(Boolean);const nao=[];
  for(const v of vals){const a=animais.find(x=>x.brinco.toLowerCase()===v.toLowerCase());if(!a){nao.push(v);continue}if(!vmBrs.includes(a.id))vmBrs.push(a.id)}
  f.brinco.value=nao.join(', ');$('#vmErro').textContent=nao.length?'Brinco não encontrado: '+nao.join(', '):'';vmUi()}
$('#vmF').brinco.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===','){e.preventDefault();vmAdd()}});
$('#vmF').brinco.addEventListener('change',vmAdd);
$('#vmChips').addEventListener('click',e=>{const b=e.target.closest('[data-rm]');if(!b)return;vmBrs=vmBrs.filter(x=>x!==b.dataset.rm);vmUi()});
$('#vmF').medicamento.addEventListener('change',()=>{const m=MEDS.find(x=>x.id===$('#vmF').medicamento.value);if(m&&m.dosePadrao)$('#vmF').dose.value=m.dosePadrao;vmUi()});
for(const n of ['dose','lote'])$('#vmF')[n].addEventListener('input',vmUi);
$('#vmFechar').addEventListener('click',vmFecha);
$('#vm').addEventListener('click',e=>{if(e.target.id==='vm')vmFecha()});
$('#vtNova').addEventListener('click',()=>abreVet(null));
$('#vmF').addEventListener('submit',async e=>{e.preventDefault();const f=e.target,er=$('#vmErro');if(vmAlvo==='brincos'&&f.brinco.value.trim())vmAdd();
  const A=vmAnimais();er.textContent='';
  if(!A.length){er.textContent=vmAlvo==='lote'?'Escolha um lote com animais ativos.':'Adicione pelo menos um brinco.';return}
  const med=f.medicamento.value,dose=+f.dose.value,proc=f.procedimento.value.trim();
  if(vmTipo==='Medicamento'&&(!med||!(dose>0))){er.textContent='Escolha o medicamento e a dose por animal.';return}
  if(vmTipo==='Procedimento'&&!proc){er.textContent='Informe o procedimento.';return}
  const ops=[],custo=vmTipo==='Procedimento'&&tem('desp_editar')?+f.custo.value:0;let despesa='';
  if(custo>0){const d=opIns('despesas',{data:f.data.value,tipo:'Gasto',valor:custo,lote:vmAlvo==='lote'?f.lote.value:'',brinco:A.length===1?A[0].brinco:'',categoria:'Veterinária',obs:`Veterinária: ${proc} (${A.length} ${A.length===1?'animal':'animais'})`},'Despesa: '+proc);ops.push(d);despesa=d.o.id}
  for(const a of A)ops.push(opIns('aplicacoes',{aid:a.id,data:f.data.value,tipo:vmTipo,medicamento:vmTipo==='Medicamento'?med:'',dose:vmTipo==='Medicamento'?dose:'',via:vmTipo==='Medicamento'?f.via.value:'',procedimento:vmTipo==='Procedimento'?proc:'',responsavel:f.responsavel.value.trim(),obs:f.obs.value.trim(),despesa},(vmTipo==='Medicamento'?nomeMed(med):proc)+' no '+a.brinco));
  await enfileira(ops);vmFecha();msg(`${vmTipo==='Medicamento'?nomeMed(med):proc} registrado em ${A.length} ${A.length===1?'animal':'animais'}`+(custo?' · despesa de '+fR(custo)+' lançada':'')+'.')});

/* ---------- reprodução ---------- */
const rf=$('#rf');rf.tipo.innerHTML=opts(RTIPOS);rf.resultado.innerHTML=opts(RRES);
$('#rFT').innerHTML=opts(RTIPOS,'Todos os tipos');$('#rFR').innerHTML=opts(RRES,'Todos os resultados');
function rReset(){rEdit=null;rf.reset();rf.data.value=hoje();$('#rSalvar').textContent='Registrar';$('#rCancelar').hidden=true;$('#rErro').textContent=''}
function prev(){const t=rf.tipo.value,d=rf.data.value;if(!d||!['IATF','FIV','IA','Monta natural'].includes(t))return;rf.previsao.value=addD(d,t==='FIV'?276:283)}
rf.tipo.addEventListener('change',()=>{if(!rEdit)prev();if(rf.tipo.value==='Parto')rf.resultado.value='Nascido vivo'});
rf.data.addEventListener('change',()=>{if(!rEdit)prev()});
function rRows(){const r=[];for(const x of REP){const a=animais.find(y=>y.id===x.aid);if(a)r.push({...x,brinco:a.brinco,lote:a.lote,data:x.data||''})}return r}
function renderRepro(){
  const R=rRows(),h=hoje();
  const ultimo={};for(const r of R.filter(r=>r.tipo!=='Parto'&&r.tipo!=='Diagnóstico').sort((x,y)=>x.data.localeCompare(y.data)))ultimo[r.aid]=r;
  const gest=Object.values(ultimo).filter(r=>r.resultado==='Gestante'&&!R.some(p=>p.aid===r.aid&&p.tipo==='Parto'&&p.data>=r.data));
  const prox=gest.filter(r=>r.previsao&&r.previsao>=h&&dias(h,r.previsao)<=60);
  const atras=gest.filter(r=>r.previsao&&r.previsao<h);
  const ins=Object.values(ultimo).filter(r=>r.resultado==='Gestante'||r.resultado==='Não gestante');
  const taxa=ins.length?ins.filter(r=>r.resultado==='Gestante').length/ins.length*100:null;
  $('#rKpi').innerHTML=`<div class="hl"><b>${gest.length}</b><span>vacas gestantes sem parto registrado</span></div><div><b>${prox.length}</b><span>partos previstos nos próximos 60 dias${atras.length?` · ${atras.length} já passaram da data`:''}</span></div><div><b>${taxa==null?'—':fN(taxa,0)+'%'}</b><span>taxa de prenhez (último serviço diagnosticado)</span></div><div><b>${R.filter(r=>r.tipo==='Parto').length}</b><span>partos registrados</span></div>`;
  const q=$('#rQ').value.trim().toLowerCase(),t=$('#rFT').value,rs=$('#rFR').value;
  const L=R.filter(r=>(!t||r.tipo===t)&&(!rs||r.resultado===rs)&&(!q||[r.brinco,r.touro,r.semen,r.doadora].some(v=>String(v||'').toLowerCase().includes(q)))).sort((x,y)=>y.data.localeCompare(x.data)||x.brinco.localeCompare(y.brinco,'pt-BR',{numeric:true}));
  $('#rTab').innerHTML=L.length?`<table class="stack"><thead><tr><th>Brinco</th><th>Tipo</th><th>Data</th><th>Resultado</th><th>Diagnóstico</th><th>Touro / sêmen</th><th>Previsão de parto</th><th>Observação</th><th>Lançado por</th><th></th></tr></thead><tbody>${L.map(r=>{const p=r.previsao&&r.resultado==='Gestante'&&!R.some(x=>x.aid===r.aid&&x.tipo==='Parto'&&x.data>=r.data);return `<tr><td class="br">${esc(r.brinco)}</td><td>${esc(r.tipo)}</td><td>${fD(r.data)}</td><td><span class="tag ${esc(r.resultado)}">${esc(r.resultado)}</span></td><td>${fD(r.diag)}</td><td>${esc([r.touro,r.semen,r.doadora].filter(Boolean).join(' · '))}</td><td>${p?'<b>'+fD(r.previsao)+'</b>'+(r.previsao<h?' <span class="neg">atrasado</span>':''):fD(r.previsao)}</td><td class="mute">${esc(r.obs)}</td><td class="mute">${esc(quem(r.criadoPor))}</td><td><div class="act"><button type="button" class="so-repro_lancar" data-re="${esc(r.id)}">Editar</button><button type="button" class="so-repro_excluir" data-rd="${esc(r.id)}">Apagar</button></div></td></tr>`}).join('')}</tbody></table>`:'<div class="vazio"><b>Nenhum registro</b></div>';
}
for(const id of ['#rQ','#rFT','#rFR'])$(id).addEventListener('input',renderRepro);
$('#rCancelar').addEventListener('click',rReset);
$('#rTab').addEventListener('click',async e=>{
  const ed=e.target.closest('[data-re]'),dl=e.target.closest('[data-rd]');
  if(ed){const r=REP.find(x=>x.id===ed.dataset.re),a=r&&animais.find(x=>x.id===r.aid);if(!r||!a)return;rEdit=r.id;
    rf.brinco.value=a.brinco;for(const k of ['tipo','data','resultado','diag','touro','semen','doadora','previsao','obs'])rf[k].value=r[k]||'';$('#rSalvar').textContent='Salvar alteração';$('#rCancelar').hidden=false;mostraForm(rf);return}
  if(dl){if(!dl.classList.contains('armado')){armar(dl,'Confirmar');return}
    await enfileira(opDel('repro',dl.dataset.rd,'Exclusão de registro de reprodução'));msg('Registro apagado.')}
});
rf.addEventListener('submit',async e=>{
  e.preventDefault();const br=rf.brinco.value.trim();const a=animais.find(x=>x.brinco.toLowerCase()===br.toLowerCase());
  if(!a){$('#rErro').textContent='Brinco '+br+' não está cadastrado.';return}
  const r={};for(const k of ['tipo','data','resultado','diag','touro','semen','doadora','previsao','obs'])r[k]=rf[k].value.trim();r.aid=a.id;
  const ed=rEdit;await enfileira(ed?opUpd('repro',ed,r,'Reprodução do '+a.brinco):opIns('repro',r,'Reprodução do '+a.brinco));msg(ed?'Registro alterado.':'Registro salvo.');rReset();
});

/* ---------- despesas ---------- */
const df=$('#df');
let dPer='mes',dRef=hoje().slice(0,7),dFil='',dAgr='cat',dCt=null; // dCt: conta a pagar em edição
/* cor e ícone fixos de cada categoria (a cor não muda com a posição na lista); as demais ficam em cinza */
const CATI={'Mão de obra':[1,'<circle cx="12" cy="8" r="3.500"/><path d="M5 20c.8-3.600 3.600-5.500 7-5.500s6.200 1.900 7 5.500"/>'],'Encargos e impostos':[2,'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'],'Alimentação (ração e sal)':[3,'<path d="M12 21V9"/><path d="M12 13c-4 0-6-2-6-6 4 0 6 2 6 6zM12 10c0-4 2-6 6-6 0 4-2 6-6 6z"/>'],
  'Veterinária':[4,'<path d="M10 4h4v5h5v4h-5v5h-4v-5H5V9h5z"/>'],'Pasto e arrendamento':[5,'<path d="M3 20h18M5 20c0-5-1-8-2-10M9 20c0-7 1-11 3-15M14 20c0-6 2-9 5-12"/>'],'Construção':[6,'<path d="M4 20V10l8-6 8 6v10zM10 20v-6h4v6"/>'],'Máquinas e combustível':[7,'<circle cx="7" cy="17" r="3"/><circle cx="18" cy="18" r="2"/><path d="M10 17h6M4 14V7h7l2 6h6v3"/>'],
  'Energia':[8,'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'],'Compra e frete de gado':[0,'<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>']};
const icat=(c,rec)=>{const [n,p]=rec?['r','<path d="M12 19V5M6 11l6-6 6 6"/>']:CATI[c]||[0,'<circle cx="6" cy="12" r="1.200"/><circle cx="12" cy="12" r="1.200"/><circle cx="18" cy="12" r="1.200"/>'];return `<span class="ci" style="--c:${rec?'var(--bom)':`var(--c${n})`}"><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg></span>`};
const corCat=c=>`var(--c${(CATI[c]||[0])[0]})`;
const catsDesp=()=>[...CATD.filter(c=>c!=='Outros'),...uniq([...despesas,...CONTAS,...METAS].map(d=>d.categoria)).filter(c=>!CATD.includes(c)),'Outros'];
const ehGasto=d=>d.tipo!=='Receita',somaV=L=>L.reduce((t,d)=>t+ +d.valor,0);

/* ----- formulário: gasto, receita ou conta a pagar ----- */
function dCatOpts(v){const L=catsDesp();df.categoria.innerHTML=opts(L,'Escolha…')+'<option value="__nova">+ Nova categoria…</option>';df.categoria.value=v||'';df.catNova.value='';dCatUi()}
function dCatUi(){const n=df.categoria.value==='__nova',t=df.tipo.value,g=t!=='Receita',c=t==='Conta';$('#dCatN').hidden=!n;$('#dCatT').textContent=g?'Categoria *':'Categoria (opcional)';
  $('#dCatG').innerHTML=[...catsDesp(),'__nova'].map(k=>`<button type="button" data-c="${esc(k)}" aria-pressed="${df.categoria.value===k}">${k==='__nova'?'<span class="ci" style="--c:var(--ac)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span>Nova categoria':icat(k)+esc(k)}</button>`).join('');
  $('#dDataL span').textContent=c?'Vencimento *':'Data *';$('#dBriL').hidden=c;$('#dNota').textContent=c?'A conta só entra nos gastos quando você tocar em Pagar.':'';setSeg('#dTipo',t)}
$('#dCatG').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(!b)return;const c=b.dataset.c;df.categoria.value=df.categoria.value===c&&df.tipo.value==='Receita'?'':c;$('#dErro').textContent='';dCatUi();
  if(c==='__nova')df.catNova.focus();else{const n=[...$$('#dCatG button')].find(x=>x.dataset.c===c);if(n)n.focus({preventScroll:true})}});
const faltaCat=()=>{$('#dErro').textContent='Escolha a categoria.';$('#dCatB').scrollIntoView({behavior:'smooth',block:'center'})};
/* janela para classificar de uma vez os gastos sem categoria: escolheu, salvou */
function abreSemCat(){const L=despesas.filter(d=>ehGasto(d)&&!d.categoria).sort((a,b)=>String(b.data).localeCompare(String(a.data)));if(!L.length)return;gmCtx={semcat:true};const ed=tem('desp_editar');
  abreGm('Gastos sem categoria',ed?'Escolha a categoria de cada um. Salva na hora.':'',`<div>${L.map(d=>`<div class="sc" data-id="${esc(d.id)}"><span><b>${esc(d.obs||'Sem descrição')}</b><small>${fD(d.data)}${d.lote?' · lote '+esc(d.lote):''}</small></span><span class="num">${fR(d.valor)}</span>${ed?`<select aria-label="Categoria de ${esc(d.obs)}">${opts(catsDesp(),'Escolher categoria…')}</select>`:''}</div>`).join('')}</div>${ed?'<p class="mute" style="margin:0;font-size:13px">Para criar uma categoria nova, toque no lançamento no Extrato e escolha “Nova categoria”.</p>':''}`)}
$('#gmB').addEventListener('change',async e=>{if(!gmCtx||!gmCtx.semcat)return;const l=e.target.closest('.sc'),d=l&&despesas.find(x=>x.id===l.dataset.id);if(!d||!tem('desp_editar'))return;const c=e.target.value;if(!c&&!d.categoria)return;
  await enfileira(opUpd('despesas',d.id,{categoria:c},'Categoria de "'+d.obs+'"'));l.classList.toggle('feito',!!c);
  const n=$$('#gmB .sc:not(.feito)').length;$('#gmS').textContent=n?`${n===1?'Falta 1':'Faltam '+n}. Salva na hora.`:'Tudo classificado. Pode fechar.'});
$('#dTipo').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b||b.disabled)return;df.tipo.value=b.dataset.v;dCatUi()});
function dReset(){dEdit=dCt=null;df.reset();df.tipo.value='Gasto';dCatOpts();df.data.value=hoje();$('#dExcluir').hidden=true;desarmar($('#dExcluir'),'Excluir');$('#dErro').textContent=''}
function abreDesp(tipo,reg){if(!tem('desp_editar'))return;dReset();df.tipo.value=tipo;const c=tipo==='Conta';
  if(reg){if(c)dCt=reg.id;else dEdit=reg.id;df.data.value=c?reg.vencimento:reg.data;df.obs.value=c?reg.descricao:reg.obs||'';for(const k of ['valor','lote','brinco'])df[k].value=reg[k]??''}
  dCatOpts(reg?reg.categoria:'');df.classList.toggle('edita',!!reg);df.classList.toggle('semcat',!!reg&&!reg.categoria&&tipo==='Gasto');if(df.classList.contains('semcat'))$('#dCatT').textContent='Falta a categoria: toque em uma e salve';df.scrollTop=0;$('#dm').scrollTop=0;for(const b of $$('#dTipo button'))b.disabled=!!reg&&(c?b.dataset.v!=='Conta':b.dataset.v==='Conta');
  $('#dmT').textContent=reg?(c?'Conta a pagar':'Editar lançamento'):'Novo lançamento';$('#dmS').textContent=reg&&reg.criadoPor?'Lançado por '+quem(reg.criadoPor):fazenda;
  $('#dSalvar').textContent=reg?'Salvar alteração':'Salvar';$('#dExcluir').hidden=!reg;$('#dExcluir').textContent=c?'Excluir conta':'Excluir lançamento';
  if(reg&&!c&&CONTAS.some(x=>x.despesa===reg.id))$('#dNota').textContent='Este gasto é o pagamento de uma conta. Se for excluído, a conta volta a ficar pendente.';
  $('#dm').classList.add('on');document.body.style.overflow='hidden';if(!reg)setTimeout(()=>df.valor.focus(),60)}
function dmFecha(){$('#dm').classList.remove('on');document.body.style.overflow='';dReset()}
$('#dmFechar').addEventListener('click',dmFecha);
$('#v-despesas').addEventListener('click',e=>{const b=e.target.closest('[data-novo]');if(b)abreDesp(b.dataset.novo)});
$('#dExcluir').addEventListener('click',async()=>{const b=$('#dExcluir');if(!b.classList.contains('armado')){armar(b,'Toque de novo para excluir');return}
  if(dCt)await enfileira(opDel('contas',dCt,'Exclusão de conta a pagar'));else if(dEdit)await enfileira(opDel('despesas',dEdit,'Exclusão de despesa'));else return;
  msg(dCt?'Conta excluída.':'Lançamento excluído.');dmFecha()});
df.addEventListener('submit',async e=>{
  e.preventDefault();const t=df.tipo.value,v=Number(df.valor.value),tx=k=>df[k].value.trim();
  if(!(v>0)){$('#dErro').textContent='Informe um valor.';return}
  if(!tx('obs')){$('#dErro').textContent='Informe a descrição.';return}
  let c=df.categoria.value;if(c==='__nova'){const n=df.catNova.value.trim().replace(/\s+/g,' ');if(!n){$('#dErro').textContent='Informe o nome da nova categoria.';return}c=catsDesp().find(x=>reduz(x)===reduz(n))||n}
  if(!c&&t!=='Receita'){faltaCat();return}
  if(t==='Conta'){const d={descricao:tx('obs'),valor:v,vencimento:df.data.value,categoria:c,lote:tx('lote')},id=dCt;
    await enfileira(id?opUpd('contas',id,d,'Conta "'+d.descricao+'"'):opIns('contas',{...d,despesa:''},'Conta "'+d.descricao+'"'));msg(id?'Conta alterada.':'Conta a pagar salva.')}
  else{const d={data:df.data.value,tipo:t,lote:tx('lote'),brinco:tx('brinco'),obs:tx('obs'),valor:v,categoria:c},id=dEdit;
    await enfileira(id?opUpd('despesas',id,d,(t==='Receita'?'Receita "':'Despesa "')+d.obs+'"'):opIns('despesas',d,(t==='Receita'?'Receita "':'Despesa "')+d.obs+'"'));msg(id?'Lançamento alterado.':'Lançamento salvo.');
    if(!id&&dPer!=='tudo'){dRef=d.data.slice(0,7);renderDesp()}}
  dmFecha()});

/* ----- tela ----- */
const dNoPer=(d,per,ref)=>per==='tudo'||String(d.data).startsWith(per==='ano'?ref.slice(0,4):ref);
/* período anterior; no mês (ou ano) em andamento compara só até o mesmo dia, para não comparar parte com inteiro */
function dComp(){if(dPer==='tudo')return null;const h=hoje(),atual=dPer==='mes'?dRef===h.slice(0,7):dRef.slice(0,4)===h.slice(0,4),
    ref=dPer==='mes'?mesAdd(dRef,-1):(+dRef.slice(0,4)-1)+dRef.slice(4),lim=dPer==='mes'?h.slice(8):h.slice(5),parte=d=>dPer==='mes'?String(d.data).slice(8,10):String(d.data).slice(5,10);
  const nm=dPer==='mes'?mesN(ref).slice(0,3):ref.slice(0,4);
  return {A:despesas.filter(d=>dNoPer(d,dPer,ref)&&(!atual||parte(d)<=lim)),B:despesas.filter(d=>dNoPer(d,dPer,dRef)&&(!atual||parte(d)<=lim)),txt:atual?(dPer==='mes'?`1 a ${+h.slice(8)} de ${nm}`:`${nm} até ${fD(h).slice(0,5)}`):nm}}
const varia=(b,a)=>{if(!a)return b?'<span class="var">novo</span>':'';const p=(b-a)/a*100;if(Math.abs(p)<.5)return '<span class="var">igual</span>';return `<span class="var ${p>0?'mais':'menos'}">${p>0?'▲':'▼'} ${fN(Math.abs(p))}%</span>`};
const venc=c=>{const n=dias(hoje(),c.vencimento);return n<0?`<small class="neg">Venceu há ${-n} ${n===-1?'dia':'dias'} (${fD(c.vencimento).slice(0,5)})</small>`:n===0?'<small class="neg">Vence hoje</small>':n===1?'<small class="neg">Vence amanhã</small>':`<small${n<=AVISO_CONTA?' class="neg"':''}>Vence em ${n} dias (${fD(c.vencimento)})</small>`};
function renderDesp(){
  const h=hoje(),mA=h.slice(0,7),L0=despesas.filter(d=>dNoPer(d,dPer,dRef)),G=L0.filter(ehGasto),R=L0.filter(d=>!ehGasto(d)),tg=somaV(G),tr=somaV(R),cp=dComp(),ed=tem('desp_editar');
  $('#dTit').textContent=dPer==='mes'?`${MESES[+dRef.slice(5)-1]} ${dRef.slice(0,4)}`:dPer==='ano'?dRef.slice(0,4):'Todo o período';$('#dAnt').style.visibility=$('#dProx').style.visibility=dPer==='tudo'?'hidden':'';
  // resumo
  const nA=ativos().length,ab=contasAb(),gMes={};for(const d of despesas.filter(ehGasto)){const m=String(d.data).slice(0,7);gMes[m]=(gMes[m]||0)+ +d.valor}
  const nm=Object.keys(gMes).length,med=nm?somaV(despesas.filter(ehGasto))/nm:0,s=tr-tg,gb=cp?somaV(cp.B.filter(ehGasto)):0,ga=cp?somaV(cp.A.filter(ehGasto)):0;
  $('#dRes').innerHTML=`<div class="sal"><span>Saldo ${dPer==='mes'?'do mês':dPer==='ano'?'do ano':'geral'}</span><b>${s<0?'− ':''}${fR(Math.abs(s))}</b><div class="es"><div class="e"><span>▲ Receitas</span><b>${fR(tr)}</b></div><div class="s"><span>▼ Gastos</span><b>${fR(tg)}</b></div></div></div>`+
    (cp?`<div><span>Variação dos gastos</span><b>${ga?`${gb>=ga?'+':'−'} ${fR(Math.abs(gb-ga))}`:'—'}</b><small>${ga?varia(gb,ga)+` ante ${fR(ga)} (${cp.txt})`:`sem gastos em ${cp.txt}`}</small></div>`:`<div><span>Lançamentos</span><b>${fN(L0.length)}</b><small>${fN(G.length)} gastos · ${fN(R.length)} receitas</small></div>`)+
    `<div><span>Gasto por cabeça</span><b>${nA?fR(tg/nA):'—'}</b><small>${fN(nA)} animais ativos hoje</small></div>`+
    `<div><span>Média de gastos por mês</span><b>${fR(med)}</b><small>${nm} ${nm===1?'mês com gastos':'meses com gastos'}</small></div>`;
  // categorias ou lotes
  const ch=d=>dAgr==='cat'?d.categoria||SEMC:d.lote||'Geral (sem lote)',junta=L=>{const o={};for(const d of L)(o[ch(d)]=o[ch(d)]||[]).push(d);return o},g=junta(G),gB=cp?junta(cp.B.filter(ehGasto)):{},gA=cp?junta(cp.A.filter(ehGasto)):{};
  const metas=dAgr==='cat'&&dPer==='mes'?Object.fromEntries(METAS.map(m=>[m.categoria,+m.valor])):{};
  const ks=[...new Set([...Object.keys(g),...Object.keys(metas)])].map(k=>[k,somaV(g[k]||[]),(g[k]||[]).length]).sort((a,b)=>b[1]-a[1]),mx=Math.max(1,...ks.map(k=>k[1]));
  const ord=dAgr==='cat'?[...CATD,...ks.map(k=>k[0]).filter(k=>!CATD.includes(k))]:[];
  $('#dFita').hidden=dAgr!=='cat'||!tg;$('#dFita').style.display=$('#dFita').hidden?'none':'';$('#dFita').innerHTML=ord.map(c=>[c,(ks.find(k=>k[0]===c)||[])[1]]).filter(x=>x[1]).map(([c,v])=>`<i style="flex:${v};background:${corCat(c)}" title="${esc(c)}: ${fR(v)} (${fN(v/tg*100)}%)"></i>`).join('');
  $('#dCats').innerHTML=ks.length?ks.map(([k,v,n])=>{const mt=metas[k],pm=mt?v/mt*100:0,vr=cp?varia(somaV(gB[k]||[]),somaV(gA[k]||[])):'';
    return `<button type="button" class="dci" data-k="${esc(k)}" style="--c:${dAgr==='cat'?corCat(k):'var(--gr)'}">${dAgr==='cat'?icat(k):`<span class="ci"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M5 20V9l7-5 7 5v11"/></svg></span>`}<span class="nm">${esc(k)}<small>${n} ${n===1?'lançamento':'lançamentos'}</small></span><span class="vl">${fR(v)}<small>${tg?fN(v/tg*100)+'%':''} ${vr}</small></span><span class="tr"><i style="width:${mt?Math.min(100,pm):v/mx*100}%${mt&&pm>100?';background:var(--erro)':''}"></i></span>${mt?`<span class="mt ${pm>100?'neg':''}">${pm>100?`⚠ Passou ${fR(v-mt)} da meta de ${fR(mt)}`:`${fN(pm)}% da meta de ${fR(mt)} · restam ${fR(mt-v)}`}</span>`:''}</button>`}).join('')+(cp?`<p class="chnota">▲ ▼ comparado a ${cp.txt}.${dPer==='mes'?'':' '+(temCM?'As metas aparecem na visão por mês.':'')+''}</p>`:''):'<div class="vazio"><b>Nenhum gasto</b>Nada lançado neste período.</div>';
  // contas a pagar
  document.body.classList.toggle('sem-cm',!temCM);
  $('#dContas').innerHTML=`<div class="cxh"><h3>Contas a pagar</h3>${ab.length?`<b class="num">${fR(somaV(ab))}</b>`:''}</div>`+(ab.length?ab.map(c=>`<div class="lk" data-id="${esc(c.id)}">${icat(c.categoria)}<button type="button" class="cor" ${ed?'':'disabled'} data-ct="1"><b>${esc(c.descricao)}</b>${venc(c)}</button><span class="num">${fR(c.valor)}</span>${ed?'<button type="button" class="pg1" data-pg="1">Pagar</button>':''}</div>`).join(''):`<p class="mute" style="margin:0;font-size:14px">Nenhuma conta pendente.${ed?' Toque em “+ Conta a pagar” para ser avisado antes do vencimento.':''}</p>`);
  // mês a mês: 12 meses até o período escolhido
  const fim=dPer==="mes"?(dRef>mA||mesAdd(dRef,11)<mA?dRef:mA):dPer==='ano'?dRef.slice(0,4)+'-12':mA,M=Array.from({length:12},(_,i)=>mesAdd(fim,i-11)),rM={};for(const d of despesas)if(!ehGasto(d)){const m=String(d.data).slice(0,7);rM[m]=(rM[m]||0)+ +d.valor}
  const tR=M.some(m=>rM[m]);$('#dLeg').innerHTML=tR?'<i style="background:var(--gr2)"></i>receitas<i style="background:var(--gr)"></i>gastos':'gastos · 12 meses';
  grafico($('#dGraf'),{tipo:'coluna',semRot:tR,vazio:'Nada lançado nestes 12 meses.',f:v=>v>=1000?fN(v/1000,1)+' mil':fN(v),fy:v=>v>=1000?fN(v/1000)+' mil':fN(v),d:M.map(m=>({r:m,v:gMes[m]||null,v2:tR?rM[m]||null:null,tip:'Gastos: '+fR(gMes[m]||0)+(tR?'<br>Receitas: '+fR(rM[m]||0):'')}))});
  // extrato
  const cv=$('#dCat').value,cl=[...catsDesp().filter(c=>L0.some(d=>d.categoria===c)),...(G.some(d=>!d.categoria)?[SEMC]:[])];$('#dCat').innerHTML=opts(cl,'Todas as categorias');$('#dCat').value=cl.includes(cv)?cv:'';
  const q=reduz($('#dQ').value),ct=$('#dCat').value;setSeg('#dFil',dFil);
  const L=L0.filter(d=>(!dFil||(dFil==='Receita')===!ehGasto(d))&&(!ct||(ct===SEMC?!d.categoria&&ehGasto(d):d.categoria===ct))&&(!q||[d.obs,d.lote,d.brinco,d.categoria].some(v=>reduz(v).includes(q)))).sort((a,b)=>String(b.data).localeCompare(String(a.data))||(b.criado||0)-(a.criado||0));
  const porDia={};for(const d of L)(porDia[d.data]=porDia[d.data]||[]).push(d);const sinal=v=>(v<0?'− ':v>0?'+ ':'')+fR(Math.abs(v)),liq=L=>L.reduce((t,d)=>t+(ehGasto(d)?-1:1)*d.valor,0),tag=ed?'button':'div';
  $('#dTab').innerHTML=L.length?Object.entries(porDia).map(([d,I])=>{const [y,m,k]=d.split('-').map(Number);return `<div class="dia"><span>${d===h?'Hoje':d===addD(h,-1)?'Ontem':DIAS[new Date(y,m-1,k).getDay()]}, ${fD(d)}</span><span class="num">${sinal(liq(I))}</span></div>`+I.map(d=>`<${tag} ${ed?'type="button"':''} class="lx" data-id="${esc(d.id)}">${icat(d.categoria,!ehGasto(d))}<span><b>${esc(d.obs||'Sem descrição')}</b>${d.categoria||!ehGasto(d)?`<small>${esc(d.categoria||'Receita')}</small>`:`<span class="tag Pendente">Sem categoria${ed?' · toque para escolher':''}</span>`}<small>${[d.lote&&'lote '+d.lote,d.brinco&&'brinco '+d.brinco,d.criadoPor&&'por '+quem(d.criadoPor)].filter(Boolean).map(t=>' · '+esc(t)).join('')}</small></span><span class="num ${ehGasto(d)?'':'pos'}">${ehGasto(d)?'−':'+'} ${fR(d.valor)}</span></${tag}>`).join('')}).join('')+`<div class="dia" style="border:0"><span>${L.length} ${L.length===1?'lançamento':'lançamentos'}</span><span class="num">${sinal(liq(L))}</span></div>`:'<div class="vazio"><b>Nenhum lançamento</b>Mude o período ou os filtros.</div>';
}
for(const id of ['#dQ','#dCat'])$(id).addEventListener('input',renderDesp);
const dAnda=n=>{dRef=mesAdd(dRef,dPer==='ano'?12*n:n);renderDesp()};
$('#dAnt').addEventListener('click',()=>dAnda(-1));$('#dProx').addEventListener('click',()=>dAnda(1));
for(const [id,f] of [['#dPer',v=>{dPer=v}],['#dFil',v=>{dFil=v}],['#dAgr',v=>{dAgr=v}]])$(id).addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;setSeg(id,b.dataset.v);f(b.dataset.v);renderDesp()});
$('#dCats').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;const k=b.dataset.k;dFil='Gasto';
  if(dAgr==='cat'){$('#dQ').value='';$('#dCat').value=k}else{$('#dCat').value='';$('#dQ').value=k.startsWith('Geral (')?'':k}renderDesp();$('#dExt').scrollIntoView({behavior:'smooth',block:'start'})});
$('#dTab').addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(!b)return;const d=despesas.find(x=>x.id===b.dataset.id);if(d)abreDesp(ehGasto(d)?'Gasto':'Receita',d)});
$('#dContas').addEventListener('click',e=>{const l=e.target.closest('[data-id]');if(!l||!tem('desp_editar'))return;const c=CONTAS.find(x=>x.id===l.dataset.id);if(!c)return;
  if(e.target.closest('[data-ct]')){abreDesp('Conta',c);return}
  if(!e.target.closest('[data-pg]'))return;gmCtx={pagar:c.id};
  abreGm('Pagar conta',c.descricao,`<form id="pgF" class="pform"><div class="g2"><label>Valor pago (R$) *<input name="valor" type="number" step="0.01" min="0.01" inputmode="decimal" required value="${esc(c.valor)}"></label><label>Data do pagamento *<input name="data" type="date" required value="${hoje()}"></label></div><p class="mute" style="margin:0;font-size:13px">Ao confirmar, o pagamento entra nos gastos em ${esc(c.categoria)}.</p><button type="submit" class="pri">Confirmar pagamento</button></form>`)});
/* metas: limite de gasto por mês, igual em todos os meses */
$('#dMetas').addEventListener('click',()=>{if(!tem('desp_editar'))return;gmCtx={metas:true};const mA=hoje().slice(0,7),G=despesas.filter(ehGasto),nm=Math.max(1,new Set(G.map(d=>String(d.data).slice(0,7))).size);
  abreGm('Metas de gasto','Limite por mês em cada categoria. Deixe em branco para não ter meta.',`<form id="mtF" class="pform">${catsDesp().map(c=>{const m=METAS.find(x=>x.categoria===c),t=somaV(G.filter(d=>d.categoria===c));return `<label class="mtl"><span>${esc(c)}<small>${t?'média de '+fR(t/nm)+' por mês':'sem gastos até agora'}</small></span><input type="number" step="0.01" min="0" inputmode="decimal" placeholder="sem meta" data-c="${esc(c)}" value="${m?esc(m.valor):''}"></label>`}).join('')}<button type="submit" class="pri">Salvar metas</button></form>`)});
$('#gmB').addEventListener('submit',async e=>{
  if(e.target.id==='pgF'){e.preventDefault();const f=e.target,c=CONTAS.find(x=>x.id===gmCtx.pagar);if(!c||c.despesa){fechaGm();msg('Esta conta já foi paga.');return}const v=+f.valor.value,d=f.data.value;if(!(v>0)||!d)return;fechaGm();
    await enfileira(opRpc('pagar_conta',{p_id:c.id,p_despesa:uid(),p_data:d,p_valor:v},'Pagamento de "'+c.descricao+'"'));msg('Pagamento lançado nos gastos.')}
  else if(e.target.id==='mtF'){e.preventDefault();const ops=[];for(const i of e.target.querySelectorAll('[data-c]')){const c=i.dataset.c,v=+i.value,m=METAS.find(x=>x.categoria===c);
      if(v>0&&!m)ops.push(opIns('metas',{categoria:c,valor:v},'Meta de '+c));else if(m&&!(v>0))ops.push(opDel('metas',m.id,'Meta de '+c));else if(m&&v!==+m.valor)ops.push(opUpd('metas',m.id,{valor:v},'Meta de '+c))}
    fechaGm();if(ops.length)await enfileira(ops);msg(ops.length?'Metas salvas.':'Nada mudou nas metas.')}});

/* ---------- pendências: número vermelho em cima das abas (some quando a pendência é resolvida) ---------- */
const AVISO_CONTA=3; // dias antes do vencimento para a conta entrar no aviso
const semNivel=()=>perfis.filter(p=>!p.dono&&!acessosAll.some(x=>x.usuario===p.id));
const contasAb=()=>CONTAS.filter(c=>!c.despesa).sort((a,b)=>String(a.vencimento).localeCompare(String(b.vencimento)));
const partosAtr=()=>{const R=rRows(),h=hoje(),u={};for(const r of R.filter(r=>r.tipo!=='Parto'&&r.tipo!=='Diagnóstico').sort((x,y)=>x.data.localeCompare(y.data)))u[r.aid]=r;
  return Object.values(u).filter(r=>r.resultado==='Gestante'&&r.previsao&&r.previsao<h&&!R.some(p=>p.aid===r.aid&&p.tipo==='Parto'&&p.data>=r.data))};
/* cada item: [quantidade, texto, ação ao tocar] */
function pendencias(){const h=hoje(),P={},pl=(n,a,b)=>n+' '+(n===1?a:b);
  const g={};for(const a of ativos())(g[a.lote||'']=g[a.lote||'']||[]).push(a);
  const lt=[];let sp=0;for(const [k,L] of Object.entries(g)){let u='';for(const a of L)if(a._.ult>u)u=a._.ult;
    if(!u||dias(u,h)>ATRASO)lt.push(k||'(sem lote)');if(u)sp+=L.filter(a=>!a._.n).length}
  P.pesagem=[[lt.length,pl(lt.length,'lote','lotes')+` há mais de ${ATRASO} dias sem pesar: `+lt.join(', '),'lote'],[sp,pl(sp,'animal ativo','animais ativos')+' sem nenhuma pesagem','semp']];
  if(podeDesp()){const c=contasAb(),v=c.filter(x=>x.vencimento<h).length,q=c.filter(x=>x.vencimento>=h&&dias(h,x.vencimento)<=AVISO_CONTA).length,s=despesas.filter(d=>d.tipo!=='Receita'&&!d.categoria).length;
    P.despesas=[[v,pl(v,'conta vencida','contas vencidas'),'contas'],[q,pl(q,'conta vence','contas vencem')+` até ${fD(addD(h,AVISO_CONTA)).slice(0,5)}`,'contas'],[s,pl(s,'lançamento','lançamentos')+' sem categoria','semcat']]}
  if(tem('repro_ver')){const n=partosAtr().length;P.reproducao=[[n,pl(n,'parto atrasado','partos atrasados')+' (a previsão já passou)','']]}
  if(tem('vet_ver')){const n=MEDS.filter(m=>estoque(m.id)<=0);P.vet=[[n.length,pl(n.length,'medicamento','medicamentos')+' sem estoque: '+n.map(m=>m.nome).join(', '),'med']]}
  if(tem('acessos')){const n=semNivel().length;P.acessos=[[n,pl(n,'pessoa aguardando','pessoas aguardando')+' liberação','']]}
  for(const k in P)P[k]=P[k].filter(x=>x[0]>0);return P}
function selo(el,n,txt){let b=el.querySelector('.selo');if(!n){if(b)b.remove();el.removeAttribute('title');return}
  if(!b){b=document.createElement('span');b.className='selo';el.appendChild(b)}
  b.innerHTML=`<span aria-hidden="true">${n>99?'99+':n}</span><span class="so-leitor">, ${n} ${n===1?'pendência':'pendências'}</span>`;el.title=txt}
function renderPend(){if(!fazId)return;const P=pendencias(),soma=L=>(L||[]).reduce((t,x)=>t+x[0],0);
  for(const a of $$('#tabs a,#bottom a')){const L=P[a.dataset.t];selo(a,soma(L),(L||[]).map(x=>x[1]).join('\n'))}
  const fora=['vet','reproducao','despesas','acessos'],n=fora.reduce((t,k)=>t+soma(P[k]),0);
  selo($('#maisBtn'),n,'Pendências nas outras abas');selo($('#menuBtn'),n+soma(P.pesagem),'Pendências');
  for(const el of $$('.pend')){const L=P[el.dataset.p]||[];el.hidden=!L.length;el.innerHTML=L.map(([,t,k])=>k?`<button type="button" data-k="${k}"><i></i><span>${esc(t)}</span><b aria-hidden="true">›</b></button>`:`<div><i></i><span>${esc(t)}</span></div>`).join('')}}
document.addEventListener('click',e=>{const b=e.target.closest('.pend [data-k]');if(!b)return;const k=b.dataset.k;
  if(k==='semp')listaAnimais('Sem pesagem','Animais ativos sem nenhuma pesagem registrada',ativos().filter(a=>!a._.n).sort((x,y)=>x.brinco.localeCompare(y.brinco,'pt-BR',{numeric:true})),['Entrada',a=>fD(a.entrada)||'—']);
  else if(k==='lote'){const P=lotePerf().filter(x=>x.dd==null||x.dd>ATRASO);if(P[0]){pLotePend=P[0].k;renderPesagem()}}
  else if(k==='med')$('#vtSeg [data-vt=med]').click();
  else if(k==='contas')$('#dContas').scrollIntoView({behavior:'smooth',block:'center'});
  else if(k==='semcat')abreSemCat()});

/* ---------- resumo ---------- */
function tabela(rows,keyT){
  return `<table class="stack dens"><thead><tr><th>${keyT}</th><th class="num">Animais</th><th class="num">Peso total</th><th class="num">Peso médio</th><th class="num">GMD geral</th><th class="num">GMD recente</th></tr></thead><tbody>${rows.map(([k,s])=>`<tr><td><b>${esc(k||'(sem)')}</b></td><td class="num">${s.n}</td><td class="num">${fN(s.peso)} kg</td><td class="num">${fN(s.medio,1)} kg</td><td class="num">${s.gmd==null?'—':sg(s.gmd,3)}</td><td class="num">${s.gmdR==null?'—':sg(s.gmdR,3)}</td></tr>`).join('')}</tbody></table>`;
}
function grupo(f){const A=ativos(),g={};for(const a of A)(g[f(a)]=g[f(a)]||[]).push(a);return Object.entries(g).map(([k,l])=>[k,stats(l)]).sort((a,b)=>b[1].n-a[1].n)}
function renderResumo(){
  const A=ativos(),s=stats(A),np=animais.reduce((t,a)=>t+a._.n,0),gt=despesas.filter(d=>d.tipo!=='Receita').reduce((t,d)=>t+ +d.valor,0);
  const fe=A.filter(a=>a.sexo==='Fêmea').length;
  $('#sKpi').innerHTML=`<div class="hl"><b>${s.n}</b><span>animais ativos · ${fe} fêmeas, ${s.n-fe} machos</span></div><div><b>${fN(s.peso)} kg</b><span>peso atual total</span></div><div><b>${fN(s.medio,1)} kg</b><span>peso médio atual</span></div><div><b>${s.gmd==null?'—':fN(s.gmd,3)}</b><span>GMD médio (kg/dia) · ${s.ng} animais</span></div><div><b>${fN(np)}</b><span>pesagens registradas</span></div>`+(podeDesp()?`<div><b>${fR(gt)}</b><span>total de gastos</span></div>`:'');
  $('#sLote').innerHTML=tabela(grupo(a=>a.lote),'Lote')+'<h3 style="margin-top:22px">Por pasto</h3>'+tabela(grupo(a=>nomePasto(a.pasto)),'Pasto');
  $('#sCat').innerHTML=tabela(grupo(a=>a.categoria),'Categoria');
  $('#sDono').innerHTML=tabela(grupo(a=>a.origem),'Dono');
}

/* ---------- painel ---------- */
const DIAS=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'],MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function ultimaPes(){let u='';for(const p of PES)if(p.data>u)u=p.data;return u}
const ATRASO=30; // passou deste número de dias sem pesar, o lote entra nos avisos (Painel e aba Pesagem)
function listaAnimais(tit,sub,L,col){gmCtx={lista:true};
  abreGm(tit,sub,L.length?`<table class="stack"><thead><tr><th>Brinco</th><th>Lote</th><th class="num">Peso atual</th><th class="num">${col[0]}</th></tr></thead><tbody>${L.map(a=>`<tr data-aid="${esc(a.id)}" style="cursor:pointer"><td><b class="br">${esc(a.brinco)}</b></td><td>${esc(a.lote||'(sem lote)')}</td><td class="num">${a._.n?fN(a._.peso,a._.peso%1?1:0)+' kg':'—'}</td><td class="num">${col[1](a)}</td></tr>`).join('')}</tbody></table>`:'<p class="mute">Nenhum animal.</p>')}
$('#gmB').addEventListener('click',e=>{if(!gmCtx||!gmCtx.lista)return;const r=e.target.closest('[data-aid]');if(!r)return;const a=animais.find(x=>x.id===r.dataset.aid);fechaGm();if(a)abrir(a)});
function lotePerf(){const g={};for(const a of ativos())(g[a.lote||'']=g[a.lote||'']||[]).push(a);
  const D={};if(podeDesp())for(const x of despesas)if(x.tipo!=='Receita'&&x.lote)D[x.lote]=(D[x.lote]||0)+ +x.valor;
  return Object.entries(g).map(([k,L])=>{const s=stats(L),R=L.filter(a=>a._.gmdR!=null);let u='';for(const a of L)if(a._.ult>u)u=a._.ult;
    return {k,L,...s,gmdR:R.length?R.reduce((t,a)=>t+a._.gmdR,0)/R.length:null,nr:R.length,ult:u,dd:u?dias(u,hoje()):null,ua:s.peso/450,gasto:D[k]||0}})}
/* gráficos do Painel (SVG) */
const reduz=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const mesAdd=(m,n)=>{const [y,k]=m.split('-').map(Number),d=new Date(Date.UTC(y,k-1+n,1));return d.toISOString().slice(0,7)};
const ultMeses=n=>{const m=hoje().slice(0,7);return Array.from({length:n},(_,i)=>mesAdd(m,i-n+1))};
/* peso médio e GMD de cada mês. O ganho entre duas pesagens é repartido pelos dias entre elas, então um intervalo longo conta em todos os meses que ele cobre. */
function evolucao(L){const P={},G={};
  for(const a of L){const ps=a._.ps,ult={};for(const p of ps)ult[p.data.slice(0,7)]=+p.peso;
    for(const m in ult){const x=P[m]=P[m]||{t:0,n:0};x.t+=ult[m];x.n++}
    for(let i=1;i<ps.length;i++){const d0=ps[i-1].data,d1=ps[i].data,d=dias(d0,d1);if(d<=0)continue;const tx=(ps[i].peso-ps[i-1].peso)/d;
      for(let m=addD(d0,1).slice(0,7);m<=d1.slice(0,7);m=mesAdd(m,1)){const ini=m+'-01'>d0?m+'-01':addD(d0,1),prox=mesAdd(m,1)+'-01',fim=addD(prox,-1)<d1?addD(prox,-1):d1,k=dias(ini,fim)+1;if(k<=0)continue;
        const x=G[m]=G[m]||{g:0,d:0,s:new Set()};x.g+=tx*k;x.d+=k;x.s.add(a.id)}}}
  return {peso:m=>P[m]?{v:P[m].t/P[m].n,n:P[m].n}:null,gmd:m=>G[m]?{v:G[m].g/G[m].d,n:G[m].s.size}:null}}
function escala(mn,mx,n=4){if(mn===mx){mn-=1;mx+=1}const bruto=(mx-mn)/n,e=10**Math.floor(Math.log10(bruto)),f=bruto/e,p=(f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*e,a=Math.floor(mn/p+1e-9)*p,t=[];for(let v=a;v<=mx+p*.999;v+=p){t.push(+v.toFixed(6));if(v>=mx)break}return t}
/* o: tipo 'linha' | 'coluna'; d: [{r:'2026-12', v, v2, tip}]; f: formato do rótulo; fy: formato do eixo; div: cor por sinal */
function grafico(el,o){const D=o.d,W=el.clientWidth,H=el.clientHeight;if(!W)return;
  const vs=D.flatMap(x=>[x.v,x.v2]).filter(v=>v!=null);if(!vs.length){el.innerHTML=`<div class="vz">${o.vazio}</div>`;return}
  let mn=Math.min(...vs),mx=Math.max(...vs);if(o.tipo==='coluna'){mn=Math.min(0,mn);mx=Math.max(0,mx)}else{const g=(mx-mn)*.15||10;mn=Math.max(0,mn-g);mx+=g}
  const T=escala(mn,mx),y0=T[0],y1=T[T.length-1],l=Math.max(...T.map(t=>o.fy(t).length))*6.4+10,rg=6,tp=18,bt=22,w=(W-l-rg)/D.length,Y=v=>tp+(y1-v)/(y1-y0)*(H-tp-bt),X=i=>l+w*(i+.5);
  let h=T.map(t=>`<line class="${t===0&&y0<0?'z':'g'}" x1="${l}" x2="${W-rg}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${l-8}" y="${Y(t)+4}" text-anchor="end">${o.fy(t)}</text>`).join('');
  const passo=Math.ceil(34/w);h+=D.map((x,i)=>(D.length-1-i)%passo?'':`<text x="${X(i)}" y="${H-4}" text-anchor="middle">${mesN(x.r).slice(0,3)}${x.r.slice(5)==='01'||(i<passo&&D.length>12)?'/'+x.r.slice(2,4):''}</text>`).join('');
  h+=`<line class="cur" y1="${tp}" y2="${H-bt}"/>`;
  const com=D.map((x,i)=>[x,i]).filter(([x])=>x.v!=null);
  if(o.tipo==='linha'){h+=`<polyline points="${com.map(([x,i])=>X(i)+','+Y(x.v)).join(' ')}" fill="none" stroke="var(--gr)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`+com.map(([x,i])=>`<circle cx="${X(i)}" cy="${Y(x.v)}" r="4.5" fill="var(--gr)" stroke="var(--panel)" stroke-width="2"/>`).join('')}
  else{const dois=D.some(x=>x.v2),bw=Math.min(24,w*(dois?.38:.62)),col=(x,v,c)=>{if(!v)return '';const a=Y(0),b=Y(v),hh=Math.max(1.5,Math.abs(a-b)),q=Math.min(4,hh,bw/2),s=v>0?-1:1;return `<path d="M${x} ${a}v${s*(hh-q)}q0 ${s*q} ${q} ${s*q}h${bw-2*q}q${q} 0 ${q} ${-s*q}v${-s*(hh-q)}z" fill="${c}"/>`};
    h+=D.map((x,i)=>(dois?col(X(i)-bw-1,x.v2,'var(--gr2)'):'')+col(dois?X(i)+1:X(i)-bw/2,x.v,o.div?(x.v<0?'var(--erro)':'var(--bom)'):'var(--gr)')).join('')}
  const u=com[com.length-1];if(u&&!o.semRot){const [x,i]=u,t=o.f(x.v),lx=Math.min(W-rg-t.length*3.4,Math.max(l+t.length*3.4,X(i)));h+=`<text class="v" x="${lx}" y="${x.v<0?Y(x.v)+15:Y(o.tipo==='coluna'?Math.max(...D.slice(-3).map(q=>Math.max(q.v||0,q.v2||0))):x.v)-9}" text-anchor="middle">${t}</text>`}
  h+=D.map((x,i)=>`<rect class="hit" data-i="${i}" tabindex="${x.v==null&&!x.v2?-1:0}" x="${l+w*i}" y="${tp}" width="${w}" height="${H-tp-bt}" role="img" aria-label="${esc(mesN(x.r)+': '+x.tip.replace(/<[^>]+>/g,' '))}"/>`).join('');
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H}">${h}</svg><div class="tip"></div>`;
  const tip=el.querySelector('.tip'),cur=el.querySelector('.cur'),mostra=e=>{const b=e.target.closest('.hit');if(!b)return;const i=+b.dataset.i,x=D[i];tip.innerHTML=`<b>${mesN(x.r)}</b>${x.tip}`;tip.style.opacity=1;cur.style.opacity=.7;cur.setAttribute('x1',X(i));cur.setAttribute('x2',X(i));
    const tw=tip.offsetWidth;tip.style.left=Math.max(0,Math.min(W-tw,X(i)+(X(i)>W/2?-tw-10:10)))+'px'},some=()=>{tip.style.opacity=0;cur.style.opacity=0};
  el.onpointermove=el.onpointerdown=mostra;el.onfocusin=mostra;el.onpointerleave=e=>{if(e.pointerType==='mouse')some()};el.onfocusout=some}
function faisca(D,cor){const v=D.filter(x=>x!=null);if(v.length<2)return '';const mn=Math.min(...v),mx=Math.max(...v),n=D.length-1,p=D.map((x,i)=>x==null?null:[i/n*196+2,30-(x-mn)/((mx-mn)||1)*26]).filter(Boolean),u=p[p.length-1];
  return `<svg class="sp" viewBox="0 0 200 34" preserveAspectRatio="none" aria-hidden="true"><path d="M${p[0][0]} 34L${p.map(q=>q.join(' ')).join('L')}L${u[0]} 34z" fill="${cor}" opacity=".12"/><polyline points="${p.map(q=>q.join(',')).join(' ')}" fill="none" stroke="${cor}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`}
let evMeses=12,coModo='categoria',deModo='12',dpModo='cat',gaModo='menor';
const IC={reb:'<path d="M4 5c1 2 2.500 3 4.500 3h7c2 0 3.500-1 4.500-3M7 8c0 6 1.500 12 5 12s5-6 5-12"/><path d="M10 16h4"/>',peso:'<path d="M5 20h14l-2-11H7z"/><circle cx="12" cy="6" r="2.500"/>',gmd:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',dia:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>',gas:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',par:'<path d="M12 21s-7-4.600-7-10a4 4 0 0 1 7-2.600A4 4 0 0 1 19 11c0 5.400-7 10-7 10z"/>'};
const fR0=v=>'R$ '+fN(v);
function renderPainel(){
  const d=new Date(),h=hoje(),u=ultimaPes(),A=ativos(),s=stats(A),fe=A.filter(a=>a.sexo==='Fêmea').length,ma=A.length-fe;
  $('#pSub').textContent=DIAS[d.getDay()]+', '+fD(h)+(u?` · última pesagem em ${fD(u)} (${dias(u,h)===0?'hoje':dias(u,h)===1?'ontem':'há '+dias(u,h)+' dias'})`:' · nenhuma pesagem registrada');
  const R=A.filter(a=>a._.gmdR!=null),gR=R.length?R.reduce((t,a)=>t+a._.gmdR,0)/R.length:null;
  const emDia=A.filter(a=>a._.ult&&dias(a._.ult,h)<=ATRASO).length,pct=A.length?emDia/A.length*100:0;
  const Rp=rRows(),ult={};for(const r of Rp.filter(r=>r.tipo!=='Parto'&&r.tipo!=='Diagnóstico').sort((x,y)=>x.data.localeCompare(y.data)))ult[r.aid]=r;
  const gest=Object.values(ult).filter(r=>r.resultado==='Gestante'&&!Rp.some(p=>p.aid===r.aid&&p.tipo==='Parto'&&p.data>=r.data));
  const prox=gest.filter(r=>r.previsao&&r.previsao>=h&&dias(h,r.previsao)<=60),atr=gest.filter(r=>r.previsao&&r.previsao<h);
  const mes=h.slice(0,7),mAnt=mesAdd(mes,-1),gasto=m=>despesas.filter(x=>x.tipo!=='Receita'&&String(x.data).startsWith(m)).reduce((t,x)=>t+ +x.valor,0);
  const ev=evolucao(A),M12=ultMeses(12);
  const kp=(ir,ic,rot,val,sub,extra='',cls='')=>`<a class="kp ${cls}" href="#${ir}"><span class="kh"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[ic]}</svg><span class="rot">${rot}</span></span><b>${val}</b><span class="sub">${sub}</span>${extra}</a>`;
  $('#pKpis').innerHTML=
    kp('rebanho','reb','Rebanho ativo',`${fN(s.n)}<small>cabeças</small>`,`${fN(fe)} fêmeas · ${fN(ma)} machos`,s.n?`<div class="sx"><i style="flex:${fe}"></i><i style="flex:${ma}"></i></div>`:'','hero')+
    kp('resumo','peso','Peso vivo',`${fN(s.peso/1000,1)}<small>t</small>`,`média ${fN(s.medio,1)} kg · ${fN(s.peso/450,0)} UA`,faisca(M12.map(m=>(ev.peso(m)||{}).v),'var(--gr)'))+
    kp('resumo','gmd','GMD recente',gR==null?'—':`${fN(gR,3)}<small>kg/dia</small>`,`${R.length} animais · geral ${s.gmd==null?'—':fN(s.gmd,3)}`,faisca(M12.map(m=>(ev.gmd(m)||{}).v),'var(--bom)'))+
    kp('pesagem','dia','Pesagem em dia',`${fN(pct,0)}<small>%</small>`,`${emDia} de ${A.length} pesados em ${ATRASO} dias`,`<div class="bar2"><i style="width:${pct}%;background:${pct>=80?'var(--bom)':pct>=50?'var(--feno)':'var(--erro)'}"></i></div>`)+
    (podeDesp()?kp('despesas','gas','Gastos no mês',fR0(gasto(mes)),`${mesN(mAnt).slice(0,3)}: ${fR0(gasto(mAnt))}`,faisca(M12.map(m=>gasto(m)),'var(--gr)')):tem('repro_ver')?kp('reproducao','par','Partos em 60 dias',fN(prox.length),atr.length?`<span class="neg">${atr.length} atrasado(s)</span>`:'nenhum atrasado'):'');
  // desempenho por lote
  const P=lotePerf().sort((x,y)=>(y.gmdR??-99)-(x.gmdR??-99)),mx=Math.max(.01,...P.map(x=>Math.abs(x.gmdR||0)));
  const dot=dd=>dd==null?'d-er':dd<=30?'d-ok':dd<=ATRASO?'d-av':'d-er';
  $('#pLotes').innerHTML=P.length?`<table class="dl"><thead><tr><th>Lote</th><th class="num">Animais</th><th class="num">Peso médio</th><th class="num opc">Peso total</th><th>GMD recente</th><th class="num opc">GMD geral</th><th>Última pesagem</th>${podeDesp()?'<th class="num opc">Gastos do lote</th>':''}</tr></thead><tbody>${P.map((x,i)=>`<tr data-lote="${esc(x.k)}"><td><span class="rk${i<1&&x.gmdR!=null?' top':''}">${x.gmdR!=null?i+1:'–'}</span><b>${esc(x.k||'(sem lote)')}</b></td><td class="num">${x.n}</td><td class="num">${fN(x.medio,1)} kg</td><td class="num opc">${fN(x.peso/1000,1)} t</td><td>${x.gmdR==null?'<span class="mute">sem 2 pesagens</span>':`<div class="gbar"><span class="tr"><i style="width:${Math.abs(x.gmdR)/mx*100}%;background:${x.gmdR>=0?'var(--bom)':'var(--erro)'}"></i></span><span class="num ${x.gmdR>=0?'pos':'neg'}">${fN(x.gmdR,3)}</span></div>`}</td><td class="num opc">${x.gmd==null?'—':fN(x.gmd,3)}</td><td><span class="dias"><i class="${dot(x.dd)}"></i>${x.ult?`${fD(x.ult)} <span class="mute">(${x.dd} d)</span>`:'nunca'}</span></td>${podeDesp()?`<td class="num opc">${x.gasto?fR(x.gasto):'—'}</td>`:''}</tr>`).join('')}</tbody></table><div class="lcards">${P.map((x,i)=>`<button type="button" class="lc" data-lote="${esc(x.k)}"><span class="rk${i<1&&x.gmdR!=null?' top':''}">${x.gmdR!=null?i+1:'–'}</span><span><b>${esc(x.k||'(sem lote)')}</b><small>${x.n} cab · ${fN(x.medio,0)} kg méd. · <span class="dias"><i class="${dot(x.dd)}"></i>${x.ult?x.dd+' d sem pesar':'nunca pesado'}</span></small></span><span class="num">${x.gmdR==null?'<small class="mute">—</small>':`<b class="${x.gmdR>=0?'pos':'neg'}">${fN(x.gmdR,3)}</b><small>kg/dia</small>`}</span></button>`).join('')}</div>`:'<p class="mute">Nenhum animal ativo.</p>';
  // pontos de atenção
  const al=[],lotesAtr=P.filter(x=>x.dd==null||x.dd>ATRASO),perd=A.filter(a=>a._.gmdR!=null&&a._.gmdR<0).sort((x,y)=>x._.gmdR-y._.gmdR),semP=A.filter(a=>!a._.n);
  if(lotesAtr.length)al.push(['er','!',`${lotesAtr.length} ${lotesAtr.length===1?'lote':'lotes'} sem pesar há mais de ${ATRASO} dias`,lotesAtr.map(x=>`${x.k||'(sem lote)'} (${x.dd==null?'nunca':x.dd+' d'})`).join(' · '),'atr',lotesAtr[0].k]);
  if(perd.length)al.push(['er','▼',`${perd.length} ${perd.length===1?'animal perdeu':'animais perderam'} peso na última pesagem`,'Toque para ver a lista e conferir','perd']);
  if(semP.length)al.push(['av','?',`${semP.length} ${semP.length===1?'animal ativo':'animais ativos'} sem nenhuma pesagem`,'Toque para ver a lista','semp']);
  if(atr.length)al.push(['er','⏱',`${atr.length} ${atr.length===1?'parto atrasado':'partos atrasados'}`,'Previsão de parto já passou','rep']);
  if(prox.length)al.push(['in','♥',`${prox.length} ${prox.length===1?'parto previsto':'partos previstos'} nos próximos 60 dias`,'Veja a aba Reprodução','rep']);
  const neg=MEDS.filter(m=>estoque(m.id)<=0);if(neg.length)al.push(['av','℞',`${neg.length} ${neg.length===1?'medicamento sem estoque':'medicamentos sem estoque'}`,neg.slice(0,4).map(m=>m.nome).join(', ')+(neg.length>4?'…':''),'med']);
  $('#pAlertas').innerHTML=al.length?al.map(([c,i,t,sub,k,x])=>`<button type="button" class="al" data-al="${k}" data-x="${esc(x||'')}"><span class="ic ${c}">${i}</span><span><b>${esc(t)}</b><small>${esc(sub)}</small></span><span class="seta">›</span></button>`).join(''):`<div class="al"><span class="ic ok">✓</span><span><b>Tudo em dia</b><small>Nenhum ponto de atenção no momento.</small></span><span></span></div>`;
  renderGanho();renderEvo();renderComp();if(podeDesp())renderDesPainel();renderPl();
}
function renderGanho(){const pi=ativos().filter(a=>a._.gmdR!=null).sort((x,y)=>(x._.gmdR-y._.gmdR)*(gaModo==='menor'?1:-1)).slice(0,5);
  $('#pPiores').innerHTML=pi.length?pi.map(a=>`<button type="button" class="pr" data-aid="${esc(a.id)}"><span class="br">${esc(a.brinco)}</span><span><small>${esc(a.lote||'(sem lote)')} · ${fN(a._.peso,a._.peso%1?1:0)} kg</small><small>${sg(a._.gR,1)} kg em ${a._.dR} dias</small></span><span class="num ${a._.gmdR>=0?'pos':'neg'}"><b>${fN(a._.gmdR,3)}</b></span></button>`).join(''):'<p class="mute" style="margin:0">Nenhum animal com duas pesagens.</p>'}
function renderEvo(){const el=$('#evLote'),lotes=uniq(ativos().map(a=>a.lote)),v=el.value;el.innerHTML=opts(lotes,'Todos os lotes');el.value=lotes.includes(v)?v:'';
  const L=ativos().filter(a=>!el.value||a.lote===el.value),ev=evolucao(L),M=ultMeses(evMeses),an=n=>n+(n===1?' animal':' animais');
  const vazio=t=>`Sem ${t} nos últimos ${evMeses} meses.`;
  grafico($('#evPeso'),{tipo:'linha',vazio:vazio('pesagens'),f:v=>fN(v,0)+' kg',fy:v=>fN(v),d:M.map(m=>{const x=ev.peso(m);return {r:m,v:x?x.v:null,tip:x?`${fN(x.v,1)} kg · ${an(x.n)}`:'sem pesagem'}})});
  grafico($('#evGmd'),{tipo:'coluna',div:true,vazio:vazio('duas pesagens do mesmo animal'),f:v=>fN(v,3),fy:v=>fN(v,v%1?(Math.abs(v*10%1)>1e-6?2:1):0),d:M.map(m=>{const x=ev.gmd(m);return {r:m,v:x?x.v:null,tip:x?`${fN(x.v,3)} kg/dia · ${an(x.n)}`:'sem dados'}})});
  $('#evNota').textContent='Conta os animais ativos'+(el.value?' que hoje estão no lote '+el.value:'')+'. O grupo pesado muda de um mês para outro, e isso também mexe na média de peso. No GMD, o ganho entre duas pesagens é dividido pelos dias entre elas.';
  $('#evTab').innerHTML=`<table><thead><tr><th>Mês</th><th class="num">Pesados</th><th class="num">Peso médio</th><th class="num">GMD</th></tr></thead><tbody>${M.filter(m=>ev.peso(m)||ev.gmd(m)).reverse().map(m=>{const p=ev.peso(m),g=ev.gmd(m);return `<tr><td>${mesN(m)}</td><td class="num">${p?p.n:'—'}</td><td class="num">${p?fN(p.v,1)+' kg':'—'}</td><td class="num">${g?sg(g.v,3):'—'}</td></tr>`}).join('')}</tbody></table>`}
const faixa=a=>{const p=a._.peso;if(!p)return 'Sem peso';const k=Math.min(5,Math.max(1,Math.floor(p/100)));return k===1?'Até 200 kg':k===5?'500 kg ou mais':`${k}00 a ${k}99 kg`};
const FX=['Até 200 kg','200 a 299 kg','300 a 399 kg','400 a 499 kg','500 kg ou mais','Sem peso'];
const coChave=(a,modo)=>modo==='peso'?faixa(a):a[modo]||'Não informado';
function renderComp(){comp('#coBar',coModo);comp('#coPeso','peso')}
function comp(id,modo){const A=ativos(),g={};for(const a of A)(g[coChave(a,modo)]=g[coChave(a,modo)]||[]).push(a);
  let E=Object.entries(g);E.sort(modo==='peso'?(x,y)=>FX.indexOf(x[0])-FX.indexOf(y[0]):(x,y)=>(x[0]==='Não informado')-(y[0]==='Não informado')||y[1].length-x[1].length);
  const mx=Math.max(1,...E.map(e=>e[1].length));
  $(id).innerHTML=E.length?E.map(([k,L])=>{const pc=L.length/A.length*100;return `<button type="button" data-k="${esc(k)}" title="Peso médio ${fN(stats(L).medio,1)} kg"><span class="nm">${esc(k)}</span><span class="vl">${fN(L.length)}<small>${pc<1?'<1':fN(pc)}%</small></span><span class="tr"><i style="width:${L.length/mx*100}%"></i></span></button>`}).join(''):'<p class="mute">Nenhum animal ativo.</p>'}
for(const id of ['#coBar','#coPeso'])$(id).addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;const L=ativos().filter(a=>coChave(a,id==='#coPeso'?'peso':coModo)===b.dataset.k).sort((x,y)=>x.brinco.localeCompare(y.brinco,'pt-BR',{numeric:true}));
  listaAnimais(b.dataset.k,`${L.length} ${L.length===1?'animal ativo':'animais ativos'} · peso médio ${fN(stats(L).medio,1)} kg`,L,['GMD recente',a=>a._.gmdR==null?'—':sg(a._.gmdR,3)])});
function renderDesPainel(){const G=despesas.filter(x=>x.tipo!=='Receita'&&x.data),M=ultMeses(12),mes=hoje().slice(0,7),pm={};for(const x of G){const m=String(x.data).slice(0,7);pm[m]=(pm[m]||0)+ +x.valor}
  const per=deModo==='mes'?[mes]:M,P=G.filter(x=>per.includes(String(x.data).slice(0,7))),tot=P.reduce((t,x)=>t+ +x.valor,0),n=ativos().length,com=per.filter(m=>pm[m]).length;
  const lot=P.filter(x=>x.lote).reduce((t,x)=>t+ +x.valor,0);
  $('#deK').innerHTML=[[fR(tot),deModo==='mes'?'gasto neste mês':'gasto em 12 meses'],[n?fR(tot/n):'—','por cabeça'],deModo==='mes'?[fR(pm[mesAdd(mes,-1)]||0),'no mês passado']:[com?fR(tot/com):'—',`média mensal (${com} ${com===1?'mês':'meses'})`],[fR(lot),'ligado a um lote']].map(([b,t])=>`<div><b>${b}</b><span>${t}</span></div>`).join('');
  const ant=M.some(m=>pm[mesAdd(m,-12)]);
  $('#deLeg').innerHTML=ant?'<i style="background:var(--gr)"></i>no ano<i style="background:var(--gr2)"></i>um ano antes':'últimos 12 meses';
  grafico($('#deMes'),{tipo:'coluna',vazio:'Nenhum gasto lançado nos últimos 12 meses.',f:v=>v>=1000?fN(v/1000,1)+' mil':fN(v),fy:v=>v>=1000?fN(v/1000)+' mil':fN(v),d:M.map(m=>({r:m,v:pm[m]||null,v2:ant?pm[mesAdd(m,-12)]||null:null,tip:fR(pm[m]||0)+(ant?`<br>${mesN(mesAdd(m,-12))}: ${fR(pm[mesAdd(m,-12)]||0)}`:'')}))});
  const g={};for(const x of P){const nm=dpModo==='cat'?x.categoria||SEMC:x.obs||'Sem descrição',k=reduz(nm),y=g[k]=g[k]||{nm,t:0,n:0};y.t+= +x.valor;y.n++}
  const T=Object.values(g).sort((a,b)=>b.t-a.t),corte=T.length>6?5:6,top=T.slice(0,corte),rs=T.slice(corte);if(rs.length)top.push({nm:dpModo==='cat'?`Demais (${rs.length} categorias)`:`Demais (${rs.length} descrições)`,t:rs.reduce((t,x)=>t+x.t,0),n:0});
  const mx=Math.max(1,...top.map(x=>x.t));
  $('#deTop').innerHTML=top.length?top.map(x=>`<div class="hl"><span class="nm" title="${esc(x.nm)}">${esc(x.nm)}</span><span class="vl">${fR(x.t)}<small>${fN(x.t/tot*100)}%</small></span><span class="tr"><i style="width:${x.t/mx*100}%${x.n?'':';background:var(--gr2)'}"></i></span></div>`).join(''):'<p class="mute">Nenhum gasto neste período.</p>'}
const segP=(id,f)=>$(id).addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;setSeg(id,b.dataset.v);f(b.dataset.v)});
segP('#evSeg',v=>{evMeses=+v;renderEvo()});segP('#coSeg',v=>{coModo=v;renderComp()});segP('#deSeg',v=>{deModo=v;renderDesPainel()});segP('#dpSeg',v=>{dpModo=v;renderDesPainel()});segP('#gaSeg',v=>{gaModo=v;renderGanho()});
$('#evLote').addEventListener('change',renderEvo);
$('#pqPesar').addEventListener('click',()=>abrePesagem({}));
$('#pqDesp').addEventListener('click',()=>{location.hash='despesas';abreDesp('Gasto')});
let rzT=0,rzW=innerWidth;window.addEventListener('resize',()=>{if(innerWidth===rzW)return;rzW=innerWidth;clearTimeout(rzT);rzT=setTimeout(()=>{if(tab==='painel'&&fazId){renderEvo();if(podeDesp())renderDesPainel()}else if(tab==='despesas'&&fazId)renderDesp()},150)});
$('#pLotes').addEventListener('click',e=>{const r=e.target.closest('[data-lote]');if(!r)return;$('#fLote').value=r.dataset.lote;$('#fSt').value='Ativo';location.hash='rebanho'});
$('#pPiores').addEventListener('click',e=>{const b=e.target.closest('[data-aid]');if(b)abrir(animais.find(a=>a.id===b.dataset.aid))});
$('#pAlertas').addEventListener('click',e=>{const b=e.target.closest('[data-al]');if(!b)return;const k=b.dataset.al,A=ativos();
  if(k==='perd')listaAnimais('Perderam peso','Última pesagem menor que a anterior',A.filter(a=>a._.gmdR!=null&&a._.gmdR<0).sort((x,y)=>x._.gmdR-y._.gmdR),['GMD recente',a=>`<span class="neg">${fN(a._.gmdR,3)}</span> <span class="mute">(${fN(a._.gR,1)} kg em ${a._.dR} d)</span>`]);
  else if(k==='semp')listaAnimais('Sem pesagem','Animais ativos sem nenhuma pesagem registrada',A.filter(a=>!a._.n).sort((x,y)=>x.brinco.localeCompare(y.brinco,'pt-BR',{numeric:true})),['Entrada',a=>fD(a.entrada)||'—']);
  else if(k==='atr'){pLotePend=b.dataset.x;location.hash='pesagem'}
  else if(k==='rep')location.hash='reproducao';
  else if(k==='med')location.hash='vet'});
function renderPl(){
  const lotes=uniq(ativos().map(a=>a.lote)),sl=$('#plLote'),v=sl.value;
  sl.innerHTML=opts(lotes);sl.value=lotes.includes(v)?v:(lotes[0]||'');
  const u=ultimaPes();$('#plUlt').textContent=u?`Última pesagem do rebanho: ${fD(u)}`:'Nenhuma pesagem registrada ainda.';
  const L=ativos().filter(a=>a.lote===sl.value);let ul='';for(const a of L)if(a._.ult>ul)ul=a._.ult;
  const rec=ul?L.filter(a=>a._.ult===ul).length:0;
  $('#plN').textContent=L.length;$('#plN').title='animais ativos neste lote';
  $('#plBar').style.width=(L.length?rec/L.length*100:0)+'%';
  $('#plA').textContent=ul?`${rec} pesados em ${fD(ul)}`:'Nenhum animal pesado';$('#plB').textContent=ul?`${L.length-rec} não pesados nessa data`:'';
}
$('#plLote').addEventListener('change',renderPl);
$('#plIr').addEventListener('click',()=>{const l=$('#plLote').value;location.hash='pesagem';$('#pLote').value=l;$('#pData').value=hoje();renderPesagem()});

/* ---------- busca e menu ---------- */
const bRes=$('#buscaRes');
function buscar(){const q=$('#busca').value.trim().toLowerCase();if(!q){bRes.classList.remove('on');return}
  const L=animais.filter(a=>a.brinco.toLowerCase().includes(q)).sort((x,y)=>(y.brinco.toLowerCase().startsWith(q)-x.brinco.toLowerCase().startsWith(q))||x.brinco.localeCompare(y.brinco,'pt-BR',{numeric:true})).slice(0,8);
  bRes.innerHTML=L.length?L.map(a=>`<button type="button" data-id="${esc(a.id)}"><b>${esc(a.brinco)}</b><span class="mute">${esc([a.lote,nomePasto(a.pasto),a.status].filter(Boolean).join(' · '))}</span></button>`).join(''):'<div class="mute" style="padding:10px 12px">Nenhum animal com esse brinco</div>';bRes.classList.add('on')}
$('#busca').addEventListener('input',buscar);
$('#busca').addEventListener('keydown',e=>{if(e.key==='Enter'){const b=bRes.querySelector('[data-id]');if(b)b.click()}if(e.key==='Escape')bRes.classList.remove('on')});
bRes.addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(!b)return;const a=animais.find(x=>x.id===b.dataset.id);$('#busca').value='';bRes.classList.remove('on');if(a)abrir(a)});
document.addEventListener('click',e=>{if(!e.target.closest('.busca'))bRes.classList.remove('on')});
function fechaMenu(){$('#side').classList.remove('on');$('#fundo').classList.remove('on')}
function abreMenu(){$('#side').classList.add('on');$('#fundo').classList.add('on')}
$('#menuBtn').addEventListener('click',abreMenu);$('#maisBtn').addEventListener('click',abreMenu);
/* ordenar a lista do Rebanho no celular (lá o cabeçalho da tabela fica escondido) */
$('#fOrd').innerHTML=COLS.flatMap(([k,t])=>k==='status'?[]:[[k,1,t+' (crescente)'],[k,-1,t+' (decrescente)']]).map(([k,d,t])=>`<option value="${k}|${d}">Ordenar: ${t}</option>`).join('');
$('#fOrd').addEventListener('change',e=>{const [k,d]=e.target.value.split('|');sortK=k;sortD=+d;renderRebanho()});
$('#fundo').addEventListener('click',fechaMenu);

/* ---------- abas e render ---------- */
const TABS=['painel','rebanho','pesagem','lotes','vet','reproducao','despesas','resumo','acessos','historico','fazendas'];
function rota(){tab=TABS.includes(location.hash.slice(1))?location.hash.slice(1):'painel';
  const pd={painel:'painel',resumo:'painel',despesas:'desp_ver',vet:'vet_ver',reproducao:'repro_ver',acessos:'acessos',historico:'hist_ver'}[tab];
  if((pd&&!tem(pd))||(tab==='fazendas'&&!podeFaz()))tab=tem('painel')?'painel':'rebanho';
  fechaMenu();for(const t of TABS)$('#v-'+t).classList.toggle('on',t===tab);for(const a of $$('nav a'))a.classList.toggle('on',a.dataset.t===tab);renderTab(true)}
function renderTab(force){({acessos:renderAcessos,painel:renderPainel,rebanho:renderRebanho,pesagem:renderPesagem,lotes:renderLotes,vet:renderVet,reproducao:renderRepro,despesas:renderDesp,resumo:renderResumo,
  historico:()=>{if(force)carregaHist(true)},fazendas:()=>renderFazendas(force)})[tab]()}
function renderAll(){if(!fazId)return;renderHead();renderPend();renderTab(false);if(cur&&$('#ov').classList.contains('on'))renderFicha();
  if($('#pm').classList.contains('on')){const a=pmAnimal();if(a&&document.activeElement!==$('#pmF').peso)pmCalc()}
  if($('#vm').classList.contains('on'))vmUi()}
window.addEventListener('hashchange',rota);
$('#fSt').innerHTML=opts(ST,'Todas as situações');$('#fSt').value='Ativo';
$('#fa').status.innerHTML=opts(ST);
dReset();rReset();

/* ---------- exportar Excel ---------- */
function loadXLSX(){return window.XLSX?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)})}
$('#xls').addEventListener('click',async()=>{
  const b=$('#xls');b.disabled=true;b.textContent='Gerando…';
  try{
    await loadXLSX();const X=window.XLSX,wb=X.utils.book_new(),add=(n,rows)=>X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(rows),n);
    const A=ativos(),s=stats(A),ord=animais.slice().sort((x,y)=>x.brinco.localeCompare(y.brinco,'pt-BR',{numeric:true})),br=id=>(animais.find(a=>a.id===id)||{}).brinco||'';
    add('Resumo',[['RELATÓRIO BOV CONTROL',''],['Gerado em',new Date().toLocaleString('pt-BR')],['Fazenda',fazenda],['Animais ativos',s.n],['Peso atual total (kg)',s.peso],['Peso médio atual (kg)',s.medio],['GMD médio (kg/dia)',s.gmd??0],['Total de pesagens',animais.reduce((t,a)=>t+a._.n,0)],...(podeDesp()?[['Total de gastos (R$)',despesas.filter(d=>d.tipo!=='Receita').reduce((t,d)=>t+ +d.valor,0)]]:[])]);
    add('Animais',[['Brinco','Status','Categoria','Sexo','Raça','Nº da mãe','Nome/nº do pai','Data de nascimento','Data de entrada','Fazenda','Lote','Pasto','Peso de entrada (kg)','Peso atual (kg)','Ganho (kg)','GMD (kg/dia)','Última pesagem','Valor de compra (R$)','Origem/Dono','Observações','Data de venda','Valor de venda (R$)','Cadastrado por'],...ord.map(a=>[a.brinco,a.status,a.categoria,a.sexo,a.raca,a.mae,a.pai,a.nascimento,a.entrada,fazenda,a.lote,nomePasto(a.pasto),a.pesoEntrada,a._.peso,a._.ganho,a._.gmd??0,a._.ult,a.valorCompra,a.origem,a.obs,a.dataVenda,a.valorVenda,quem(a.criadoPor)])]);
    const P=[['Brinco','Data da pesagem','Peso (kg)','Ganho desde a pesagem anterior (kg)','GMD do intervalo (kg/dia)','Observação','Lançado por']];for(const a of ord)a._.ps.forEach((p,i)=>{const pr=a._.ps[i-1],d=pr?dias(pr.data,p.data):0;P.push([a.brinco,p.data,+p.peso,pr?p.peso-pr.peso:'',pr&&d?(p.peso-pr.peso)/d:'',p.obs,quem(p.criadoPor)])});add('Pesagens',P);
    const M=[['Brinco','Data','Fazenda anterior','Lote anterior','Nova fazenda','Novo lote','Observação','Lançado por']];for(const a of ord)for(const m of (byM[a.id]||[]).slice().sort((x,y)=>String(x.data).localeCompare(String(y.data))))M.push([a.brinco,m.data,m.fazDe||fazenda,m.de,m.fazPara||fazenda,m.para,m.obs,quem(m.criadoPor)]);add('Movimentações',M);
    add('Lotes',[['Lote','Animais ativos','Peso médio (kg)','GMD médio (kg/dia)','Observação'],...lotesNomes().map(n=>{const st=stats(ativos().filter(a=>a.lote===n)),l=LOTES.find(x=>x.nome===n);return [n,st.n,st.medio,st.gmd??'',l?l.obs:'']})]);
    add('Pastos',[['Pasto','Área (ha)','Forrageira','Animais ativos','UA','Lotação (UA/ha)','Situação','Observação'],...ordNome(PASTOS).map(p=>{const i=pastoInfo(p);return [p.nome,p.areaHa,p.forrageira,i.L.length,i.ua,i.lot??'',i.st.t,p.obs]})]);
    add('Mov. de pasto',[['Brinco','Data','Pasto anterior','Novo pasto','Observação','Lançado por'],...PMOV.slice().sort((x,y)=>String(x.data).localeCompare(String(y.data))).map(m=>[br(m.aid),m.data,nomePasto(m.pastoDe),nomePasto(m.pastoPara),m.obs,quem(m.criadoPor)])]);
    add('Veterinária',[['Data','Brinco','Tipo','Medicamento','Procedimento','Dose','Unidade','Via','Responsável','Observação','Lançado por'],...APL.slice().sort((x,y)=>String(x.data).localeCompare(String(y.data))).map(x=>{const m=MEDS.find(y=>y.id===x.medicamento);return [x.data,br(x.aid),x.tipo,m?m.nome:'',x.procedimento,x.dose,m?m.unidade:'',x.via,x.responsavel,x.obs,quem(x.criadoPor)]})]);
    add('Estoque',[['Medicamento','Princípio ativo','Unidade','Estoque atual'],...ordNome(MEDS).map(m=>[m.nome,m.principio,m.unidade,estoque(m.id)]),[],['Data','Medicamento','Motivo','Quantidade','Brinco (aplicação)','Observação','Lançado por'],...ESTQ.slice().sort((x,y)=>String(x.data).localeCompare(String(y.data))).map(x=>{const ap=x.aplicacao&&APL.find(y=>y.id===x.aplicacao);return [x.data,nomeMed(x.medicamento),x.motivo,+x.quantidade,ap?br(ap.aid):'',x.obs,quem(x.criadoPor)]})]);
    if(podeDesp())add('Despesas',[['Data','Tipo','Categoria','Valor','Fazenda','Lote','Brinco','Observação','Lançado por'],...despesas.slice().sort((a,b)=>String(a.data).localeCompare(String(b.data))).map(d=>[d.data,d.tipo,d.categoria,+d.valor,fazenda,d.lote,d.brinco,d.obs,quem(d.criadoPor)])]);
    if(podeDesp()){add('Contas a pagar',[['Vencimento','Descrição','Categoria','Lote','Valor','Situação','Pago em','Valor pago'],...CONTAS.slice().sort((a,b)=>String(a.vencimento).localeCompare(String(b.vencimento))).map(c=>{const d=c.despesa&&despesas.find(x=>x.id===c.despesa);return [c.vencimento,c.descricao,c.categoria,c.lote,+c.valor,c.despesa?'Paga':c.vencimento<hoje()?'Vencida':'Pendente',d?d.data:'',d?+d.valor:'']})]);
      add('Metas de gasto',[['Categoria','Limite por mês'],...METAS.map(m=>[m.categoria,+m.valor])])}
    add('Reprodução',[['Brinco','Tipo','Data','Resultado','Data do diagnóstico','Touro','Sêmen','Doadora','Previsão de parto','Observação','Lançado por'],...rRows().sort((a,b)=>a.data.localeCompare(b.data)).map(r=>[r.brinco,r.tipo,r.data,r.resultado,r.diag,r.touro,r.semen,r.doadora,r.previsao,r.obs,quem(r.criadoPor)])]);
    const buf=X.write(wb,{bookType:'xlsx',type:'array'});
    const nome=`Relatorio-${(fazenda||'Fazenda').replace(/[^\wÀ-ÿ -]/g,'').replace(/ +/g,'-')}-${hoje()}.xlsx`,u=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),ln=document.createElement('a');
    ln.href=u;ln.download=nome;document.body.appendChild(ln);ln.click();ln.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);msg('Relatório exportado.');
  }catch(e){msg('Não foi possível gerar o Excel.'+(semRede?' Sem internet, ele só funciona se já foi gerado uma vez neste aparelho.':''))}
  finally{b.disabled=false;b.textContent='Exportar Excel'}
});

/* ---------- histórico de alterações ---------- */
const TLAB={animais:'Animal',pesagens:'Pesagem',movs:'Movimentação de lote',repro:'Reprodução',despesas:'Despesa',contas:'Conta a pagar',metas:'Meta de gasto',lotes:'Lote',pastos:'Pasto',pasto_movs:'Movimentação de pasto',medicamentos:'Medicamento',aplicacoes:'Veterinária',estoque_movs:'Estoque',fazendas:'Fazenda',acessos:'Acesso'};
const CLAB={descricao:'Descrição',vencimento:'Vencimento',despesa:'Pagamento',brinco:'Brinco',status:'Situação',categoria:'Categoria',sexo:'Sexo',raca:'Raça',mae:'Mãe',pai:'Pai',nascimento:'Nascimento',entrada:'Entrada',lote:'Lote',pasto:'Pasto',peso_entrada:'Peso de entrada',valor_compra:'Valor de compra',origem:'Origem/Dono',obs:'Observação',data_venda:'Data de venda',valor_venda:'Valor de venda',fazenda:'Fazenda',data:'Data',peso:'Peso',tipo:'Tipo',resultado:'Resultado',diag:'Diagnóstico',touro:'Touro',semen:'Sêmen',doadora:'Doadora',previsao:'Previsão de parto',valor:'Valor',nome:'Nome',area_ha:'Área (ha)',forrageira:'Forrageira',medicamento:'Medicamento',dose:'Dose',via:'Via',procedimento:'Procedimento',responsavel:'Responsável',quantidade:'Quantidade',motivo:'Motivo',principio:'Princípio ativo',unidade:'Unidade',dose_padrao:'Dose padrão',nivel:'Nível',municipio:'Município',lote_de:'Lote anterior',lote_para:'Novo lote',pasto_de:'Pasto anterior',pasto_para:'Novo pasto',faz_de:'Fazenda anterior',faz_para:'Nova fazenda',usuario:'Pessoa',carencia_dias:'Carência (dias)'};
const OCULTOS=['id','criado_em','atualizado_em','criado_por','animal','aplicacao','despesa','pesagem'];
const ACAO={insert:'Criou',update:'Alterou',delete:'Excluiu'};
function fmtV(k,v){if(v==null||v==='')return 'vazio';
  if(['pasto','pasto_de','pasto_para'].includes(k))return nomePasto(v)||'(pasto removido)';
  if(k==='medicamento')return nomeMed(v);if(k==='fazenda')return nomeFaz(v)||'outra fazenda';if(k==='usuario')return quem(v);
  if(['valor','valor_compra','valor_venda'].includes(k))return fR(v);if(k==='nivel')return NIV[v]||v;
  if(/^\d{4}-\d{2}-\d{2}$/.test(String(v)))return fD(v);if(typeof v==='number')return fN(v,v%1?2:0);return String(v)}
function descHist(h){const r=h.depois||h.antes||{},aid=r.animal||(h.tabela==='animais'?h.registro:null),a=aid?animais.find(x=>x.id===aid):null,br=r.brinco||(a&&a.brinco)||'';
  let d=TLAB[h.tabela]||h.tabela;
  if(h.tabela==='pesagens'&&r.peso!=null)d+=` de ${fN(r.peso,r.peso%1?1:0)} kg`;
  if(br)d+=' · brinco '+br;
  if(['lotes','pastos','medicamentos','fazendas'].includes(h.tabela)&&r.nome)d+=' '+r.nome;
  if(h.tabela==='despesas'&&r.obs)d+=': '+r.obs;
  if(h.tabela==='contas'){const c=CONTAS.find(x=>x.id===h.registro),t=r.descricao||(c&&c.descricao);if(t)d+=': '+t}
  if(h.tabela==='metas'){const c=METAS.find(x=>x.id===h.registro),t=r.categoria||(c&&c.categoria);if(t)d+=': '+t}
  if(h.tabela==='aplicacoes')d+=': '+(r.procedimento||nomeMed(r.medicamento));
  if(h.tabela==='acessos')d+=' de '+quem(r.usuario);
  return d}
function htmlHist(h){const r=h.acao==='update'?Object.keys(h.depois||{}):[];
  let det='';
  if(h.acao==='update')det='<ul>'+r.filter(k=>!OCULTOS.includes(k)||k==='fazenda'||(k==='despesa'&&h.tabela==='contas')).map(k=>{const f=k==='despesa'?v=>v?'paga':'pendente':v=>fmtV(k,v);return `<li>${esc(CLAB[k]||k)}: ${esc(f(h.antes&&h.antes[k]))} → <b>${esc(f(h.depois[k]))}</b></li>`}).join('')+'</ul>';
  else{const o=h.depois||h.antes||{};const ks=Object.keys(o).filter(k=>!OCULTOS.includes(k)&&o[k]!=null&&o[k]!=='');det=`<div class="mute" style="font-size:13px">${ks.map(k=>esc((CLAB[k]||k)+': '+fmtV(k,o[k]))).join(' · ')}</div>`}
  const c=h.acao==='insert'?'ac-criou':h.acao==='update'?'ac-alterou':'ac-excluiu';
  return `<div class="hev"><span class="tag ${c}">${ACAO[h.acao]}</span><b>${esc(descHist(h))}</b><br><small>${esc(fDH(h.em))} · ${esc(h.usuario_nome||quem(h.usuario)||'sistema')}</small>${det}</div>`}
let hOff=0,hDados=[];
async function carregaHist(novo){
  const s=$('#hTab');if(s.options.length<2)s.innerHTML='<option value="">Tudo</option>'+Object.entries(TLAB).filter(([k])=>k!=='fazendas').map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
  const qs=$('#hQuem'),qv=qs.value;qs.innerHTML='<option value="">Todas as pessoas</option>'+Object.entries(NOMES).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')).map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('');qs.value=qv;
  if(semRede){$('#hLista').innerHTML='<p class="aviso">O histórico precisa de internet.</p>';$('#hMais').hidden=true;return}
  if(novo){hOff=0;hDados=[];$('#hLista').innerHTML='<p class="mute">Carregando…</p>'}
  let q=db.from('historico').select('*').eq('fazenda',fazId).order('em',{ascending:false}).range(hOff,hOff+99);
  if(s.value)q=q.eq('tabela',s.value);if(qs.value)q=q.eq('usuario',qs.value);
  if($('#hDe').value)q=q.gte('em',$('#hDe').value+'T00:00:00-03:00');if($('#hAte').value)q=q.lte('em',$('#hAte').value+'T23:59:59-03:00');
  const {data,error}=await q;if(error){$('#hLista').innerHTML='<p class="erro">Não foi possível carregar o histórico: '+esc(traduz(error))+'</p>';return}
  hDados=hDados.concat(data);hOff+=data.length;
  $('#hLista').innerHTML=hDados.length?hDados.map(htmlHist).join(''):'<p class="mute">Nenhuma alteração encontrada. O histórico começou a ser registrado em 15/12/2026.</p>';
  $('#hMais').hidden=data.length<100}
for(const id of ['#hTab','#hQuem','#hDe','#hAte'])$(id).addEventListener('change',()=>carregaHist(true));
$('#hMais').addEventListener('click',()=>carregaHist(false));
async function carregaAltAnimal(a){const el=$('#aAlt');if(semRede){el.innerHTML='<p class="aviso">Precisa de internet.</p>';return}
  el.innerHTML='<p class="mute">Carregando…</p>';
  const {data,error}=await db.from('historico').select('*').or(`registro.eq.${a.id},depois->>animal.eq.${a.id},antes->>animal.eq.${a.id}`).order('em',{ascending:false}).limit(200);
  el.innerHTML=error?'<p class="erro">'+esc(traduz(error))+'</p>':data.length?data.map(htmlHist).join(''):'<p class="mute">Nenhuma alteração registrada desde 15/12/2026.</p>'}

/* ---------- fazendas (dono e Administradores) ---------- */
let fzEdit=null,fzCont={};
const podeFaz=()=>temAlguma('fazendas');
const admFaz=id=>temEm(id,'fazendas');
async function renderFazendas(force){if(!podeFaz())return;
  $('#fzQuem').textContent=eu.dono?'Você vê esta aba como dono do sistema; os Administradores também podem criar fazendas e editar ou excluir as fazendas onde são Administradores.':'Você pode criar fazendas (vira Administrador da fazenda criada) e editar ou excluir as fazendas onde tem essa permissão.';
  if(force&&!semRede){try{const r=await Promise.all(fazendas.map(f=>db.from('animais').select('id',{count:'exact',head:true}).eq('fazenda',f.id).eq('status','Ativo')));const {data:ac}=await db.from('acessos').select('usuario,fazenda');
    fazendas.forEach((f,i)=>{fzCont[f.id]={an:r[i].count||0,pes:(ac||[]).filter(x=>x.fazenda===f.id).length}})}catch(e){}}
  $('#fzCards').innerHTML=fazendas.map(f=>{const c=fzCont[f.id];return `<div class="card"><h3>${esc(f.nome)}</h3>${f.id===fazId?'<span class="tag ocup">Aberta agora</span>':''}<div class="kv">${f.municipio?`<span><b>${esc(f.municipio)}</b></span>`:''}<span>Área <b>${f.area_ha?fN(f.area_ha,2)+' ha':'—'}</b></span></div><div class="kv"><span><b>${c?c.an:'…'}</b> animais ativos</span>${temEm(f.id,'acessos')?`<span><b>${c?c.pes:'…'}</b> ${c&&c.pes===1?'pessoa':'pessoas'} com acesso</span>`:''}</div>${f.obs?`<div class="kv">${esc(f.obs)}</div>`:''}<div class="act" style="flex-wrap:wrap">${f.id!==fazId?`<button type="button" data-fzab="${esc(f.id)}">Abrir</button>`:''}${admFaz(f.id)?`<button type="button" data-fzed="${esc(f.id)}">Editar</button><button type="button" data-fzdel="${esc(f.id)}" style="color:var(--erro)">Excluir</button>`:''}</div></div>`}).join('')}
function fzReset(){fzEdit=null;$('#fzForm').reset();$('#fzSalvar').textContent='Criar fazenda';$('#fzCancelar').hidden=true;$('#fzErro').textContent=''}
$('#fzCancelar').addEventListener('click',fzReset);
$('#fzForm').addEventListener('submit',async e=>{e.preventDefault();const f=e.target,o={nome:f.nome.value.trim(),municipio:f.municipio.value.trim()||null,area_ha:f.areaHa.value?+f.areaHa.value:null,obs:f.obs.value.trim()||null};$('#fzErro').textContent='';
  if(semRede){$('#fzErro').textContent='Precisa de internet.';return}
  const {error}=fzEdit?await db.from('fazendas').update(o).eq('id',fzEdit):await db.from('fazendas').insert(o);
  if(error){$('#fzErro').textContent=error.code==='23505'?'Já existe uma fazenda com esse nome.':traduz(error);return}
  msg(fzEdit?'Fazenda salva.':'Fazenda '+o.nome+' criada.');fzReset();await recarregaFazendas(true);renderFazendas(true)});
$('#fzCards').addEventListener('click',async e=>{
  const ab=e.target.closest('[data-fzab]');if(ab){await trocaFazenda(ab.dataset.fzab);location.hash='painel';return}
  const ed=e.target.closest('[data-fzed]');if(ed){const f=fazendas.find(x=>x.id===ed.dataset.fzed);if(!f)return;fzEdit=f.id;const F=$('#fzForm');F.nome.value=f.nome;F.municipio.value=f.municipio||'';F.areaHa.value=f.area_ha||'';F.obs.value=f.obs||'';$('#fzSalvar').textContent='Salvar alteração';$('#fzCancelar').hidden=false;mostraForm(F);return}
  const dl=e.target.closest('[data-fzdel]');if(dl){const f=fazendas.find(x=>x.id===dl.dataset.fzdel);if(!f)return;
    if(semRede){msg('Excluir fazenda precisa de internet.');return}
    if(fazendas.length<2){msg(eu.dono?'Esta é a única fazenda do sistema.':'Esta é a única fazenda que você acessa.');return}
    if(!dl.classList.contains('armado')){armar(dl,'Toque de novo para excluir '+f.nome);return}
    dl.disabled=true;const {error}=await db.rpc('excluir_fazenda',{p_id:f.id});dl.disabled=false;
    if(error){msg(traduz(error));return}
    KV.del('snap:'+f.id);msg('Fazenda '+f.nome+' excluída.');if(f.id===fazId)fazId=null;await recarregaFazendas(f.id!==null&&fazId!==null);renderFazendas(true)}});

/* ---------- login ---------- */
let modo='entrar';
const fA=$('#fAuth');
document.querySelector('.abas2').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(!b)return;modo=b.dataset.m;
  for(const x of document.querySelectorAll('.abas2 button'))x.classList.toggle('on',x===b);
  $('#lNome').hidden=$('#lSenha2').hidden=modo!=='criar';$('#bAuth').textContent=modo==='criar'?'Criar conta':'Entrar';
  fA.senha.autocomplete=modo==='criar'?'new-password':'current-password';$('#authMsg').textContent=''});
const trad=m=>/Invalid login/i.test(m)?'E-mail ou senha incorretos.':/already registered|already been registered/i.test(m)?'Este e-mail já tem cadastro. Use "Entrar".':/at least 6|Password should/i.test(m)?'A senha precisa ter pelo menos 6 caracteres.':/not confirmed/i.test(m)?'Este e-mail ainda não foi confirmado.':/valid email|invalid format/i.test(m)?'E-mail inválido.':/rate limit/i.test(m)?'Muitas tentativas. Aguarde alguns minutos.':/fetch|network/i.test(m)?'Sem internet. O primeiro acesso em cada aparelho precisa de conexão.':m;
fA.addEventListener('submit',async e=>{e.preventDefault();if(!db)return;const em=fA.email.value.trim(),pw=fA.senha.value,b=$('#bAuth');$('#authMsg').textContent='';
  if(modo==='criar'){if(pw!==fA.senha2.value){$('#authMsg').textContent='As duas senhas não são iguais.';return}
    if(!fA.nome.value.trim()){$('#authMsg').textContent='Informe o seu nome.';return}}
  b.disabled=true;
  try{if(modo==='criar'){const {data,error}=await db.auth.signUp({email:em,password:pw,options:{data:{nome:fA.nome.value.trim()}}});if(error)throw error;
      if(!data.session){$('#authMsg').textContent='Conta criada. Agora entre com o seu e-mail e senha.';document.querySelector('.abas2 [data-m=entrar]').click();b.disabled=false;return}
      await entrou(data.user)}
    else{const {data,error}=await db.auth.signInWithPassword({email:em,password:pw});if(error)throw error;await entrou(data.user)}}
  catch(er){$('#authMsg').textContent=trad(String(er.message||er))}
  b.disabled=false});
async function sair(){if(fila.length&&!confirm(`Há ${fila.length} lançamento(s) ainda não enviados. Se sair agora, eles serão perdidos. Sair mesmo assim?`))return;
  try{await db.auth.signOut()}catch(e){}try{localStorage.removeItem('bov_faz')}catch(e){}
  fila=[];await KV.set('fila',[]);await KV.del('eu');location.reload()}
$('#bSair').addEventListener('click',sair);$('#bSair2').addEventListener('click',sair);

async function carregaNomes(){NOMES=(await KV.get('nomes'))||{};if(semRede)return;
  try{const {data,error}=await db.rpc('nomes_pessoas');if(!error&&data){NOMES=Object.fromEntries(data.map(x=>[x.id,x.nome]));KV.set('nomes',NOMES)}}catch(e){}}
async function entrou(user){$('#auth').classList.remove('on');sync('wait','Carregando…');
  try{const {data:pf,error}=await db.from('perfis').select('*').eq('id',user.id).maybeSingle();if(error)throw error;
    eu=pf||{id:user.id,email:user.email,nome:user.email,dono:false};await KV.set('eu',eu);semRede=false}
  catch(e){if(!eRede(e))throw e;const c=await KV.get('eu');if(!c||c.id!==user.id)throw new Error('Sem internet. O primeiro acesso em cada aparelho precisa de conexão.');eu=c;semRede=true}
  mostraEu();await carregaNomes();await recarregaFazendas()}
async function carregaNiveis(){
  if(eu.dono){meusNiveis=Object.fromEntries(fazendas.map(f=>[f.id,'admin']))}
  else{const {data,error}=await db.from('acessos').select('fazenda,nivel').eq('usuario',eu.id);if(error)throw error;meusNiveis=Object.fromEntries(data.map(x=>[x.fazenda,x.nivel]))}
  const [cf,pf]=await Promise.all([db.from('config').select('*').eq('chave','permissoes_niveis').maybeSingle(),db.from('perfis').select('*').eq('id',eu.id).maybeSingle()]);
  if(cf.error)throw cf.error;if(pf.error)throw pf.error;
  permNiv=(cf.data&&cf.data.valor)||{};permAtivo=!!(cf.data&&pf.data&&'permissoes' in pf.data);
  if(pf.data){eu={...eu,...pf.data};KV.set('eu',eu)}KV.set('permNiv',permNiv);
  KV.set('niveis',meusNiveis)}
let esperaT=null,esperaC=null;
async function recarregaFazendas(semTroca){
  let fz=null;
  if(!semRede){try{const {data,error}=await db.from('fazendas').select('*').order('nome');if(error)throw error;fz=data;fazendas=fz;await carregaNiveis();KV.set('fazendas',fz)}catch(e){if(!eRede(e))throw e;semRede=true;fz=null}}
  if(!fz){fz=(await KV.get('fazendas'))||[];meusNiveis=(await KV.get('niveis'))||{};permNiv=(await KV.get('permNiv'))||{}}
  fazendas=fz.filter(f=>meusNiveis[f.id]);
  if(!fazendas.length){tiraLoad();
    if(semRede){$('#auth').classList.add('on');$('#authMsg').textContent='Sem internet e sem dados salvos neste aparelho. Conecte-se para entrar.';return}
    $('#esperaEm').textContent=eu.email;$('#espera').classList.add('on');
    if(!esperaC){esperaC=db.channel('espera-'+eu.id).on('postgres_changes',{event:'*',schema:'public',table:'acessos',filter:'usuario=eq.'+eu.id},()=>recarregaFazendas()).subscribe()}
    clearTimeout(esperaT);esperaT=setTimeout(recarregaFazendas,30000);return}
  clearTimeout(esperaT);if(esperaC){db.removeChannel(esperaC);esperaC=null}$('#espera').classList.remove('on');
  let pref=null;try{pref=localStorage.getItem('bov_faz')}catch(e){}
  const f=fazendas.find(x=>x.id===fazId)||fazendas.find(x=>x.id===pref)||fazendas[0];
  $('#fazSel').innerHTML=fazendas.map(x=>`<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('');
  $('#lFaz').style.display=fazendas.length>1?'':'none';$('#faz').hidden=fazendas.length>1;
  if(semTroca&&fazId===f.id){$('#fazSel').value=fazId;$('#fazNome').textContent=f.nome;fazenda=f.nome;renderHead();return}
  await trocaFazenda(f.id)}
$('#fazSel').addEventListener('change',e=>trocaFazenda(e.target.value));
async function verificaNivel(){if(!fazId||semRede)return;try{await carregaNiveis()}catch(e){return}
  const n=meusNiveis[fazId]||null;if(n!==nivelAtual){if(!n){fazId=null;return recarregaFazendas()}nivelAtual=n}
  if(sigAtual()!==sigPerm){permissoes();msg('Suas permissões foram atualizadas.');return trocaFazenda(fazId)}if(tem('acessos'))carregaAcessos()}
/* contas a pagar e metas dependem do arquivo supabase/06_contas_e_metas.sql. Sem as tabelas, o app funciona igual e só esconde essa parte. */
const OPC=['contas','metas'];let temCM=true;try{temCM=localStorage.getItem('bov-cm')!=='0'}catch(e){}
async function buscaCM(){try{const r=await Promise.all(OPC.map(busca));temCM=true;OPC.forEach((t,i)=>ARR[t][1](r[i]))}
  catch(e){if(eRede(e)||!/^(42P01|PGRST205)$/.test(e.code||''))throw e;temCM=false}
  try{localStorage.setItem('bov-cm',temCM?'1':'0')}catch(e){}document.body.classList.toggle('sem-cm',!temCM)}
async function busca(t){let out=[],de=0;for(;;){const {data,error}=await db.from(t).select('*').eq('fazenda',fazId).order('id').range(de,de+999);if(error)throw error;out=out.concat(data.map(r=>fromDb(t,r)));if(data.length<1000)break;de+=1000}return out}
let canal=null,trocando=0;
function assina(){if(canal)db.removeChannel(canal);rtOk=false;canal=db.channel('faz-'+fazId);
  for(const t of Object.keys(ARR)){if(!podeVerT(t))continue;
    canal.on('postgres_changes',{event:'INSERT',schema:'public',table:t,filter:'fazenda=eq.'+fazId},p=>aplica(t,'INSERT',p.new));
    canal.on('postgres_changes',{event:'UPDATE',schema:'public',table:t,filter:'fazenda=eq.'+fazId},p=>aplica(t,'UPDATE',p.new));
    canal.on('postgres_changes',{event:'DELETE',schema:'public',table:t},p=>aplica(t,'DELETE',p.old))}
  canal.on('postgres_changes',{event:'UPDATE',schema:'public',table:'animais'},p=>{if(p.new&&p.new.fazenda!==fazId&&animais.some(a=>a.id===p.new.id))aplica('animais','UPDATE',p.new)});
  canal.on('postgres_changes',{event:'*',schema:'public',table:'acessos'},()=>{verificaNivel()});
  if(permAtivo)for(const t of ['config','perfis'])canal.on('postgres_changes',{event:'UPDATE',schema:'public',table:t},()=>{verificaNivel()});
  canal.on('postgres_changes',{event:'*',schema:'public',table:'fazendas'},()=>{if(!semRede)recarregaFazendas(true)});
  canal.subscribe(st=>{rtOk=st==='SUBSCRIBED';atualizaSync()})}
async function trocaFazenda(id){const meu=++trocando;
  fazId=id;$('#fazSel').value=id;$('#fazNome').textContent=nomeFaz(id);try{localStorage.setItem('bov_faz',id)}catch(e){}
  fazenda=nomeFaz(id);nivelAtual=meusNiveis[id]||null;
  if(!nivelAtual){fazendas=fazendas.filter(x=>x.id!==id);fazId=null;return recarregaFazendas()}
  permissoes();sync('wait','Carregando…');
  for(const t in ARR)ARR[t][1]([]);sel.clear();let ok=false;
  if(!semRede){try{animais=await busca('animais');const ts=Object.keys(ARR).filter(t=>t!=='animais'&&!OPC.includes(t)&&podeVerT(t));const [r]=await Promise.all([Promise.all(ts.map(busca)),tem('desp_ver')?buscaCM():null]);ts.forEach((t,i)=>ARR[t][1](r[i]));dadosTs=Date.now();cacheMode=false;ok=true}
    catch(e){if(!eRede(e)){sync('err','Erro ao carregar os dados');msg('Não foi possível carregar os dados: '+traduz(e))}else semRede=true}}
  if(meu!==trocando)return;
  if(!ok){const s=await KV.get('snap:'+id);if(meu!==trocando)return;cacheMode=true;
    if(s){for(const t in ARR)ARR[t][1](podeVerT(t)&&s[t]||[]);dadosTs=s.ts}else{dadosTs=0;msg('Sem internet e sem dados desta fazenda salvos neste aparelho.')}}
  for(const op of fila)aplicaOp(op);
  recalc();renderHead();renderPend();rota();tiraLoad();atualizaSync();stSalvo();salvaSnap();ultCarga=Date.now();
  if(!cacheMode){assina();if(tem('acessos'))carregaAcessos();processa()}}
const VER={despesas:'desp_ver',contas:'desp_ver',metas:'desp_ver',repro:'repro_ver',medicamentos:'vet_ver',aplicacoes:'vet_ver',estoque_movs:'vet_ver'};
const podeVerT=t=>(!VER[t]||tem(VER[t]))&&(temCM||!OPC.includes(t));
const sigAtual=()=>nivelAtual+'|'+PK.map(k=>tem(k)?1:0).join('');
function permissoes(){const B=document.body.classList;sigPerm=sigAtual();
  for(const k of PK)B.toggle('p-'+k,tem(k));B.toggle('p-dono',!!(eu&&eu.dono));B.toggle('p-faz',podeFaz());
  const ed=tem('animais_editar');for(const el of $('#fa').elements)if(el.tagName!=='BUTTON')el.disabled=!ed;
  $('#euF').textContent=(fazenda?fazenda+' · ':'')+(eu&&eu.dono?'Dono do sistema':NIV[nivelAtual]||'')}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible'||!fazId)return;
  if(semRede||cacheMode){volta();return}if(Date.now()-ultCarga>5*60000&&!fila.length)trocaFazenda(fazId);else processa()});

/* ---------- acessos ---------- */
async function carregaAcessos(auto){if(!tem('acessos')||semRede)return;
  const [a,b,c]=await Promise.all([db.from('perfis').select('*').order('criado_em'),db.from('acessos').select('*'),db.from('config').select('*').eq('chave','max_usuarios').maybeSingle()]);
  if(a.error||b.error)return;const ch=JSON.stringify([a.data,b.data,c.data]);if(auto&&ch===acChave)return;acChave=ch;
  perfis=a.data||[];acessosAll=b.data||[];maxU=c.data?Number(c.data.valor):8;renderPend();if(tab==='acessos')renderAcessos()}
/* cadastro novo de pessoa não chega em tempo real: confere a cada minuto, para o aviso da aba Acessos aparecer sozinho */
let acChave='';
setInterval(()=>{if(document.visibilityState==='visible'&&fazId&&!semRede&&tem('acessos')&&!$('#acTab').contains(document.activeElement)&&!$('#acTab form'))carregaAcessos(true).catch(()=>{})},60000);
function renderAcessos(){if(!tem('acessos')){$('#acTab').innerHTML='';return}
  $('#acPes').hidden=acModo!=='pessoas';$('#acNiv').hidden=acModo!=='niveis';if(!pnRasc)renderNiveis();
  if(semRede){$('#acKpi').innerHTML='';$('#acTab').innerHTML='<p class="aviso">Gerenciar acessos precisa de internet.</p>';return}
  const naFaz=acessosAll.filter(x=>x.fazenda===fazId),com=new Set(acessosAll.map(x=>x.usuario));for(const p of perfis)if(p.dono)com.add(p.id);
  const pend=semNivel();
  $('#acKpi').innerHTML=`<div class="hl"><b>${eu.dono?com.size+' de '+maxU:naFaz.length}</b><span>${eu.dono?'pessoas com acesso no sistema':'pessoas com acesso nesta fazenda'}</span></div><div><b>${pend.length}</b><span>cadastros aguardando liberação</span></div>`;
  $('#acTit').textContent='Pessoas — '+fazenda;
  const ord=perfis.slice().sort((x,y)=>(pend.includes(y)-pend.includes(x))||String(x.nome).localeCompare(String(y.nome),'pt-BR'));
  $('#acTab').innerHTML=ord.length?`<table class="stack"><thead><tr><th>Pessoa</th><th>Situação</th><th>Nível nesta fazenda</th><th>Cadastro</th>${eu.dono?'<th></th>':''}</tr></thead><tbody>${ord.map(p=>{const ac=naFaz.find(x=>x.usuario===p.id),outras=acessosAll.filter(x=>x.usuario===p.id&&x.fazenda!==fazId).map(x=>nomeFaz(x.fazenda)).filter(Boolean);
    const st=p.dono?'<span class="tag Gestante">Dono do sistema</span>':pend.includes(p)?'<span class="tag Pendente">Pendente</span>':ac?'<span class="tag">Com acesso</span>':'<span class="tag">Sem acesso aqui</span>';
    const sl=p.dono?'<span class="mute">Acesso total</span>':`<select data-u="${esc(p.id)}" ${p.id===eu.id?'disabled title="Você não pode mudar o próprio nível"':ac&&ac.nivel==='admin'&&nivelAtual!=='admin'?'disabled title="Só um Administrador muda outro Administrador"':''} aria-label="Nível de ${esc(p.nome)}"><option value="">Sem acesso</option>${Object.entries(NIV).filter(([k])=>k!=='admin'||nivelAtual==='admin'||(ac&&ac.nivel==='admin')).map(([k,v])=>`<option value="${k}" ${ac&&ac.nivel===k?'selected':''}>${v}</option>`).join('')}</select>`;
    return `<tr data-p="${esc(p.id)}"><td><b>${esc(p.nome)}</b><br><small class="mute" style="overflow-wrap:anywhere">${esc(p.email)}</small>${outras.length?`<br><small class="mute">Também em: ${esc(outras.join(', '))}</small>`:''}</td><td>${st}</td><td>${sl}</td><td>${fD(String(p.criado_em||'').slice(0,10))}</td>${eu.dono?`<td class="acb">${p.dono||pend.includes(p)?'':`<button type="button" data-aj="${esc(p.id)}">Permissões${nExc(p)?` <span class="tag Pendente">${nExc(p)} ${nExc(p)===1?'exceção':'exceções'}</span>`:''}</button>`}<button type="button" data-ed="${esc(p.id)}" >Editar</button>${p.dono||p.id===eu.id?'':`<button type="button" class="apagaP" data-del="${esc(p.id)}" data-nome="${esc(p.nome||p.email)}" style="color:var(--erro)">Apagar cadastro</button>`}</td>`:''}</tr>`}).join('')}</tbody></table>`:'<p class="mute">Ninguém cadastrado ainda.</p>'}
$('#acTab').addEventListener('change',async e=>{const s2=e.target.closest('select[data-u]');if(!s2)return;const u=s2.dataset.u,v=s2.value;s2.disabled=true;
  try{if(semRede)throw new Error('Precisa de internet.');
    if(!v){const {error}=await db.from('acessos').delete().eq('usuario',u).eq('fazenda',fazId);if(error)throw error}
    else{const {error}=await db.from('acessos').upsert({usuario:u,fazenda:fazId,nivel:v},{onConflict:'usuario,fazenda'});if(error)throw error}
    msg(v?'Acesso atualizado: '+NIV[v]+'.':'Acesso removido.');carregaNomes()}catch(er){falha(er,'Não foi possível alterar o acesso.')}
  s2.disabled=false;carregaAcessos()});
$('#acTab').addEventListener('click',async e=>{
  const aj=e.target.closest('[data-aj]');if(aj&&eu.dono){abreAjuste(aj.dataset.aj);return}
  const ed=e.target.closest('button[data-ed]');
  if(ed&&eu.dono){const p=perfis.find(x=>x.id===ed.dataset.ed);if(!p)return;const tr=ed.closest('tr');
    tr.innerHTML=`<td colspan="6"><form class="rform edP" data-id="${esc(p.id)}" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto auto;align-items:end">
      <label>Nome<input name="nome" required maxlength="80" value="${esc(p.nome||'')}"></label>
      <label>E-mail (login)<input name="email" type="email" required value="${esc(p.email||'')}"></label>
      <button class="pri" type="submit">Salvar</button><button type="button" data-cancela="1">Cancelar</button>
      <p class="mute full" style="margin:0;font-size:12px;grid-column:1/-1">Se mudar o e-mail, a pessoa passa a entrar com o e-mail novo, com a mesma senha. O e-mail antigo deixa de funcionar.</p>
      <span class="erro full" style="grid-column:1/-1"></span></form></td>`;tr.querySelector('input').focus();return}
  if(e.target.closest('button[data-cancela]')){renderAcessos();return}
  const b=e.target.closest('button[data-del]');if(!b||!eu.dono)return;
  if(!b.classList.contains('armado')){armar(b,'Toque de novo para apagar');return}
  const id=b.dataset.del,nome=b.dataset.nome;b.disabled=true;
  try{const {error}=await db.rpc('remover_pessoa',{p_id:id});if(error)throw error;msg('Cadastro de '+nome+' apagado.')}
  catch(er){b.disabled=false;falha(er,'Não foi possível apagar o cadastro.')}
  carregaAcessos()});
$('#acTab').addEventListener('submit',async e=>{const f=e.target.closest('form.edP');if(!f)return;e.preventDefault();if(!eu.dono)return;
  const id=f.dataset.id,nome=f.nome.value.trim(),email=f.email.value.trim().toLowerCase(),bt=f.querySelector('button[type=submit]'),er=f.querySelector('.erro');
  er.textContent='';bt.disabled=true;
  try{const {error}=await db.rpc('editar_pessoa',{p_id:id,p_nome:nome,p_email:email});if(error)throw error;
    if(id===eu.id){eu.nome=nome;eu.email=email;mostraEu();KV.set('eu',eu)}
    msg('Cadastro de '+nome+' atualizado.');await carregaAcessos();carregaNomes();renderAcessos()}
  catch(x){bt.disabled=false;er.textContent=String(x.message||x)}});

/* permissões de cada nível e exceções por pessoa (só o dono edita) */
let acModo='pessoas',pnRasc=null,pnVer='operador';
const nExc=p=>Object.keys(p.permissoes||{}).filter(k=>PK.includes(k)).length;
const SEM_BANCO='<p class="aviso" style="margin:0 0 14px">A edição de permissões ainda não foi ativada no banco de dados. Por enquanto, valem as permissões padrão mostradas aqui.</p>';
$('#acSeg').addEventListener('click',e=>{const b=e.target.closest('[data-ac]');if(!b)return;acModo=b.dataset.ac;pnRasc=null;for(const x of $$('#acSeg button'))x.classList.toggle('on',x===b);renderAcessos()});
const pnMudou=()=>!!pnRasc&&JSON.stringify(limpaPN(pnRasc))!==JSON.stringify(limpaPN(permNiv));
// guarda só o que é diferente do padrão, sempre na mesma ordem
function limpaPN(c){const r={};for(const n of T4){const o={};for(const k of PK){const v=(c[n]||{})[k];if(typeof v==='boolean'&&v!==PADRAO[k].includes(n))o[k]=v}if(Object.keys(o).length)r[n]=o}return r}
function renderNiveis(){const dono=!!eu.dono&&permAtivo,C=pnRasc||permNiv;
  const cel=(n,k)=>{const v=permBase(n,k,C),pad=PADRAO[k].includes(n),dif=v!==pad?' dif':'';
    return `<td data-n="${n}" class="pc${dif}">${dono?`<label class="sw" title="Padrão: ${pad?'sim':'não'}"><input type="checkbox" data-pn="${n}" data-pk="${k}" ${v?'checked':''} aria-label="${NIV[n]}"><i></i></label>`:v?'<span class="pos">✓</span>':'<span class="mute">—</span>'}</td>`};
  $('#pnCx').innerHTML=(eu.dono&&!permAtivo?SEM_BANCO:'')+`<div class="seg pnseg">${T4.map(n=>`<button type="button" data-pv="${n}" class="${n===pnVer?'on':''}">${NIV[n]}</button>`).join('')}</div>
    <table class="pn-tab" data-ver="${pnVer}"><thead><tr><th>O que pode fazer</th>${T4.map(n=>`<th data-n="${n}">${NIV[n]}</th>`).join('')}</tr></thead><tbody>${PERMS.map(([g,L])=>`<tr class="gr"><td colspan="5">${g}</td></tr>`+L.map(([k,t])=>`<tr><td>${t}</td>${T4.map(n=>cel(n,k)).join('')}</tr>`).join('')).join('')}</tbody></table>`;
  $('#pnBar').hidden=!dono;pnBotoes()}
function pnBotoes(){const m=pnMudou();$('#pnSalvar').disabled=$('#pnDesc').disabled=!m;$('#pnAv').textContent=m?'Há mudanças não salvas.':'';$('#pnPad').hidden=!Object.keys(limpaPN(pnRasc||permNiv)).length}
$('#pnCx').addEventListener('click',e=>{const b=e.target.closest('[data-pv]');if(!b)return;pnVer=b.dataset.pv;$('#pnCx .pn-tab').dataset.ver=pnVer;for(const x of $$('#pnCx [data-pv]'))x.classList.toggle('on',x===b)});
$('#pnCx').addEventListener('change',e=>{const c=e.target.closest('[data-pn]');if(!c)return;const n=c.dataset.pn,k=c.dataset.pk,v=c.checked;pnRasc=pnRasc||JSON.parse(JSON.stringify(permNiv));
  const o=pnRasc[n]=pnRasc[n]||{};o[k]=v;if(v&&DEP[k])o[DEP[k]]=true;if(!v)for(const d in DEP)if(DEP[d]===k)o[d]=false;
  for(const x of $$(`#pnCx [data-pn="${n}"]`)){const vv=permBase(n,x.dataset.pk,pnRasc);x.checked=vv;x.closest('td').classList.toggle('dif',vv!==PADRAO[x.dataset.pk].includes(n))}pnBotoes()});
$('#pnDesc').addEventListener('click',()=>{pnRasc=null;renderNiveis()});
$('#pnPad').addEventListener('click',()=>{pnRasc={};renderNiveis()});
$('#pnSalvar').addEventListener('click',async()=>{const b=$('#pnSalvar'),p=limpaPN(pnRasc||{});b.disabled=true;
  try{if(semRede)throw new Error('Precisa de internet.');const {error}=await db.rpc('salvar_permissoes_nivel',{p});if(error)throw error;permNiv=p;pnRasc=null;KV.set('permNiv',p);msg('Permissões dos níveis salvas. Já valem para todas as fazendas.');renderNiveis()}
  catch(er){b.disabled=false;falha(er,'Não foi possível salvar as permissões.')}});
function abreAjuste(id){const p=perfis.find(x=>x.id===id);if(!p)return;const ns=acessosAll.filter(x=>x.usuario===id);if(!ns.length)return;
  const niv=(ns.find(x=>x.fazenda===fazId)||ns[0]).nivel,varios=uniq(ns.map(x=>x.nivel)).length>1;gmCtx={ajuste:id,niv,r:{...(p.permissoes||{})}};
  abreGm('Permissões de '+(p.nome||p.email),ns.map(x=>nomeFaz(x.fazenda)+': '+NIV[x.nivel]).join(' · '),`${permAtivo?'':SEM_BANCO}
    <p class="mute" style="margin:0;font-size:13px">Em cada item, escolha se a pessoa segue o nível dela ou se você libera ou tira só para ela. As exceções valem em todas as fazendas que ela acessa e continuam valendo se o nível mudar.${varios?` "Segue o nível" mostra o nível ${NIV[niv]}, mas em cada fazenda vale o nível de lá.`:''}</p>
    <div class="ajl">${PERMS.map(([g,L])=>`<h4>${g}</h4>`+L.map(([k,t])=>`<div class="ajr" data-k="${k}"><span>${t}</span><div class="seg sg3"><button type="button" data-v="">Segue o nível (${permBase(niv,k)?'sim':'não'})</button><button type="button" data-v="1">Liberar</button><button type="button" data-v="0">Tirar</button></div></div>`).join('')).join('')}</div>
    <div class="racoes ajb"><button type="button" class="pri" id="ajSalvar" ${permAtivo?'':'disabled'}>Salvar permissões</button><button type="button" id="ajLimpar">Voltar tudo ao nível</button></div>`);ajPinta()}
function ajPinta(){for(const d of $$('#gmB .ajr')){const v=gmCtx.r[d.dataset.k],s=typeof v==='boolean'?(v?'1':'0'):'';d.classList.toggle('dif',s!=='');for(const b of d.querySelectorAll('[data-v]'))b.classList.toggle('on',b.dataset.v===s)}}
$('#gmB').addEventListener('click',async e=>{if(!gmCtx||!gmCtx.ajuste)return;const r=gmCtx.r,b=e.target.closest('.ajr [data-v]');
  if(b){const k=b.closest('.ajr').dataset.k,v=b.dataset.v;if(v==='')delete r[k];else r[k]=v==='1';
    // o que depende de "ver" acompanha
    if(r[k]===true&&DEP[k]&&!permRaw(gmCtx.niv,DEP[k],r))r[DEP[k]]=true;
    if(!permRaw(gmCtx.niv,k,r))for(const d in DEP)if(DEP[d]===k&&r[d]===true)delete r[d];
    ajPinta();return}
  if(e.target.id==='ajLimpar'){gmCtx.r={};ajPinta();return}
  if(e.target.id==='ajSalvar'){const id=gmCtx.ajuste,p=Object.fromEntries(PK.filter(k=>typeof r[k]==='boolean').map(k=>[k,r[k]]));e.target.disabled=true;
    try{if(semRede)throw new Error('Precisa de internet.');const {error}=await db.rpc('salvar_permissoes_pessoa',{p_id:id,p});if(error)throw error;const x=perfis.find(y=>y.id===id);if(x)x.permissoes=p;fechaGm();msg('Permissões salvas. Já valem no aparelho da pessoa.');renderAcessos()}
    catch(er){e.target.disabled=false;falha(er,'Não foi possível salvar as permissões.')}}});

/* ---------- celular: formulários e filtros recolhidos ---------- */
for(const [id,t] of [['#rf','Novo registro de reprodução'],['#loteF','Novo lote'],['#pastoF','Novo pasto'],['#medF','Novo medicamento'],['#fzForm','Nova fazenda']]){
  const f=$(id),b=document.createElement('button'),so=[...f.classList].find(c=>c.startsWith('so-'));b.type='button';b.className='abref pri'+(so?' '+so:'');b.dataset.t='+ '+t;b.textContent=b.dataset.t;b.setAttribute('aria-expanded','false');
  f.classList.add('recolhe');f._bt=b;f.before(b);b.addEventListener('click',()=>recolhe(f,!f.classList.contains('aberto')))}
function recolhe(f,ab){f.classList.toggle('aberto',ab);f._bt.setAttribute('aria-expanded',ab);f._bt.classList.toggle('pri',!ab);f._bt.textContent=ab?'Fechar':f._bt.dataset.t}
function mostraForm(f){if(f._bt)recolhe(f,true);f.scrollIntoView({behavior:'smooth',block:'start'})}
$('#fBtn').addEventListener('click',()=>{const o=$('#fBar').classList.toggle('aberta');$('#fBtn').setAttribute('aria-expanded',o)});
function contaFiltros(){const n=['#fLote','#fPasto','#fCat','#fSexo'].filter(i=>$(i).value).length+($('#fSt').value!=='Ativo'?1:0);$('#fBtn').textContent=n?`Filtros (${n})`:'Filtros';$('#fBtn').classList.toggle('pri',n>0)}

/* ---------- assinatura com data e versão ---------- */
for(const e of $$('.versao'))e.textContent='Versão '+VERSAO_APP;

/* ---------- início ---------- */
(async()=>{
  // a Homologação (pasta /previa/) não instala o app nem mexe na versão de Produção guardada no aparelho
  if('serviceWorker' in navigator&&!/\/previa\//.test(location.pathname))navigator.serviceWorker.register('sw.js').catch(()=>{});
  fila=(await KV.get('fila'))||[];stSalvo();
  const C=window.BOV_CONFIG||{};
  if(!window.supabase){tiraLoad();$('#auth').classList.add('on');$('#authMsg').textContent='Não foi possível carregar o app. Abra uma vez com internet para ele funcionar também sem rede.';return}
  if(!C.url||!C.anonKey){tiraLoad();$('#auth').classList.add('on');$('#authMsg').textContent='O app ainda não foi ligado ao banco de dados (config.js sem os dados do Supabase).';return}
  db=window.supabase.createClient(C.url,C.anonKey,{auth:{persistSession:true,autoRefreshToken:true}});
  db.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&eu&&!semRede&&!fila.length)location.reload();if(ev==='TOKEN_REFRESHED'&&fila.length)processa()});
  let session=null;try{const r=await db.auth.getSession();session=r.data.session}catch(e){}
  if(session){try{await entrou(session.user)}catch(e){tiraLoad();$('#auth').classList.add('on');$('#authMsg').textContent='Não foi possível entrar: '+(e.message||e)}return}
  const c=await KV.get('eu');
  if(c&&temTokenSalvo()){semRede=true;eu=c;mostraEu();await carregaNomes();await recarregaFazendas();return}
  tiraLoad();$('#auth').classList.add('on');
})();
/* ---------- modo claro / escuro ---------- */
$('#tema').addEventListener('click',()=>{const r=document.documentElement,n=r.dataset.theme==='light'?'dark':'light';r.dataset.theme=n;try{localStorage.setItem('bov-tema',n)}catch(e){}msg(n==='light'?'Modo claro ativado':'Modo escuro ativado')});
}
