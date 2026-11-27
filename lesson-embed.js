"use strict";

(() => {
  if (window.parent === window || new URLSearchParams(location.search).get("view") !== "module") return;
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
