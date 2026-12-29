// OQTHERA — exploración científica
// Modelo visual local opcional: requiere los archivos entrenados en /modelo/.
// Protocolo y clases iniciales: AI_DATASET_PROTOCOL.md y data/mineral-classes.json.
// La identificación de esta versión es orientativa y basada en reglas.
// El cuestionario y su puntuación permanecen independientes del análisis visual.

let minerals = [];
let catalogReady = false;
async function loadCatalog(){
  try {
    const response = await fetch("data/minerals.json", {cache:"no-cache"});
    if(!response.ok) throw new Error("HTTP "+response.status);
    const catalog = await response.json();
    if(catalog.api_version !== "v1" || !Array.isArray(catalog.items)) throw new Error("Formato de catálogo no válido");
    minerals = catalog.items;
    catalogReady = true;
    renderSamples();
  } catch(error) {
    if(samples) samples.innerHTML = "<p class='empty-state'>No se ha podido cargar el catálogo propio de OQTHERA. Inténtalo más tarde.</p>";
    console.error("OQTHERA catalog:", error);
  }
}


const samples=document.querySelector("#samples");
const search=document.querySelector("#search");
const filter=document.querySelector("#filter");

function renderSamples(){
  if(!samples)return;
  const q=(search?.value||"").trim().toLocaleLowerCase("es");
  const category=filter?.value||"Todos";
  const found=minerals.filter(m=>(category==="Todos"||m.type===category)&&Object.values(m).join(" ").toLocaleLowerCase("es").includes(q));
  samples.innerHTML=found.length?found.map(m=>`
    <article class="sample-card">
      <div class="sample-top"><span>${m.type.toUpperCase()}</span><span>OQ / REF</span></div>
      <div class="sample-glyph">${m.type==="Roca"?"▧":"◇"}</div>
      <h3>${m.name}</h3><p class="formula">${m.formula}</p><p>${m.description}</p>
      <dl><div><dt>Grupo</dt><dd>${m.group}</dd></div><div><dt>Brillo</dt><dd>${m.luster}</dd></div><div><dt>Exfoliación</dt><dd>${m.cleavage}</dd></div></dl>
      <p class="confusions"><b>Posibles confusiones:</b> ${m.confusions}</p>
      <span class="reference-link">Ficha propia OQTHERA · ${m.review_status==="verified"?"Revisada":"Pendiente de revisión científica"}</span>
    </article>`).join(""):"<p class='empty-state'>No hay resultados para esa búsqueda. Prueba otro término.</p>";
}
search?.addEventListener("input",renderSamples);
filter?.addEventListener("change",renderSamples);
loadCatalog();

