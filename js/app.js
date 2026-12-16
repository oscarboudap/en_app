import { reviewItem, isDue } from './scheduler.js';
import { loadState, saveState } from './storage.js';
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
var RAW={
vocab:[
["reluctant","adj","reacio/a","{friend} was reluctant to admit that {pet} had outsmarted him."],
["thrive","v","prosperar; sentirse a gusto","{pet} thrives on chaos and cardboard boxes."],
["overwhelmed","adj","abrumado/a","I felt overwhelmed by the 14 tabs I had open."],
["hinder","v","obstaculizar","Slow wifi hinders my progress more than my grammar does."],
["undermine","v","socavar, minar","Constant interruptions undermine your confidence."],
["striking","adj","llamativo, sorprendente","There is a striking similarity between that riff and early Arctic Monkeys."],
["cope with","phr v","sobrellevar, hacer frente a","How do you cope with Monday mornings and a cat on your face?"],
["flaw","n","defecto, fallo","The plan has one fatal flaw: it relies on {friend} being on time."],
["landmark","n/adj","hito; histórico","It was a landmark album for British indie rock."],
["bear in mind","phr","tener en cuenta","Bear in mind that the final starts at nine."],
["shrug off","phr v","restar importancia a","She shrugged off the criticism and kept playing."],
["fierce","adj","feroz, intenso","The rivalry in our Sunday five-a-side league is fierce."],
["stumble upon","phr v","encontrar por casualidad","I stumbled upon a brilliant band while looking for a phone charger."],
["meaningful","adj","significativo","Make your practice meaningful, not just long."],
["outcome","n","resultado","The outcome of the match surprised everyone, especially the goalkeeper."],
["considerable","adj","considerable","It took a considerable amount of coffee to finish that report."],
["rely on","phr v","depender de, confiar en","You can't rely on autocorrect to save you."],
["gradually","adv","poco a poco","Gradually, my listening improved and the panic faded."],
["insight","n","idea reveladora, perspectiva","The documentary gave me real insight into how films are edited."],
["tackle","v","abordar, afrontar","Let's tackle the hardest exercise first."],
["appeal","v/n","atraer; atractivo","Pineapple on pizza does not appeal to me."],
["drawback","n","inconveniente","The only drawback is the six-hour flight."],
["render","v","volver, dejar (+ adj)","The glitch rendered the app completely useless."],
["prone to","adj","propenso/a a","I'm prone to losing my keys in my own flat."],
["trivial","adj","trivial, insignificante","Don't argue over trivial things like who finishes the {food}."],
["rigorous","adj","riguroso/a","The exam was rigorous but fair."],
["mediocre","adj","mediocre","The sequel was mediocre at best."],
["seamless","adj","fluido, sin fisuras","The band made a seamless transition between songs."],
["pitfall","n","trampa, peligro","A common pitfall is translating word for word."],
["endeavour","n","esfuerzo, empeño","Learning a language is a lifelong endeavour."],
["compelling","adj","convincente; absorbente","A compelling plot kept me up until 3 a.m."],
["plausible","adj","plausible","His excuse sounded plausible until {pet} knocked the proof off the shelf."],
["notorious","adj","de mala fama","The stage was notorious for its terrible sound."],
["scarce","adj","escaso/a","Good seats were scarce, so we stood."],
["breakthrough","n","avance decisivo","Learning to think in English was my breakthrough."],
["fluctuate","v","fluctuar","My motivation fluctuates with the weather."],
["reckon","v","creer, suponer (coloq.)","I reckon {sis} will win the quiz tonight."],
["sceptical","adj","escéptico/a","I'm sceptical about miracle diets and miracle apps."],
["foster","v","fomentar","Good teachers foster curiosity."],
["reinforce","v","reforzar","Songs reinforce vocabulary better than lists do."],
["oblige","v","obligar","I felt obliged to laugh at his joke."],
["spot","v","divisar, detectar","Can you spot the mistake in this sentence?"],
["lenient","adj","indulgente","The referee was far too lenient."],
["vague","adj","vago/a, impreciso/a","Her answer was vague, which is never a good sign."],
["whereas","conj","mientras que","I love {food}, whereas {friend} prefers pasta."],
["hardly ever","adv","casi nunca","{friend} hardly ever replies on time."],
["hence","adv","por lo tanto","It was cheap, hence the huge queue."],
["sneak","v","colarse, moverse a hurtadillas","{pet} sneaked into my suitcase again."],
["flaky","adj","informal: poco fiable","{friend} is flaky: he cancels ten minutes before."],
["hassle","n","molestia, lío","Parking was a real hassle."],
["knackered","adj","UK, coloq.: hecho/a polvo","After the match I was absolutely knackered."],
["grab","v","coger, agarrar","Let's grab a coffee before the gig."],
["crave","v","ansiar, tener antojo de","I crave croquetas after midnight."],
["skim","v","leer por encima","Skim the text first, then read it closely."],
["stand out","phr v","destacar","Her voice really stands out on that track."],
["give up","phr v","rendirse, dejarlo","Don't give up halfway through the chorus."],
["put up with","phr v","aguantar, soportar","I can't put up with loud chewing during a film."],
["come across","phr v","encontrarse con; parecer","He comes across as shy, but he is hilarious."],
["turn out","phr v","resultar, acabar siendo","It turned out the file was empty."],
["get away with","phr v","salirse con la suya","{pet} gets away with everything."]
],
reform:[
{id:"r1",topic:"Passive",s:"The band cancelled the gig at the last minute.",i:"Turn it into the passive.",m:["The gig was cancelled by the band at the last minute.","The gig was cancelled at the last minute."],r:"Passive = be + past participle. The 'by' agent is optional when it is obvious or unimportant."},
{id:"r2",topic:"Passive",s:"People say that {pet} hates Mondays.",i:"Start with '{pet}'.",m:["{pet} is said to hate Mondays."],r:"Personal passive with reporting verbs: subject + is said / thought / believed + to-infinitive."},
{id:"r3",topic:"Conditionals",s:"If I had known the exam was today, I would have revised.",i:"Start with 'Had'.",m:["Had I known the exam was today, I would have revised."],r:"Third conditional can drop 'if' and invert: Had + subject + past participle."},
{id:"r4",topic:"Conditionals",s:"If you don't send the file, I can't open it.",i:"Use 'unless'.",m:["Unless you send the file, I can't open it.","I can't open it unless you send the file."],r:"'Unless' means 'if ... not', so the verb after it stays positive."},
{id:"r5",topic:"Inversion",s:"I had barely sat down when the fire alarm went off.",i:"Start with 'Barely'.",m:["Barely had I sat down when the fire alarm went off."],r:"Negative adverbials at the start trigger inversion: auxiliary before subject."},
{id:"r6",topic:"Inversion",s:"You will rarely find a better {food} than my gran's.",i:"Start with 'Rarely'.",m:["Rarely will you find a better {food} than my gran's."],r:"Rarely / seldom / never at the start of a clause: auxiliary + subject + verb."},
{id:"r7",topic:"Inversion",s:"I didn't realise until later that my phone was on silent.",i:"Start with 'Not until'.",m:["Not until later did I realise that my phone was on silent."],r:"'Not until' + time phrase, then auxiliary + subject. The auxiliary carries the tense."},
{id:"r8",topic:"Reported speech",s:"\"I'll call you tomorrow,\" said {friend}.",i:"Report it, starting with '{friend} said'.",m:["{friend} said (that) he would call me the next day.","{friend} said (that) he would call me the following day."],r:"Backshift will → would, and shift the time words: tomorrow → the next / following day."},
{id:"r9",topic:"Reported speech",s:"\"Why didn't you reply?\" she asked me.",i:"Report it, starting with 'She asked me'.",m:["She asked me why I hadn't replied.","She asked me why I had not replied."],r:"Reported questions use statement order (no do/did, no inversion) and backshift the tense."},
{id:"r10",topic:"Relative clauses",s:"The singer is from Sheffield. I met her last year.",i:"Join them with a relative clause.",m:["The singer I met last year is from Sheffield.","The singer (whom) I met last year is from Sheffield.","The singer that I met last year is from Sheffield."],r:"A defining relative clause identifies the noun. The relative pronoun can be dropped when it is the object."},
{id:"r11",topic:"Relative clauses",s:"My flatmate owns six guitars. He never plays any of them.",i:"Join them using 'none of which'.",m:["My flatmate owns six guitars, none of which he ever plays.","My flatmate owns six guitars, none of which he plays."],r:"Quantifier + of + which/whom introduces a non-defining clause, separated by a comma."},
{id:"r12",topic:"Linkers",s:"The tickets were expensive. We went anyway.",i:"Use 'Despite'.",m:["Despite the tickets being expensive, we went anyway.","Despite the expensive tickets, we went anyway.","Despite the tickets being expensive, we went."],r:"Despite + noun phrase or -ing form (never a full clause with a finite verb)."},
{id:"r13",topic:"Linkers",s:"He trained hard because he wanted to win the five-a-side final.",i:"Use 'so as to'.",m:["He trained hard so as to win the five-a-side final."],r:"'So as to' + base verb expresses purpose, and the subject of both parts must be the same."},
{id:"r14",topic:"Wishes",s:"I regret not learning to drive earlier.",i:"Use 'I wish'.",m:["I wish I had learned to drive earlier.","I wish I had learnt to drive earlier."],r:"Wish + past perfect for regrets about the past."},
{id:"r15",topic:"Wishes",s:"It's annoying that you always leave 14 tabs open.",i:"Use 'I wish'.",m:["I wish you wouldn't always leave 14 tabs open.","I wish you wouldn't leave 14 tabs open all the time."],r:"Wish + would for annoying habits or things we want someone to change."},
{id:"r16",topic:"Causative",s:"A technician fixed my laptop yesterday.",i:"Use 'have'.",m:["I had my laptop fixed yesterday."],r:"Causative: have + object + past participle when someone else does the job for us."},
{id:"r17",topic:"Cleft",s:"{friend}'s lateness annoys me most.",i:"Start with 'What'.",m:["What annoys me most is {friend}'s lateness."],r:"Wh-cleft: What + clause + be + focused element. It puts the emphasis at the end."},
{id:"r18",topic:"Cleft",s:"I lost my keys, not my phone.",i:"Start with 'It was'.",m:["It was my keys that I lost, not my phone.","It was my keys I lost, not my phone."],r:"It-cleft: It + be + focused element + that-clause, good for contrast."},
{id:"r19",topic:"Modals",s:"I'm sure he forgot the password.",i:"Use 'must'.",m:["He must have forgotten the password."],r:"Deduction about the past: must / can't / might + have + past participle."},
{id:"r20",topic:"Modals",s:"Perhaps the train was delayed.",i:"Use 'might'.",m:["The train might have been delayed."],r:"Possibility about the past: might + have + past participle. A passive adds 'been'."},
{id:"r21",topic:"Participles",s:"As I was walking home, I realised I had forgotten my keys.",i:"Use an -ing clause.",m:["Walking home, I realised I had forgotten my keys.","Walking home, I realised I'd forgotten my keys."],r:"A participle clause replaces the 'as' clause when both actions share the same subject."},
{id:"r22",topic:"Comparisons",s:"The sequel isn't as good as the original.",i:"Use 'than'.",m:["The original is better than the sequel."],r:"Not as + adj + as can be flipped: swap the subjects and use the comparative + than."}
],
wo:[
{id:"w1",rule:"Frequency adverbs",es:"Siempre llego tarde los lunes.",a:["I always arrive late on Mondays","On Mondays I always arrive late"]},
{id:"w2",rule:"Indirect questions",es:"¿Sabes a qué hora empieza el concierto?",a:["Do you know what time the concert starts"]},
{id:"w3",rule:"Inversion",es:"No solo es listo, sino también amable.",a:["Not only is he clever but he is also kind","Not only is he clever but also kind"]},
{id:"w4",rule:"Inversion",es:"Apenas había llegado cuando empezó a llover.",a:["Hardly had I arrived when it started to rain","Barely had I arrived when it started to rain"]},
{id:"w5",rule:"Reported speech",es:"Ella me dijo que no sabía dónde estaba mi gato.",a:["She told me she didn't know where my cat was","She told me that she didn't know where my cat was"]},
{id:"w6",rule:"Phrasal verbs",es:"Apaga la luz, por favor.",a:["Turn off the light please","Turn the light off please","Please turn off the light","Please turn the light off"]},
{id:"w7",rule:"Adjective order",es:"Mi hermana tiene un precioso coche antiguo rojo.",a:["My sister has a lovely old red car"]},
{id:"w8",rule:"So / neither",es:"Yo tampoco he visto esa serie.",a:["Neither have I seen that series","I haven't seen that series either","I have not seen that series either"]},
{id:"w9",rule:"Enough / too",es:"No es lo bastante grande para todos.",a:["It isn't big enough for everyone","It is not big enough for everyone"]},
{id:"w10",rule:"Cleft sentences",es:"Lo que me molesta es su impuntualidad.",a:["What annoys me is his lateness","What annoys me is his unpunctuality"]},
{id:"w11",rule:"Inversion",es:"Nunca había oído una canción tan buena.",a:["Never had I heard such a good song","I had never heard such a good song"]},
{id:"w12",rule:"Conditionals",es:"Si hubiera sabido la verdad, te lo habría dicho.",a:["If I had known the truth I would have told you","Had I known the truth I would have told you","I would have told you if I had known the truth"]},
{id:"w13",rule:"Causative",es:"Hizo que le arreglaran el portátil.",a:["He had his laptop fixed","He got his laptop fixed"]},
{id:"w14",rule:"Prepositions",es:"¿A quién le diste el regalo?",a:["Who did you give the present to","To whom did you give the present"]},
{id:"w15",rule:"Frequency adverbs",es:"{pet} siempre duerme sobre el teclado.",a:["{pet} always sleeps on the keyboard","{pet} sleeps on the keyboard all the time"]},
{id:"w16",rule:"Comparatives",es:"Cuanto más practico, mejor hablo.",a:["The more I practise the better I speak","The more I practice the better I speak"]}
],
dict:[
"{pet} knocked my coffee off the desk and then looked at me as if I had done it.",
"Had I known the final would be so close, I would have left the office earlier.",
"Not only did {friend} arrive late, but he also forgot the tickets.",
"Despite the rain, the five-a-side match went ahead on Sunday morning.",
"I reckon the new Charli xcx single is going to be everywhere by Friday.",
"She has been learning the guitar for three months, and she is already playing better than I ever could.",
"It turned out that the file had been sitting in my downloads folder all along.",
"What I can't put up with is people who chew loudly during a film.",
"Whereas my sister prefers subtitles, I would rather hear the original voices.",
"If it weren't for my phone alarm, I would never wake up before noon.",
"The more I listen to British accents, the less I panic when people speak fast.",
"We were about to give up when the waiter finally brought the croquetas."
],
colloq:[
["gonna","going to","voy a / vas a…","I'm gonna learn this song by Friday."],
["wanna","want to","querer","Do you wanna grab a coffee?"],
["gotta","have got to","tener que","I gotta go, the match starts at nine."],
["dunno","I don't know","ni idea","Dunno, ask {friend}."],
["lemme","let me","déjame","Lemme check my calendar."],
["gimme","give me","dame","Gimme five minutes."],
["kinda","kind of","algo así, un poco","It's kinda annoying, to be honest."],
["'cause","because","porque","I stayed in 'cause it was pouring."],
["ain't","isn't / haven't / am not","no (muy coloquial)","That ain't right."],
["innit","isn't it","¿verdad? (UK)","Cold today, innit?"],
["y'know","you know","¿sabes? / o sea","It's, y'know, complicated."],
["shoulda","should have","debería haber","I shoulda called you."],
["d'you","do you","¿tú…?","D'you fancy a pizza?"],
["whatcha","what are you","¿qué estás…?","Whatcha doing tonight?"],
["mate","friend","colega (UK)","Cheers, mate."],
["cuppa","cup of tea","una taza de té","Fancy a cuppa?"],
["proper","really (UK)","muy, de verdad","That gig was proper good."],
["knackered","exhausted","hecho polvo","I'm absolutely knackered."],
["sorted","solved, arranged","arreglado, listo","Tickets? Sorted."],
["cheers","thanks","gracias; también 'salud'","Cheers for the lift!"]
],
gram:[
{id:"g1",title:"Basic order: S + V + O + manner, place, time",blocks:[
 [["{friend}","s"],["plays","v"],["the guitar","o"],["badly","a","manner"],["in the kitchen","a","place"],["every night","a","time"]],
 [["We","s"],["watched","v"],["the final","o"],["quietly","a","manner"],["at home","a","place"],["last night","a","time"]]],
 trick:"Manner, then Place, then Time. Say M-P-T and the order sticks. Short before long."},
{id:"g2",title:"Frequency adverbs go in the middle",blocks:[
 [["She","s"],["always","a","frequency"],["forgets","v"],["her charger","o"]],
 [["She","s"],["has","aux"],["never","a","frequency"],["been","v"],["late","o"]]],
 trick:"Before the main verb, but after am / is / are and after the first auxiliary."},
{id:"g3",title:"Questions: auxiliary before the subject",blocks:[
 [["What","q"],["did","aux"],["{friend}","s"],["break","v"]],
 [["Who","q"],["broke","v"],["the speaker","o"]],
 [["Have","aux"],["you","s"],["finished","v"],["the exercise","o"]]],
 trick:"Question word, auxiliary, subject, verb. If the question word IS the subject (Who broke it?), there is no auxiliary."},
{id:"g4",title:"Indirect questions go back to statement order",blocks:[
 [["Do you know","sub"],["what time","q"],["the concert","s"],["starts","v"]],
 [["I wonder","sub"],["where","q"],["{pet}","s"],["is hiding","v"]]],
 trick:"After 'Do you know…' or 'I wonder…', drop do/does/did and don't invert. Treat it as a normal sentence."},
{id:"g5",title:"Negation: one negative per clause",blocks:[
 [["I","s"],["haven't","neg"],["seen","v"],["anything","o"],["like it","a"]],
 [["I","s"],["have","aux"],["seen","v"],["nothing","neg"],["like it","a"]]],
 trick:"Pick one: 'I haven't seen anything' or 'I have seen nothing'. Never both ('I haven't seen nothing')."},
{id:"g6",title:"Subordinate clauses keep S + V inside",blocks:[
 [["Although it was raining","sub","concession clause"],["we","s"],["played","v"],["the match","o"],["because it mattered","sub","reason clause"]]],
 trick:"Inside the clause, order stays Subject + Verb. If the clause comes first, put a comma after it."},
{id:"g7",title:"C1: negative openers invert",blocks:[
 [["Never","neg"],["have","aux"],["I","s"],["heard","v"],["such a good song","o"]],
 [["Not only","neg"],["did","aux"],["{friend}","s"],["arrive","v"],["late","a","time"],["but he also forgot the tickets","sub","second clause"]]],
 trick:"Negative or restrictive word first? Treat the sentence like a question: auxiliary, then subject."}
],
roles:{s:"subject",v:"verb",o:"object",a:"adverbial",q:"question word",aux:"auxiliary",sub:"clause / link",neg:"negative"},
idioms:[
["spill the beans","derramar las judías","contar un secreto","{friend} spilled the beans about the surprise party."],
["break the ice","romper el hielo","relajar el ambiente inicial","{pet} was the perfect way to break the ice."],
["a piece of cake","un trozo de tarta","pan comido","The exam was a piece of cake."],
["under the weather","bajo el tiempo","pachucho, malo","I'm a bit under the weather today."],
["hit the nail on the head","dar en la cabeza del clavo","dar en el clavo","You hit the nail on the head with that diagnosis."],
["once in a blue moon","una vez en una luna azul","de uvas a peras","{friend} replies once in a blue moon."],
["cost an arm and a leg","costar un brazo y una pierna","costar un ojo de la cara","The tickets cost an arm and a leg."],
["let the cat out of the bag","soltar al gato de la bolsa","irse de la lengua","Who let the cat out of the bag?"],
["bite the bullet","morder la bala","armarse de valor y hacerlo","I had to bite the bullet and call the dentist."],
["the ball is in your court","la pelota está en tu pista","te toca decidir a ti","I've made my offer, so the ball is in your court."],
["kill two birds with one stone","matar dos pájaros de una piedra","matar dos pájaros de un tiro","Cycling to work kills two birds with one stone."],
["beat around the bush","golpear alrededor del arbusto","andarse por las ramas","Stop beating around the bush and tell me."],
["call it a day","llamarlo un día","dejarlo por hoy","We're knackered, so let's call it a day."],
["on the fence","en la valla","indeciso/a","I'm still on the fence about going."],
["a blessing in disguise","una bendición disfrazada","mal que por bien venga","Missing that train was a blessing in disguise."],
["burn the midnight oil","quemar el aceite de medianoche","trasnochar trabajando","I burned the midnight oil to finish the report."],
["cut corners","cortar esquinas","hacer algo a medias para ahorrar esfuerzo","Never cut corners on safety."],
["get cold feet","tener los pies fríos","echarse atrás por miedo","He got cold feet the night before the gig."],
["go the extra mile","ir la milla extra","esforzarse más de lo esperado","{sis} always goes the extra mile for her friends."],
["hit the sack","golpear el saco","irse a dormir","I'm going to hit the sack."],
["jump on the bandwagon","saltar al carro de la banda","subirse al carro (de lo que está de moda)","Everyone jumped on the bandwagon after the viral video."],
["miss the boat","perder el barco","perder la oportunidad","If you don't book now, you'll miss the boat."],
["on the ball","en la pelota","espabilado/a, atento/a","The new intern is really on the ball."],
["pull someone's leg","tirar de la pierna a alguien","tomarle el pelo a alguien","Are you serious or are you pulling my leg?"],
["see eye to eye","ver ojo a ojo","estar de acuerdo","{friend} and I don't always see eye to eye."],
["speak of the devil","hablando del diablo","hablando del rey de Roma","Speak of the devil, here comes {friend}, late as usual."],
["the last straw","la última paja","la gota que colma el vaso","When {pet} ate my charger, that was the last straw."],
["throw in the towel","tirar la toalla","rendirse","Don't throw in the towel yet."],
["wrap your head around","envolver tu cabeza alrededor de","llegar a entender algo complicado","I can't wrap my head around this tense."],
["back to square one","de vuelta a la casilla uno","volver a empezar","The file got deleted, so it's back to square one."]
],
artists:[
{n:"Arctic Monkeys",why:"Indie rock from Sheffield. Great for fast delivery, northern English accent and sharp everyday vocabulary."},
{n:"Justin Bieber",why:"Pop with very clear diction. Good for phrasal verbs, contractions and everyday phrases."},
{n:"Charli xcx",why:"UK pop and club music. Great for slang, attitude and rhythm that speeds up and slows down."}
]
};
var D=null,P=null;
function build(){
  var j=JSON.stringify(RAW).replace(/\{(pet|friend|sis|food)\}/g,function(m,k){return JSON.stringify(String(P[k]||'')).slice(1,-1)});
  D=JSON.parse(j);
}
async function loadContent(){
  var files=['vocab','transformations','word-order','dictations','grammar-lessons','idioms'];
  var banks=await Promise.all(files.map(async function(name){
    var response=await fetch('data/'+name+'.json');
    if(!response.ok)throw new Error('No se pudo cargar el banco: '+name);
    return response.json();
  }));
  var data={};files.forEach(function(name,index){data[name]=banks[index].items});
  RAW.vocab=data.vocab.map(function(x){return [x.term,x.pos,x.translation,x.example]});
  RAW.reform=data.transformations;
  RAW.wo=data['word-order'];
  RAW.dict=data.dictations.map(function(x){return x.text});
  RAW.gram=data['grammar-lessons'];
  RAW.idioms=data.idioms.map(function(x){return [x.phrase,x.literal,x.meaning,x.example]});
}

