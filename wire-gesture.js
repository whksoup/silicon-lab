"use strict";

// Pointer driven wire preview for the SVG circuit board. The gesture is only
// committed through onConnect; this module never edits the circuit graph.
function createWireGesture(options) {
  const { board, portPoint, routeWire, onStart, onConnect, onCancel } = options || {};
  if (!board || typeof portPoint !== "function" || typeof routeWire !== "function")
    throw new TypeError("createWireGesture needs board, portPoint, and routeWire.");

  const SVG = "http://www.w3.org/2000/svg";
  const SNAP_PX = 14, DRAG_PX = 4;
  let pending = null, destroyed = false, suppressedPointerId = null;
  let clearSuppressedClick = 0;

  function jackFrom(target) {
    const jack = target?.closest?.(".jack[data-pin]");
    const node = jack?.closest?.("[data-node]");
    if (!jack || !node || !board.contains(jack)) return null;
    const pin = Number(jack.dataset.pin);
    if (!Number.isInteger(pin)) return null;
    return { id: jack.dataset.terminal || node.dataset.node, pin };
  }
  function compatible(a, b) {
    return !!a && !!b &&
      ((a.pin === -1 && b.pin >= 0) || (b.pin === -1 && a.pin >= 0));
  }
  function sourceTarget(a, b) {
    return a.pin === -1 ? { from:a, to:b } : { from:b, to:a };
  }
  function routeFor(a, b) {
    const ends = sourceTarget(a,b);
    return routeWire({ from:ends.from.id, to:ends.to.id, pin:ends.to.pin });
  }
  function screenPoint(endpoint) {
    const p = portPoint(endpoint), matrix = board.getScreenCTM?.();
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !matrix) return null;
    const point = new DOMPoint(p.x,p.y).matrixTransform(matrix);
    return { x:point.x, y:point.y };
  }
  function worldPoint(event) {
    const matrix = board.getScreenCTM?.();
    if (!matrix) return null;
    const p = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    return { x:p.x, y:p.y };
  }
  function clearTarget() {
    pending?.targetJack?.classList.remove("wx-drop-target");
    if (pending) { pending.targetJack = null; pending.target = null; }
  }
  function endpointAt(jack) {
    const node = jack?.closest?.("[data-node]");
    const pin = Number(jack?.dataset?.pin);
    return node && Number.isInteger(pin) ? { id:jack.dataset.terminal || node.dataset.node, pin } : null;
  }
  function nearby(event, start) {
    const choices=[];
    for(const jack of board.querySelectorAll(".jack[data-pin]")) {
      const endpoint=endpointAt(jack);
      if(start && !compatible(start,endpoint)) continue;
      const p=screenPoint(endpoint);
      if(p && Math.hypot(p.x-event.clientX,p.y-event.clientY)<=24)
        choices.push({...endpoint,label:jack.getAttribute("aria-label")});
    }
    return choices;
  }
  function updateTarget(event) {
    clearTarget();
    const hit = document.elementFromPoint(event.clientX,event.clientY);
    if (!board.contains(hit)) return null;
    const exactJack = hit?.closest?.(".jack[data-pin]");
    const exact = exactJack && board.contains(exactJack) ? endpointAt(exactJack) : null;
    // An explicitly hovered incompatible socket blocks proximity snapping. This
    // avoids accidentally binding a neighboring input when the user misses it.
    if (exactJack && exact && !compatible(pending.start,exact)) return null;
    if (exactJack && exact) {
      pending.targetJack=exactJack;
      pending.target=exact;
      exactJack.classList.add("wx-drop-target");
      return exact;
    }

    let best = null, bestDistance = SNAP_PX;
    for (const jack of board.querySelectorAll(".jack[data-pin]")) {
      const endpoint = endpointAt(jack);
      if (!compatible(pending.start,endpoint)) continue;
      const point = screenPoint(endpoint);
      if (!point) continue;
      const distance = Math.hypot(point.x-event.clientX,point.y-event.clientY);
      if (distance <= bestDistance) { best={ jack, endpoint }; bestDistance=distance; }
    }
    if (!best) return null;
    pending.targetJack = best.jack;
    pending.target = best.endpoint;
    best.jack.classList.add("wx-drop-target");
    return best.endpoint;
  }
  function freePath(start, end, seed) {
    const dx=end.x-start.x, dy=end.y-start.y;
    const length=Math.max(1,Math.hypot(dx,dy));
    const bend=Math.min(48,Math.max(12,length*0.18));
    const sign=(seed.pin === -1 ? 1 : -1);
    const nx=-dy/length, ny=dx/length;
    const c1x=start.x+dx*0.38+nx*bend*sign, c1y=start.y+dy*0.38+ny*bend*sign;
    const c2x=start.x+dx*0.78+nx*bend*sign*0.35, c2y=start.y+dy*0.78+ny*bend*sign*0.35;
    return `M${start.x} ${start.y} C${c1x} ${c1y} ${c2x} ${c2y} ${end.x} ${end.y}`;
  }
  function paint(event) {
    if (!pending?.started) return;
    const target = updateTarget(event);
    const path = pending.ghost;
    if (!path || !path.isConnected) return;
    if (target) path.setAttribute("d",routeFor(pending.start,target));
    else {
      const start=portPoint(pending.start), end=worldPoint(event);
      if (start && end) path.setAttribute("d",freePath(start,end,pending.start));
    }
  }
  function begin(event) {
    pending.started = true;
    try { board.setPointerCapture(event.pointerId); } catch { /* Window listeners still track the gesture. */ }
    onStart?.(pending.start);
    const path = document.createElementNS(SVG,"path");
    path.setAttribute("class","wx-wire-ghost");
    path.setAttribute("fill","none");
    path.setAttribute("pointer-events","none");
    pending.ghost = path;
    board.append(path);
  }
  function finish() {
    const active=pending;
    if (!active) return;
    pending=null;
    active.targetJack?.classList.remove("wx-drop-target");
    active.ghost?.remove();
    try { if (board.hasPointerCapture?.(active.pointerId)) board.releasePointerCapture(active.pointerId); } catch { /* Capture may already be gone. */ }
    if (!active.started) return;
    if(active.choices?.length>1) options.onChoices(active.start,active.choices);
    else if (active.target && compatible(active.start,active.target)) {
      const pair=sourceTarget(active.start,active.target);
      onConnect?.(pair.from,pair.to);
    } else onCancel?.();
  }
  function cancel() {
    const active=pending;
    if (!active) return;
    pending=null;
    active.targetJack?.classList.remove("wx-drop-target");
    active.ghost?.remove();
    try { if (board.hasPointerCapture?.(active.pointerId)) board.releasePointerCapture(active.pointerId); } catch { /* Capture may already be gone. */ }
    if (active.started) onCancel?.();
  }
  function pointerDown(event) {
    if (destroyed || pending || !event.isPrimary || event.button !== 0 || options.disabled?.()) return;
    const start=jackFrom(event.target);
    if (!start) return;
    pending={ pointerId:event.pointerId, start, x:event.clientX, y:event.clientY, started:false,
      ghost:null, target:null, targetJack:null };
  }
  function pointerMove(event) {
    if (!pending || pending.pointerId !== event.pointerId) return;
    if (!pending.started && Math.hypot(event.clientX-pending.x,event.clientY-pending.y) <= DRAG_PX) return;
    if (!pending.started) begin(event);
    event.preventDefault();
    paint(event);
  }
  function pointerUp(event) {
    if (!pending || pending.pointerId !== event.pointerId) {
      if (suppressedPointerId === event.pointerId) {
        clearTimeout(clearSuppressedClick);
        clearSuppressedClick=setTimeout(()=>{ suppressedPointerId=null; },0);
      }
      return;
    }
    if (pending.started) {
      paint(event);
      if(event.pointerType==="touch" && board.contains(document.elementFromPoint(event.clientX,event.clientY))) {
        pending.choices=nearby(event,pending.start);
        if(pending.choices.length===1) pending.target=pending.choices[0];
      }
      suppressedPointerId=event.pointerId;
      clearTimeout(clearSuppressedClick);
      clearSuppressedClick=setTimeout(()=>{ suppressedPointerId=null; },0);
    }
    finish();
  }
  function pointerCancel(event) {
    if (pending?.pointerId === event.pointerId) cancel();
  }
  function lostCapture(event) {
    if (event.target === board && pending?.started && pending.pointerId === event.pointerId) cancel();
  }
  function clickCapture(event) {
    if (!event.detail || !board.contains(event.target) || event.pointerId !== suppressedPointerId) return;
    suppressedPointerId=null;
    clearTimeout(clearSuppressedClick);
    event.preventDefault(); event.stopImmediatePropagation();
  }
  function keyDown(event) {
    if (event.key !== "Escape" || !pending?.started) return;
    event.preventDefault();
    suppressedPointerId=pending.pointerId;
    cancel();
  }
  function blur() { cancel(); }
  function secondPointer(event) {
    if (pending?.started && event.pointerId !== pending.pointerId && event.pointerType === "touch") cancel();
  }

  board.addEventListener("pointerdown",pointerDown,true);
  board.addEventListener("lostpointercapture",lostCapture,true);
  board.addEventListener("click",clickCapture,true);
  window.addEventListener("pointermove",pointerMove,true);
  window.addEventListener("pointerup",pointerUp,true);
  window.addEventListener("pointercancel",pointerCancel,true);
  window.addEventListener("pointerdown",secondPointer,true);
  window.addEventListener("keydown",keyDown,true);
  window.addEventListener("blur",blur);

  return {
    cancel,nearby,
    destroy() {
      if (destroyed) return;
      cancel(); destroyed=true;
      board.removeEventListener("pointerdown",pointerDown,true);
      board.removeEventListener("lostpointercapture",lostCapture,true);
      board.removeEventListener("click",clickCapture,true);
      window.removeEventListener("pointermove",pointerMove,true);
      window.removeEventListener("pointerup",pointerUp,true);
      window.removeEventListener("pointercancel",pointerCancel,true);
      window.removeEventListener("pointerdown",secondPointer,true);
      window.removeEventListener("keydown",keyDown,true);
      window.removeEventListener("blur",blur);
    }
  };
}

if (typeof window !== "undefined") window.createWireGesture = createWireGesture;