// Cuestionario OQTHERA: ocho variables opcionales y puntuación explicable.
const questions=[
 {key:"luster",title:"¿Qué tipo de brillo observas?",help:"Describe cómo refleja la luz: metálico, vítreo, nacarado/sedoso o mate. No necesitas raspar la muestra.",options:[["Metálico","metallic"],["Vítreo","vitreous"],["Nacarado o sedoso","pearly"],["Mate o terroso","dull"]]},
 {key:"streak",title:"¿Qué color tiene la raya?",help:"Dato opcional: solo anota una raya ya observada en una placa adecuada. No es necesario realizar esta prueba.",options:[["Blanca o clara","light"],["Oscura","dark"],["Rojiza o parda rojiza","reddish"]]},
 {key:"hardness",title:"¿Qué observación de dureza tienes?",help:"Registra únicamente una observación segura ya realizada, por ejemplo si la muestra se marca con la uña. No uses herramientas ni dañes piezas.",options:[["La uña deja marca","nail"],["La uña no deja marca","not_nail"],["No lo he comprobado","unknown"]]},
 {key:"fracture",title:"¿Qué aspecto presenta la exfoliación o fractura?",help:"Observa superficies que ya existan. No golpees ni rompas la muestra para responder.",options:[["En láminas","sheets"],["En planos regulares","planes"],["Curva o concoidea","curved"],["Irregular","irregular"]]},
 {key:"color",title:"¿Qué color predomina?",help:"El color es una pista débil y puede variar por impurezas o alteración. Describe el aspecto general, sin usarlo como identificación única.",options:[["Incoloro o transparente","colorless"],["Blanco o claro","white"],["Gris o plateado","gray"],["Negro o pardo oscuro","dark"],["Rosa","pink"],["Violeta","purple"],["Verde","green"],["Otro / variable","other"]]},
 {key:"transparency",title:"¿Cómo deja pasar la luz?",help:"Valora la muestra en su grosor actual: transparente, translúcida u opaca. Una pieza gruesa puede parecer más opaca.",options:[["Transparente","transparent"],["Translúcida","translucent"],["Opaca","opaque"]]},
 {key:"habit",title:"¿Qué forma o hábito cristalino observas?",help:"Selecciona solo la forma visible. Si la muestra es masiva o no conserva cristales reconocibles, indícalo.",options:[["Prismática","prismatic"],["Cúbica","cubic"],["Romboédrica","rhombohedral"],["Tabular","tabular"],["Laminada / en hojas","laminar"],["Fibrosa","fibrous"],["Masiva","massive"],["Granular","granular"],["No identificable","other"]]},
 {key:"magnetism",title:"¿Hay una observación fiable de magnetismo?",help:"Es opcional. Registra únicamente una observación ya realizada en un contexto educativo o supervisado; si no lo sabes, déjalo sin determinar.",options:[["Se observó atracción magnética","yes"],["No se observó atracción","no"]]}
];
let stepIndex=0;
let answers={};
let selectedPhotos=[];
let previewUrls=[];
let lastVisualResult=null;
const questionArea=document.querySelector("#question-area");
const stepCount=document.querySelector("#step-count");
const progress=document.querySelector("#progress");
const back=document.querySelector("#back");
const progressWrap=document.querySelector("#progress-wrap");
const answerLabels={
 luster:{metallic:"Metálico",vitreous:"Vítreo",pearly:"Nacarado o sedoso",dull:"Mate o terroso"},
 streak:{light:"Blanca o clara",dark:"Oscura",reddish:"Rojiza"},
 hardness:{nail:"La uña deja marca",not_nail:"La uña no deja marca"},
 fracture:{sheets:"En láminas",planes:"En planos regulares",curved:"Fractura curva o concoidea",irregular:"Irregular"},
 color:{colorless:"Incoloro",white:"Blanco o claro",gray:"Gris o plateado",dark:"Negro o pardo oscuro",pink:"Rosa",purple:"Violeta",green:"Verde",other:"Otro / variable"},
 transparency:{transparent:"Transparente",translucent:"Translúcida",opaque:"Opaca"},
 habit:{prismatic:"Prismática",cubic:"Cúbica",rhombohedral:"Romboédrica",tabular:"Tabular",laminar:"Laminada",fibrous:"Fibrosa",massive:"Masiva",granular:"Granular",other:"No identificable"},
 magnetism:{yes:"Atracción magnética observada",no:"Sin atracción observada"}
};
function renderQuestion(){
 if(!questionArea)return;
 const q=questions[stepIndex], current=answers[q.key]??"unknown";
 stepCount.textContent="Paso "+(stepIndex+1)+" de "+questions.length;
 progress.style.width=((stepIndex+1)/questions.length*100)+"%";
 progressWrap?.setAttribute("aria-valuemax",String(questions.length));
 progressWrap?.setAttribute("aria-valuenow",String(stepIndex+1));
 back.disabled=stepIndex===0;
 questionArea.innerHTML='<h3 id="question-title">'+q.title+'</h3><p id="question-help">'+q.help+'</p><div class="answers" role="group" aria-labelledby="question-title" aria-describedby="question-help">'+q.options.map(([label,value])=>'<button type="button" class="answer '+(current===value?"selected":"")+'" data-value="'+value+'" aria-pressed="'+(current===value)+'">'+label+'</button>').join("")+'<button type="button" class="answer answer-unknown '+(current==="unknown"?"selected":"")+'" data-value="unknown" aria-pressed="'+(current==="unknown")+'">No lo sé</button></div>';
 questionArea.querySelectorAll(".answer").forEach(btn=>btn.addEventListener("click",()=>{
  answers[q.key]=btn.dataset.value;
  if(stepIndex<questions.length-1){stepIndex++;renderQuestion()}else showResult();
 }));
}
const profiles=[
 {id:"MIN-001",name:"Cuarzo",luster:["vitreous"],streak:["light"],hardness:["not_nail"],fracture:["curved","irregular"],color:["colorless","white","gray","pink","purple","other"],transparency:["transparent","translucent","opaque"],habit:["prismatic","massive","granular"],magnetism:["no"],why:"Brillo vítreo y fractura concoidea pueden ser compatibles; el color y la transparencia son variables.",next:"Contrasta hábito, fractura y dureza observada con una ficha mineralógica fiable."},
 {id:"MIN-002",name:"Calcita",luster:["vitreous","pearly"],streak:["light"],hardness:["not_nail"],fracture:["planes","irregular"],color:["colorless","white","gray","pink","other"],transparency:["transparent","translucent","opaque"],habit:["rhombohedral","massive","granular"],magnetism:["no"],why:"La exfoliación romboédrica y el brillo vítreo a nacarado son pistas útiles.",next:"Distingue calcita de otros carbonatos mediante referencias y análisis apropiados; no hagas pruebas químicas."},
 {id:"MIN-003",name:"Yeso",luster:["vitreous","pearly"],streak:["light"],hardness:["nail"],fracture:["planes","sheets","irregular"],color:["colorless","white","gray","other"],transparency:["transparent","translucent","opaque"],habit:["fibrous","tabular","massive","other"],magnetism:["no"],why:"La baja dureza relativa y los hábitos fibrosos o tabulares pueden ser compatibles.",next:"Contrasta hábito, exfoliación y contexto geológico con una fuente especializada."},
 {id:"MIN-004",name:"Halita",luster:["vitreous"],streak:["light"],hardness:["nail"],fracture:["planes","irregular"],color:["colorless","white","pink","other"],transparency:["transparent","translucent","opaque"],habit:["cubic","massive","granular"],magnetism:["no"],why:"La exfoliación cúbica, el brillo vítreo y el hábito cúbico pueden ser compatibles.",next:"No utilices el sabor como prueba. Contrasta la forma de exfoliación y el contexto evaporítico."},
 {id:"MIN-005",name:"Moscovita",luster:["pearly","vitreous"],streak:["light"],hardness:["nail"],fracture:["sheets"],color:["colorless","white","gray","other"],transparency:["translucent","opaque"],habit:["laminar"],magnetism:["no"],why:"La exfoliación basal en láminas y el brillo nacarado son pistas relevantes.",next:"Compara el aspecto de las láminas con otras micas y revisa composición y referencias."},
 {id:"MIN-006",name:"Biotita (grupo)",luster:["pearly","vitreous"],streak:["light","dark"],hardness:["nail","not_nail"],fracture:["sheets"],color:["dark","gray","other"],transparency:["opaque"],habit:["laminar"],magnetism:["no"],why:"La exfoliación en láminas, el brillo y el tono oscuro pueden ser compatibles con biotita.",next:"Contrasta color, composición y contexto; no la diferencies de otras micas por una sola pista."}
];
function scoreMineral(mineral){
 let points=0,possible=0,matches=[],mismatches=[];
 const weights={luster:2,streak:1,hardness:1,fracture:2,color:1,transparency:1,habit:2,magnetism:2};
 for(const key of Object.keys(weights)){
  const value=answers[key];
  if(!value||value==="unknown")continue;
  possible+=weights[key];
  if(mineral[key].includes(value)){points+=weights[key];matches.push(key)}
  else mismatches.push(key);
 }
 return {id:mineral.id,name:mineral.name,points,possible,matches,mismatches,ratio:possible?points/possible:0,why:mineral.why,next:mineral.next};
}
function showResult(){
 const known=Object.entries(answers).filter(([,v])=>v!=="unknown").length;
 const ranked=profiles.map(scoreMineral).filter(x=>x.possible>0).sort((a,b)=>b.points-a.points||b.ratio-a.ratio).slice(0,3);
 const level=x=>{const coverage=x.possible/12;return coverage>=.7&&x.ratio>=.75?"Coincidencia relativa alta":coverage>=.35&&x.ratio>=.45?"Coincidencia relativa media":"Coincidencia relativa baja";};
 const describe=key=>({luster:"brillo",streak:"raya",hardness:"dureza observada",fracture:"exfoliación o fractura",color:"color",transparency:"transparencia",habit:"hábito cristalino",magnetism:"magnetismo observado"}[key]||key);
 const summary=Object.entries(answers).map(([k,v])=>'<li><b>'+describe(k)+':</b> '+(answerLabels[k]?.[v]||"No lo sé")+'</li>').join("");
 let photoSummary=selectedPhotos.length?'<p><b>Fotografías:</b> '+selectedPhotos.length+' vista(s) guardadas temporalmente en este dispositivo.</p>':'<p><b>Fotografías:</b> no se han añadido imágenes.</p>';
 if(lastVisualResult?.ranking?.length){
  const bestVisual=lastVisualResult.ranking[0];
  const conflict=ranked.length&&ranked[0].name!==bestVisual.name&&bestVisual.name!=="Otros / no clasificable";
  photoSummary+='<p><b>Modelo visual experimental:</b> '+(bestVisual.name==="Otros / no clasificable"?"El modelo ha rechazado la imagen como clase no reconocida.":bestVisual.name+".")+' '+(conflict?"No coincide con el primer candidato del cuestionario; se muestran por separado y requieren revisión.":"La salida visual es solo una pista independiente, no una confirmación.")+'</p>';
 }else if(selectedPhotos.length){
  photoSummary+='<p>El modelo visual entrenado no está disponible en esta versión; las fotos no se han clasificado.</p>';
 }
 questionArea.innerHTML='<div class="result-card"><span class="result-label">ORIENTACIÓN PRELIMINAR · '+known+'/8 VARIABLES CONOCIDAS</span><h3>'+(known<3?"Faltan observaciones para comparar con criterio":"Candidatos para contrastar")+'</h3><p>La clasificación por propiedades es una regla orientativa de OQTHERA. No representa probabilidades ni una confirmación científica.</p>'+photoSummary+(ranked.length?'<div class="candidate-list">'+ranked.map(x=>'<article><b>'+x.name+'</b><strong>'+level(x)+'</strong><p><b>Coincide:</b> '+(x.matches.length?x.matches.map(describe).join(", "):"ninguna propiedad registrada")+'.</p><p><b>No coincide:</b> '+(x.mismatches.length?x.mismatches.map(describe).join(", "):"ninguna de las propiedades respondidas")+'.</p><p><b>Qué contrastar:</b> '+x.next+'</p><small>'+x.why+'</small></article>').join("")+'</div>':"<p>No hay información suficiente para proponer candidatos.</p>")+'<details class="answer-summary" open><summary>Resumen de observaciones</summary><ul>'+summary+'</ul></details><p class="result-caution">No realices pruebas químicas ni destructivas. El color y una fotografía aislada no bastan. Contrasta las propiedades con bibliografía especializada y solicita revisión experta cuando sea necesario.</p><div class="result-actions"><button type="button" class="btn ghost" id="edit-answers">EDITAR RESPUESTAS</button><button type="button" class="btn" id="try-again">VOLVER A EMPEZAR</button></div></div>';
 document.querySelector("#edit-answers")?.addEventListener("click",()=>{stepIndex=0;renderQuestion()});
 document.querySelector("#try-again")?.addEventListener("click",restart);
}

