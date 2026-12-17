/* OQTHERA — fotografías mineralógicas de referencia.
   Cada ficha busca un archivo propio en Wikimedia Commons. Solo se aceptan licencias
   reutilizables identificadas; cada imagen conserva autoría, licencia y ficha original.
   Las fotografías no validan por sí solas la identificación mineralógica. */
(() => {
 const searches={
  "Cuarzo":["quartz crystal specimen","rock crystal quartz"],
  "Calcita":["calcite crystal specimen","Iceland spar calcite"],
  "Yeso":["gypsum selenite crystal","desert rose gypsum"],
  "Halita":["halite rock salt crystal","halite cubic crystal"],
  "Moscovita":["muscovite mica specimen","muscovite mica sheets"],
  "Biotita (grupo)":["biotite mica specimen","biotite crystal"],
  "Granito":["granite rock hand specimen","granite coarse grained rock"],
  "Basalto":["basalt rock hand specimen","basalt lava rock"],
  "Fluorita":["fluorite cubic crystal specimen","fluorite mineral specimen"],
  "Pirita":["pyrite cubic crystal specimen","pyrite mineral cluster"],
  "Hematita":["hematite specular mineral specimen","hematite botryoidal specimen"],
  "Magnetita":["magnetite octahedral crystal specimen","magnetite mineral specimen"],
  "Ortoclasa":["orthoclase feldspar crystal specimen","orthoclase feldspar mineral"],
  "Olivino":["olivine peridot crystal specimen","olivine mineral specimen"],
  "Talco":["talc mineral specimen","talc schist specimen"],
  "Dolomita":["dolomite rhombohedral crystal specimen","dolomite mineral specimen"],
  "Aragonito":["aragonite crystal specimen","aragonite mineral Spain"],
  "Barita":["barite crystal specimen","barite mineral specimen"],
  "Galena":["galena crystal specimen","galena mineral specimen"],
  "Goethita":["goethite botryoidal specimen","goethite mineral specimen"],
  "Azurita":["azurite crystal specimen","azurite mineral specimen"],
  "Malaquita":["malachite botryoidal specimen","malachite mineral specimen"],
  "Apatito (grupo)":["apatite crystal specimen","apatite mineral specimen"],
  "Granate (grupo)":["garnet crystal specimen","garnet mineral specimen"],
  "Turmalina (grupo)":["tourmaline crystal specimen","tourmaline mineral specimen"]
 };
 const clean=value=>String(value||"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/\\s+/g," ").trim();
 const norm=value=>clean(value).normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase();
 const cacheKey=name=>"oqthera:mineral-image-v4:"+name.toLocaleLowerCase("es");
 const cacheRead=name=>{try{return JSON.parse(localStorage.getItem(cacheKey(name))||"null")}catch{return null}};
 const cacheWrite=(name,value)=>{try{localStorage.setItem(cacheKey(name),JSON.stringify(value))}catch{}};
 const allowed=license=>{
  const v=String(license||"").toLowerCase().replace(/\\s+/g," ").trim();
  return v==="cc0"||v.startsWith("cc0 ")||v==="public domain"||v==="public domain mark"||/^cc by(?:-sa)? 4(?:\\.0)?$/.test(v)||/^cc by(?:-sa)? 3(?:\\.0)?$/.test(v)||/^cc by(?:-sa)? 2(?:\\.0)?$/.test(v);
 };
 const used=new Set(),resolved=new Map(),pending=new Map();
 async function findImage(name){
  const queries=searches[name]||[name+" mineral specimen"];
  const ignored=new Set(["specimen","crystal","mineral","minerals","rock","hand","photo","image"]);
  for(const query of queries){
   const terms=query.split(/\\s+/).map(norm).filter(x=>x.length>3&&!ignored.has(x));
   const params=new URLSearchParams({action:"query",format:"json",origin:"*",generator:"search",gsrsearch:'filetype:bitmap "'+query+'"',gsrnamespace:"6",gsrlimit:"35",prop:"imageinfo",iiprop:"url|extmetadata",iiurlwidth:"1100"});
   const response=await fetch("https://commons.wikimedia.org/w/api.php?"+params.toString(),{headers:{"Api-User-Agent":"OQTHERA/0.1 (educational mineral reference catalogue)"}});
   if(!response.ok)continue;
   const data=await response.json();
   const ranked=Object.values(data.query?.pages||{}).map(page=>{
    const info=page.imageinfo?.[0],meta=info?.extmetadata||{};
    const title=norm(page.title||"")+" "+norm(meta.ImageDescription?.value||"");
    const score=terms.reduce((sum,term)=>sum+(title.includes(term)?(term.length>7?5:3):0),0);
    return {page,info,meta,score,license:clean(meta.LicenseShortName?.value||"")};
   }).filter(item=>item.info?.thumburl&&item.score>0&&allowed(item.license)&&!used.has(String(item.page.pageid)))
    .sort((a,b)=>b.score-a.score);
   if(ranked.length){
    const item=ranked[0],info=item.info,meta=item.meta;
    const result={url:info.thumburl,source:info.descriptionurl||("https://commons.wikimedia.org/wiki/"+encodeURIComponent(item.page.title.replace(/ /g,"_"))),title:item.page.title,license:item.license,author:clean(meta.Artist?.value||meta.Credit?.value||"Autoría no indicada"),pageid:String(item.page.pageid)};
    used.add(result.pageid);cacheWrite(name,result);return result;
   }
  }
  return null;
 }
 async function get(name){
  if(resolved.has(name))return resolved.get(name);
  if(pending.has(name))return pending.get(name);
  const task=(async()=>{
   const saved=cacheRead(name);
   if(saved?.url&&saved.pageid&&!used.has(String(saved.pageid))&&allowed(saved.license)){
    used.add(String(saved.pageid));resolved.set(name,saved);return saved;
   }
   const result=await findImage(name);
   resolved.set(name,result);return result;
  })().catch(error=>{console.warn("OQTHERA mineral image lookup:",name,error);resolved.set(name,null);return null;})
    .finally(()=>pending.delete(name));
  pending.set(name,task);return task;
 }
 window.OQTHERA_MINERAL_IMAGES={get};
})();