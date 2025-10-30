const SLOT = { OCCUPIED:1<<0, RESERVED:1<<1, BLOCKED:1<<2 };
let slots = [], allocations = [];
const undoStack = [], redoStack = [];
let isAdmin = false;

const byDistance=(a,b)=>a.distance-b.distance||a.id.localeCompare(b.id);
const byId=(a,b)=>a.id.localeCompare(b.id);
const hasFlag=(f,m)=>(f&m)!==0, addFlag=(f,m)=>(f|m), removeFlag=(f,m)=>(f&~m);
const $ = (id)=>document.getElementById(id);

function toast(msg){
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  setTimeout(()=> t.classList.remove('show'), 1500);
}
function slotStatusTags(flags){
  const tags=[];
  if(hasFlag(flags,SLOT.OCCUPIED)) tags.push('<span class="tag ok">Occupied</span>');
  if(hasFlag(flags,SLOT.RESERVED)) tags.push('<span class="tag warn">Reserved</span>');
  if(hasFlag(flags,SLOT.BLOCKED))  tags.push('<span class="tag danger">Blocked</span>');
  if(!tags.length) tags.push('<span class="tag">Free</span>');
  return tags.join(' ');
}
const nowTime=()=>new Date().toLocaleString();
function updateUndoRedoButtons(){ $('undoBtn').disabled=undoStack.length===0; $('redoBtn').disabled=redoStack.length===0; }
function setMode(admin){
  isAdmin = admin;
  document.body.classList.toggle('is-admin', admin);
  $('modeUserBtn').classList.toggle('active', !admin);
  $('modeAdminBtn').classList.toggle('active', admin);
  if (!admin) { $('selectedSlotInput').value = ''; }
  renderSlots();
}

function findNearestFreeSlot(){
  const sorted=slots.slice().sort(byDistance);
  for(const s of sorted){ if(!hasFlag(s.flags,SLOT.OCCUPIED)&&!hasFlag(s.flags,SLOT.RESERVED)&&!hasFlag(s.flags,SLOT.BLOCKED)) return s; }
  return null;
}

function allocateSlot(plate,priority){
  if(allocations.find(a=>a.plate.toLowerCase()===plate.toLowerCase())){ toast('Already parked.'); return false; }
  const slot=findNearestFreeSlot(); if(!slot){ toast('No free slot available.'); return false; }
  const oldFlags=slot.flags; slot.flags=addFlag(slot.flags,SLOT.OCCUPIED);
  allocations.push({slotId:slot.id, plate, priority, timeIn:nowTime()});
  allocations.sort((a,b)=>(b.priority-a.priority)||a.slotId.localeCompare(b.slotId));
  undoStack.push({action:'allocate', data:{slotId:slot.id, plate, priority, oldFlags}});
  redoStack.length=0; updateUndoRedoButtons(); render(); toast(`Parked at ${slot.id}`); return true;
}
function freeByPlate(plate){
  const idx=allocations.findIndex(a=>a.plate.toLowerCase()===plate.toLowerCase());
  if(idx===-1){ toast('Plate not found.'); return false; }
  const alloc=allocations[idx], slot=slots.find(s=>s.id===alloc.slotId);
  const prevFlags=slot.flags; slot.flags=removeFlag(slot.flags,SLOT.OCCUPIED);
  allocations.splice(idx,1);
  undoStack.push({action:'free', data:{slotId:slot.id, plate:alloc.plate, priority:alloc.priority, prevFlags}});
  redoStack.length=0; updateUndoRedoButtons(); render(); toast('Exited successfully'); return true;
}

// Admin
function toggleSlotReserved(slotId){
  const s=slots.find(s=>s.id===slotId); if(!s) return;
  if(hasFlag(s.flags,SLOT.OCCUPIED)){ toast('Cannot reserve an occupied slot'); return; }
  const before=s.flags;
  s.flags=hasFlag(s.flags,SLOT.RESERVED)?removeFlag(s.flags,SLOT.RESERVED):addFlag(s.flags,SLOT.RESERVED);
  undoStack.push({action:'toggleReserved', data:{slotId, before, after:s.flags}}); redoStack.length=0; updateUndoRedoButtons(); render(); toast('Updated reservation');
}
function toggleSlotBlocked(slotId){
  const s=slots.find(s=>s.id===slotId); if(!s) return;
  if(hasFlag(s.flags,SLOT.OCCUPIED)){ toast('Cannot block an occupied slot'); return; }
  const before=s.flags;
  s.flags=hasFlag(s.flags,SLOT.BLOCKED)?removeFlag(s.flags,SLOT.BLOCKED):addFlag(s.flags,SLOT.BLOCKED);
  undoStack.push({action:'toggleBlocked', data:{slotId, before, after:s.flags}}); redoStack.length=0; updateUndoRedoButtons(); render(); toast('Updated block status');
}