function clearPhotoPreviews(){previewUrls.forEach(url=>URL.revokeObjectURL(url));previewUrls=[];}
function restart(){
 stepIndex=0;answers={};selectedPhotos=[];lastVisualResult=null;clearPhotoPreviews();
 const preview=document.querySelector("#photo-preview");
 if(preview)preview.textContent="Aún no has seleccionado imágenes.";
 const input=document.querySelector("#specimen-photos");if(input)input.value="";
 renderQuestion();
}
back?.addEventListener("click",()=>{if(stepIndex>0){stepIndex--;renderQuestion()}});
document.querySelector("#restart")?.addEventListener("click",restart);
renderQuestion();

// Fase 1: carga local y combinación documental con las respuestas.
const photoInput=document.querySelector("#specimen-photos");
const photoPreview=document.querySelector("#photo-preview");
const photoStatus=document.querySelector("#photo-status");
const analyzeButton=document.querySelector("#analyze-specimen");
photoInput?.addEventListener("change",()=>{
 clearPhotoPreviews();selectedPhotos=[];lastVisualResult=null;visualBox?.replaceChildren();
 const files=Array.from(photoInput.files||[]);
 if(files.length>3){photoStatus.textContent="Selecciona como máximo tres fotografías.";photoInput.value="";return;}
 for(const file of files){
  if(!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type)||file.size>8*1024*1024){
   photoStatus.textContent="Archivo rechazado: usa JPG, PNG, WebP o AVIF de hasta 8 MB cada uno.";
   photoPreview.textContent="No se han aceptado los archivos seleccionados.";photoInput.value="";return;
  }
 }
 selectedPhotos=files;photoPreview.replaceChildren();
 if(!files.length){photoPreview.textContent="Aún no has seleccionado imágenes.";return;}
 files.forEach((file,index)=>{
  const url=URL.createObjectURL(file);previewUrls.push(url);
  const figure=document.createElement("figure");
  const img=document.createElement("img");img.src=url;img.alt="Vista previa de la fotografía "+(index+1)+" de la muestra";img.loading="lazy";img.width=160;img.height=120;
  const caption=document.createElement("figcaption");caption.textContent="Vista "+(index+1)+" · "+(file.size/1024/1024).toFixed(1)+" MB";
  figure.append(img,caption);photoPreview.append(figure);
 });
 photoStatus.textContent=files.length+" fotografía(s) preparadas. Permanecen en este dispositivo.";
});
// Clasificador visual TensorFlow.js (exportación Keras convertida por ml/train.py).
// La predicción se ejecuta en el navegador; nunca se envían las fotografías.
const MODEL_PATH="modelo/";
const CLASS_OTHER="Otros / no clasificable";
const MODEL_INPUT_SIZE=224;
const SUGGESTION_THRESHOLD=0.72;
const PHOTO_VOTE_THRESHOLD=0.65;
let visualModel=null;
let visualLabels=[];
let visualModelPromise=null;
const visualBox=document.querySelector("#sugerenciaVisual");

