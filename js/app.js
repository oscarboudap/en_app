import { reviewItem, isDue } from './scheduler.js';
import { loadState, saveState, loadApiKey, saveApiKey } from './storage.js';
import { normaliseAnswer } from './answer-checking.js';

(function(){
'use strict';
/* ---------- helpers ---------- */
var $=function(s,r){return (r||document).querySelector(s)};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var norm=normaliseAnswer;
var todayStr=function(){return new Date().toLocaleDateString('sv')};
var addDays=function(d,n){var x=new Date(d+'T12:00:00');x.setDate(x.getDate()+n);return x.toLocaleDateString('sv')};
var shuffle=function(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t}return a};
var pick=function(a){return a[Math.floor(Math.random()*a.length)]};
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
var toastT;function toast(m){var t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(function(){t.hidden=true},2600)}
function aud(text){var e=encodeURIComponent(text);return '<span class="aud"><button class="btn sm" data-say="'+e+'" data-rate="1">Play</button><button class="btn sm" data-say="'+e+'" data-rate="0.6">Más lento</button></span>'}
var ttsT;
function ttsFallback(text){
  var bar=$('#ttsbar');
  if(!bar){bar=document.createElement('div');bar.id='ttsbar';bar.className='toast';bar.style.cssText='max-width:92vw;text-align:left;line-height:1.4';document.body.appendChild(bar)}
  bar.hidden=false;
  bar.innerHTML='Aquí no se puede leer en voz alta. <a style="color:inherit;text-decoration:underline" href="https://translate.google.com/?sl=en&tl=es&text='+encodeURIComponent(text)+'&op=translate" target="_blank" rel="noopener">Escúchalo en Google Traductor</a>';
  clearTimeout(ttsT);ttsT=setTimeout(function(){bar.hidden=true},9000);
}
/* Built-in eSpeak voice, used only when the browser has no speech voices */
var ME={p:null,ready:false,failed:false};
function loadMe(){
  if(ME.p)return ME.p;
  ME.p=new Promise(function(res,rej){
    var s=document.createElement('script');s.src='mespeak.js';
    s.onload=function(){
      try{var m=window.meSpeak;m.loadConfig('mespeak_config.json');var n=0;
        (function wait(){
          if(m.isConfigLoaded()){m.loadVoice('voices/en/en-rp.json',function(ok){if(ok||m.isVoiceLoaded('en/en-rp')){ME.ready=true;res(m)}else rej(new Error('voice'))});return}
          if(++n>100){rej(new Error('cfg'));return}setTimeout(wait,100)})()
      }catch(e){rej(e)}};
    s.onerror=rej;document.head.appendChild(s);
  }).catch(function(e){ME.failed=true;throw e});
  return ME.p;
}
function meSay(text,rate){
  try{
    var m=window.meSpeak;if(m.stop)m.stop();
    var id=m.speak(text,{voice:'en/en-rp',speed:Math.round(160*rate),pitch:48,amplitude:100,wordgap:rate<0.8?4:0});
    return id!==false;
  }catch(e){return false}
}
function nativeVoices(){try{var ss=window.speechSynthesis;return ss&&typeof window.SpeechSynthesisUtterance!=='undefined'&&ss.getVoices().length>0}catch(e){return false}}
try{
  var ssx=window.speechSynthesis;
  if(ssx){ssx.getVoices();ssx.onvoiceschanged=function(){}}
  setTimeout(function(){if(!nativeVoices())loadMe().catch(function(){})},1200);
}catch(e){setTimeout(function(){loadMe().catch(function(){})},500)}
function speak(text,rate){
  try{
    var ss=window.speechSynthesis;
    if(!nativeVoices()){
      if(ME.ready){if(!meSay(text,rate))ttsFallback(text);return}
      if(ME.failed){ttsFallback(text);return}
      toast('Cargando la voz…');loadMe().then(function(){toast('Voz lista. Pulsa de nuevo.')}).catch(function(){ttsFallback(text)});return;
    }
    ss.cancel();
    var u=new SpeechSynthesisUtterance(text);u.lang='en-GB';u.rate=rate;
    var vs=ss.getVoices();
    var v=vs.filter(function(x){return x.lang==='en-GB'||x.lang==='en_GB'})[0]||vs.filter(function(x){return x.lang&&x.lang.indexOf('en')===0})[0];
    if(v)u.voice=v;
    u.onerror=function(ev){if(ev&&ev.error&&ev.error!=='interrupted'&&ev.error!=='canceled')ttsFallback(text)};
    ss.speak(u);
  }catch(e){ttsFallback(text)}
}

/* ---------- content ---------- */
var RAW={};
var D=null,P=null;
function build(){
  var j=JSON.stringify(RAW).replace(/\{(pet|friend|sis|food)\}/g,function(m,k){return JSON.stringify(String(P[k]||'')).slice(1,-1)});
  D=JSON.parse(j);
}
async function loadContent(){
  var files=['vocab','transformations','word-order','dictations','grammar-lessons','idioms','cloze','multiple-choice-cloze','word-formation','collocations','phrasal-verbs','listening-texts','writing-prompts','curriculum'];
  var results=await Promise.all([Promise.all(files.map(async function(name){
    var response=await fetch('data/'+name+'.json');
    if(!response.ok)throw new Error('No se pudo cargar el banco: '+name);
    var bank=await response.json();if(!Array.isArray(bank.items)||bank.items.length<20)throw new Error('El banco '+name+' no cumple el formato esperado');return bank;
  })),fetch('data/support.json').then(function(response){if(!response.ok)throw new Error('No se pudo cargar el banco complementario');return response.json()})]);
  var banks=results[0],support=results[1];
  var data={};files.forEach(function(name,index){data[name]=banks[index].items});
  RAW.vocab=data.vocab.map(function(x){return [x.term,x.pos,x.translation,x.example]});
  RAW.reform=data.transformations;
  RAW.wo=data['word-order'];
  RAW.dict=data.dictations.map(function(x){return x.text});
  RAW.gram=data['grammar-lessons'];
  RAW.idioms=data.idioms.map(function(x){return [x.phrase,x.literal,x.meaning,x.example]});
  RAW.roles=support.roles;RAW.colloq=support.colloquial;RAW.artists=support.artists;
  RAW.banks=data;RAW.curriculum=data.curriculum;
}

/* ---------- state ---------- */
var LS='english-setlist-v1';
function defState(){return {v:2,upd:0,startDate:todayStr(),profile:{pet:'Kernel',friend:'Dani',sis:'Laia',food:'tortilla'},goal:100,days:{},cards:{},errors:[],extraEx:[],extraWO:[],woOk:{},songs:[],idiomsAdded:[],artists:[],exDone:{},sessionPlans:{},lastBackup:0,lessonIndex:0}}
var S=defState();
try{var raw=localStorage.getItem(LS);if(raw){S=Object.assign(defState(),JSON.parse(raw))}}catch(e){console.error('Could not read legacy localStorage progress.',e)}
var db=null,uid=null,sample=null,saveT=null,dirty=false,saving=false,where='navegador',apiKey='',timerHandle=null,timerRemaining=0;
var ui={tab:'today',rx:0,rf:'All',rv:['','',''],rres:null,vmode:'cards',vq:[],vi:0,flip:false,vsearch:'',wres:null,di:0,dres:null,wi:0,wf:'All',wbuilt:[],wpool:[],wres2:null,song:null,sres:{},gq:null,gi:0,gstate:null,isearch:'',examIndex:0,examCurrent:null,li:0,showListen:false,listenAnswers:{}};

function day(){var t=todayStr();if(!S.days[t])S.days[t]={p:0,reform:0,cards:0,dict:0,order:0,extra:0,seconds:0,attempts:{},correct:{},topicAttempts:{},topicCorrect:{}};if(!S.days[t].seconds)S.days[t].seconds=0;if(!S.days[t].attempts)S.days[t].attempts={};if(!S.days[t].correct)S.days[t].correct={};if(!S.days[t].topicAttempts)S.days[t].topicAttempts={};if(!S.days[t].topicCorrect)S.days[t].topicCorrect={};return S.days[t]}
function save(){S.upd=Date.now();saveState(S,LS);dirty=true;clearTimeout(saveT);saveT=setTimeout(flush,1500)}
function setStatus(){
  var el=$('#saveState');
  el.textContent=where==='cuenta'?'Progreso guardado en este dispositivo.':'Progreso guardado en este dispositivo. Haz copias de seguridad desde la pestaña Hoy.';
}
async function flush(){
  if(!db||!uid||!dirty||saving)return;
  saving=true;dirty=false;
  try{await db.doc('data/users/'+uid+'/state').set(JSON.parse(JSON.stringify(S)));where='cuenta'}catch(e){where='navegador'}
  saving=false;setStatus();
  if(dirty){saveT=setTimeout(flush,1500)}
}
function award(kind,pts,correctCount,totalAttempts){var d=day();d.p+=pts;if(kind){d[kind]=(d[kind]||0)+1;d.attempts[kind]=(d.attempts[kind]||0)+(totalAttempts||1);d.correct[kind]=(d.correct[kind]||0)+(typeof correctCount==='number'?correctCount:(pts>0?1:0))}save();header()}
function recErr(type,q,yours,right){var err={id:'err'+Date.now()+Math.random().toString(36).slice(2,6),d:todayStr(),t:type,q:q,y:yours,r:right};S.errors.push(err);S.cards['error:'+err.id]=reviewItem({},1);if(S.errors.length>500)S.errors=S.errors.slice(-500);save()}
function calcStreak(){
  var t=todayStr(),n=0,d=t;
  function studied(date){var stats=S.days[date];return !!(stats&&(stats.p>0||(stats.seconds||0)>0))}
  if(!studied(t))d=addDays(t,-1);
  while(studied(d)){n++;d=addDays(d,-1)}
  return n;
}
function header(){
  $('#hStreak').textContent=calcStreak()+(calcStreak()===1?' día':' días');
  $('#hPts').textContent=day().p+'/'+S.goal;
}

/* ---------- Claude ---------- */
async function anthropicMessages(prompt,options){
  options=options||{};
  var key=options.apiKey||apiKey,timeoutMs=options.timeoutMs||30000;
  if(!key)throw new Error('Introduce o guarda una clave de Anthropic.');
  if(!navigator.onLine)throw new Error('Sin conexión: la API de Anthropic requiere internet.');
  if(typeof AbortController==='undefined')throw new Error('Este navegador no permite limitar el tiempo de la solicitud.');
  var controller=new AbortController(),timeout=setTimeout(function(){controller.abort()},timeoutMs),response,payload;
  try{
    try{
      response=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify({model:'claude-3-5-haiku-latest',max_tokens:options.maxTokens||1200,messages:[{role:'user',content:prompt}]}),signal:controller.signal});
    }catch(error){
      if(controller.signal.aborted||error.name==='AbortError')throw new Error('La solicitud a Anthropic superó el tiempo límite.');
      throw new Error('No se pudo conectar con Anthropic: '+error.message);
    }
    try{payload=await response.json()}catch(error){throw new Error('Anthropic devolvió una respuesta que no es JSON válido.')}
    if(!response.ok){var detail=payload&&payload.error&&payload.error.message;throw new Error('Error de Anthropic ('+response.status+'): '+(detail||'solicitud rechazada'))}
    if(!payload||!Array.isArray(payload.content))throw new Error('Anthropic devolvió una respuesta con un formato inesperado.');
    var text=payload.content.filter(function(block){return block&&block.type==='text'&&typeof block.text==='string'}).map(function(block){return block.text}).join('');
    if(!text.trim())throw new Error('Anthropic no devolvió texto en la respuesta.');
    return text;
  }finally{clearTimeout(timeout)}
}
async function claudeJSON(prompt){
  if(apiKey){
    var text=await anthropicMessages(TEACHER+prompt);
    var json=text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);if(!json)throw new Error('AI response was not valid JSON');return JSON.parse(json[0]);
  }
  if(!sample)throw new Error('nosample');
  var r=await sample(prompt,{cache:false});
  var t=(r&&r.text)||'';
  var m=t.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if(!m)throw new Error('parse');
  return JSON.parse(m[0]);
}
async function testAnthropicKey(){
  var input=$('#apiKeyInput'),button=$('[data-act="testApiKey"]'),status=$('#apiTestStatus'),key=input.value.trim()||apiKey;
  if(!key){status.textContent='Introduce una clave de Anthropic para probarla.';return}
  if(!key.startsWith('sk-ant-')){status.textContent='La clave no parece una clave de Anthropic.';return}
  button.disabled=true;status.textContent='Probando la conexión con Anthropic…';
  try{
    var result=await anthropicMessages('Reply with exactly: API test successful.',{apiKey:key,maxTokens:20,timeoutMs:15000});
    status.textContent='Conexión correcta: '+result.trim().slice(0,120);
  }catch(error){status.textContent='Error: '+error.message}
  finally{button.disabled=false}
}
var TEACHER='You are a friendly, precise English teacher for a Spanish-speaking learner at B2 moving towards C1/C2 (Cambridge exams). Explanations are in English, short and clear. Reply with JSON only, no markdown fences. ';
var NOCL='<p class="note warn" style="margin-top:10px">Aquí no hay conexión con Claude, así que te enseño las soluciones guardadas.</p>';

