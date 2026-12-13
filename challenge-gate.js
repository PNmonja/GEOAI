"use strict";
document.addEventListener("DOMContentLoaded",()=>{
  const button=document.getElementById("accept-challenge");
  if(!button)return;
  button.addEventListener("click",()=>{
    document.body.classList.remove("challenge-gated");
    document.body.classList.add("challenge-open");
    window.scrollTo({top:0,behavior:"instant"});
    document.querySelector(".top")?.focus?.({preventScroll:true});
  });
});