async function loadVisualModel(){
 if(visualModel)return visualModel;
 if(visualModelPromise)return visualModelPromise;
 visualModelPromise=(async()=>{
  try{
   if(!window.tf)throw new Error("TensorFlow.js no está disponible");
   const [model,response]=await Promise.all([
    tf.loadLayersModel(MODEL_PATH+"model.json"),
    fetch(MODEL_PATH+"metadata.json",{cache:"no-store"})
   ]);
   if(!response.ok)throw new Error("No se encontró la metadata del modelo");
   const metadata=await response.json();
   if(!Array.isArray(metadata.labels)||!metadata.labels.includes(CLASS_OTHER))throw new Error("El modelo no contiene la clase de rechazo");
   if(Number(metadata.imageSize)!==MODEL_INPUT_SIZE)throw new Error("El tamaño de entrada del modelo no coincide");
   if(metadata.preprocessing!=="mobilenet_v2_minus1_to_1")throw new Error("Preprocesamiento del modelo no compatible");
   visualLabels=metadata.labels;
   visualModel=model;
   if(photoStatus)photoStatus.textContent="Modelo experimental cargado. La inferencia se ejecuta en este dispositivo.";
   return visualModel;
  }catch(error){
   visualModel=null;
   if(photoStatus)photoStatus.textContent="Modelo visual todavía no disponible. El cuestionario por propiedades sigue funcionando.";
   console.info("OQTHERA visual model:",error.message);
   return null;
  }finally{visualModelPromise=null;}
 })();
 return visualModelPromise;
}
function waitForImage(img){
 return new Promise((resolve,reject)=>{
  if(img.complete&&img.naturalWidth){resolve();return;}
  img.addEventListener("load",resolve,{once:true});
  img.addEventListener("error",()=>reject(new Error("No se pudo leer una fotografía")), {once:true});
 });
}
async function predictPhoto(img){
 await waitForImage(img);
 const values=tf.tidy(()=>{
  const input=tf.browser.fromPixels(img)
   .resizeBilinear([MODEL_INPUT_SIZE,MODEL_INPUT_SIZE])
   .toFloat().div(127.5).sub(1).expandDims(0);
  const output=visualModel.predict(input);
  return Array.from(output.dataSync());
 });
 const byClass={};
 visualLabels.forEach((label,index)=>{byClass[label]=Number(values[index]||0);});
 const ranking=Object.entries(byClass).map(([name,probability])=>({name,probability})).sort((a,b)=>b.probability-a.probability);
 return {byClass,best:ranking[0]?.name||CLASS_OTHER,probability:ranking[0]?.probability||0,ranking};
}
async function analyzeVisualPhotos(images){
 if(!visualModel||!images.length)return null;
 const individual=[];
 for(const img of images)individual.push(await predictPhoto(img));
 const average={};
 for(const result of individual){
  for(const [name,value] of Object.entries(result.byClass)){
   average[name]=(average[name]||0)+value/individual.length;
  }
 }
 const ranking=Object.entries(average).map(([name,probability])=>({name,probability})).sort((a,b)=>b.probability-a.probability);
 const votes=individual.filter(item=>item.probability>=PHOTO_VOTE_THRESHOLD&&item.best!==CLASS_OTHER).map(item=>item.best);
 return {ranking,individual,contradictory:new Set(votes).size>1};
}
function renderVisualSuggestion(result){
 if(!visualBox)return;
 visualBox.replaceChildren();
 if(!result)return;
 const title=document.createElement("strong");
 title.textContent="Sugerencia visual (experimental)";
 const message=document.createElement("p");
 const best=result.ranking[0];
 if(result.contradictory){
  message.textContent="Las fotos dan señales contradictorias. Prueba con más luz o con otra cara de la muestra.";
 }else if(!best||best.name===CLASS_OTHER||best.probability<SUGGESTION_THRESHOLD){
  message.textContent="No se puede clasificar con estas fotos. Prueba con otra cara, más luz o una imagen más cercana.";
 }else{
  message.textContent=best.name+". Esta sugerencia no modifica los candidatos del cuestionario.";
 }
 visualBox.append(title,message);
}
async function runVisualAnalysis(){
 const images=Array.from(photoPreview?.querySelectorAll("img")||[]);
 if(!images.length){if(photoStatus)photoStatus.textContent="Añade al menos una fotografía para el análisis visual.";return;}
 const model=await loadVisualModel();
 if(!model)return;
 if(photoStatus)photoStatus.textContent="Analizando las fotografías localmente…";
 try{
  const result=await analyzeVisualPhotos(images);
  lastVisualResult=result;
  renderVisualSuggestion(result);
  if(photoStatus)photoStatus.textContent="Análisis visual terminado. Es una sugerencia experimental, no una identificación definitiva.";
 }catch(error){
  if(photoStatus)photoStatus.textContent="No se ha podido analizar alguna fotografía. El cuestionario sigue disponible.";
  console.warn("OQTHERA image analysis:",error);
 }
}
loadVisualModel();