function undo(){
  if(!undoStack.length) return; const op=undoStack.pop(); let inverse=null;
  if(op.action==='allocate'){ const {slotId,plate,priority,oldFlags}=op.data;
    const aIdx=allocations.findIndex(a=>a.plate.toLowerCase()===plate.toLowerCase()); if(aIdx!==-1) allocations.splice(aIdx,1);
    const slot=slots.find(s=>s.id===slotId); if(slot) slot.flags=oldFlags;
    inverse={action:'free', data:{slotId,plate,priority,prevFlags:(oldFlags|SLOT.OCCUPIED)}};
  }else if(op.action==='free'){ const {slotId,plate,priority,prevFlags}=op.data;
    const slot=slots.find(s=>s.id===slotId); if(slot) slot.flags=( (prevFlags & ~SLOT.OCCUPIED) | SLOT.OCCUPIED );
    allocations.push({slotId,plate,priority,timeIn:nowTime()});
    allocations.sort((a,b)=>(b.priority-a.priority)||a.slotId.localeCompare(b.slotId));
    inverse={action:'allocate', data:{slotId,plate,priority,oldFlags:prevFlags}};
  }else if(op.action==='toggleReserved'||op.action==='toggleBlocked'){ const {slotId,before,after}=op.data;
    const slot=slots.find(s=>s.id===slotId); if(slot) slot.flags=before;
    inverse={action:op.action, data:{slotId,before:after,after:before}};
  }
  if(inverse) redoStack.push(inverse); updateUndoRedoButtons(); render(); toast('Undone');
}
function redo(){
  if(!redoStack.length) return; const op=redoStack.pop(); let inverse=null;
  if(op.action==='free'){ const {slotId,plate,priority,prevFlags}=op.data;
    const aIdx=allocations.findIndex(a=>a.plate.toLowerCase()===plate.toLowerCase()); if(aIdx!==-1) allocations.splice(aIdx,1);
    const slot=slots.find(s=>s.id===slotId); if(slot) slot.flags=(prevFlags & ~SLOT.OCCUPIED);
    inverse={action:'allocate', data:{slotId,plate,priority,oldFlags:prevFlags}};
  }else if(op.action==='allocate'){ const {slotId,plate,priority,oldFlags}=op.data;
    const slot=slots.find(s=>s.id===slotId); if(slot) slot.flags=(oldFlags | SLOT.OCCUPIED);
    allocations.push({slotId,plate,priority,timeIn:nowTime()});
    allocations.sort((a,b)=>(b.priority-a.priority)||a.slotId.localeCompare(b.slotId));
    inverse={action:'free', data:{slotId,plate,priority,prevFlags:(oldFlags|SLOT.OCCUPIED)}};
  }else if(op.action==='toggleReserved'||op.action==='toggleBlocked'){ const {slotId,before,after}=op.data;
    const slot=slots.find(s=>s.id===slotId); if(slot) slot.flags=after;
    inverse={action:op.action, data:{slotId,before:after,after:before}};
  }
  if(inverse) undoStack.push(inverse); updateUndoRedoButtons(); render(); toast('Redone');
}

function renderSlots(listOverride=null){
  const wrap = $('slotList');
  const list = listOverride || slots;
  wrap.innerHTML = '';
  if (!list.length) {
    wrap.innerHTML = '<div class="empty">No slots.</div>';
    return;
  }

  for (const s of list) {
    const div = document.createElement('div');
    div.className = 'card';
    div.innerHTML = `
      <h3>${s.id}</h3>
      <div class="muted">Distance: <span class="mono">${s.distance}</span></div>
      <div>${slotStatusTags(s.flags)}</div>`;

    if (isAdmin) {
      div.innerHTML += `
        <div class="actions" style="margin-top:6px;">
          <button class="btn secondary" data-select="${s.id}">Select</button>
        </div>`;
    }

    wrap.appendChild(div);
  }

  if (isAdmin) {
    wrap.querySelectorAll('[data-select]').forEach(btn => {
      btn.addEventListener('click', () => {
        $('selectedSlotInput').value = btn.getAttribute('data-select');
      });
    });
  }
}