/* ---------- state ---------- */
var LS='english-setlist-v1';
function defState(){return {v:1,upd:0,profile:{pet:'Kernel',friend:'Dani',sis:'Laia',food:'tortilla'},goal:100,days:{},cards:{},words:[],errors:[],extraEx:[],extraWO:[],woOk:{},songs:[],idiomsAdded:[],artists:[],exDone:{}}}
var S=defState();
try{var raw=localStorage.getItem(LS);if(raw){S=Object.assign(defState(),JSON.parse(raw))}}catch(e){}
P=S.profile;build();
var db=null,uid=null,sample=null,saveT=null,dirty=false,saving=false,where='navegador';
var ui={tab:'today',rx:0,rf:'All',rv:['','',''],rres:null,vmode:'cards',vq:[],vi:0,flip:false,vsearch:'',wres:null,di:0,dres:null,wi:0,wf:'All',wbuilt:[],wpool:[],wres2:null,song:null,sres:{},gq:null,gi:0,gstate:null,isearch:''};

function day(){var t=todayStr();if(!S.days[t])S.days[t]={p:0,reform:0,cards:0,dict:0,order:0,extra:0};return S.days[t]}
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
function award(kind,pts){var d=day();d.p+=pts;if(kind)d[kind]=(d[kind]||0)+1;save();header()}
function recErr(type,q,yours,right){S.errors.push({d:todayStr(),t:type,q:q,y:yours,r:right});if(S.errors.length>40)S.errors=S.errors.slice(-40);save()}
function calcStreak(){
  var t=todayStr(),n=0,d=t;
  if(!(S.days[t]&&S.days[t].p>0))d=addDays(t,-1);
  while(S.days[d]&&S.days[d].p>0){n++;d=addDays(d,-1)}
  return n;
}
function header(){
  $('#hStreak').textContent=calcStreak()+(calcStreak()===1?' day':' days');
  $('#hPts').textContent=day().p+'/'+S.goal;
}