analyzeButton?.addEventListener("click",async()=>{
 if(!selectedPhotos.length){photoStatus.textContent="Añade al menos una fotografía o continúa únicamente con el cuestionario.";return;}
 analyzeButton.disabled=true;
 try{
  const answered=Object.values(answers).filter(value=>value&&value!=="unknown").length;
  await runVisualAnalysis();
  if(stepIndex===questions.length-1)showResult();
  else{
   const next=questions.findIndex((q,index)=>index>stepIndex&&!answers[q.key]);
   if(next>=0){stepIndex=next;renderQuestion();}
  }
  if(photoStatus&&visualModel)photoStatus.textContent+=" Cuestionario: "+answered+" respuesta(s) conocidas.";
 }finally{analyzeButton.disabled=false;}
});

// Navegación móvil accesible.
const menu=document.querySelector("#menu");
const nav=document.querySelector("#main-nav");
function setMenuOpen(open) {
 if (!menu || !nav) return;
 nav.classList.toggle("nav-open", open);
 menu.setAttribute("aria-expanded", String(open));
 menu.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
}
menu?.addEventListener("click",()=>{
 setMenuOpen(!nav?.classList.contains("nav-open"));
});
nav?.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>setMenuOpen(false)));
document.addEventListener("keydown",event=>{
 if(event.key==="Escape" && nav?.classList.contains("nav-open")) {
  setMenuOpen(false);
  menu?.focus();
 }
});
document.addEventListener("click",event=>{
 if(!nav?.classList.contains("nav-open")) return;
 if(event.target instanceof Node && !nav.contains(event.target) && !menu?.contains(event.target)) setMenuOpen(false);
});


