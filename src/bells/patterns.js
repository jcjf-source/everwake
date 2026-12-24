// Shared numbers for the illustrated face, forecast and combat log.
// A condition reads earlier bells only. "hit" pays out after a weapon
// connects, while "next" survives the end of this turn.
export const SCHOOL={
  helm:'Helm',iron:'Iron',powder:'Powder',watch:'Crew',ward:'Guard',repair:'Repair',
};
export const RARITY={
  starter:'Starter',common:'Common',uncommon:'Uncommon',rare:'Rare',
  signature:'Signature',legendary:'Legendary',ship:'Ship',
  hull:'Hull',weapon:'Weapon',fitting:'Deck gear',
};

const TYPES={
  helm:['Sail','sail'],iron:['Bow','harpoon'],powder:['Guns','cannon'],
  watch:['Crew','bell'],ward:['Guard','brace'],repair:['Repair','repair'],
};
const make=(school,id,name,cost,effect,text,rules)=>{
  const [suit,icon]=TYPES[school];
  return {id,school,name,suit,icon,cost,effect,text,...rules};
};
export const sail=(id,name,cost,bend,short,text,rules)=>
  make('helm',id,name,cost,short,text,{station:'helm',bend,icon:bend?(bend<0?'left':'right'):'sail',...rules});
export const iron=(id,name,cost,power,noise,short,text,rules)=>
  make('iron',id,name,cost,short,text,{station:'bow',power,noise,range:252,half:51,...rules});
export const gun=(id,name,cost,power,noise,short,text,rules)=>
  make('powder',id,name,cost,short,text,{station:'guns',power,noise,range:322,half:31,...rules});
export const ward=(id,name,cost,guard,short,text,rules)=>
  make('ward',id,name,cost,short,text,{guard,...rules});
export const repair=(id,name,cost,fix,heal,short,text,rules)=>
  make('repair',id,name,cost,short,text,{fix,heal,...rules});
export const crew=(id,name,cost,short,text,rules)=>make('watch',id,name,cost,short,text,rules);
export const charge=(id,name,cost,short,text,rules)=>
  make('powder',id,name,cost,short,text,{suit:'Powder',icon:'barrel',...rules});
