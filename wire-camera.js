"use strict";

// View-box camera and navigation controls for the wire editor. The board SVG
// remains sized by CSS; this controller only changes its world-space viewBox.
function createWireCamera(options) {
  const { board, viewport, getBounds } = options || {};
  if (!board || !viewport || typeof getBounds !== "function")
    throw new TypeError("createWireCamera needs board, viewport, and getBounds.");

  const minScale = Number.isFinite(options.minScale) ? options.minScale : 0.08;
  const maxScale = Number.isFinite(options.maxScale) ? options.maxScale : 8;
  const fitPadding = Number.isFinite(options.fitPadding) ? options.fitPadding : 0.9;
  let centerX = 0, centerY = 0, scale = 1, fitOnResize = true;
  let ready = false, destroyed = false, spaceDown = false, tool = "select";
  let device = "auto", active = null, suppressClickUntil = 0;
  const pointers = new Map();
  const workspace = options.workspace || viewport.closest?.(".wx-card") || viewport.parentElement || viewport;

  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const size = () => ({ width: viewport.clientWidth, height: viewport.clientHeight });
  const usable = s => s.width > 0 && s.height > 0;
  function bounds() {
    const b = getBounds();
    if (!b || ![b.x, b.y, b.width, b.height].every(Number.isFinite)) return null;
    return { x: b.x, y: b.y, width: Math.max(1, b.width), height: Math.max(1, b.height) };
  }
  function draw() {
    const s = size();
    if (!usable(s)) return false;
    const width = s.width / scale, height = s.height / scale;
    board.setAttribute("viewBox", `${centerX - width / 2} ${centerY - height / 2} ${width} ${height}`);
    board.setAttribute("preserveAspectRatio", "xMidYMid meet");
    const target = 24 / scale, decade = Math.pow(10, Math.floor(Math.log10(target)));
    const worldStep = [1, 2, 5, 10].map(n => n * decade)
      .reduce((best, step) => Math.abs(Math.log(step * scale / 24)) < Math.abs(Math.log(best * scale / 24)) ? step : best);
    const screenStep = worldStep * scale;
    const positiveMod = (value, divisor) => ((value % divisor) + divisor) % divisor;
    viewport.style.backgroundSize = `${screenStep}px ${screenStep}px`;
    viewport.style.backgroundPosition = `${positiveMod(s.width / 2 - centerX * scale, screenStep)}px ${positiveMod(s.height / 2 - centerY * scale, screenStep)}px`;
    ready = true;
    return true;
  }
  function notifyZoom() { options.onZoom?.(scale); }
  function markManual() { fitOnResize = false; }
  function fit() {
    const s = size(), b = bounds();
    if (!usable(s) || !b) { fitOnResize = true; return false; }
    centerX = b.x + b.width / 2;
    centerY = b.y + b.height / 2;
    scale = clamp(Math.min(s.width / b.width, s.height / b.height) * fitPadding, minScale, maxScale);
    fitOnResize = true;
    draw(); notifyZoom();
    return true;
  }
  function resize() {
    const s = size();
    if (!usable(s)) return;
    if (fitOnResize) { fit(); return; }
    // Keep the camera's world-space scale and center while the viewport changes.
    draw();
  }
  function zoomAt(factor, clientX, clientY) {
    const s = size();
    if (!usable(s) || !Number.isFinite(factor) || factor <= 0) return false;
    if (!ready) fit();
    const rect = viewport.getBoundingClientRect();
    const px = clientX == null ? rect.left + s.width / 2 : clientX;
    const py = clientY == null ? rect.top + s.height / 2 : clientY;
    const oldScale = scale;
    const worldX = centerX + (px - rect.left - s.width / 2) / oldScale;
    const worldY = centerY + (py - rect.top - s.height / 2) / oldScale;
    scale = clamp(oldScale * factor, minScale, maxScale);
    centerX = worldX - (px - rect.left - s.width / 2) / scale;
    centerY = worldY - (py - rect.top - s.height / 2) / scale;
    markManual(); draw(); notifyZoom();
    return true;
  }
  function zoomBy(factor) { focusBoard(); return zoomAt(factor); }
  function reveal(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const s = size();
    if (!usable(s)) return false;
    if (!ready) fit();
    const halfW = s.width / scale / 2, halfH = s.height / scale / 2;
    const padX = halfW * 0.18, padY = halfH * 0.18;
    if (x < centerX - halfW + padX) centerX = x + halfW - padX;
    else if (x > centerX + halfW - padX) centerX = x - halfW + padX;
    if (y < centerY - halfH + padY) centerY = y + halfH - padY;
    else if (y > centerY + halfH - padY) centerY = y - halfH + padY;
    markManual(); draw();
    return true;
  }
  function setTool(next) {
    if (next !== "select" && next !== "hand") return false;
    if (tool === next) return true;
    tool = next;
    options.onToolChange?.(tool);
    return true;
  }
  function setDevice(next) {
    if (!["mouse", "trackpad", "auto"].includes(next)) return false;
    device = next;
    return true;
  }
  function snapshot() { return { centerX, centerY, scale, fitOnResize }; }
  function restore(state) {
    if (!state || ![state.centerX, state.centerY, state.scale].every(Number.isFinite) || state.scale <= 0) return false;
    centerX = state.centerX; centerY = state.centerY;
    scale = clamp(state.scale, minScale, maxScale);
    fitOnResize = state.fitOnResize !== false;
    ready = false;
    if (fitOnResize) return fit();
    if (usable(size())) draw();
    notifyZoom();
    return true;
  }

  function editable(target) {
    return !!target?.closest?.("input,textarea,select,button,[contenteditable='true']");
  }
  function interactive(target) {
    return !!target?.closest?.("button,a,input,textarea,select,[data-node],[data-pin],.jack,[role='button']");
  }
  function stop(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function startNavigation(event) {
    focusBoard();
    options.onNavigateStart?.(event);
  }
  function focusBoard() {
    try { board.focus({ preventScroll:true }); } catch { board.focus?.(); }
  }
  function panStart(event, kind) {
    stop(event);
    if (!ready) fit();
    startNavigation(event);
    active = { kind, pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved:false };
    try { viewport.setPointerCapture(event.pointerId); } catch { /* Capture can fail after a browser gesture takes over. */ }
  }
  function pointerDown(event) {
    if (destroyed) return;
    suppressClickUntil=0;
    const touch = event.pointerType === "touch";
    const navButton = event.button === 1 || event.button === 2;
    const spacePan = event.button === 0 && spaceDown && !editable(event.target);
    const handPan = event.button === 0 && tool === "hand" && !editable(event.target);
    const blankTouch = touch && event.button === 0 && !interactive(event.target);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, touch });
    if (pointers.size >= 2 && [...pointers.values()].filter(p => p.touch).length >= 2) {
      stop(event);
      startNavigation(event);
      const ids = [...pointers.entries()].filter(([, p]) => p.touch).map(([id]) => id);
      const pts = ids.map(id => pointers.get(id));
      active = { kind: "pinch", ids, distance: Math.hypot(pts[0].x-pts[1].x, pts[0].y-pts[1].y), midpoint: midpoint(pts), moved:true };
      for (const id of active.ids) try { viewport.setPointerCapture(id); } catch { /* Optional for touch browsers. */ }
      return;
    }
    if (navButton || spacePan || handPan || blankTouch) panStart(event, "pan");
  }
  function midpoint(pts) { return { x:(pts[0].x+pts[1].x)/2, y:(pts[0].y+pts[1].y)/2 }; }
  function pointerMove(event) {
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x:event.clientX, y:event.clientY, touch:event.pointerType === "touch" });
    if (!active) return;
    if (active.kind === "pan" && active.pointerId === event.pointerId) {
      stop(event);
      if(!active.moved && Math.hypot(event.clientX-active.x,event.clientY-active.y)<=3) return;
      active.moved=true;
      centerX -= (event.clientX - active.x) / scale;
      centerY -= (event.clientY - active.y) / scale;
      active.x = event.clientX; active.y = event.clientY;
      markManual(); draw();
    } else if (active.kind === "pinch" && active.ids.includes(event.pointerId)) {
      const pts = active.ids.map(id => pointers.get(id)).filter(Boolean);
      if (pts.length < 2) return;
      stop(event);
      const mid = midpoint(pts), dist = Math.max(1, Math.hypot(pts[0].x-pts[1].x, pts[0].y-pts[1].y));
      const oldMid = active.midpoint;
      centerX -= (mid.x - oldMid.x) / scale;
      centerY -= (mid.y - oldMid.y) / scale;
      if (active.distance > 0) zoomAt(dist / active.distance, mid.x, mid.y);
      active.distance = dist; active.midpoint = mid; active.moved = true;
      markManual(); draw();
    }
  }
  function pointerEnd(event) {
    pointers.delete(event.pointerId);
    if (!active) return;
    if ((active.kind === "pan" && active.pointerId === event.pointerId) ||
        (active.kind === "pinch" && active.ids.includes(event.pointerId))) {
      if (event.cancelable) stop(event);
      if(event.type==="pointerup" && event.pointerType==="touch" && !active.moved && tool==="select")
        options.onBlankTap?.(event);
      if (active.moved || event.pointerType==="touch") suppressClickUntil = Date.now() + 350;
      if (active.kind === "pinch") {
        const remaining = active.ids.filter(id => pointers.has(id));
        if (remaining.length) {
          const id = remaining[0], point = pointers.get(id);
          active = { kind:"pan", pointerId:id, x:point.x, y:point.y, moved:true };
          return;
        }
      }
      active = null;
    }
  }
  function pointerCancel(event) {
    pointers.delete(event.pointerId);
    const ids = active?.kind === "pinch" ? active.ids : active ? [active.pointerId] : [];
    if (!ids.includes(event.pointerId)) return;
    if (event.cancelable) stop(event);
    active = null;
    for (const id of ids) {
      try { if (viewport.hasPointerCapture?.(id)) viewport.releasePointerCapture(id); } catch { /* Capture may already be gone. */ }
    }
  }
  function lostCapture(event) {
    if (event.target === viewport && !viewport.hasPointerCapture?.(event.pointerId)) pointerCancel(event);
  }
  function wheel(event) {
    const pinch = event.ctrlKey || event.metaKey;
    const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size().height : 1;
    const dx = event.deltaX * factor, dy = event.deltaY * factor;
    const autoMouseWheel = device === "auto" && event.deltaMode !== 0;
    const looksTrackpad = event.deltaMode === 0 &&
      (Math.abs(dx) > 0 || Math.abs(dy) % 1 !== 0 || Math.abs(dy) < 40);
    const shouldZoom = pinch || device === "mouse" || autoMouseWheel || (device === "auto" && !looksTrackpad);
    if (shouldZoom) {
      stop(event);
      startNavigation(event);
      zoomAt(Math.exp(-dy * (pinch ? 0.002 : 0.0015)), event.clientX, event.clientY);
      return;
    }
    if (device === "trackpad" || (device === "auto" && looksTrackpad)) {
      stop(event);
      startNavigation(event);
      centerX += dx / scale;
      centerY += dy / scale;
      markManual(); draw();
    }
  }
  function keyDown(event) {
    if (destroyed) return;
    if (event.key === " " && !editable(event.target)) {
      spaceDown = true;
      if (!interactive(event.target) && workspace.contains(event.target)) stop(event);
    }
    if (editable(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.key.toLowerCase() === "v" || event.key.toLowerCase() === "h") &&
        workspace.contains(event.target)) {
      stop(event); setTool(event.key.toLowerCase() === "v" ? "select" : "hand"); return;
    }
    if (!workspace.contains(event.target)) return;
    if (event.key.startsWith("Arrow") && !(tool === "select" && event.target.closest?.("[data-node]"))) {
      stop(event);
      const amount = 48 / scale;
      if (event.key === "ArrowLeft") centerX += amount;
      if (event.key === "ArrowRight") centerX -= amount;
      if (event.key === "ArrowUp") centerY += amount;
      if (event.key === "ArrowDown") centerY -= amount;
      startNavigation(event); markManual(); draw();
    }
  }
  function keyUp(event) { if (event.key === " ") spaceDown = false; }
  function clickCapture(event) {
    if (Date.now() > suppressClickUntil || !event.detail || !board.contains(event.target)) return;
    suppressClickUntil = 0;
    stop(event);
  }
  function workspaceClick(event) {
    if (!event.detail) return;
    if (event.target === board || event.target === viewport || event.target.closest?.(".wx-tools,.wx-zoom")) focusBoard();
  }
  function contextMenu(event) { event.preventDefault(); }
  function pointerLeave(event) {
    if (event.target !== viewport) return;
    const id = event.pointerId, point = pointers.get(id);
    if (!point?.touch) return;
    pointers.delete(id);
    if (active?.kind === "pinch" && active.ids.includes(id)) {
      const remaining = active.ids.filter(other => other !== id && pointers.has(other));
      if (remaining.length) {
        const nextId = remaining[0], next = pointers.get(nextId);
        active = { kind:"pan", pointerId:nextId, x:next.x, y:next.y, moved:true };
      } else active = null;
    } else if (active?.kind === "pan" && active.pointerId === id) active = null;
    try { if (viewport.hasPointerCapture?.(id)) viewport.releasePointerCapture(id); } catch { /* Capture may already be gone. */ }
  }
  function blur() {
    spaceDown = false;
    const ids = active?.kind === "pinch" ? active.ids : active ? [active.pointerId] : [];
    active = null; pointers.clear();
    for (const id of ids) {
      try { if (viewport.hasPointerCapture?.(id)) viewport.releasePointerCapture(id); } catch { /* Capture may already be gone. */ }
    }
  }
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  ro?.observe(viewport);
  viewport.addEventListener("pointerdown", pointerDown, true);
  viewport.addEventListener("pointermove", pointerMove, true);
  viewport.addEventListener("pointerup", pointerEnd, true);
  viewport.addEventListener("pointercancel", pointerCancel, true);
  viewport.addEventListener("lostpointercapture", lostCapture, true);
  viewport.addEventListener("pointerleave", pointerLeave, true);
  viewport.addEventListener("wheel", wheel, { capture:true, passive:false });
  viewport.addEventListener("contextmenu", contextMenu, true);
  workspace.addEventListener("keydown", keyDown, true);
  workspace.addEventListener("click", clickCapture, true);
  workspace.addEventListener("click", workspaceClick, false);
  window.addEventListener("keyup", keyUp, true);
  window.addEventListener("blur", blur);
  resize();

  return {
    fit, zoomBy, setTool, reveal, snapshot, restore, setDevice,
    destroy() {
      if (destroyed) return;
      destroyed = true; ro?.disconnect(); blur();
      viewport.removeEventListener("pointerdown", pointerDown, true);
      viewport.removeEventListener("pointermove", pointerMove, true);
      viewport.removeEventListener("pointerup", pointerEnd, true);
      viewport.removeEventListener("pointercancel", pointerCancel, true);
      viewport.removeEventListener("lostpointercapture", lostCapture, true);
      viewport.removeEventListener("pointerleave", pointerLeave, true);
      viewport.removeEventListener("wheel", wheel, true);
      viewport.removeEventListener("contextmenu", contextMenu, true);
      workspace.removeEventListener("keydown", keyDown, true);
      workspace.removeEventListener("click", clickCapture, true);
      workspace.removeEventListener("click", workspaceClick, false);
      window.removeEventListener("keyup", keyUp, true);
      window.removeEventListener("blur", blur);
    }
  };
}

if (typeof window !== "undefined") window.createWireCamera = createWireCamera;