/* ---------- Claude ---------- */
async function claudeJSON(prompt){
  if(!sample)throw new Error('nosample');
  var r=await sample(prompt,{cache:false});
  var t=(r&&r.text)||'';
  var m=t.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if(!m)throw new Error('parse');
  return JSON.parse(m[0]);
}
var TEACHER='You are a friendly, precise English teacher for a Spanish-speaking learner at B2 moving towards C1/C2 (Cambridge exams). Explanations are in English, short and clear. Reply with JSON only, no markdown fences. ';
var NOCL='<p class="note warn" style="margin-top:10px">Aquí no hay conexión con Claude, así que te enseño las soluciones guardadas.</p>';

/* ---------- navigation ---------- */
function go(t){
  ui.tab=t;
  $$('.tab').forEach(function(b){b.setAttribute('aria-selected',b.dataset.t===t?'true':'false')});
  $$('.pane').forEach(function(p){p.classList.toggle('on',p.id==='p-'+t)});
  var f={today:rToday,reform:rReform,vocab:rVocab,ear:rEar,songs:rSongs,gram:rGram,order:rOrder}[t];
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
  h+='<div class="grid2"><div class="card"><p class="mono mut">Racha</p><div class="big">'+calcStreak()+'</div><p class="mut">días seguidos con puntos</p></div>';
  h+='<div class="card row" style="flex-wrap:nowrap"><svg width="120" height="120" viewBox="0 0 120 120" aria-label="Progreso diario"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--soft)" stroke-width="12"/><circle cx="60" cy="60" r="52" fill="none" stroke="var(--acc)" stroke-width="12" stroke-dasharray="'+C+'" stroke-dashoffset="'+(C*(1-pct))+'" transform="rotate(-90 60 60)"/><text x="60" y="66" text-anchor="middle" font-size="22" font-weight="700">'+d.p+'</text></svg><div><p class="mono mut">Objetivo diario</p><p><b>'+d.p+'</b> de '+S.goal+' puntos</p><p class="mut">'+(pct>=1?'Objetivo cumplido.':'Te faltan '+(S.goal-d.p)+'.')+'</p></div></div></div>';
  h+='<div class="card"><h3>Tu semana</h3>'+weekSvg()+'</div>';
  h+='<div class="card"><h3>Tareas del día</h3><div style="margin-top:8px">';
  tasks.forEach(function(t){var n=d[t[0]]||0,done=n>=t[1];h+='<div class="task'+(done?' done':'')+'"><span class="box">'+(done?'✓':'')+'</span><span class="tl">'+t[2]+'</span><span class="prog">'+Math.min(n,t[1])+'/'+t[1]+'</span><button class="btn sm" data-act="tab" data-t="'+t[3]+'">Ir</button></div>'});
  h+='</div></div>';
  h+='<div class="card"><h3>Errores recientes</h3><div style="margin-top:8px">';
  if(!errs.length)h+='<p class="mut">Aún no hay errores. Ya llegarán, y de ellos se aprende.</p>';
  errs.forEach(function(e){h+='<div class="err"><span class="pill">'+esc(e.t)+'</span> <span class="mut">'+esc(e.q||'')+'</span><br>'+(e.y?'<span class="del">'+esc(e.y)+'</span> → ':'')+'<span class="good">'+esc(e.r)+'</span></div>'});
  h+='</div></div>';
  h+='<div class="card"><h3>Tu perfil (para los ejemplos)</h3><p class="mut" style="margin:6px 0 12px">Estos nombres aparecen en frases, dictados y tarjetas. Cámbialos cuando quieras.</p><div class="grid2">'+
   [['pet','Mascota'],['friend','Amigo/a o compañero/a con manías'],['sis','Familiar o pareja'],['food','Comida favorita']].map(function(f){return '<div><label class="lab" for="pf-'+f[0]+'">'+f[1]+'</label><input id="pf-'+f[0]+'" value="'+esc(P[f[0]])+'"></div>'}).join('')+
   '<div><label class="lab" for="pf-goal">Objetivo diario (puntos)</label><input id="pf-goal" type="number" min="20" max="500" value="'+S.goal+'"></div></div><div class="row" style="margin-top:12px"><button class="btn pri" data-act="saveProfile">Guardar perfil</button></div></div>';
  h+='<div class="card"><h3>Copia de seguridad</h3><p class="mut" style="margin:6px 0 12px">Tu progreso vive solo en este dispositivo. Descarga una copia de vez en cuando, o restáurala en otro móvil.</p><div class="row"><button class="btn" data-act="export">Descargar copia</button><button class="btn" data-act="import">Restaurar copia</button><input id="impf" type="file" accept="application/json,.json" hidden></div></div>';
  h+='</div>';
  $('#p-today').innerHTML=h;
}

