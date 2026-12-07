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
      <dl><div><dt>Dureza</dt><dd>${m.hardness}</dd></div><div><dt>Brillo</dt><dd>${m.luster}</dd></div><div><dt>Raya</dt><dd>${m.streak}</dd></div></dl>
      <p class="confusions"><b>Posibles confusiones:</b> ${m.confusions}</p>
      <span class="reference-link">Ficha propia OQTHERA · ${m.review_status==="verified"?"Revisada":"Pendiente de revisión científica"}</span>
    </article>`).join(""):"<p class='empty-state'>No hay resultados para esa búsqueda. Prueba otro término.</p>";
}
search?.addEventListener("input",renderSamples);
filter?.addEventListener("change",renderSamples);
loadCatalog();

// Cuestionario OQTHERA: cinco pasos, respuestas opcionales y puntuación explicable.
const questions=[
 {key:"luster",title:"¿Qué tipo de brillo observas?",help:"Ejemplos orientativos: metálico (reflejo de metal), vítreo (como vidrio), nacarado o sedoso, mate. Observa sin raspar la muestra.",options:[["Metálico","metallic"],["Vítreo","vitreous"],["Nacarado o sedoso","pearly"],["Mate o terroso","dull"]]},
 {key:"streak",title:"¿Qué color tiene la raya?",help:"La raya es el color del polvo sobre una placa de prueba adecuada. Es opcional: no frotes piezas valiosas ni superficies desconocidas.",options:[["Blanca o clara","light"],["Oscura","dark"],["Rojiza o parda rojiza","reddish"]]},
 {key:"hardness",title:"¿Qué observación de dureza tienes?",help:"No uses navajas ni herramientas cortantes. Si no tienes una prueba segura y supervisada, selecciona «No lo sé». No dañes muestras.",options:[["La uña deja marca","nail"],["La uña no deja marca","not_nail"],["No lo he comprobado","unknown"]]},
 {key:"fracture",title:"¿Cómo se rompe o separa la muestra?",help:"No golpees ni rompas la muestra para responder. Elige solo lo que ya observes en una superficie rota.",options:[["En láminas","sheets"],["En planos regulares","planes"],["Con fractura curva o concoidea","curved"],["Irregular, sin planos claros","irregular"]]},
 {key:"acid",title:"¿Se ha comprobado su reacción con ácido diluido?",help:"Esta prueba no es necesaria para completar la guía. No manipules ácidos: solo debe realizarla personal cualificado con protección y protocolo adecuado.",options:[["Sí, reacción observada por personal cualificado","yes"],["No hubo reacción en una prueba cualificada","no"],["No se ha probado / No lo sé","unknown"]]}
];
let stepIndex=0;
let answers={};
let selectedPhotos=[];
let previewUrls=[];
const questionArea=document.querySelector("#question-area");
const stepCount=document.querySelector("#step-count");
const progress=document.querySelector("#progress");
const back=document.querySelector("#back");
const progressWrap=document.querySelector("#progress-wrap");
const answerLabels={luster:{metallic:"Metálico",vitreous:"Vítreo",pearly:"Nacarado o sedoso",dull:"Mate o terroso"},streak:{light:"Blanca o clara",dark:"Oscura",reddish:"Rojiza"},hardness:{nail:"La uña deja marca",not_nail:"La uña no deja marca"},fracture:{sheets:"En láminas",planes:"En planos regulares",curved:"Fractura curva o concoidea",irregular:"Irregular"},acid:{yes:"Sí, prueba cualificada",no:"No, prueba cualificada"}};
function renderQuestion(){
 if(!questionArea)return;
 const q=questions[stepIndex], current=answers[q.key]??"unknown";
 stepCount.textContent="Paso "+(stepIndex+1)+" de "+questions.length;
 progress.style.width=((stepIndex+1)/questions.length*100)+"%";
 progressWrap?.setAttribute("aria-valuenow",String(stepIndex+1));
 back.disabled=stepIndex===0;
 questionArea.innerHTML='<h3 id="question-title">'+q.title+'</h3><p id="question-help">'+q.help+'</p><div class="answers" role="group" aria-labelledby="question-title" aria-describedby="question-help">'+q.options.map(([label,value])=>'<button type="button" class="answer '+(current===value?"selected":"")+'" data-value="'+value+'" aria-pressed="'+(current===value)+'">'+label+'</button>').join("")+'<button type="button" class="answer answer-unknown '+(current==="unknown"?"selected":"")+'" data-value="unknown" aria-pressed="'+(current==="unknown")+'">No lo sé</button></div>';
 questionArea.querySelectorAll(".answer").forEach(btn=>btn.addEventListener("click",()=>{
  answers[q.key]=btn.dataset.value;
  if(stepIndex<questions.length-1){stepIndex++;renderQuestion()}else showResult();
 }));
}
const profiles=[
 {id:"MIN-001",name:"Cuarzo",luster:["vitreous"],streak:["light"],hardness:["not_nail"],fracture:["curved"],acid:["no"],why:"Brillo vítreo, raya clara y fractura concoidea; normalmente no se marca con la uña.",next:"Para distinguirlo de calcita, contrasta la dureza con una prueba profesional adecuada."},
 {id:"MIN-002",name:"Calcita",luster:["vitreous","pearly"],streak:["light"],hardness:["not_nail"],fracture:["planes"],acid:["yes"],why:"Puede presentar brillo vítreo o nacarado, raya clara y exfoliación romboédrica.",next:"La reacción con ácido diluido, realizada por personal cualificado, ayuda a distinguirla del cuarzo."},
 {id:"MIN-003",name:"Yeso",luster:["vitreous","pearly"],streak:["light"],hardness:["nail"],fracture:["planes","sheets"],acid:["no"],why:"Su baja dureza y exfoliación son compatibles con las observaciones.",next:"La marca de la uña es una pista orientativa; contrasta con exfoliación y referencias."},
 {id:"MIN-004",name:"Halita",luster:["vitreous"],streak:["light"],hardness:["nail"],fracture:["planes"],acid:["no"],why:"Brillo vítreo, raya clara y exfoliación cúbica pueden ser compatibles.",next:"La forma cúbica de la exfoliación la ayuda a diferenciar de yeso."},
 {id:"MIN-005",name:"Moscovita",luster:["pearly","vitreous"],streak:["light"],hardness:["nail"],fracture:["sheets"],acid:["no"],why:"La exfoliación basal en láminas y el brillo nacarado son pistas relevantes.",next:"Compara el color y aspecto de las láminas con biotita; no uses una sola propiedad."},
 {id:"MIN-006",name:"Biotita (grupo)",luster:["pearly","vitreous"],streak:["light","dark"],hardness:["nail","not_nail"],fracture:["sheets"],acid:["no"],why:"La exfoliación en láminas y el brillo nacarado son compatibles con una mica.",next:"Contrasta color, composición y referencias para diferenciarla de moscovita."}
];
function scoreMineral(mineral){
 let points=0,possible=0,matches=[],mismatches=[];
 const weights={luster:2,streak:1,hardness:2,fracture:3,acid:2};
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
 const level=x=>{const coverage=x.possible/10;return coverage>=.8&&x.ratio>=.75?"Coincidencia alta":coverage>=.4&&x.ratio>=.45?"Coincidencia media":"Coincidencia baja";};
 const describe=key=>({luster:"brillo",streak:"raya",hardness:"dureza observada",fracture:"rotura/exfoliación",acid:"reacción al ácido"}[key]||key);
 const summary=Object.entries(answers).map(([k,v])=>'<li><b>'+describe(k)+':</b> '+(answerLabels[k]?.[v]||"No lo sé")+'</li>').join("");
 const photoSummary='<p><b>Documentación visual:</b> '+photoNotice()+'</p>';
 questionArea.innerHTML='<div class="result-card"><span class="result-label">ORIENTACIÓN PRELIMINAR · '+known+'/5 PISTAS CONOCIDAS</span><h3>'+(known<2?"Faltan pistas para distinguir entre estas opciones":"Candidatos para contrastar")+'</h3><p>Coincidencias relativas con reglas orientativas; no son probabilidades ni una confirmación científica.</p>'+photoSummary+(ranked.length?'<div class="candidate-list">'+ranked.map(x=>'<article><b>'+x.name+'</b><strong>'+level(x)+'</strong><p><b>Coincide:</b> '+(x.matches.length?x.matches.map(describe).join(", "):"ninguna propiedad registrada")+'.</p><p><b>No coincide:</b> '+(x.mismatches.length?x.mismatches.map(describe).join(", "):"ninguna de las propiedades respondidas")+'.</p><p><b>Qué comprobar para distinguirlo:</b> '+x.next+'</p><small>'+x.why+'</small></article>').join("")+'</div>':"<p>No hay información suficiente para proponer candidatos.</p>")+'<details class="answer-summary" open><summary>Resumen de respuestas</summary><ul>'+summary+'</ul></details><p class="result-caution">Resultado orientativo; confirma con una fuente especializada. Si hay muchas respuestas desconocidas, faltan pistas para distinguir entre estas opciones. No realices pruebas químicas ni destructivas por tu cuenta.</p><div class="result-actions"><button type="button" class="btn ghost" id="edit-answers">EDITAR RESPUESTAS</button><button type="button" class="btn" id="try-again">VOLVER A EMPEZAR</button></div></div>';
 document.querySelector("#edit-answers")?.addEventListener("click",()=>{stepIndex=0;renderQuestion()});
 document.querySelector("#try-again")?.addEventListener("click",restart);
 compareWithQuestionnaire(lastVisualResult,ranked);
 renderVisualSuggestion(lastVisualResult);
}
function clearPhotoPreviews(){previewUrls.forEach(url=>URL.revokeObjectURL(url));previewUrls=[];}
function restart(){
 stepIndex=0;answers={};selectedPhotos=[];lastVisualResult=null;clearPhotoPreviews();
 const preview=document.querySelector("#photo-preview");
 if(preview)preview.textContent="Aún no has seleccionado imágenes.";
 const input=document.querySelector("#specimen-photos");if(input)input.value="";
 visualBox?.replaceChildren();comparisonBox?.replaceChildren();
 if(photoStatus)photoStatus.textContent=visualModel?"Modelo visual experimental cargado. Añade fotografías cuando quieras.":"Análisis visual no disponible. El cuestionario funciona con normalidad.";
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
 clearPhotoPreviews();selectedPhotos=[];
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
// Clasificador visual experimental. Independiente de answers y de la puntuación del cuestionario.
const VISUAL={rutaModelo:"modelo/",claseOtros:"Otros / no clasificable",umbralTop1:0.80,margenMinimo:0.25,umbralFoto:0.60,umbralOtros:0.40};
// Etiquetas exportadas en metadata.json (incluyen espacios finales).
const MODEL_LABELS=["Yeso ","Calcita ","Halita ","Biotita ","Moscovita ","Cuarzo ","No identificables "];
// Comparación literal: los espacios finales coinciden con metadata.json.
const EXPECTED_VISUAL_LABELS=["Yeso ","Calcita ","Halita ","Biotita ","Moscovita ","Cuarzo ","No identificables "];
const VISUAL_LABEL_MAP={"Yeso ":"Yeso","Calcita ":"Calcita","Halita ":"Halita","Biotita ":"Biotita","Moscovita ":"Moscovita","Cuarzo ":"Cuarzo","No identificables ":VISUAL.claseOtros};
function normalizeVisualLabel(label){
 return Object.prototype.hasOwnProperty.call(VISUAL_LABEL_MAP,label)?VISUAL_LABEL_MAP[label]:null;
}
const QUESTIONNAIRE_NAMES={"Biotita":"Biotita (grupo)"};
let visualModel=null,visualModelPromise=null,lastVisualResult=null;
const visualBox=document.querySelector("#visual-result")||document.querySelector("#sugerenciaVisual");
const comparisonBox=document.querySelector("#visual-comparison");
function checkVisualLabels(model){
 if(!model||typeof model.getClassLabels!=="function")return false;
 const labels=model.getClassLabels();
 const normalized=labels.map(normalizeVisualLabel);
 const extras=labels.filter((label,index)=>!normalized[index]);
 const canonical=normalized.filter(Boolean);
 const missing=EXPECTED_VISUAL_LABELS.filter(label=>!labels.includes(label));
 const duplicates=labels.filter((label,index)=>labels.indexOf(label)!==index);
 if(labels.length!==EXPECTED_VISUAL_LABELS.length||extras.length||missing.length||duplicates.length){
  console.error("OQTHERA: las etiquetas del modelo no coinciden exactamente con metadata.json.",{labels,extras,missing,duplicates});
  return false;
 }
 return true;
}
async function loadVisualModel(){
 if(visualModel)return visualModel;if(visualModelPromise)return visualModelPromise;
 visualModelPromise=(async()=>{try{
  if(!window.tmImage)throw new Error("TensorFlow.js o Teachable Machine no se han cargado");
  const model=await tmImage.load(VISUAL.rutaModelo+"model.json",VISUAL.rutaModelo+"metadata.json");
  if(!checkVisualLabels(model))throw new Error("Las etiquetas del modelo no coinciden con las clases esperadas");
  visualModel=model;if(photoStatus)photoStatus.textContent="Modelo visual experimental cargado. Las fotografías se analizan localmente.";return visualModel;
 }catch(error){visualModel=null;if(photoStatus)photoStatus.textContent="Análisis visual no disponible. El cuestionario funciona con normalidad.";console.info("OQTHERA visual model:",error.message);return null;
 }finally{visualModelPromise=null;}})();return visualModelPromise;
}
function waitForImage(img){return new Promise((resolve,reject)=>{if(img.complete&&img.naturalWidth){resolve();return;}img.addEventListener("load",resolve,{once:true});img.addEventListener("error",()=>reject(new Error("No se pudo leer una fotografía")),{once:true});});}
async function predictPhoto(img){
 await waitForImage(img);const predictions=await visualModel.predict(img);const porClase={};
 for(const item of predictions){
  const clase=normalizeVisualLabel(item.className);
  if(!clase)throw new Error("Etiqueta visual no reconocida: "+item.className);
  porClase[clase]=(porClase[clase]||0)+item.probability;
 }
 const ranking=Object.entries(porClase).sort((a,b)=>b[1]-a[1]);
 return {porClase,mejor:ranking[0][0],prob:ranking[0][1]};
}
function averagePredictions(perPhoto){
 const avg={};for(const result of perPhoto)for(const [clase,prob] of Object.entries(result.porClase))avg[clase]=(avg[clase]||0)+prob/perPhoto.length;
 return Object.entries(avg).map(([clase,prob])=>({clase,prob})).sort((a,b)=>b.prob-a.prob);
}
function decideVisual(perPhoto){
 if(!perPhoto.length)return {tipo:"incierto",alternativas:[]};
 const ranking=averagePredictions(perPhoto);
 const votos=perPhoto.filter(r=>r.prob>=VISUAL.umbralFoto&&r.mejor!==VISUAL.claseOtros).map(r=>r.mejor);
 if(new Set(votos).size>1)return {tipo:"contradictorio"};
 const [a,b]=ranking;const pOtros=ranking.find(r=>r.clase===VISUAL.claseOtros)?.prob??0;
 if(!a||a.clase===VISUAL.claseOtros||pOtros>=VISUAL.umbralOtros)return {tipo:"otros"};
 if(a.prob<VISUAL.umbralTop1||a.prob-(b?.prob??0)<VISUAL.margenMinimo)return {tipo:"incierto",alternativas:[a.clase,b?.clase].filter(Boolean)};
 return {tipo:"sugerencia",clase:a.clase};
}
function photoNotice(){
 if(!visualModel)return "El modelo visual no está disponible; las fotografías no se han analizado automáticamente.";
 if(!lastVisualResult)return "Las fotografías aún no se han analizado. Pulsa «Combinar fotos y respuestas».";
 return "Análisis experimental realizado en el navegador. La sugerencia aparece aparte y no modifica las puntuaciones del cuestionario.";
}
function renderVisualSuggestion(result){
 if(!visualBox)return;visualBox.replaceChildren();if(!result)return;
 const title=document.createElement("strong");title.textContent="Sugerencia visual experimental";
 const message=document.createElement("p");
 const texts={contradictorio:"Las fotografías dan señales contradictorias. Prueba con más luz o desde otra cara.",otros:"No se puede clasificar con estas fotografías. Prueba otra cara o una imagen más cercana.",incierto:"No hay una sugerencia clara. Posibles opciones: "+(result.alternativas||[]).join(" o ")+".",sugerencia:result.clase+". Esta sugerencia no modifica los candidatos del cuestionario."};
 message.textContent=texts[result.tipo]||"No se ha podido generar una sugerencia visual.";
 const note=document.createElement("p");note.textContent="Modelo experimental diseñado para proponer entre seis minerales; su rendimiento debe validarse con muestras independientes. Úsalo como pista, no como identificación definitiva.";
 visualBox.append(title,message,note);
}
function compareWithQuestionnaire(visual,candidatos){
 if(!comparisonBox)return;comparisonBox.replaceChildren();if(!visual||visual.tipo!=="sugerencia")return;
 const normalized=QUESTIONNAIRE_NAMES[visual.clase]||visual.clase;
 comparisonBox.textContent=candidatos.some(candidate=>candidate.name===normalized)?"La sugerencia visual ("+visual.clase+") coincide con uno de los candidatos del cuestionario.":"La sugerencia visual ("+visual.clase+") no aparece entre los candidatos del cuestionario. Revisa las respuestas o repite las fotografías.";
}
async function runVisualAnalysis(){
 const images=Array.from(photoPreview?.querySelectorAll("img")||[]);
 if(!images.length){if(photoStatus)photoStatus.textContent="Añade al menos una fotografía para el análisis visual.";return;}
 const model=await loadVisualModel();if(!model){lastVisualResult=null;renderVisualSuggestion(null);return;}
 if(photoStatus)photoStatus.textContent="Analizando las fotografías localmente…";
 try{const perPhoto=[];for(const img of images)perPhoto.push(await predictPhoto(img));lastVisualResult=decideVisual(perPhoto);renderVisualSuggestion(lastVisualResult);if(photoStatus)photoStatus.textContent="Análisis terminado. Es una sugerencia experimental, no una identificación definitiva.";
 }catch(error){lastVisualResult=null;renderVisualSuggestion(null);if(photoStatus)photoStatus.textContent="No se ha podido analizar alguna fotografía. El cuestionario sigue disponible.";console.warn("OQTHERA image analysis:",error);}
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
menu?.addEventListener("click",()=>{
 const open=nav.classList.toggle("nav-open");
 menu.setAttribute("aria-expanded",String(open));
});
nav?.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{nav.classList.remove("nav-open");menu?.setAttribute("aria-expanded","false")}));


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