/* ---------- navigation ---------- */
function go(t){
  ui.tab=t;
  $$('.tab').forEach(function(b){b.setAttribute('aria-selected',b.dataset.t===t?'true':'false')});
  $$('.pane').forEach(function(p){p.classList.toggle('on',p.id==='p-'+t)});
  var f={today:rToday,reform:rReform,vocab:rVocab,ear:rEar,songs:rSongs,gram:rGram,order:rOrder,stats:rStats,speak:rSpeak,settings:rSettings}[t];
  f();window.scrollTo(0,0);
}

/* ---------- TRACK 1: today ---------- */
function weekSvg(){
  var t=todayStr(),days=[],i;
  for(i=6;i>=0;i--)days.push(addDays(t,-i));
  var vals=days.map(function(d){return S.days[d]?S.days[d].p:0});
  var max=Math.max.apply(null,vals.concat([S.goal]))*1.15,W=320,H=150,base=120,top=18,bw=30,gap=(W-7*bw)/8,out='';
  var gy=base-(S.goal/max)*(base-top);
  out+='<line x1="0" x2="'+W+'" y1="'+gy+'" y2="'+gy+'" stroke="var(--mut)" stroke-dasharray="4 4"/><text x="2" y="'+(gy-4)+'" font-size="9">goal '+S.goal+'</text>';
  days.forEach(function(d,k){
    var x=gap+k*(bw+gap),h=(vals[k]/max)*(base-top),y=base-h;
    var lbl=new Date(d+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short'}).slice(0,2);
    out+='<rect x="'+x+'" y="'+y+'" width="'+bw+'" height="'+Math.max(h,1)+'" fill="'+(k===6?'var(--acc)':'var(--fg)')+'"/>';
    out+='<text x="'+(x+bw/2)+'" y="'+Math.max(y-4,10)+'" font-size="10" text-anchor="middle">'+vals[k]+'</text>';
    out+='<text x="'+(x+bw/2)+'" y="140" font-size="10" text-anchor="middle">'+lbl+'</text>';
  });
  out+='<line x1="0" x2="'+W+'" y1="'+base+'" y2="'+base+'" stroke="var(--fg)" stroke-width="2"/>';
  return '<svg viewBox="0 0 '+W+' '+H+'" width="100%" role="img" aria-label="Puntos de los últimos 7 días">'+out+'</svg>';
}
function rToday(){
  var d=day(),pct=Math.min(1,d.p/S.goal),C=2*Math.PI*52;
  var tasks=[['reform',2,'Reformula 2 frases','reform'],['cards',10,'Repasa 10 tarjetas','vocab'],['dict',2,'Haz 2 dictados','ear'],['order',5,'Ordena 5 frases','order'],['extra',1,'Una canción o un minijuego de frases hechas','songs']];
  var greet=[P.pet+' has already sat on the keyboard twice. Your turn.','Fifteen focused minutes beat fifty distracted ones. '+P.friend+' would be late anyway.','Today\'s forecast: 90% grammar, 10% '+P.food+'.','If '+P.pet+' can ignore you for hours, you can do one exercise.'];
  var g=greet[new Date().getDate()%greet.length];
  var errs=S.errors.slice(-6).reverse();
  var h='<div class="stack">';
  h+='<div class="hero"><p class="mono" style="color:var(--hi)">Hoy · '+new Date().toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'})+'</p><h2 style="margin-top:6px">'+esc(g)+'</h2></div>';
  h+=sessionPlanHtml();
  h+='<div class="grid2"><div class="card"><p class="mono mut">Racha</p><div class="big">'+calcStreak()+'</div><p class="mut">días seguidos con puntos</p></div>';
  h+='<div class="card row" style="flex-wrap:nowrap"><svg width="120" height="120" viewBox="0 0 120 120" aria-label="Progreso diario"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--soft)" stroke-width="12"/><circle cx="60" cy="60" r="52" fill="none" stroke="var(--acc)" stroke-width="12" stroke-dasharray="'+C+'" stroke-dashoffset="'+(C*(1-pct))+'" transform="rotate(-90 60 60)"/><text x="60" y="66" text-anchor="middle" font-size="22" font-weight="700">'+d.p+'</text></svg><div><p class="mono mut">Objetivo diario</p><p><b>'+d.p+'</b> de '+S.goal+' puntos</p><p class="mut">'+(pct>=1?'Objetivo cumplido.':'Te faltan '+(S.goal-d.p)+'.')+'</p></div></div></div>';
  h+='<div class="card"><h3>Tu semana</h3>'+weekSvg()+'</div>';
  h+='<div class="card"><h3>Tareas del día</h3><div style="margin-top:8px">';
  tasks.forEach(function(t){var n=d[t[0]]||0,done=n>=t[1];h+='<div class="task'+(done?' done':'')+'"><span class="box">'+(done?'✓':'')+'</span><span class="tl">'+t[2]+'</span><span class="prog">'+Math.min(n,t[1])+'/'+t[1]+'</span><button class="btn sm" data-act="tab" data-t="'+t[3]+'">Ir</button></div>'});
  h+='</div></div>';
  h+='<div class="card"><h3>Errores recientes</h3><div style="margin-top:8px">';
  if(!errs.length)h+='<p class="mut">Aún no hay errores. Ya llegarán, y de ellos se aprende.</p>';
  errs.forEach(function(e){var due=isDue(S.cards['error:'+e.id]);h+='<div class="err"><span class="pill">'+esc(e.t)+'</span> <span class="mut">'+esc(e.q||'')+'</span><br>'+(e.y?'<span class="del">'+esc(e.y)+'</span> → ':'')+'<span class="good">'+esc(e.r)+'</span>'+(due?'<div class="row"><button class="btn sm" data-act="gradeError" data-id="'+esc(e.id)+'" data-q="2">Aún no</button><button class="btn sm pri" data-act="gradeError" data-id="'+esc(e.id)+'" data-q="4">Lo recuerdo</button></div>':'<span class="mono mut"> · próxima revisión '+esc(S.cards['error:'+e.id].dueDate||'')+'</span>')+'</div>'});
  h+='</div></div>';
  h+='<div class="card"><h3>Tu perfil (para los ejemplos)</h3><p class="mut" style="margin:6px 0 12px">Estos nombres aparecen en frases, dictados y tarjetas. Cámbialos cuando quieras.</p><div class="grid2">'+
   [['pet','Mascota'],['friend','Amigo/a o compañero/a con manías'],['sis','Familiar o pareja'],['food','Comida favorita']].map(function(f){return '<div><label class="lab" for="pf-'+f[0]+'">'+f[1]+'</label><input id="pf-'+f[0]+'" value="'+esc(P[f[0]])+'"></div>'}).join('')+
   '<div><label class="lab" for="pf-goal">Objetivo diario (puntos)</label><input id="pf-goal" type="number" min="20" max="500" value="'+S.goal+'"></div></div><div class="row" style="margin-top:12px"><button class="btn pri" data-act="saveProfile">Guardar perfil</button></div></div>';
  h+='<div class="card"><h3>Copia de seguridad</h3><p class="mut" style="margin:6px 0 12px">Tu progreso vive solo en este dispositivo. Descarga una copia de vez en cuando, o restáurala en otro móvil.</p><div class="row"><button class="btn" data-act="export">Descargar copia</button><button class="btn" data-act="import">Restaurar copia</button><input id="impf" type="file" accept="application/json,.json" hidden></div></div>';
  var backupAge=S.lastBackup?Math.floor((Date.now()-S.lastBackup)/86400000):99;
  if(backupAge>=7)h+='<div class="card note warn"><b>Recordatorio de copia</b><p>Han pasado '+(S.lastBackup?backupAge:'más de 7')+' días desde la última copia. Descárgala para proteger tu progreso.</p></div>';
  h+='</div>';
  $('#p-today').innerHTML=h;
}

function getPlan(){
  if(S.sessionPlans[todayStr()]){
    var existing=S.sessionPlans[todayStr()],types=[['Key word transformations','transformations'],['Open cloze','cloze'],['Word formation','word-formation'],['Multiple-choice cloze','multiple-choice-cloze']];
    existing.forEach(function(b){var index=parseInt((b.id||'').replace('exam',''),10)-1;if(index>=0&&index<4){b.kind=types[index][1];b.title=types[index][0]}});
    return existing;
  }
  var errors={};S.errors.forEach(function(e){errors[e.t]=(errors[e.t]||0)+1});
  var weak=Object.keys(errors).sort(function(a,b){return errors[b]-errors[a]})[0]||'Inversion';
  var monthIndex=Math.min(35,Math.floor((Date.now()-new Date((S.startDate||todayStr())+'T12:00:00'))/2592000000));
  var lesson=RAW.curriculum&&RAW.curriculum.items?RAW.curriculum.items[monthIndex]:null;S.lessonIndex=monthIndex;
  var ex=[['Key word transformations','transformations'],['Open cloze','cloze'],['Word formation','word-formation'],['Multiple-choice cloze','multiple-choice-cloze']];
  var plan=[
    {id:'review',title:'Repaso SRS',minutes:10,tab:'vocab',done:false},
    {id:'grammar',title:'Gramática: '+(weakLabel&&weakLabel.indexOf('grammar')===0?weak.replace(/^grammar\s*·\s*/i,''):lesson?lesson.grammar:weak),minutes:15,tab:'gram',done:false},
    {id:'exam1',title:ex[0][0],kind:ex[0][1],minutes:4,tab:'reform',done:false},
    {id:'exam2',title:ex[1][0],kind:ex[1][1],minutes:4,tab:'reform',done:false},
    {id:'exam3',title:ex[2][0],kind:ex[2][1],minutes:4,tab:'reform',done:false},
    {id:'exam4',title:ex[3][0],kind:ex[3][1],minutes:3,tab:'reform',done:false},
    {id:'listening',title:'Listening y dictado',minutes:10,tab:'ear',done:false},
    {id:'writing',title:'Writing / reformulation',minutes:10,tab:'reform',done:false}
  ];
  var weakLabel=weak.toLowerCase();
  if(weakLabel.indexOf('dict')>=0||weakLabel.indexOf('listening')>=0){plan[6].minutes=15;plan[2].minutes=3;plan[3].minutes=3;plan[4].minutes=3;plan[5].minutes=2;plan[1].minutes=14}
  else if(weakLabel.indexOf('grammar')>=0||D.gram.some(function(g){return norm(g.title)===norm(weak)})){plan[1].minutes=20;plan[2].minutes=3;plan[3].minutes=3;plan[4].minutes=3;plan[5].minutes=2;plan[6].minutes=9}
  else if(weakLabel.indexOf('writing')>=0||weakLabel.indexOf('reform')>=0){plan[7].minutes=15;plan[2].minutes=3;plan[3].minutes=3;plan[4].minutes=3;plan[5].minutes=2;plan[1].minutes=14}
  else if(weakLabel.indexOf('cloze')>=0||weakLabel.indexOf('word-formation')>=0||weakLabel.indexOf('transformation')>=0||weakLabel.indexOf('exam')>=0){plan[1].minutes=13;plan[2].minutes=6;plan[3].minutes=5;plan[4].minutes=5;plan[5].minutes=4;plan[6].minutes=9;plan[7].minutes=8}
  S.sessionPlans[todayStr()]=plan;save();return plan;
}
function sessionPlanHtml(){
  var plan=getPlan(),total=plan.reduce(function(n,b){return n+b.minutes},0),done=plan.filter(function(b){return b.done}).length;
  var h='<div class="card"><div class="row" style="justify-content:space-between"><h3>Tu setlist de 60 minutos</h3><span class="pill">'+done+'/'+plan.length+' bloques</span></div><p class="mut">Plan de hoy · '+total+' min · los temas débiles se priorizan según tu historial de errores.</p>';
  plan.forEach(function(b,i){var nav=b.kind?'<button class="btn sm" data-act="examBlock" data-i="'+i+'">Ir</button>':'<button class="btn sm" data-act="tab" data-t="'+b.tab+'">Ir</button>';h+='<div class="task'+(b.done?' done':'')+'"><span class="box">'+(b.done?'✓':'')+'</span><span class="tl"><b>'+esc(b.title)+'</b><br><span class="mut">'+b.minutes+' min · <span id="remain-'+i+'">'+(ui.timerIndex===i?formatTime(timerRemaining):'temporizador listo')+'</span></span></span>'+nav+'<button class="btn sm '+(ui.timerIndex===i?'on':'')+'" data-act="timer" data-i="'+i+'">'+(ui.timerIndex===i?'Pausar':'Empezar')+'</button><button class="btn sm" data-act="moveBlock" data-i="'+i+'" data-d="-1" aria-label="Mover arriba">↑</button><button class="btn sm" data-act="moveBlock" data-i="'+i+'" data-d="1" aria-label="Mover abajo">↓</button><button class="btn sm" data-act="skipBlock" data-i="'+i+'">Omitir</button></div>'});
  return h+'<p class="mono" style="margin-top:8px">Tiempo estudiado hoy: <span id="studiedToday">'+Math.floor((day().seconds||0)/60)+'</span> min</p></div>';
}
function formatTime(seconds){return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')}
function toggleTimer(index){
  if(timerHandle){clearInterval(timerHandle);timerHandle=null;if(ui.timerIndex===index){save();rToday();return}}
  var block=getPlan()[index];if(!block||block.done)return;
  var same=ui.timerIndex===index;
  ui.timerIndex=index;ui.timerBlockId=block.id;if(!same||!timerRemaining)timerRemaining=block.minutes*60;
  timerHandle=setInterval(function(){
    timerRemaining=Math.max(0,timerRemaining-1);day().seconds=(day().seconds||0)+1;
    var currentPlan=getPlan(),currentIndex=currentPlan.findIndex(function(x){return x.id===ui.timerBlockId});
    ui.timerIndex=currentIndex;
    var el=$('#remain-'+currentIndex);if(el)el.textContent=formatTime(timerRemaining);
    var studied=$('#studiedToday');if(studied)studied.textContent=Math.floor(day().seconds/60);
    if(day().seconds%15===0)save();
    if(timerRemaining===0){clearInterval(timerHandle);timerHandle=null;if(currentIndex>=0)currentPlan[currentIndex].done=true;ui.timerIndex=null;ui.timerBlockId=null;save();rToday();toast('Bloque completado. Buen trabajo.')}
  },1000);
  rToday();
}
function rStats(){
  var h='<div class="stack"><div><p class="mono mut">Track 8</p><h2>Estadísticas</h2></div>';
  var sec=0;Object.keys(S.days).forEach(function(k){sec+=S.days[k].seconds||0});
  h+='<div class="grid2"><div class="card"><p class="mono mut">Racha</p><div class="big">'+calcStreak()+'</div><p>días</p></div><div class="card"><p class="mono mut">Tiempo total</p><div class="big">'+Math.floor(sec/60)+'</div><p>minutos estudiados</p></div></div>';
  var weekly=0;for(var wi=0;wi<7;wi++){var wd=S.days[addDays(todayStr(),-wi)];weekly+=wd?wd.seconds||0:0}
  h+='<div class="card"><h3>Tiempo de estudio</h3><p>Últimos 7 días: <b>'+Math.floor(weekly/60)+' min</b></p><div class="wlist">';
  for(var wdix=6;wdix>=0;wdix--){var dateKey=addDays(todayStr(),-wdix),daily=S.days[dateKey];h+='<div class="wi"><b>'+new Date(dateKey+'T12:00:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric'})+'</b><span class="t">'+Math.floor((daily?daily.seconds||0:0)/60)+' min</span></div>'}
  h+='</div></div>';
  h+='<div class="card"><h3>Precisión por habilidad</h3><div class="wlist">';
  var skills=['reform','cards','dict','listen','order','extra','exam'];
  var skillLabels={reform:'Transformaciones',cards:'Vocabulario',dict:'Dictado',listen:'Listening',order:'Orden de palabras',extra:'Práctica adicional',exam:'Ejercicios de examen'};
  skills.forEach(function(k){var n=0,c=0;Object.keys(S.days).forEach(function(d){n+=(S.days[d].attempts&&S.days[d].attempts[k])||0;c+=(S.days[d].correct&&S.days[d].correct[k])||0});h+='<div class="wi"><b>'+skillLabels[k]+'</b><span class="t">'+(n?Math.round(c/n*100):0)+'% · '+n+' intentos registrados</span></div>'});
  h+='</div></div><div class="card"><h3>Precisión por tema gramatical</h3><div class="wlist">';
  var topics={};Object.keys(S.days).forEach(function(d){var dd=S.days[d];Object.keys(dd.topicAttempts||{}).forEach(function(topic){topics[topic]=topics[topic]||{n:0,c:0};topics[topic].n+=dd.topicAttempts[topic];topics[topic].c+=(dd.topicCorrect||{})[topic]||0})});
  Object.keys(topics).forEach(function(topic){h+='<div class="wi"><b>'+esc(topic)+'</b><span class="t">'+Math.round(topics[topic].c/topics[topic].n*100)+'% · '+topics[topic].n+' intentos</span></div>'});
  if(!Object.keys(topics).length)h+='<p class="mut">Todavía no hay intentos guardados.</p>';
  h+='</div></div>';
  var currentMonth=RAW.curriculum?RAW.curriculum[Math.min(35,S.lessonIndex||0)]:null;
  var weekNo=Math.floor((Date.now()-new Date((S.startDate||todayStr())+'T12:00:00'))/604800000)+1;
  h+='<div class="card"><h3>Ruta de 36 meses</h3>';
  h+=currentMonth?'<p><b>Mes '+currentMonth.month+' · '+esc(currentMonth.level)+'</b>: '+esc(currentMonth.theme)+'</p><p><b>Grammar:</b> '+esc(currentMonth.grammar)+'</p><p><b>Vocab:</b> '+esc(currentMonth.vocabTopics.join(', '))+'</p><p><b>Writing:</b> '+esc(currentMonth.writingTaskType)+' · <b>Exam focus:</b> '+esc(currentMonth.examSkillFocus)+'</p>':'<p class="mut">Ruta curricular no disponible.</p>';
  h+='<p class="mut">Semana '+weekNo+' de 156 · '+(weekNo%6===0?'Semana de simulacro':'Próximo simulacro en '+(6-weekNo%6)+' semanas')+'</p><details><summary>Ver los 36 temas</summary><ol>'+RAW.curriculum.map(function(m){return '<li>Mes '+m.month+' · '+esc(m.level)+' · '+esc(m.theme)+'<br>'+esc(m.grammar)+' · '+esc(m.vocabTopics.join(', '))+' · '+esc(m.writingTaskType)+' · '+esc(m.examSkillFocus)+'</li>'}).join('')+'</ol></details></div>';
  h+='<div class="card"><h3>Actividad · últimos 90 días</h3><div class="heatmap">';
  for(var hi=89;hi>=0;hi--){var date=addDays(todayStr(),-hi),d=S.days[date],mins=d?Math.floor((d.seconds||0)/60):0;h+='<span title="'+date+': '+mins+' min" class="heat '+(mins>=60?'h3':mins>=30?'h2':mins>0?'h1':'')+'"></span>'}
  h+='</div></div><div class="card"><h3>Temas por reforzar</h3><div class="wlist">';
  var weak={};S.errors.forEach(function(e){weak[e.t]=(weak[e.t]||0)+1});
  Object.keys(weak).sort(function(a,b){return weak[b]-weak[a]}).slice(0,10).forEach(function(t){h+='<div class="wi"><b>'+esc(t)+'</b><span class="t">'+weak[t]+' errores</span></div>'});
  if(!Object.keys(weak).length)h+='<p class="mut">Todavía no hay errores registrados.</p>';
  var vocab=allWords();
  h+='</div></div><div class="card"><h3>Vocabulario aprendido</h3>'+[1,2,3,4].map(function(b){var n=vocab.filter(function(w){return S.cards[w.w]&&S.cards[w.w].box===b}).length;return '<span class="pill">Caja '+b+': '+n+'</span>'}).join(' ')+'</div></div>';
  $('#p-stats').innerHTML=h;
}
function rSpeak(){
  var target=D.dict[(new Date().getDate()-1)%D.dict.length];
  $('#p-speak').innerHTML='<div class="stack"><div><p class="mono mut">Track 9</p><h2>Hablar</h2></div><div class="card"><p class="mut">Escucha la frase, repítela en voz alta y compara el reconocimiento palabra por palabra.</p><p class="trick" id="speakTarget">'+esc(target)+'</p><div class="row"><button class="btn" data-say="'+encodeURIComponent(target)+'">Escuchar</button><button class="btn pri" data-act="speakStart">Grabar respuesta</button></div><div id="speakResult" style="margin-top:12px"></div><p class="mut" id="speakSupport"></p></div></div>';
}
function rSettings(){
  $('#p-settings').innerHTML='<div class="stack"><div><p class="mono mut">Track 10</p><h2>Ajustes</h2></div><div class="card"><h3>Modo IA opcional</h3><p class="mut">La clave se guarda únicamente en IndexedDB de este dispositivo y no se incluye en la copia de seguridad. Las solicitudes se envían directamente a Anthropic cuando usas una función de IA. La app sin clave funciona con su banco sin conexión.</p><p class="note warn" style="margin:10px 0">Aviso de coste: cada consulta puede generar cargos en tu cuenta de Anthropic. Para una petición breve, el coste suele ser bajo (estimación orientativa: menos de US$0.01; varía según modelo y longitud). Revisa las tarifas actuales antes de usarlo.</p><label class="lab" for="apiKeyInput">Clave de API de Anthropic</label><input id="apiKeyInput" type="password" autocomplete="off" placeholder="sk-ant-…"><div class="row" style="margin-top:10px"><button class="btn pri" data-act="saveApiKey">Guardar en este dispositivo</button><button class="btn" data-act="testApiKey" aria-label="Test key">Probar clave</button><button class="btn" data-act="clearApiKey">Eliminar clave</button><span id="apiStatus" class="mut">'+(apiKey?'Clave cargada':'Sin clave almacenada')+'</span></div><p id="apiTestStatus" class="note" role="status" aria-live="polite"></p></div><div class="card"><h3>Respaldo</h3><p>Exportar datos no incluye la clave de API.</p><button class="btn" data-act="tab" data-t="today">Gestionar copia en Hoy</button></div></div>';
}

/* ---------- TRACK 2: reformulate ---------- */
function exList(){
  var all=D.reform.concat(S.extraEx);
  return ui.rf==='All'?all:all.filter(function(e){return e.topic===ui.rf});
}
function writingPromptHtml(){
  var bank=D.banks['writing-prompts']||[],item=bank[(new Date().getDate()-1)%bank.length];
  if(!item)return '<p class="mut">No hay prompts cargados.</p>';
  return '<p class="trick">'+esc(item.taskType.toUpperCase())+' · '+esc(item.level)+'</p><p style="margin:10px 0">'+esc(item.prompt)+'</p><label class="lab" for="freeWriting">Tu respuesta</label><textarea id="freeWriting" rows="8" placeholder="Write your response in English…"></textarea><p class="mut">Revisa: ¿has respondido a todos los puntos? ¿Los párrafos están conectados? ¿El registro es adecuado?</p><button class="btn pri" data-act="writeCorrect">Corregir con IA</button><div id="writingResult" style="margin-top:10px"></div>';
}
async function correctWriting(){
  var item=D.banks['writing-prompts'][(new Date().getDate()-1)%D.banks['writing-prompts'].length],text=$('#freeWriting').value.trim();
  if(!text){toast('Escribe primero tu respuesta');return}
  if(!apiKey){toast('Guarda tu clave de Anthropic en Ajustes para activar la corrección IA');return}
  var out=$('#writingResult');out.innerHTML='<span class="spin"></span> Revisando tu texto…';
  try{
    var result=await claudeJSON('Writing task: '+item.prompt+'\nStudent response: '+text+'\nCorrect the writing and explain important grammar, vocabulary, cohesion and register issues. Preserve the learner’s ideas. Return JSON {"corrected":"full improved response","explanation":"clear explanation in English","strengths":["..."],"priorities":["..."]}.');
    if(result.corrected&&norm(result.corrected)!==norm(text))recErr('writing',item.taskType,text,result.corrected);
    out.innerHTML='<div class="note"><h3>Versión revisada</h3><p>'+esc(result.corrected||'')+'</p><p class="mut" style="margin-top:8px">'+esc(result.explanation||'')+'</p><b>Strengths</b><ul>'+(result.strengths||[]).map(esc).map(function(x){return '<li>'+x+'</li>'}).join('')+'</ul><b>Next steps</b><ul>'+(result.priorities||[]).map(esc).map(function(x){return '<li>'+x+'</li>'}).join('')+'</ul></div>';
    award(null,5);
  }catch(error){console.error(error);out.innerHTML='<p class="note warn">No se pudo corregir: '+esc(error.message||'comprueba la conexión y la clave en Ajustes')+'</p>'}
}
function examItem(){
  var plan=getPlan(),block=plan.filter(function(x){return x.kind===ui.examKind})[0];if(!block)return null;
  var banks={'transformations':D.reform,'cloze':D.banks.cloze,'word-formation':D.banks['word-formation'],'multiple-choice-cloze':D.banks['multiple-choice-cloze']};
  var items=banks[block.kind]||[];
  return items.filter(function(item){return isDue(S.cards['exam:'+block.kind+':'+item.id])})[0]||null;
}
function examPracticeHtml(){
  var plan=getPlan(),block=plan.filter(function(x){return x.kind===ui.examKind})[0],item=examItem();
  if(!block||!block.kind)return '';
  var resultKey=item?block.kind+':'+item.id:'';
  if(ui.examResultKey!==resultKey){ui.examResult=null;ui.examResultKey=resultKey}
  var h='<div class="card"><div class="row"><span class="pill">Examen · '+esc(block.title)+'</span><span class="mono mut">'+block.minutes+' min</span></div>';
  if(!item)return h+'<p class="mut" style="margin-top:10px">No hay ejercicios pendientes de revisión para este bloque. Se desbloquearán cuando vuelvan a estar a punto.</p></div>';
  ui.examCurrent={kind:block.kind,item:item};
  if(block.kind==='transformations'){
    h+='<p style="font-size:20px;margin-top:12px"><b>'+esc(item.s)+'</b></p><p class="trick">'+esc(item.i)+'</p><label class="lab" for="examAnswer">Tu respuesta</label><textarea id="examAnswer" rows="2"></textarea>';
  }else if(block.kind==='word-formation'){
    h+='<p style="font-size:20px;margin:12px 0">'+esc(item.sentence)+'</p><p class="mono mut">Word given: '+esc(item.baseWord)+'</p><label class="lab" for="examAnswer">Tu respuesta</label><input id="examAnswer" autocomplete="off">';
  }else{
    var gap=block.kind==='cloze'?item.gap:item.gap;
    h+='<p style="font-size:20px;margin:12px 0">'+esc(item.text)+'</p><p class="mut">'+esc(gap.prompt||'Choose the best answer.')+'</p>';
    if(block.kind==='cloze')h+='<label class="lab" for="examAnswer">Escribe la palabra que falta</label><input id="examAnswer" autocomplete="off">';
    else h+='<div class="stack">'+gap.choices.map(function(choice){return '<button class="btn" data-act="examCheck" data-answer="'+encodeURIComponent(choice)+'" style="text-align:left">'+esc(choice)+'</button>'}).join('')+'</div>';
  }
  if(block.kind!=='multiple-choice-cloze')h+='<div class="row" style="margin-top:10px"><button class="btn pri" data-act="examCheck">Comprobar</button></div>';
  h+='<div id="examResult" style="margin-top:10px">'+(ui.examResult||'')+'</div></div>';return h;
}
function checkExam(answer){
  var current=ui.examCurrent;if(!current)return;
  var item=current.item,kind=current.kind,key='exam:'+kind+':'+item.id,correct;
  if(kind==='transformations')correct=item.m.some(function(x){return norm(x)===norm(answer)});
  else if(kind==='word-formation')correct=norm(item.answer)===norm(answer);
  else correct=norm((kind==='cloze'?item.gap.answer:item.gap.answer))===norm(answer);
  var topic=item.topic||item.rule||kind,stats=day();stats.topicAttempts[topic]=(stats.topicAttempts[topic]||0)+1;if(correct)stats.topicCorrect[topic]=(stats.topicCorrect[topic]||0)+1;
  S.cards[key]=Object.assign(S.cards[key]||{},reviewItem(S.cards[key]||{},correct?4:1));
  if(correct){award('exam',5);ui.examResult='<p class="pill ok">Correcto</p><p class="good">'+esc(kind==='transformations'?item.m[0]:kind==='word-formation'?item.answer:item.gap.answer)+'</p>';ui.examCurrent=null}
  else{recErr(kind,item.topic||item.sentence||item.s,answer,kind==='transformations'?item.m[0]:kind==='word-formation'?item.answer:item.gap.answer);award('exam',0);ui.examResult='<p class="pill bad">Aún no. Vuelve a intentarlo; este ejercicio sigue pendiente.</p>'; }
  save();rReform();
}
function rReform(){
  var all=D.reform.concat(S.extraEx),topics=['All'];
  all.forEach(function(e){if(topics.indexOf(e.topic)<0)topics.push(e.topic)});
  var list=exList();if(ui.rx>=list.length)ui.rx=0;
  var ex=list[ui.rx];
  var h='<div class="stack"><div><p class="mono mut">Track 2</p><h2>Reformular</h2></div>';
  h+=examPracticeHtml();
  h+='<div class="chips">'+topics.map(function(t){return '<button class="btn sm'+(ui.rf===t?' on':'')+'" data-act="rfilter" data-v="'+esc(t)+'">'+esc(t)+'</button>'}).join('')+'</div>';
  if(!ex){h+='<p>No hay ejercicios en este tema.</p>'}
  else{
    h+='<div class="card"><div class="row" style="justify-content:space-between"><span class="pill">'+esc(ex.topic)+'</span><span class="mono mut">'+(ui.rx+1)+' / '+list.length+(S.exDone[ex.id]?' · hecho':'')+'</span></div>';
    h+='<p style="font-size:20px;margin:12px 0 6px"><b>'+esc(ex.s)+'</b></p><p class="trick">'+esc(ex.i)+'</p>';
    h+='<p class="mono mut" style="margin:14px 0 6px">Escribe hasta 3 versiones</p>';
    for(var k=0;k<3;k++)h+='<div style="margin-bottom:8px"><label class="lab" for="rv'+k+'">Versión '+(k+1)+'</label><textarea id="rv'+k+'" data-in="rv" data-k="'+k+'" rows="2">'+esc(ui.rv[k])+'</textarea></div>';
    h+='<div class="row"><button class="btn pri" data-act="rcheck">Comprobar</button><button class="btn" data-act="rsol">Ver soluciones</button><button class="btn" data-act="rnext">Otra frase</button></div>';
    h+='<div id="rres">'+(ui.rres||'')+'</div></div>';
  }
  h+='<div class="card"><h3>Más ejercicios</h3><p class="mut" style="margin:6px 0 10px">Necesita Claude: crea 4 frases nuevas del tema elegido ('+esc(ui.rf==='All'?'mezcla':ui.rf)+').</p><div class="row"><button class="btn" data-act="rgen">Generar más</button><span id="rgenS"></span></div></div>';
  h+='<div class="card"><h3>Writing prompt</h3>'+writingPromptHtml()+'</div>';
  h+='<div class="card"><h3>Corrige mis frases</h3><p class="mut" style="margin:6px 0 10px">Escribe una frase tuya en inglés. La IA la corrige si has guardado una clave; sin clave, usa las soluciones del banco.</p><label class="lab" for="myS">Tu frase</label><textarea id="myS" rows="2" placeholder="e.g. I am agree with you about the film"></textarea><div class="row" style="margin-top:10px"><button class="btn pri" data-act="rmine">Corregir y reformular</button></div><div id="mineRes" style="margin-top:12px"></div></div>';
  h+='</div>';
  $('#p-reform').innerHTML=h;
}
function showSolutions(ex){
  return '<div class="note" style="margin-top:12px"><p class="mono">Soluciones</p><ul style="margin:6px 0 6px 18px;padding:0">'+ex.m.map(function(m){return '<li>'+esc(m)+' '+aud(m)+'</li>'}).join('')+'</ul><p class="mut">'+esc(ex.r)+'</p></div>';
}
async function reformCheck(){
  var list=exList(),ex=list[ui.rx];if(!ex)return;
  var vs=ui.rv.map(function(v){return v.trim()}).filter(Boolean);
  if(!vs.length){toast('Escribe al menos una versión');return}
  var res=$('#rres');res.innerHTML='<p style="margin-top:12px"><span class="spin"></span> Comprobando…</p>';
  var html='',oks=0;
  try{
    var r=await claudeJSON(TEACHER+'Original sentence: "'+ex.s+'". Instruction given to the student: "'+ex.i+'". Student versions: '+JSON.stringify(vs)+'. For each version, decide if it is grammatical, natural, keeps the meaning and follows the instruction. Return {"results":[{"ok":true|false,"corrected":"corrected or confirmed version","explanation":"max 2 sentences naming the rule"}]} with one result per version, in order.');
    var rs=r.results||[];
    vs.forEach(function(v,i){var x=rs[i]||{};var ok=!!x.ok;if(ok)oks++;else recErr('reformular',ex.s,v,x.corrected||ex.m[0]);
      html+='<div class="card flat" style="margin-top:10px"><span class="pill '+(ok?'ok':'bad')+'">'+(ok?'Correcta':'A mejorar')+'</span> <b>'+esc(v)+'</b>'+(ok?'':'<p class="good" style="margin-top:6px">→ '+esc(x.corrected||'')+'</p>')+'<p class="mut" style="margin-top:6px">'+esc(x.explanation||'')+'</p></div>'});
    html+=showSolutions(ex);
  }catch(e){
    var ms=ex.m.map(norm);
    vs.forEach(function(v){var ok=ms.indexOf(norm(v))>=0;if(ok)oks++;else recErr('reformular',ex.s,v,ex.m[0]);
      html+='<div class="card flat" style="margin-top:10px"><span class="pill '+(ok?'ok':'bad')+'">'+(ok?'Coincide':'No coincide con una solución')+'</span> <b>'+esc(v)+'</b></div>'});
    html=NOCL+html+showSolutions(ex);
  }
  S.exDone[ex.id]=1;award('reform',oks*5,oks,vs.length);
  ui.rres=html;res.innerHTML=html;
}
async function reformGen(){
  var s=$('#rgenS');s.innerHTML='<span class="spin"></span>';
  var topic=ui.rf==='All'?pick(['Passive','Conditionals','Inversion','Reported speech','Relative clauses','Linkers','Wishes','Cleft','Modals','Participles']):ui.rf;
  try{
    var r=await claudeJSON(TEACHER+'Create 4 new "rewrite the sentence" exercises on the grammar topic "'+topic+'" at C1 level. Use light humour and these personal details where natural: cat '+P.pet+', friend '+P.friend+', family member '+P.sis+', favourite food '+P.food+', five-a-side football, Arctic Monkeys. Return {"items":[{"s":"original sentence","i":"short instruction such as Start with ... / Use ... / Turn it into ...","m":["model answer 1","model answer 2"],"r":"one-sentence rule"}]}');
    (r.items||[]).forEach(function(it,k){if(it&&it.s&&it.i&&it.m&&it.m.length)S.extraEx.push({id:'x'+Date.now()+k,topic:topic,s:it.s,i:it.i,m:it.m,r:it.r||''})});
    save();toast('Ejercicios añadidos');rReform();
  }catch(e){s.innerHTML='<span class="mut">Esta función necesita Claude y no funciona en la app instalada. Practica con el banco que ya tienes.</span>'}
}
async function reformMine(){
  var t=$('#myS').value.trim();if(!t)return;
  var out=$('#mineRes');out.innerHTML='<span class="spin"></span> Claude está leyendo…';
  try{
    var r=await claudeJSON(TEACHER+'Student sentence: "'+t+'". Correct it if needed, explain the main issue in at most 2 sentences, then give exactly 3 different ways to say it. Return {"corrected":"...","why":"...","versions":[{"label":"Formal","text":"..."},{"label":"Neutral","text":"..."},{"label":"Colloquial","text":"..."}]}');
    if(norm(r.corrected)!==norm(t))recErr('mi frase',t,t,r.corrected);
    var h='<p><span class="pill '+(norm(r.corrected)===norm(t)?'ok':'bad')+'">'+(norm(r.corrected)===norm(t)?'Bien':'Corregida')+'</span> <b class="good">'+esc(r.corrected)+'</b> '+aud(r.corrected)+'</p><p class="mut" style="margin:6px 0">'+esc(r.why||'')+'</p>';
    (r.versions||[]).forEach(function(v){h+='<div class="wi"><span class="pill">'+esc(v.label)+'</span><div class="t">'+esc(v.text)+'</div>'+aud(v.text)+'</div>'});
    out.innerHTML=h;award(null,5);
  }catch(e){out.innerHTML='<p class="note warn">Corregir frases tuyas necesita Claude y no funciona en la app instalada. Ábrela desde el enlace de Claude para usarlo.</p>'}
}

/* ---------- TRACK 3: vocabulary ---------- */
var BOX_LABELS=['Nueva','Inicial','En progreso','Consolidada','Dominada'];
function allWords(){
  var base=D.vocab.map(function(v){return {w:v[0],pos:v[1],es:v[2],ex:v[3]}});
  (D.banks.collocations||[]).forEach(function(x){base.push({w:x.collocation,pos:'collocation',es:x.meaning,ex:x.example})});
  (D.banks['phrasal-verbs']||[]).forEach(function(x){base.push({w:x.verb,pos:'phrasal verb',es:x.meaning,ex:x.example})});
  D.idioms.forEach(function(x){base.push({w:x[0],pos:'idiom',es:x[2],ex:x[3]})});
  var seen={};return base.concat(S.words).filter(function(x){var k=norm(x.w);if(seen[k])return false;seen[k]=true;return true});
}
function cardState(w){return S.cards[w]||{box:1,due:todayStr(),dueDate:todayStr(),ease:2.5,interval:0,lapses:0,seen:0}}
function grade(w,ok){
  var c=cardState(w.w),t=todayStr(),scheduled=reviewItem(c,ok?4:1);
  c.seen=(c.seen||0)+1;
  Object.assign(c,scheduled);
  c.due=c.dueDate;
  if(ok){award('cards',3)}
  else{recErr('tarjeta',w.es,'',w.w);award('cards',0);ui.retrySeen=ui.retrySeen||{};if(!ui.retrySeen[w.w]&&ui.vq.length&&ui.vi<ui.vq.length){ui.retrySeen[w.w]=1;ui.vq.push(w.w)}}
  S.cards[w.w]=c;save();
}
function startSession(){
  var t=todayStr();
  ui.retrySeen={};
  ui.vq=shuffle(allWords().filter(function(w){var c=S.cards[w.w];return !c||isDue(c)})).slice(0,20).map(function(w){return w.w});
  ui.vi=0;ui.flip=false;ui.wres=null;
}
function wordBy(k){return allWords().filter(function(w){return w.w===k})[0]}
function blank(ex,w){var re=new RegExp(w.split(' ')[0].slice(0,Math.max(3,w.split(' ')[0].length-2))+'\\w*','i');return ex.replace(re,'_____')}
function rVocab(){
  var all=allWords(),cnt=[0,0,0,0,0],t=todayStr(),due=0;
  all.forEach(function(w){var c=S.cards[w.w];if(c){cnt[c.box]++;if(c.due<=t)due++}else{due++}});
  var h='<div class="stack"><div><p class="mono mut">Track 3</p><h2>Vocabulario</h2></div>';
  h+='<div class="boxes">'+[1,2,3,4].map(function(b){return '<span class="pill">Caja '+b+' · '+BOX_LABELS[b]+' · <b>'+cnt[b]+'</b></span>'}).join('')+'<span class="pill">Nuevas · <b>'+(all.length-cnt[1]-cnt[2]-cnt[3]-cnt[4])+'</b></span><span class="pill on" style="background:var(--hi);color:var(--on-hi)">Hoy toca · <b>'+due+'</b></span></div>';
  h+='<div class="chips">'+[['cards','Tarjetas'],['write','Escribir'],['list','Lista']].map(function(m){return '<button class="btn sm'+(ui.vmode===m[0]?' on':'')+'" data-act="vmode" data-v="'+m[0]+'">'+m[1]+'</button>'}).join('')+'</div>';
  if(ui.vmode==='list'){
    h+='<div class="card"><label class="lab" for="vs">Buscar (inglés o español)</label><input id="vs" data-in="vsearch" value="'+esc(ui.vsearch)+'" placeholder="e.g. reacio / thrive"><div class="wlist" id="vlist" style="margin-top:10px">'+vList()+'</div></div>';
    h+='<div class="card"><h3>Añade tus palabras</h3><div class="grid2" style="margin-top:10px"><div><label class="lab" for="nw">Inglés</label><input id="nw"></div><div><label class="lab" for="ne">Español</label><input id="ne"></div></div><div style="margin-top:8px"><label class="lab" for="nx">Ejemplo (opcional)</label><input id="nx"></div><div class="row" style="margin-top:10px"><button class="btn pri" data-act="addword">Añadir palabra</button></div></div>';
  }else{
    if(!ui.vq.length||ui.vi>=ui.vq.length){
      h+='<div class="card"><h3>'+(ui.vq.length?'Sesión terminada':'Sesión de hoy')+'</h3><p class="mut" style="margin:6px 0 10px">'+(due?('Hay '+due+' palabras para repasar o aprender. Cada sesión usa hasta 20.'):'No tienes nada pendiente hoy. Puedes repasar igualmente.')+'</p><button class="btn pri" data-act="vstart">'+(due?'Empezar sesión':'Repasar 20 al azar')+'</button></div>';
    }else{
      var w=wordBy(ui.vq[ui.vi]);
      if(!w){ui.vi++;return rVocab()}
      h+='<p class="mono mut">'+(ui.vi+1)+' / '+ui.vq.length+'</p>';
      if(ui.vmode==='cards'){
        h+='<div class="card flash" data-act="flip" tabindex="0" role="button" aria-label="Girar tarjeta">';
        if(!ui.flip){h+='<span class="pill">'+esc(w.pos)+'</span><div class="w">'+esc(w.w)+'</div><span class="mut">Toca para ver la traducción</span>'}
        else{h+='<div class="w">'+esc(w.w)+'</div><p style="font-size:20px"><b>'+esc(w.es)+'</b></p><p class="mut">'+esc(w.ex)+'</p>'}
        h+='</div><div class="row">'+aud(w.w)+(w.ex?aud(w.ex):'')+'</div>';
        if(ui.flip)h+='<div class="row"><button class="btn" data-act="vgrade" data-ok="0" style="flex:1">Fallé</button><button class="btn pri" data-act="vgrade" data-ok="1" style="flex:1">Lo sabía</button></div>';
      }else{
        h+='<div class="card"><span class="pill">'+esc(w.pos)+'</span><p style="font-size:24px;margin:10px 0"><b>'+esc(w.es)+'</b></p>'+(w.ex?'<p class="mut">'+esc(blank(w.ex,w.w))+'</p>':'')+'<label class="lab" for="wa" style="margin-top:12px">Escríbelo en inglés</label><input id="wa" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="row" style="margin-top:10px"><button class="btn pri" data-act="wcheck">Comprobar</button></div><div id="wres">'+(ui.wres||'')+'</div></div>';
      }
    }
  }
  h+='</div>';
  $('#p-vocab').innerHTML=h;
}
function vList(){
  var q=norm(ui.vsearch),all=allWords().filter(function(w){return !q||norm(w.w).indexOf(q)>=0||norm(w.es).indexOf(q)>=0});
  var own=S.words.map(function(w){return w.w});
  return all.map(function(w){var c=S.cards[w.w];return '<div class="wi"><div class="t"><b>'+esc(w.w)+'</b> <span class="pill">'+esc(w.pos)+'</span> <span class="mono mut">'+(c?'caja '+c.box:'nueva')+'</span><br>'+esc(w.es)+'<br><span class="mut">'+esc(w.ex||'')+'</span></div><div class="row">'+aud(w.w)+(own.indexOf(w.w)>=0?'<button class="btn sm" data-act="delword" data-w="'+esc(w.w)+'">Borrar</button>':'')+'</div></div>'}).join('')||'<p class="mut">Sin resultados.</p>';
}

/* ---------- TRACK 4: listening ---------- */
function rEar(){
  var s=D.dict[ui.di%D.dict.length];
  var listening=D.banks['listening-texts'][ui.li%D.banks['listening-texts'].length];
  var h='<div class="stack"><div><p class="mono mut">Track 4</p><h2>Oído</h2></div>';
  h+='<div class="card"><h3>Dictado '+(ui.di%D.dict.length+1)+' / '+D.dict.length+'</h3><p class="mut" style="margin:6px 0 12px">Escucha, escribe lo que oigas y compara palabra por palabra. Empieza lento y sube la velocidad.</p><div class="row"><button class="btn pri" data-act="dplay" data-rate="0.6">Lento</button><button class="btn pri" data-act="dplay" data-rate="0.85">Medio</button><button class="btn pri" data-act="dplay" data-rate="1">Normal</button><button class="btn" data-act="dplay" data-rate="1.2">Rápido</button></div><label class="lab" for="dt" style="margin-top:14px">Lo que oyes</label><textarea id="dt" rows="3" autocapitalize="off" spellcheck="false"></textarea><div class="row" style="margin-top:10px"><button class="btn pri" data-act="dcheck">Comparar</button><button class="btn" data-act="dnext">Otro dictado</button></div><div id="dres" style="margin-top:12px">'+(ui.dres||'')+'</div></div>';
  h+='<div class="card"><h3>Listening · '+esc(listening.title)+'</h3><p class="mut">'+esc(listening.level)+' · Escucha primero, responde y revela después la transcripción.</p><div class="row"><button class="btn pri" data-say="'+encodeURIComponent(listening.text)+'">Escuchar</button><button class="btn" data-act="listenReveal">'+(ui.showListen?'Ocultar transcripción':'Mostrar transcripción')+'</button><button class="btn" data-act="listenNext">Siguiente texto</button></div>';
  h+='<div class="stack" style="margin-top:14px"><h4>Comprensión</h4>'+(listening.questions||[]).map(function(q){var response=ui.listenAnswers[q.id],correctChoice=response&&response.answer;return '<div class="wi"><div class="t"><b>'+esc(q.question)+'</b></div><div class="stack">'+q.choices.map(function(choice){var chosen=response&&choice===correctChoice;return '<button class="btn '+(chosen?(response.correct?'on':''):'')+'" data-act="listenAnswer" data-q="'+esc(q.id)+'" data-answer="'+encodeURIComponent(choice)+'" style="text-align:left"'+(response?' disabled':'')+'>'+esc(choice)+'</button>'}).join('')+'</div>'+(response?'<p class="'+(response.correct?'good':'del')+'">'+(response.correct?'Correct.':'Not quite. Correct answer: '+esc(q.answer))+' '+esc(q.explanation)+'</p>':'')+'</div>'}).join('')+'</div>';
  h+=(ui.showListen?'<p class="note" style="margin-top:10px">'+esc(listening.text)+'</p>':'')+'</div>';
  h+='<div class="card"><h3>Lengua hablada</h3><p class="mut" style="margin:6px 0 10px">Así suena el inglés de verdad. Pulsa para oír la forma hablada y la completa.</p><div class="wlist">';
  D.colloq.forEach(function(c){h+='<div class="wi"><div class="t"><b>'+esc(c[0])+'</b> <span class="mut">= '+esc(c[1])+'</span><br>'+esc(c[2])+'<br><span class="mut">'+esc(c[3])+'</span></div><div class="row"><button class="btn sm" data-say="'+encodeURIComponent(c[0])+'" data-rate="1">Hablada</button><button class="btn sm" data-say="'+encodeURIComponent(c[1])+'" data-rate="0.8">Completa</button><button class="btn sm" data-say="'+encodeURIComponent(c[3])+'" data-rate="1">Frase</button></div></div>'});
  h+='</div></div></div>';
  $('#p-ear').innerHTML=h;
}
function diffWords(exp,got){
  var a=norm(exp).split(' ').filter(Boolean),b=norm(got).split(' ').filter(Boolean),n=a.length,m=b.length,L=[],i,j;
  for(i=0;i<=n;i++){L.push(new Array(m+1).fill(0))}
  for(i=n-1;i>=0;i--)for(j=m-1;j>=0;j--)L[i][j]=a[i]===b[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  var out=[],ok=0;i=0;j=0;
  while(i<n&&j<m){
    if(a[i]===b[j]){out.push('<span class="ok">'+esc(a[i])+'</span>');ok++;i++;j++}
    else if(L[i+1][j]>=L[i][j+1]){out.push('<span class="miss">'+esc(a[i])+'</span>');i++}
    else{out.push('<span class="extra">'+esc(b[j])+'</span>');j++}
  }
  while(i<n){out.push('<span class="miss">'+esc(a[i])+'</span>');i++}
  while(j<m){out.push('<span class="extra">'+esc(b[j])+'</span>');j++}
  return {html:out.join(' '),acc:n?ok/n:0};
}

/* ---------- TRACK 5: songs ---------- */
function artistList(){return D.artists.concat(S.artists.map(function(n){return {n:n,why:'Añadido por ti.'}}))}
function rSongs(){
  var h='<div class="stack"><div><p class="mono mut">Track 5</p><h2>Canciones</h2></div>';
  if(ui.song!==null&&S.songs[ui.song]){h+=songView(S.songs[ui.song]);h+='</div>';$('#p-songs').innerHTML=h;return}
  h+='<div class="grid2">'+artistList().map(function(a){var q=encodeURIComponent(a.n);return '<div class="card"><h3>'+esc(a.n)+'</h3><p class="mut" style="margin:6px 0 10px">'+esc(a.why)+'</p><div class="row"><a class="btn sm" href="https://open.spotify.com/search/'+q+'" target="_blank" rel="noopener">Spotify</a><a class="btn sm" href="https://www.youtube.com/results?search_query='+q+'" target="_blank" rel="noopener">YouTube</a></div></div>'}).join('')+'</div>';
  h+='<div class="row"><input id="na" placeholder="Añade otro artista" style="flex:1;min-width:180px"><button class="btn" data-act="addartist">Añadir ficha</button></div>';
  h+='<div class="card"><h3>Nueva lección</h3><p class="mut" style="margin:6px 0 12px">Escucha la canción y pega aquí su letra. Se guarda solo en tu cuenta, y Claude solo la usa para crear tu lección.</p><div class="grid2"><div><label class="lab" for="st">Título</label><input id="st"></div><div><label class="lab" for="sa">Artista</label><input id="sa"></div></div><label class="lab" for="sl" style="margin-top:10px">Letra</label><textarea id="sl" rows="8"></textarea><div class="row" style="margin-top:10px"><button class="btn pri" data-act="songadd">Guardar canción</button></div></div>';
  h+='<div class="card"><h3>Mis canciones</h3><div class="wlist" style="margin-top:8px">';
  if(!S.songs.length)h+='<p class="mut">Todavía no hay canciones. Pega una letra arriba y se convierte en una lección.</p>';
  S.songs.forEach(function(s,i){h+='<div class="wi"><div class="t"><b>'+esc(s.title)+'</b><br><span class="mut">'+esc(s.artist)+(s.lesson?' · lección lista':'')+'</span></div><div class="row"><button class="btn sm pri" data-act="songopen" data-i="'+i+'">Abrir</button><button class="btn sm" data-act="songdel" data-i="'+i+'">Borrar</button></div></div>'});
  h+='</div></div></div>';
  $('#p-songs').innerHTML=h;
}
var STOP=new Set('the and that this with have from your they their there what when were would could about which these those them then than into just like been will shall because while where being does did done dont cant wont'.split(' '));
function gapSet(song){
  var toks=[],idx=0;
  song.lyrics.split('\n').forEach(function(line){(line.match(/[A-Za-z’']+/g)||[]).forEach(function(w){toks.push({w:w,i:idx++})})});
  var lv=song.level||2,minLen=lv===1?6:lv===2?4:3,dens=lv===1?12:lv===2?6:3;
  var elig=toks.filter(function(t){return t.w.length>=minLen&&!STOP.has(t.w.toLowerCase().replace(/[’']/g,''))});
  var rnd=mulberry(song.seed||1),set={};
  for(var k=0;k<elig.length;k+=dens){var ch=elig.slice(k,k+dens);set[ch[Math.floor(rnd()*ch.length)].i]=1}
  return set;
}
function lyricsHtml(song){
  var set=gapSet(song),idx=0,out='';
  song.lyrics.split('\n').forEach(function(line){
    if(!line.trim()){out+='<div class="ln">&nbsp;</div>';return}
    out+='<div class="ln">'+line.split(/([A-Za-z’']+)/).map(function(p,n){
      if(n%2===0)return esc(p);
      var i=idx++;
      if(set[i])return '<input class="gap" data-w="'+encodeURIComponent(p)+'" style="width:'+Math.max(5,p.length+2)+'ch" aria-label="hueco" autocomplete="off" autocapitalize="off" spellcheck="false">';
      return esc(p);
    }).join('')+'</div>';
  });
  return out;
}
function songView(s){
  var h='<div class="row"><button class="btn sm" data-act="songback">← Canciones</button></div><div class="hero"><p class="mono" style="color:var(--hi)">'+esc(s.artist)+'</p><h2>'+esc(s.title)+'</h2></div>';
  var L=s.lesson;
  if(!L){
    h+='<div class="card"><h3>Lección</h3><p class="mut" style="margin:6px 0 10px">Claude lee la letra y prepara: de qué trata, vocabulario, lengua coloquial, gramática, versos para reformular y preguntas.</p><button class="btn pri" data-act="songgen">Crear lección (necesita Claude)</button><span id="songS"></span></div>';
  }else{
    h+='<div class="card"><h3>De qué trata</h3><p style="margin-top:6px">'+esc(L.about||'')+'</p></div>';
    h+='<div class="card"><h3>Vocabulario</h3><div class="wlist" style="margin-top:8px">'+(L.vocab||[]).map(function(v){return '<div class="wi"><div class="t"><b>'+esc(v.w)+'</b> · '+esc(v.es)+'<br><span class="mut">'+esc(v.ex||'')+'</span></div><div class="row">'+aud(v.w)+'<button class="btn sm" data-act="songword" data-w="'+encodeURIComponent(v.w)+'" data-es="'+encodeURIComponent(v.es)+'" data-ex="'+encodeURIComponent(v.ex||'')+'">A tarjetas</button></div></div>'}).join('')+'</div></div>';
    h+='<div class="card"><h3>Lengua coloquial</h3><div class="wlist" style="margin-top:8px">'+(L.colloquial||[]).map(function(v){return '<div class="wi"><div class="t"><b>'+esc(v.form)+'</b><br>'+esc(v.meaning)+'</div>'+aud(v.form)+'</div>'}).join('')+'</div></div>';
    h+='<div class="card"><h3>Gramática</h3><div class="wlist" style="margin-top:8px">'+(L.grammar||[]).map(function(v){return '<div class="wi"><div class="t"><b>'+esc(v.point)+'</b><br><span class="mut">'+esc(v.example||'')+'</span><br>'+esc(v.explain||'')+'</div></div>'}).join('')+'</div></div>';
  }
  h+='<div class="card"><h3>Huecos en toda la letra</h3><div class="row" style="margin:8px 0 12px"><span class="mono">Nivel</span>'+[1,2,3].map(function(l){return '<button class="btn sm'+((s.level||2)===l?' on':'')+'" data-act="gaplevel" data-l="'+l+'">'+['Fácil','Medio','Difícil'][l-1]+'</button>'}).join('')+'<button class="btn sm" data-act="gapshuffle">Cambiar huecos</button></div><div class="lyr" id="lyr">'+lyricsHtml(s)+'</div><div class="row" style="margin-top:12px"><button class="btn pri" data-act="gapcheck">Comprobar</button><button class="btn" data-act="gapshow">Mostrar respuestas</button><span id="gapS" class="mono"></span></div></div>';
  if(L){
    var lines=s.lyrics.split('\n').filter(function(x){return x.trim()});
    h+='<div class="card"><h3>Reformula versos</h3><div class="stack" style="margin-top:8px">'+(L.rewrite||[]).map(function(r,k){var line=lines[(r.line||1)-1]||'';return '<div><p><b>'+esc(line)+'</b></p><p class="trick" style="margin:6px 0">'+esc(r.task)+'</p><textarea data-in="srw" data-k="'+k+'" rows="2" id="srw'+k+'"></textarea></div>'}).join('')+'</div><div class="row" style="margin-top:10px"><button class="btn pri" data-act="srwcheck">Comprobar</button></div><div id="srwRes"></div></div>';
    h+='<div class="card"><h3>Preguntas</h3><div class="stack" style="margin-top:8px">'+(L.questions||[]).map(function(q,k){return '<div><label class="lab" for="sq'+k+'">'+esc(q)+'</label><textarea id="sq'+k+'" rows="2"></textarea></div>'}).join('')+'</div><div class="row" style="margin-top:10px"><button class="btn pri" data-act="sqcheck">Comprobar</button></div><div id="sqRes"></div></div>';
  }
  return h;
}
async function songGen(){
  var s=S.songs[ui.song],st=$('#songS');st.innerHTML=' <span class="spin"></span> Preparando la lección…';
  var n=s.lyrics.split('\n').filter(function(x){return x.trim()}).length;
  try{
    var r=await claudeJSON(TEACHER+'The student pasted the lyrics of "'+s.title+'" by '+s.artist+' to study. Create a lesson. Never quote more than 4 consecutive words from the lyrics. Return {"about":"3-4 sentences on what the song is about","vocab":[{"w":"word or phrase","es":"traducción al español","ex":"your own example sentence, not from the lyrics"}] (8 items),"colloquial":[{"form":"colloquial form or slang from the lyrics","meaning":"meaning in Spanish and plain English"}] (up to 5),"grammar":[{"point":"grammar point","example":"short own example","explain":"2 sentences"}] (3 items),"rewrite":[{"line":number between 1 and '+n+' (non-empty line number),"task":"instruction like Put it in the passive / Report it / Use a conditional"}] (3 items),"questions":["comprehension or opinion question"] (4 items)}. Lyrics:\n'+s.lyrics.slice(0,6000));
    s.lesson=r;save();rSongs();award('extra',10);
  }catch(e){st.innerHTML='<p class="note warn" style="margin-top:10px">Crear la lección necesita Claude y no funciona en la app instalada. Los huecos de abajo sí funcionan.</p>'}
}
async function claudeBatch(kind){
  var s=S.songs[ui.song],res=$(kind==='rw'?'#srwRes':'#sqRes'),L=s.lesson,items=[];
  var lines=s.lyrics.split('\n').filter(function(x){return x.trim()});
  if(kind==='rw'){(L.rewrite||[]).forEach(function(r,k){var v=($('#srw'+k)||{}).value||'';if(v.trim())items.push({prompt:'Rewrite this line: "'+(lines[(r.line||1)-1]||'')+'" Task: '+r.task,answer:v.trim()})})}
  else{(L.questions||[]).forEach(function(q,k){var v=($('#sq'+k)||{}).value||'';if(v.trim())items.push({prompt:q,answer:v.trim()})})}
  if(!items.length){toast('Escribe alguna respuesta');return}
  res.innerHTML='<p style="margin-top:10px"><span class="spin"></span> Comprobando…</p>';
  try{
    var r=await claudeJSON(TEACHER+'Correct these student answers about the song "'+s.title+'". Be kind. For each: is it correct and natural? Return {"results":[{"ok":true|false,"better":"improved version","explanation":"max 2 sentences naming the rule"}]} in order. Items: '+JSON.stringify(items));
    var h='',oks=0;(r.results||[]).forEach(function(x,i){if(x.ok)oks++;else recErr('canción',items[i].prompt,items[i].answer,x.better||'');h+='<div class="card flat" style="margin-top:10px"><span class="pill '+(x.ok?'ok':'bad')+'">'+(x.ok?'Bien':'A mejorar')+'</span> <b>'+esc(items[i].answer)+'</b>'+(x.ok?'':'<p class="good" style="margin-top:6px">→ '+esc(x.better||'')+'</p>')+'<p class="mut">'+esc(x.explanation||'')+'</p></div>'});
    res.innerHTML=h;award('extra',oks*4);
  }catch(e){res.innerHTML='<p class="note warn" style="margin-top:10px">Esta corrección necesita Claude y no funciona en la app instalada.</p>'}
}

/* ---------- TRACK 6: grammar ---------- */
function rGram(){
  var h='<div class="stack"><div><p class="mono mut">Track 6</p><h2>Gramática</h2></div>';
  h+='<div class="legend">'+Object.keys(D.roles).map(function(k){return '<span class="blk r-'+k+'">'+D.roles[k]+'</span>'}).join('')+'</div>';
  D.gram.forEach(function(g,gi){
    h+='<div class="card"><h3>'+(gi+1)+'. '+esc(g.title)+'</h3><div class="stack" style="margin:12px 0">';
    g.blocks.forEach(function(b){
      var txt=b.map(function(x){return x[0]}).join(' ').replace(/ ,/g,',');
      h+='<div><div class="blocks">'+b.map(function(x){return '<div class="blk r-'+x[1]+'"><span>'+esc(x[0])+'</span><small>'+esc(x[2]||D.roles[x[1]])+'</small></div>'}).join('')+'</div><div style="margin-top:6px">'+aud(txt)+'</div></div>';
    });
    var review=S.cards['grammar:'+g.id]||{},due=isDue(review);
    h+='</div><p class="trick">Truco: '+esc(g.trick)+'</p><p class="mono mut">'+(due?'Repaso pendiente':'Próximo repaso: '+esc(review.dueDate||''))+'</p>'+(due?'<div class="row"><button class="btn sm" data-act="gradeGrammar" data-id="'+esc(g.id)+'" data-q="2">Difícil</button><button class="btn sm pri" data-act="gradeGrammar" data-id="'+esc(g.id)+'" data-q="4">Lo sé</button></div>':'')+'</div>';
  });
  h+='<div class="card"><h3>30 frases hechas</h3><div class="row" style="margin:10px 0"><button class="btn pri" data-act="igame">Minijuego (5 preguntas)</button></div><div id="igame"></div><label class="lab" for="is">Buscar</label><input id="is" data-in="isearch" value="'+esc(ui.isearch)+'"><div class="wlist" id="ilist" style="margin-top:10px">'+idiomList()+'</div></div>';
  h+='<div class="card"><h3>Collocations</h3><div class="wlist" style="margin-top:8px">'+(D.banks.collocations||[]).map(function(x){return '<div class="wi"><div class="t"><b>'+esc(x.collocation)+'</b><br>'+esc(x.meaning)+'<br><span class="mut">'+esc(x.example)+'</span></div>'+aud(x.collocation)+'</div>'}).join('')+'</div></div>';
  h+='<div class="card"><h3>Phrasal verbs</h3><div class="wlist" style="margin-top:8px">'+(D.banks['phrasal-verbs']||[]).map(function(x){return '<div class="wi"><div class="t"><b>'+esc(x.verb)+'</b><br>'+esc(x.meaning)+'<br><span class="mut">'+esc(x.example)+'</span></div>'+aud(x.verb)+'</div>'}).join('')+'</div></div>';
  h+='</div>';
  $('#p-gram').innerHTML=h;
}
function idiomList(){
  var q=norm(ui.isearch);
  return D.idioms.filter(function(x){return !q||norm(x[0]+' '+x[1]+' '+x[2]).indexOf(q)>=0}).map(function(x){
    var added=S.idiomsAdded.indexOf(x[0])>=0;
    return '<div class="wi"><div class="t"><b>'+esc(x[0])+'</b><br><span class="mono mut">Literal</span> '+esc(x[1])+'<br><span class="mono mut">Significa</span> <b>'+esc(x[2])+'</b><br><span class="mut">'+esc(x[3])+'</span></div><div class="row">'+aud(x[0])+'<button class="btn sm" data-act="idiomadd" data-w="'+encodeURIComponent(x[0])+'"'+(added?' disabled':'')+'>'+(added?'En tarjetas':'A tarjetas')+'</button></div></div>';
  }).join('')||'<p class="mut">Sin resultados.</p>';
}
function igameStart(){
  ui.gq=shuffle(D.idioms).slice(0,5).map(function(x){var wrong=shuffle(D.idioms.filter(function(y){return y[0]!==x[0]})).slice(0,3).map(function(y){return y[2]});return {q:x,opts:shuffle(wrong.concat([x[2]]))}});
  ui.gi=0;ui.gscore=0;igameRender();
}
function igameRender(){
  var el=$('#igame');if(!el)return;
  if(ui.gi>=ui.gq.length){el.innerHTML='<div class="note" style="margin-bottom:12px"><b>'+ui.gscore+' / '+ui.gq.length+'</b> aciertos.</div>';award('extra',ui.gscore*5);ui.gq=null;return}
  var g=ui.gq[ui.gi];
  el.innerHTML='<div class="note" style="margin-bottom:12px"><p class="mono">'+(ui.gi+1)+' / '+ui.gq.length+'</p><p style="font-size:20px"><b>'+esc(g.q[0])+'</b> '+aud(g.q[0])+'</p><p class="mut">Literal: '+esc(g.q[1])+'</p><div class="stack" style="margin-top:8px">'+g.opts.map(function(o,i){return '<button class="btn" data-act="ianswer" data-i="'+i+'" style="text-align:left">'+esc(o)+'</button>'}).join('')+'</div></div>';
}

/* ---------- TRACK 7: word order ---------- */
function woAll(){return D.wo.concat(S.extraWO)}
function woList(){var a=woAll();return ui.wf==='All'?a:a.filter(function(x){return x.rule===ui.wf})}
function woSetup(){
  var l=woList();if(ui.wi>=l.length)ui.wi=0;var it=l[ui.wi];if(!it)return;
  var toks=it.a[0].split(' ').map(function(w,i){return {w:w,i:i}}),p,tries=0;
  var acc=it.a.map(function(a){return a.split(' ').join(' ')});
  do{p=shuffle(toks);tries++}while(tries<8&&acc.indexOf(p.map(function(t){return t.w}).join(' '))>=0);
  ui.wpool=p;ui.wbuilt=[];ui.wres2=null;
}
function rOrder(){
  var rules=['All'];woAll().forEach(function(x){if(rules.indexOf(x.rule)<0)rules.push(x.rule)});
  var l=woList(),it=l[ui.wi];
  if(it&&!ui.wpool.length&&!ui.wbuilt.length)woSetup();
  var h='<div class="stack"><div><p class="mono mut">Track 7</p><h2>Orden de palabras</h2></div>';
  h+='<div class="chips">'+rules.map(function(r){return '<button class="btn sm'+(ui.wf===r?' on':'')+'" data-act="wfilter" data-v="'+esc(r)+'">'+esc(r)+'</button>'}).join('')+'</div>';
  if(!it){h+='<p>No hay frases con esta regla.</p></div>';$('#p-order').innerHTML=h;return}
  h+='<div class="card"><div class="row" style="justify-content:space-between"><span class="pill">'+esc(it.rule)+'</span><span class="mono mut">'+(ui.wi+1)+' / '+l.length+'</span></div><p style="font-size:22px;margin:12px 0"><b>'+esc(it.es)+'</b></p>';
  h+='<p class="mono mut" style="margin-bottom:6px">Tu frase</p><div class="slot tokens" id="built">'+ui.wbuilt.map(function(t,k){return '<button class="tok" data-act="wunpick" data-k="'+k+'">'+esc(t.w)+'</button>'}).join('')+'</div>';
  h+='<p class="mono mut" style="margin:12px 0 6px">Palabras</p><div class="tokens">'+ui.wpool.map(function(t,k){return '<button class="tok" data-act="wpick" data-k="'+k+'">'+esc(t.w)+'</button>'}).join('')+'</div>';
  h+='<div class="row" style="margin-top:14px"><button class="btn pri" data-act="wcheck2">Comprobar</button><button class="btn" data-act="wreset">Borrar</button><button class="btn" data-act="wvalid">¿Mi orden también vale?</button><button class="btn" data-act="wsol">Soluciones</button><button class="btn" data-act="wnext">Siguiente</button></div><div id="wres2">'+(ui.wres2||'')+'</div></div>';
  h+='<div class="card"><h3>Frases nuevas</h3><p class="mut" style="margin:6px 0 10px">Necesita Claude: crea 4 frases más sobre la regla elegida ('+esc(ui.wf==='All'?'mezcla':ui.wf)+').</p><div class="row"><button class="btn" data-act="wgen">Generar frases</button><span id="wgenS"></span></div></div></div>';
  $('#p-order').innerHTML=h;
}
function woAccepted(it){return it.a.concat(S.woOk[it.id]||[]).map(norm)}
function woText(){return ui.wbuilt.map(function(t){return t.w}).join(' ')}

/* ---------- events ---------- */
document.addEventListener('click',async function(e){
  var say=e.target.closest('[data-say]');
  if(say){speak(decodeURIComponent(say.dataset.say),parseFloat(say.dataset.rate)||1);return}
  var a=e.target.closest('[data-act]');if(!a)return;
  var act=a.dataset.act,v=a.dataset.v;
  switch(act){
  case 'export':{try{var backup=Object.assign({},S,{lastBackup:Date.now()}),blob=new Blob([JSON.stringify(backup)],{type:'application/json'});var u=URL.createObjectURL(blob);var an=document.createElement('a');an.href=u;an.download='english-setlist-'+todayStr()+'.json';document.body.appendChild(an);an.click();an.remove();S.lastBackup=backup.lastBackup;save();setTimeout(function(){URL.revokeObjectURL(u)},4000);toast('Copia descargada')}catch(er){console.error(er);toast('No se pudo descargar')}break}
  case 'import':{var f=$('#impf');f.onchange=function(){var fl=f.files&&f.files[0];if(!fl)return;var rd=new FileReader();rd.onload=function(){try{var o=JSON.parse(rd.result);if(!o||typeof o!=='object'||!o.days)throw 0;S=Object.assign(defState(),o);P=S.profile;build();save();header();go('today');toast('Copia restaurada')}catch(er){toast('Ese archivo no es una copia válida')}};rd.readAsText(fl)};f.click();break}
  case 'tab':go(a.dataset.t);break;
  case 'gradeGrammar':{var grammarId=a.dataset.id,grammarItem=D.gram.filter(function(g){return g.id===grammarId})[0];if(grammarItem){var grammarKey='grammar:'+grammarId,qg=parseInt(a.dataset.q,10),gday=day(),topic=grammarItem.title;S.cards[grammarKey]=reviewItem(S.cards[grammarKey]||{},qg);gday.topicAttempts[topic]=(gday.topicAttempts[topic]||0)+1;if(qg>=3)gday.topicCorrect[topic]=(gday.topicCorrect[topic]||0)+1;else recErr('grammar · '+topic,topic,'','Revisit the rule and examples');save();rGram()}break}
  case 'gradeError':{var errorId=a.dataset.id,errorKey='error:'+errorId;S.cards[errorKey]=reviewItem(S.cards[errorKey]||{},parseInt(a.dataset.q,10));save();rToday();break}
  case 'examBlock':{var selectedBlock=getPlan()[parseInt(a.dataset.i,10)];ui.examKind=selectedBlock&&selectedBlock.kind;ui.examResult=null;ui.examResultKey=null;ui.examCurrent=null;go('reform');break}
  case 'examCheck':{var answer=a.dataset.answer?decodeURIComponent(a.dataset.answer):($('#examAnswer')||{}).value||'';if(!answer.trim()){toast('Escribe una respuesta');break}checkExam(answer);break}
  case 'timer':toggleTimer(parseInt(a.dataset.i,10));break;
  case 'skipBlock':{var plan=getPlan(),bi=parseInt(a.dataset.i,10);plan[bi].done=true;if(ui.timerIndex===bi&&timerHandle){clearInterval(timerHandle);timerHandle=null;ui.timerIndex=null;ui.timerBlockId=null}save();rToday();break}
  case 'moveBlock':{var plan2=getPlan(),mi=parseInt(a.dataset.i,10),dest=mi+parseInt(a.dataset.d,10);if(dest>=0&&dest<plan2.length){var moving=plan2.splice(mi,1)[0];plan2.splice(dest,0,moving);if(timerHandle)ui.timerIndex=plan2.findIndex(function(x){return x.id===ui.timerBlockId});save();rToday()}break}
  case 'speakStart':{
    var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){$('#speakSupport').textContent='Este navegador no ofrece reconocimiento de voz. Puedes practicar repitiendo y comparando manualmente.';break}
    var recognition=new SR();recognition.lang='en-GB';recognition.interimResults=false;recognition.maxAlternatives=1;
    $('#speakSupport').textContent='Escuchando…';recognition.onresult=function(ev){var heard=ev.results[0][0].transcript,cmp=diffWords($('#speakTarget').textContent,heard);$('#speakResult').innerHTML='<p><b>Has dicho:</b> '+esc(heard)+'</p><div class="dw">'+cmp.html+'</div><p>'+Math.round(cmp.acc*100)+'% de palabras coinciden.</p>';$('#speakSupport').textContent='Verde: coincide; rojo: faltó; tachado: palabra adicional.'};
    recognition.onerror=function(ev){$('#speakSupport').textContent='No se pudo reconocer el audio: '+esc(ev.error||'error')};
    recognition.onend=function(){if($('#speakSupport').textContent==='Escuchando…')$('#speakSupport').textContent='No se detectó una respuesta. Prueba otra vez en un lugar más silencioso.'};
    recognition.start();break}
  case 'saveApiKey':{var key=$('#apiKeyInput').value.trim();if(key&&!key.startsWith('sk-ant-')){toast('La clave no parece una clave de Anthropic');break}try{await saveApiKey(key);apiKey=key;$('#apiStatus').textContent=key?'Clave guardada solo en este dispositivo':'Sin clave almacenada';$('#apiKeyInput').value='';toast('Ajustes guardados')}catch(err){console.error(err);toast('No se pudo guardar en IndexedDB')}break}
  case 'testApiKey':await testAnthropicKey();break;
  case 'clearApiKey':{try{await saveApiKey('');apiKey='';rSettings();toast('Clave eliminada')}catch(err){console.error(err);toast('No se pudo eliminar la clave')}break}
  case 'theme':{var cur=document.documentElement.getAttribute('data-theme');var dark=cur?cur==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.setAttribute('data-theme',dark?'light':'dark');break}
  case 'saveProfile':{['pet','friend','sis','food'].forEach(function(k){var x=$('#pf-'+k).value.trim();if(x)P[k]=x});S.profile=P;var g=parseInt($('#pf-goal').value,10);if(g>=20&&g<=500)S.goal=g;build();save();header();rToday();toast('Perfil guardado');break}
  case 'rfilter':ui.rf=v;ui.rx=0;ui.rv=['','',''];ui.rres=null;rReform();break;
  case 'rnext':{ui.rx++;ui.rv=['','',''];ui.rres=null;rReform();break}
  case 'rsol':{var ex=exList()[ui.rx];ui.rres=showSolutions(ex);$('#rres').innerHTML=ui.rres;break}
  case 'rcheck':reformCheck();break;
  case 'rgen':reformGen();break;
  case 'rmine':reformMine();break;
  case 'vmode':ui.vmode=v;if(v!=='list'&&!ui.vq.length)startSession();rVocab();break;
  case 'vstart':startSession();rVocab();break;
  case 'flip':ui.flip=!ui.flip;rVocab();break;
  case 'vgrade':{var w=wordBy(ui.vq[ui.vi]);grade(w,a.dataset.ok==='1');ui.vi++;ui.flip=false;ui.wres=null;rVocab();break}
  case 'wcheck':{
    var w2=wordBy(ui.vq[ui.vi]),val=norm($('#wa').value),ok=val===norm(w2.w)||val===norm(w2.w.replace(/^to /,''))||('to '+val)===norm(w2.w);
    ui.wres='<p style="margin-top:12px"><span class="pill '+(ok?'ok':'bad')+'">'+(ok?'Correcto':'Casi')+'</span> <b class="good">'+esc(w2.w)+'</b></p><p class="mut">'+esc(w2.ex)+'</p><div class="row" style="margin-top:8px">'+aud(w2.w)+'<button class="btn pri" data-act="wnextcard">Siguiente</button></div>';
    ui.lastOk=ok;$('#wres').innerHTML=ui.wres;a.disabled=true;break}
  case 'wnextcard':{var w3=wordBy(ui.vq[ui.vi]);grade(w3,!!ui.lastOk);ui.vi++;ui.wres=null;rVocab();break}
  case 'addword':{var en=$('#nw').value.trim(),es=$('#ne').value.trim(),ex2=$('#nx').value.trim();if(!en||!es){toast('Falta el inglés o el español');break}if(allWords().some(function(x){return x.w.toLowerCase()===en.toLowerCase()})){toast('Ya la tienes');break}S.words.push({w:en,pos:'mía',es:es,ex:ex2});save();toast('Palabra añadida');rVocab();break}
  case 'delword':{var dw=decodeURIComponent(v||a.dataset.w);S.words=S.words.filter(function(x){return x.w!==dw});delete S.cards[dw];save();rVocab();break}
  case 'dplay':speak(D.dict[ui.di%D.dict.length],parseFloat(a.dataset.rate));break;
  case 'dcheck':{var got=$('#dt').value;if(!got.trim()){toast('Escribe lo que oyes');break}var exp=D.dict[ui.di%D.dict.length],d=diffWords(exp,got),pct=Math.round(d.acc*100),wordCount=norm(exp).split(' ').filter(Boolean).length;if(pct<100)recErr('dictado','',got.trim(),exp);award('dict',Math.round(20*d.acc),d.acc*wordCount,wordCount);ui.dres='<div class="dw">'+d.html+'</div><p style="margin-top:8px"><b>'+pct+'%</b> de palabras correctas. Verde: bien. Rojo: te faltó. Tachado: sobra.</p><div class="row" style="margin-top:8px">'+aud(exp)+'</div>';$('#dres').innerHTML=ui.dres;break}
  case 'dnext':ui.di++;ui.dres=null;rEar();break;
  case 'listenReveal':ui.showListen=!ui.showListen;rEar();break;
  case 'listenNext':ui.li++;ui.showListen=false;rEar();break;
  case 'listenAnswer':{var currentListen=D.banks['listening-texts'][ui.li%D.banks['listening-texts'].length],listenQ=currentListen.questions.filter(function(q){return q.id===a.dataset.q})[0],listenAnswer=decodeURIComponent(a.dataset.answer);if(listenQ&&!ui.listenAnswers[listenQ.id]){var listenCorrect=norm(listenAnswer)===norm(listenQ.answer);ui.listenAnswers[listenQ.id]={answer:listenAnswer,correct:listenCorrect};if(!listenCorrect)recErr('listening · '+currentListen.title,listenQ.question,listenAnswer,listenQ.answer);award('listen',listenCorrect?1:0,listenCorrect?1:0,1);rEar()}break}
  case 'writeCorrect':correctWriting();break;
  case 'addartist':{var n=$('#na').value.trim();if(n&&S.artists.indexOf(n)<0){S.artists.push(n);save();rSongs()}break}
  case 'songadd':{var t=$('#st').value.trim(),ar=$('#sa').value.trim(),ly=$('#sl').value.replace(/\r/g,'').trim();if(!t||!ly){toast('Falta el título o la letra');break}S.songs.push({title:t,artist:ar||'—',lyrics:ly,level:2,seed:Math.floor(Math.random()*9999)+1,lesson:null});save();ui.song=S.songs.length-1;rSongs();break}
  case 'songopen':ui.song=parseInt(a.dataset.i,10);rSongs();window.scrollTo(0,0);break;
  case 'songback':ui.song=null;rSongs();break;
  case 'songdel':{S.songs.splice(parseInt(a.dataset.i,10),1);save();rSongs();break}
  case 'songgen':songGen();break;
  case 'songword':{var sw=decodeURIComponent(a.dataset.w);if(!allWords().some(function(x){return x.w===sw})){S.words.push({w:sw,pos:'canción',es:decodeURIComponent(a.dataset.es),ex:decodeURIComponent(a.dataset.ex)});save();toast('Añadida a tus tarjetas')}break}
  case 'gaplevel':{S.songs[ui.song].level=parseInt(a.dataset.l,10);save();rSongs();break}
  case 'gapshuffle':{S.songs[ui.song].seed=Math.floor(Math.random()*99999)+1;save();rSongs();break}
  case 'gapcheck':{var ok2=0,tot=0;$$('#lyr input.gap').forEach(function(i){tot++;var good=norm(i.value)===norm(decodeURIComponent(i.dataset.w));i.classList.remove('ok','bad');if(i.value.trim()){i.classList.add(good?'ok':'bad')}if(good)ok2++;else if(i.value.trim())recErr('canción','hueco',i.value.trim(),decodeURIComponent(i.dataset.w))});$('#gapS').textContent=ok2+' / '+tot;award('extra',Math.min(20,ok2));break}
  case 'gapshow':$$('#lyr input.gap').forEach(function(i){i.value=decodeURIComponent(i.dataset.w);i.classList.remove('bad');i.classList.add('ok')});break;
  case 'srwcheck':claudeBatch('rw');break;
  case 'sqcheck':claudeBatch('q');break;
  case 'idiomadd':{var iw=decodeURIComponent(a.dataset.w),it=D.idioms.filter(function(x){return x[0]===iw})[0];if(it&&S.idiomsAdded.indexOf(iw)<0){S.words.push({w:it[0],pos:'idiom',es:it[2],ex:it[3]});S.idiomsAdded.push(iw);save();toast('Añadida a tus tarjetas');$('#ilist').innerHTML=idiomList()}break}
  case 'igame':igameStart();break;
  case 'ianswer':{var gg=ui.gq[ui.gi],pickd=gg.opts[parseInt(a.dataset.i,10)];if(pickd===gg.q[2])ui.gscore++;else recErr('frase hecha',gg.q[0],pickd,gg.q[2]);ui.gi++;igameRender();break}
  case 'wfilter':ui.wf=v;ui.wi=0;ui.wpool=[];ui.wbuilt=[];rOrder();break;
  case 'wpick':{var k=parseInt(a.dataset.k,10);ui.wbuilt.push(ui.wpool.splice(k,1)[0]);rOrder();break}
  case 'wunpick':{var k2=parseInt(a.dataset.k,10);ui.wpool.push(ui.wbuilt.splice(k2,1)[0]);rOrder();break}
  case 'wreset':ui.wpool=ui.wpool.concat(ui.wbuilt);ui.wbuilt=[];ui.wres2=null;rOrder();break;
  case 'wnext':ui.wi++;ui.wpool=[];ui.wbuilt=[];ui.wres2=null;rOrder();break;
  case 'wsol':{var it2=woList()[ui.wi];ui.wres2='<div class="note" style="margin-top:12px"><p class="mono">Órdenes correctos</p><ul style="margin:6px 0 0 18px;padding:0">'+it2.a.concat(S.woOk[it2.id]||[]).map(function(x){return '<li>'+esc(x)+' '+aud(x)+'</li>'}).join('')+'</ul></div>';$('#wres2').innerHTML=ui.wres2;break}
  case 'wcheck2':{
    var it3=woList()[ui.wi];if(ui.wpool.length){toast('Faltan palabras por colocar');break}
    var okk=woAccepted(it3).indexOf(norm(woText()))>=0;
    if(okk){award('order',8,1);ui.wres2='<p style="margin-top:12px"><span class="pill ok">Correcto</span> '+aud(woText())+'</p>'}
    else{recErr('orden',it3.es,woText(),it3.a[0]);award('order',0,0);ui.wres2='<p style="margin-top:12px"><span class="pill bad">Ese orden no aparece en mis soluciones</span></p><p class="mut" style="margin-top:6px">Pulsa «¿Mi orden también vale?» y Claude lo revisa.</p>'}
    $('#wres2').innerHTML=ui.wres2;break}
  case 'wvalid':{
    var it4=woList()[ui.wi];if(ui.wpool.length){toast('Termina de ordenar la frase');break}
    var r2=$('#wres2');r2.innerHTML='<p style="margin-top:12px"><span class="spin"></span> Claude lo está revisando…</p>';
    try{
      var res=await claudeJSON(TEACHER+'Spanish prompt: "'+it4.es+'". Reference English: "'+it4.a[0]+'". Student order: "'+woText()+'". Is the student sentence grammatical, natural and equivalent in meaning (ignore capitalisation and punctuation)? Return {"valid":true|false,"why":"max 2 sentences naming the word-order rule"}');
      if(res.valid){S.woOk[it4.id]=(S.woOk[it4.id]||[]).concat([woText()]);save();award('order',8,1)}else{recErr('orden',it4.es,woText(),it4.a[0]);award('order',0,0)}
      ui.wres2='<p style="margin-top:12px"><span class="pill '+(res.valid?'ok':'bad')+'">'+(res.valid?'También vale':'No vale')+'</span></p><p class="mut" style="margin-top:6px">'+esc(res.why||'')+'</p>';
    }catch(err){ui.wres2=NOCL+'<ul style="margin:8px 0 0 18px">'+it4.a.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>'}
    r2.innerHTML=ui.wres2;break}
  case 'wgen':{
    var sp=$('#wgenS');sp.innerHTML='<span class="spin"></span>';
    var rule=ui.wf==='All'?pick(['Inversion','Indirect questions','Reported speech','Cleft sentences','Conditionals','Phrasal verbs']):ui.wf;
    try{
      var gr=await claudeJSON(TEACHER+'Create 4 word-order exercises on "'+rule+'" for a Spanish speaker at C1. Each has a Spanish sentence to translate (light humour; details you may use: cat '+P.pet+', friend '+P.friend+', '+P.sis+', '+P.food+', football, Arctic Monkeys) and 1 to 3 correct English orders. No commas or punctuation in the English. 6 to 12 words. Return {"items":[{"es":"...","a":["...","..."]}]}');
      (gr.items||[]).forEach(function(x,j){if(x&&x.es&&x.a&&x.a.length)S.extraWO.push({id:'xw'+Date.now()+j,rule:rule,es:x.es,a:x.a.map(function(s){return String(s).replace(/[.,;:!?]/g,'').trim()})})});
      save();toast('Frases añadidas');rOrder();
    }catch(err){sp.innerHTML='<span class="mut">Esta función necesita Claude y no funciona en la app instalada. Sigue con las frases del banco.</span>'}
    break}
  }
});
document.addEventListener('input',function(e){
  var t=e.target,k=t.dataset&&t.dataset.in;if(!k)return;
  if(k==='rv')ui.rv[parseInt(t.dataset.k,10)]=t.value;
  else if(k==='vsearch'){ui.vsearch=t.value;$('#vlist').innerHTML=vList()}
  else if(k==='isearch'){ui.isearch=t.value;$('#ilist').innerHTML=idiomList()}
});
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.id==='wa'){var b=$('[data-act="wcheck"]');if(b&&!b.disabled)b.click()}if((e.key==='Enter'||e.key===' ')&&e.target.classList&&e.target.classList.contains('flash')){e.preventDefault();e.target.click()}});

/* ---------- start ---------- */
setStatus();
(async function(){
  try{await loadContent()}catch(contentError){console.error(contentError);$('#saveState').textContent=contentError.message;return}
  S=await loadState(LS,defState);S.errors=S.errors||[];S.cards=S.cards||{};
  S.errors.forEach(function(error){if(!error.id){error.id='legacy'+Date.now()+Math.random().toString(36).slice(2,7);S.cards['error:'+error.id]=reviewItem({},1)}});
  P=S.profile||defState().profile;build();header();go('today');
  if(!S.startDate)S.startDate=todayStr();
  try{apiKey=await loadApiKey()}catch(keyError){console.error('Could not access locally stored API key.',keyError)}
  try{
    if(window.claude&&window.claude.use){
      try{sample=await window.claude.use('sample')}catch(e){sample=null}
      try{db=await window.claude.use('db');var u=await window.claude.use('user');uid=u?await u.id():null}catch(e){db=null;uid=null}
    }
    if(db&&uid){
      var snap=await db.doc('data/users/'+uid+'/state').get();
      if(snap.exists){
        var r=JSON.parse(JSON.stringify(snap.data()));
        if((r.upd||0)>(S.upd||0)){S=Object.assign(defState(),r);P=S.profile;build();try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){}header();go(ui.tab)}
        else{dirty=true;flush()}
      }else{dirty=true;flush()}
      where='cuenta';
    }
  }catch(e){where='navegador'}
  setStatus();
})();
if('serviceWorker' in navigator)window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(error){console.error('Service worker registration failed.',error)})});
})();
