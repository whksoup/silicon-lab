"use strict";

(() => {
  const query=new URLSearchParams(location.search);
  if (window.parent === window) {
    const link=document.querySelector('header a[href="wire-explainers.html"]');
    if(!link) return;
    // A copied model URL has its own history. Only offer Back when the
    // preceding document actually came from this workshop.
    const ref=document.referrer && new URL(document.referrer);
    const dir=new URL(".",location.href);
    const modelPaths=["components.html","index.html"].map(file=>new URL(file,dir).pathname);
    let steps=history.state?.workshopSteps || 0;
    if(!steps && history.length>1 && query.get("from")==="workshop" && ref && new URL(".",ref).href===dir.href) {
      if(modelPaths.includes(ref.pathname)) {
        const depth=Number(query.get("steps"));
        if(Number.isSafeInteger(depth) && depth>1 && depth<history.length) steps=depth;
      } else steps=1; // Includes legacy workshop bookmarks on the static site.
    }
    if(steps) {
      history.replaceState({...history.state,workshopSteps:steps},"");
      link.textContent="Back to workshop";
      link.addEventListener("click",event=>{
        if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();history.go(-steps);
      });
      for(const other of document.querySelectorAll("header a[href]")) {
        const dest=new URL(other.href);
        if(other===link || dest.origin!==location.origin || !modelPaths.includes(dest.pathname)) continue;
        dest.searchParams.set("from","workshop");dest.searchParams.set("steps",steps+1);
        other.href=dest.href;
      }
    } else link.textContent="Open workshop";
    return;
  }
  if (query.get("view") !== "module") return;
  // The parent supplies the module picker. Keep lesson actions, including the inverter guide.
  const header = document.querySelector("body > header");
  const guide = header?.querySelector("#guide");
  if (guide) document.querySelector("main .intro")?.append(guide);
  if (header) header.hidden = true;
  if (guide) { guide.style.color = "inherit"; guide.style.marginLeft = "0"; }
  window.addEventListener("message",event=>{
    if (event.source !== parent || event.origin !== location.origin || event.data !== "silicon-lab-pause-module") return;
    const control=document.querySelector("#play, #pause");
    if (control?.textContent.trim().startsWith("Pause") && !control.disabled) control.click();
  });
  const pages = {"components.html":"components", "index.html":"inverter","wire-explainers.html":"lamp"};
  for (const link of document.querySelectorAll("a[href]")) {
    const url = new URL(link.href);
    const item = pages[url.pathname.split("/").at(-1)];
    if (!item || url.origin !== location.origin || link.target === "_blank") continue;
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      parent.postMessage({type:"silicon-lab-module",module:item},location.origin === "null" ? "*" : location.origin);
    });
  }
})();