// FIELD EXPLORER — geolocation is requested only after explicit user action.
// Coordinates are converted locally to WGS84 / UTM; no location is transmitted.
function toUtm(lat, lon) {
  const a = 6378137;
  const eccSquared = 0.00669437999014;
  const k0 = 0.9996;
  const zone = Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
  const lonOrigin = (zone - 1) * 6 - 180 + 3;
  const eccPrimeSquared = eccSquared / (1 - eccSquared);
  const latRad = lat * Math.PI / 180;
  const lonRad = lon * Math.PI / 180;
  const lonOriginRad = lonOrigin * Math.PI / 180;
  const N = a / Math.sqrt(1 - eccSquared * Math.sin(latRad) ** 2);
  const T = Math.tan(latRad) ** 2;
  const C = eccPrimeSquared * Math.cos(latRad) ** 2;
  const A = Math.cos(latRad) * (lonRad - lonOriginRad);
  const M = a * (
    (1 - eccSquared / 4 - 3 * eccSquared ** 2 / 64 - 5 * eccSquared ** 3 / 256) * latRad
    - (3 * eccSquared / 8 + 3 * eccSquared ** 2 / 32 + 45 * eccSquared ** 3 / 1024) * Math.sin(2 * latRad)
    + (15 * eccSquared ** 2 / 256 + 45 * eccSquared ** 3 / 1024) * Math.sin(4 * latRad)
    - (35 * eccSquared ** 3 / 3072) * Math.sin(6 * latRad)
  );
  let easting = k0 * N * (
    A + (1 - T + C) * A ** 3 / 6
    + (5 - 18 * T + T ** 2 + 72 * C - 58 * eccPrimeSquared) * A ** 5 / 120
  ) + 500000;
  let northing = k0 * (
    M + N * Math.tan(latRad) * (
      A ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24
      + (61 - 58 * T + T ** 2 + 600 * C - 330 * eccPrimeSquared) * A ** 6 / 720
    )
  );
  if (lat < 0) northing += 10000000;
  const bands = "CDEFGHJKLMNPQRSTUVWXX";
  const latitudeBand = lat >= -80 && lat <= 84 ? bands[Math.min(20, Math.floor((lat + 80) / 8))] : "—";
  return { zone, latitudeBand, hemisphere: lat >= 0 ? "N" : "S", easting, northing };
}
const locateButton = document.querySelector("#locate-me");
const locationStatus = document.querySelector("#location-status");
const utmOutput = document.querySelector("#utm-output");
locateButton?.addEventListener("click", () => {
  if (!navigator.geolocation) {
    locationStatus.textContent = "Este navegador no permite solicitar la ubicación.";
    return;
  }
  locateButton.disabled = true;
  locationStatus.textContent = "Esperando el permiso y la posición del dispositivo…";
  navigator.geolocation.getCurrentPosition(position => {
    const { latitude, longitude, accuracy } = position.coords;
    const utm = toUtm(latitude, longitude);
    locationStatus.textContent = "Posición obtenida. Se ha convertido localmente; no se ha enviado al servidor.";
    utmOutput.hidden = false;
    utmOutput.innerHTML = `
      <b>UTM · WGS84</b>
      <span>Zona: ${utm.zone}${utm.latitudeBand} · Hemisferio: ${utm.hemisphere}</span>
      <span>Este (E): ${Math.round(utm.easting)} m</span>
      <span>Norte (N): ${Math.round(utm.northing)} m</span>
      <span>Precisión indicada por el dispositivo: ±${Math.round(accuracy)} m</span>
      <small>La precisión real puede variar. Comprueba el datum y la zona antes de utilizar estas coordenadas en cartografía técnica.</small>
    `;
    locateButton.disabled = false;
  }, error => {
    const messages = {
      1: "No se concedió permiso. Puedes seguir usando OQTHERA sin ubicación.",
      2: "El dispositivo no pudo determinar la posición.",
      3: "La solicitud de ubicación agotó el tiempo de espera."
    };
    locationStatus.textContent = messages[error.code] || "No se pudo obtener la ubicación.";
    locateButton.disabled = false;
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
});
