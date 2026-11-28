"use strict";

function createSceneReview(tabs) {
  const $ = id => document.getElementById(id);
  let scene = 0;
  const oldDraftKey="silicon-lab.components.review-draft";
  const draftKey=index=>oldDraftKey+"."+index;
  const editor=$("noteDraft"), status=$("noteStatus"), saveNote=$("saveNote");
  const notebooks=tabs.map(()=>({draft:null,saving:false,message:""}));
  let savedNotes=[],loadError="";
  const pendingResolutions=new Map();

  function readDraft(key){
    try {
      const value=JSON.parse(localStorage.getItem(key));
      if(value&&typeof value.text==="string"&&typeof value.id==="string"&&
         Number.isInteger(value.scene)&&notebooks[value.scene])return value;
    } catch { /* Browser storage is optional. */ }
    return null;
  }
  for(const [index,book] of notebooks.entries()){
    const draft=readDraft(draftKey(index));
    if(draft?.scene===index)book.draft=draft;
  }
  const legacy=readDraft(oldDraftKey);
  if(legacy&&!notebooks[legacy.scene].draft){
    notebooks[legacy.scene].draft=legacy;
    try {
      localStorage.setItem(draftKey(legacy.scene),JSON.stringify(legacy));
      localStorage.removeItem(oldDraftKey);
    } catch { /* Keep the original draft available if migration cannot finish. */ }
  }

  function sceneName(index){return tabs[index].querySelector("span").textContent;}
  function updateDraftControls(){
    const book=notebooks[scene],value=book.draft?.text??"";
    if(editor.value!==value)editor.value=value;
    $("noteScene").textContent=sceneName(scene);
    editor.readOnly=book.saving;
    saveNote.disabled=book.saving||!value.trim();
    status.textContent=book.message||loadError||(value?"Draft for this scene.":"");
  }
  function showSavedNotes(){
    const list=$("savedNotes"),notes=savedNotes.filter(note=>note.scene===scene);
    const existing=new Map([...list.children].map(item=>[item.dataset.noteId,item]));
    notes.forEach((note,index)=>{
      let item=existing.get(note.id);
      if(!item){
        item=document.createElement("li");item.dataset.noteId=note.id;
        const body=document.createElement("p"),label=document.createElement("label"),box=document.createElement("input");
        body.textContent=note.text;body.id="comment-"+note.id;
        box.type="checkbox";box.setAttribute("aria-describedby",body.id);
        box.addEventListener("click",e=>{if(pendingResolutions.has(note.id))e.preventDefault();});
        box.addEventListener("change",()=>setResolution(note,box.checked));
        label.append(box,"Resolved");item.append(body,label);
      }
      existing.delete(note.id);
      const box=item.querySelector("input");
      box.checked=pendingResolutions.get(note.id)??note.resolved;
      box.setAttribute("aria-disabled",String(pendingResolutions.has(note.id)));
      item.classList.toggle("resolved",box.checked);
      if(list.children[index]!==item)list.insertBefore(item,list.children[index]??null);
    });
    for(const item of existing.values())item.remove();
    const resolvedCount=notes.filter(note=>pendingResolutions.get(note.id)??note.resolved).length;
    $("noteCount").textContent=resolvedCount+" of "+notes.length+" resolved";
    $("noteCount").hidden=!notes.length;
  }
  function receiveNotes(notes){
    // A late save response can predate a checkbox change or a newly appended note.
    const known=new Map(savedNotes.map(note=>[note.id,note]));
    const ids=new Set(notes.map(note=>note.id));
    savedNotes=[...savedNotes.filter(note=>!ids.has(note.id)),...notes.map(note=>
      (known.get(note.id)?.revision??0)>(note.revision??0)?known.get(note.id):note)];
    loadError="";showSavedNotes();
  }
  async function setResolution(note,resolved){
    if(pendingResolutions.has(note.id)){showSavedNotes();return;}
    const book=notebooks[note.scene];
    pendingResolutions.set(note.id,resolved);showSavedNotes();
    try {
      const response=await fetch("/api/component-notes/resolution",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:note.id,resolved})
      });
      if(!response.ok)throw Error();
      receiveNotes((await response.json()).notes);
      book.message=resolved?"Marked resolved.":"Reopened.";
    } catch {
      // A lost response can follow a committed write. Recover the saved state when reachable.
      await loadNotes();
      const saved=savedNotes.find(item=>item.id===note.id);
      book.message=!loadError&&saved?.resolved===resolved?"Status saved.":"Couldn’t confirm this change. Try the checkbox again.";
    }
    finally {pendingResolutions.delete(note.id);showSavedNotes();updateDraftControls();}
  }
  async function loadNotes(){
    try {
      const response=await fetch("/api/component-notes");
      if(!response.ok)throw Error();
      receiveNotes((await response.json()).notes);
    } catch {loadError="Reopen Silicon Lab with the launcher to load saved notes.";}
    updateDraftControls();
  }
  editor.addEventListener("input",()=>{
    const book=notebooks[scene];
    book.draft=editor.value?{id:crypto.randomUUID(),scene,text:editor.value}:null;
    try {
      if(book.draft)localStorage.setItem(draftKey(scene),JSON.stringify(book.draft));
      else localStorage.removeItem(draftKey(scene));
      book.message=book.draft?"Draft saved in this browser.":"";
    } catch {book.message="Use Save note to keep your text.";}
    updateDraftControls();
  });
  $("noteForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const book=notebooks[scene],draft=book.draft;
    if(!draft||!draft.text.trim()||book.saving)return;
    book.saving=true;book.message="Saving…";updateDraftControls();
    try {
      const response=await fetch("/api/component-notes",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft)
      });
      if(!response.ok)throw Error(response.status===400?"This note is too long. Shorten it and save again.":"Couldn’t save. Reopen the launcher and try again.");
      receiveNotes((await response.json()).notes);
      try {
        const key=draftKey(draft.scene);
        if(readDraft(key)?.id===draft.id)localStorage.removeItem(key);
        if(readDraft(oldDraftKey)?.id===draft.id)localStorage.removeItem(oldDraftKey);
      } catch { /* The submitted note is already in the project. */ }
      book.draft=null;book.message="Saved to this scene.";
    } catch(error){
      book.message=error instanceof TypeError?"Couldn’t reach Silicon Lab. Try Save note again.":error.message;
    } finally {
      book.saving=false;updateDraftControls();
    }
  });
  loadNotes();
  window.addEventListener("pageshow",event=>{if(event.persisted)loadNotes();});
  return index => {
    scene = index;
    updateDraftControls();
    showSavedNotes();
  };
}
