/* OQTHERA shared specimen photography.
   Each catalogue specimen gets a distinct Commons image. Images are visual references only:
   license/author metadata is shown, and mineralogical labels remain pending human review. */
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
  "Fluorita":["fluorite cubic crystal specimen","fluorite purple green crystal"],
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
 const clean=value=>String(value||"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/\s+/g," ").trim();
 const key=name=>"oqthera:mineral-image-v3:"+name.toLocaleLowerCase("es");
 const cacheRead=name=>{try{return JSON.parse(localStorage.getItem(key(name))||"null")}catch{return null}};
 const cacheWrite=(name,value)=>{try{localStorage.setItem(key(name),JSON.stringify(value))}catch{}};
 const used=new Set(),resolved=new Map(),pending=new Map();
 const reusable=license=>/public domain|\bpd\b|cc0|cc by(?:-sa)?(?:\s|$)/i.test(String(license||""));
 async function get(name){
  if(resolved.has(name))return resolved.get(name);
  if(pending.has(name))return pending.get(name);
  const task=(async()=>{
   const saved=cacheRead(name);
   if(saved?.url&&!used.has(saved.url)&&reusable(saved.license)){used.add(saved.url);resolved.set(name,saved);return saved;}
   const queries=searches[name]||[name+" mineral specimen"];
   for(const query of queries){
    const params=new URLSearchParams({action:"query",format:"json",origin:"*",generator:"search",gsrsearch:'filetype:bitmap "'+query+'"',gsrnamespace:"6",gsrlimit:"25",prop:"imageinfo",iiprop:"url|extmetadata",iiurlwidth:"1100"});
    const response=await fetch("https://commons.wikimedia.org/w/api.php?"+params.toString());
    if(!response.ok)continue;
    const data=await response.json(),pages=Object.values(data.query?.pages||{});
    const terms=query.toLowerCase().split(/\s+/).filter(word=>word.length>3&&!["specimen","crystal","mineral","rock","hand"].includes(word));
    const ranked=pages.filter(page=>page.imageinfo?.[0]?.thumburl).map(page=>{
     const title=(page.title||"").toLowerCase();
     return {page,score:terms.reduce((sum,term)=>sum+(title.includes(term)?4:0),0)};
    }).filter(item=>item.score>0).sort((a,b)=>b.score-a.score);
    for(const item of ranked){
     const page=item.page,info=page.imageinfo[0],meta=info.extmetadata||{},license=clean(meta.LicenseShortName?.value||"");
     if(!reusable(license)||used.has(info.thumburl))continue;
     const result={url:info.thumburl,source:info.descriptionurl||("https://commons.wikimedia.org/wiki/"+encodeURIComponent(page.title.replace(/ /g,"_"))),title:page.title,license,author:clean(meta.Artist?.value||"Autoría no indicada"),pageid:page.pageid};
     used.add(result.url);resolved.set(name,result);cacheWrite(name,result);return result;
    }
   }
   resolved.set(name,null);return null;
  })().finally(()=>pending.delete(name));
  pending.set(name,task);return task;
 }
 window.OQTHERA_MINERAL_IMAGES={get};
})();