/* ---------- TRACK 2: reformulate ---------- */
function exList(){
  var all=D.reform.concat(S.extraEx);
  return ui.rf==='All'?all:all.filter(function(e){return e.topic===ui.rf});
}
function rReform(){
  var all=D.reform.concat(S.extraEx),topics=['All'];
  all.forEach(function(e){if(topics.indexOf(e.topic)<0)topics.push(e.topic)});
  var list=exList();if(ui.rx>=list.length)ui.rx=0;
  var ex=list[ui.rx];
  var h='<div class="stack"><div><p class="mono mut">Track 2</p><h2>Reformular</h2></div>';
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
  h+='<div class="card"><h3>Corrige mis frases</h3><p class="mut" style="margin:6px 0 10px">Escribe una frase tuya en inglés. Claude la corrige y te da 3 formas de decirla.</p><label class="lab" for="myS">Tu frase</label><textarea id="myS" rows="2" placeholder="e.g. I am agree with you about the film"></textarea><div class="row" style="margin-top:10px"><button class="btn pri" data-act="rmine">Corregir y reformular</button></div><div id="mineRes" style="margin-top:12px"></div></div>';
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
  S.exDone[ex.id]=1;award('reform',oks*5);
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
var BOXI=[0,1,3,7,16];
function allWords(){return D.vocab.map(function(v){return {w:v[0],pos:v[1],es:v[2],ex:v[3]}}).concat(S.words)}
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
  h+='<div class="boxes">'+[1,2,3,4].map(function(b){return '<span class="pill">Caja '+b+' · cada '+BOXI[b]+' d · <b>'+cnt[b]+'</b></span>'}).join('')+'<span class="pill">Nuevas · <b>'+(all.length-cnt[1]-cnt[2]-cnt[3]-cnt[4])+'</b></span><span class="pill on" style="background:var(--hi);color:var(--on-hi)">Hoy toca · <b>'+due+'</b></span></div>';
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
  var h='<div class="stack"><div><p class="mono mut">Track 4</p><h2>Oído</h2></div>';
  h+='<div class="card"><h3>Dictado '+(ui.di%D.dict.length+1)+' / '+D.dict.length+'</h3><p class="mut" style="margin:6px 0 12px">Escucha, escribe lo que oigas y compara palabra por palabra. Empieza lento y sube la velocidad.</p><div class="row"><button class="btn pri" data-act="dplay" data-rate="0.6">Lento</button><button class="btn pri" data-act="dplay" data-rate="0.85">Medio</button><button class="btn pri" data-act="dplay" data-rate="1">Normal</button><button class="btn" data-act="dplay" data-rate="1.2">Rápido</button></div><label class="lab" for="dt" style="margin-top:14px">Lo que oyes</label><textarea id="dt" rows="3" autocapitalize="off" spellcheck="false"></textarea><div class="row" style="margin-top:10px"><button class="btn pri" data-act="dcheck">Comparar</button><button class="btn" data-act="dnext">Otro dictado</button></div><div id="dres" style="margin-top:12px">'+(ui.dres||'')+'</div></div>';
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
    h+='</div><p class="trick">Truco: '+esc(g.trick)+'</p></div>';
  });
  h+='<div class="card"><h3>30 frases hechas</h3><div class="row" style="margin:10px 0"><button class="btn pri" data-act="igame">Minijuego (5 preguntas)</button></div><div id="igame"></div><label class="lab" for="is">Buscar</label><input id="is" data-in="isearch" value="'+esc(ui.isearch)+'"><div class="wlist" id="ilist" style="margin-top:10px">'+idiomList()+'</div></div>';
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
  case 'export':{try{var blob=new Blob([JSON.stringify(S)],{type:'application/json'});var u=URL.createObjectURL(blob);var an=document.createElement('a');an.href=u;an.download='english-setlist-'+todayStr()+'.json';document.body.appendChild(an);an.click();an.remove();setTimeout(function(){URL.revokeObjectURL(u)},4000);toast('Copia descargada')}catch(er){toast('No se pudo descargar')}break}
  case 'import':{var f=$('#impf');f.onchange=function(){var fl=f.files&&f.files[0];if(!fl)return;var rd=new FileReader();rd.onload=function(){try{var o=JSON.parse(rd.result);if(!o||typeof o!=='object'||!o.days)throw 0;S=Object.assign(defState(),o);P=S.profile;build();save();header();go('today');toast('Copia restaurada')}catch(er){toast('Ese archivo no es una copia válida')}};rd.readAsText(fl)};f.click();break}
  case 'tab':go(a.dataset.t);break;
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
  case 'dcheck':{var got=$('#dt').value;if(!got.trim()){toast('Escribe lo que oyes');break}var exp=D.dict[ui.di%D.dict.length],d=diffWords(exp,got),pct=Math.round(d.acc*100);if(pct<100)recErr('dictado','',got.trim(),exp);award('dict',Math.round(20*d.acc));ui.dres='<div class="dw">'+d.html+'</div><p style="margin-top:8px"><b>'+pct+'%</b> de palabras correctas. Verde: bien. Rojo: te faltó. Tachado: sobra.</p><div class="row" style="margin-top:8px">'+aud(exp)+'</div>';$('#dres').innerHTML=ui.dres;break}
  case 'dnext':ui.di++;ui.dres=null;rEar();break;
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
    if(okk){award('order',8);ui.wres2='<p style="margin-top:12px"><span class="pill ok">Correcto</span> '+aud(woText())+'</p>'}
    else{recErr('orden',it3.es,woText(),it3.a[0]);ui.wres2='<p style="margin-top:12px"><span class="pill bad">Ese orden no aparece en mis soluciones</span></p><p class="mut" style="margin-top:6px">Pulsa «¿Mi orden también vale?» y Claude lo revisa.</p>'}
    $('#wres2').innerHTML=ui.wres2;break}
  case 'wvalid':{
    var it4=woList()[ui.wi];if(ui.wpool.length){toast('Termina de ordenar la frase');break}
    var r2=$('#wres2');r2.innerHTML='<p style="margin-top:12px"><span class="spin"></span> Claude lo está revisando…</p>';
    try{
      var res=await claudeJSON(TEACHER+'Spanish prompt: "'+it4.es+'". Reference English: "'+it4.a[0]+'". Student order: "'+woText()+'". Is the student sentence grammatical, natural and equivalent in meaning (ignore capitalisation and punctuation)? Return {"valid":true|false,"why":"max 2 sentences naming the word-order rule"}');
      if(res.valid){S.woOk[it4.id]=(S.woOk[it4.id]||[]).concat([woText()]);save();award('order',8)}else recErr('orden',it4.es,woText(),it4.a[0]);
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
header();setStatus();go('today');
(async function(){
  try{await loadContent()}catch(contentError){console.error(contentError);$('#saveState').textContent=contentError.message;return}
  S=await loadState(LS,defState);P=S.profile||defState().profile;build();header();go('today');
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
})();