function renderAllocations(listOverride=null){
  const wrap=$('allocList'); const list=listOverride||allocations; wrap.innerHTML='';
  if(!list.length){ wrap.innerHTML='<div class="empty">No vehicles parked.</div>'; return; }
  for(const a of list){
    const pTag = a.priority===2?'<span class="tag danger">VIP</span>': '<span class="tag">Normal</span>';
    const div=document.createElement('div'); div.className='card';
    div.innerHTML=`
      <h3>${a.plate}</h3>
      <div class="muted">Slot: <b>${a.slotId}</b> • ${a.timeIn} • ${pTag}</div>
      <div class="actions" style="margin-top:6px;">
        <button class="btn warn" data-free="${a.plate}">Exit</button>
      </div>`;
    wrap.appendChild(div);
  }
  wrap.querySelectorAll('[data-free]').forEach(btn=>{
    btn.addEventListener('click',()=>{ freeByPlate(btn.getAttribute('data-free')); });
  });
}
function render(){ renderSlots(); renderAllocations(); }

function search(){
  const plateQ=$('searchPlate').value.trim().toLowerCase();
  const slotQ=$('searchSlot').value.trim().toLowerCase();
  let allocs=allocations.slice(), sls=slots.slice();
  if(plateQ){ allocs=allocs.filter(a=>a.plate.toLowerCase().includes(plateQ)); }
  if(slotQ){
    sls=sls.filter(s=>s.id.toLowerCase().includes(slotQ));
    if(!plateQ){
      const ids=new Set(sls.map(s=>s.id));
      allocs=allocations.filter(a=>ids.has(a.slotId));
    }
  }
  renderSlots(sls); renderAllocations(allocs);
}

document.addEventListener('DOMContentLoaded',()=>{
  $('modeUserBtn').addEventListener('click',()=>setMode(false));
  $('modeAdminBtn').addEventListener('click',()=>setMode(true));
  setMode(false);

  $('allocateBtn').addEventListener('click',()=>{
    const plate=$('plate').value.trim();
    const priority=parseInt($('priority').value,10);
    if(!plate){ toast('Enter vehicle plate'); return; }
    allocateSlot(plate,priority); $('plate').value='';
  });
  $('freeByPlateBtn').addEventListener('click',()=>{
    const plate=$('plate').value.trim();
    if(!plate){ toast('Enter vehicle plate'); return; }
    freeByPlate(plate); $('plate').value='';
  });
  $('clearFormBtn').addEventListener('click',()=>{
    $('plate').value=''; $('priority').value='1'; $('selectedSlotInput').value='';
  });

  $('undoBtn').addEventListener('click',undo);
  $('redoBtn').addEventListener('click',redo);

  $('searchBtn').addEventListener('click',search);
  $('resetSearchBtn').addEventListener('click',()=>{ $('searchPlate').value=''; $('searchSlot').value=''; render(); });

  $('sortByDistanceBtn').addEventListener('click',()=>{ slots.sort(byDistance); renderSlots(); });
  $('sortByIdBtn').addEventListener('click',()=>{ slots.sort(byId); renderSlots(); });

  $('toggleReservedBtn').addEventListener('click',()=>{
    const slotId=$('selectedSlotInput').value.trim();
    if(!slotId){ toast('Select a slot'); return; }
    const slot=slots.find(s=>s.id===slotId); if(!slot){ toast('Invalid slot'); return; }
    toggleSlotReserved(slotId);
  });
  $('toggleBlockedBtn').addEventListener('click',()=>{
    const slotId=$('selectedSlotInput').value.trim();
    if(!slotId){ toast('Select a slot'); return; }
    const slot=slots.find(s=>s.id===slotId); if(!slot){ toast('Invalid slot'); return; }
    toggleSlotBlocked(slotId);
  });

  for(let i=1;i<=30;i++){ const id='S-'+String(i).padStart(3,'0'); const distance=5+i*3; slots.push({id,distance,flags:0}); }
  const mark=(slotId,flag)=>{ const s=slots.find(x=>x.id===slotId); if(s) s.flags=addFlag(s.flags,flag); };
  mark('S-003',SLOT.RESERVED); mark('S-007',SLOT.BLOCKED); mark('S-015',SLOT.RESERVED); mark('S-021',SLOT.BLOCKED);
  slots.sort(byDistance);
  allocateSlot('TN-01-AA-1001',1); allocateSlot('TN-10-XY-4321',2);
  undoStack.length=0; redoStack.length=0; updateUndoRedoButtons(); render();
});
