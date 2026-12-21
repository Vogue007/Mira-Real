/* Camera-mode calibration. Each observer chooses the other players' shirt colors.
   Skin references are UI-only and never enter this module or network messages. */
(function(root){
  const palette=[['Vermelho','#e53935'],['Azul','#1e63e5'],['Verde','#2fa84f'],['Amarelo','#f5d000'],['Laranja','#ff7a00'],['Roxo','#8e3bd1'],['Branco','#f2f2f2'],['Preto','#1a1a1a'],['Rosa','#f579b3'],['Ciano','#15bfcb'],['Marrom','#80502e'],['Cinza','#858585']];
  const colors=new Set(palette.map(x=>x[1]));
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  function clean(room,id,marks){
    if(!room.players.some(p=>p.id===id)||!marks||typeof marks!=='object')return null;
    const out=Object.create(null),used=new Set();
    for(const p of room.players){if(p.id===id)continue;
      const c=Object.hasOwn(marks,p.id)&&marks[p.id];
      if(!colors.has(c)||used.has(c))return null;
      out[p.id]=c;used.add(c);
    }
    return out;
  }
  const confirmed=(room,id)=>!!clean(room,id,room.arMarks&&room.arMarks[id]);
  const ready=room=>room.world==='arena'||(room.arVersion===2&&room.players.length>=2&&room.players.every(p=>confirmed(room,p.id)));
  function match(room,id,pixels){
    if(room.arVersion!==2||!Array.isArray(pixels)||pixels.length!==3||!pixels.every(v=>Number.isFinite(v)&&v>=0&&v<=255))return null;
    const me=room.players.find(p=>p.id===id),marks=clean(room,id,room.arMarks&&room.arMarks[id]);
    if(!me||!me.alive||!marks)return null;
    const ranks=room.players.filter(p=>p.id!==id).map(p=>({p,d:dist(pixels,rgb(marks[p.id]))})).sort((a,b)=>a.d-b.d);
    const best=ranks[0];
    if(!best||best.d>85||(ranks[1]&&ranks[1].d-best.d<18)||!best.p.alive||best.p.team===me.team)return null;
    return best.p;
  }
  const api={palette,clean,confirmed,ready,match};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.ARCal=api;
})(typeof globalThis!=='undefined'?globalThis:this);
