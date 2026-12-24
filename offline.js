// Read-only Pro 4.1 page reader. A page can carry embedded SYMBOL/DEVICE
// documents and tombstones. Only the SCH_PAGE record stream owns placements.
import {readFileSync} from "node:fs";
import {basename,extname} from "node:path";
import {diff,normalize} from "./core.js";
function pageState(file){
  const rows=new Map();
  let active=true,found=false,section=false;
  const lines=readFileSync(file,"utf8").replace(/^\uFEFF/,"").split(/\r?\n/);
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    const sep=line.indexOf("||");
    if(sep<0) throw Error("Expected JSON || JSON in "+file+" line "+(i+1));
    const {type,id}=JSON.parse(line.slice(0,sep));
    const payload=line.slice(sep+2).trim().replace(/\|$/,"");
    if(type==="DOCHEAD"){
      section=true;
      active=JSON.parse(payload).docType==="SCH_PAGE";
      if(active){
        if(found)throw Error("Multiple pages in "+file);
        rows.clear();
        found=true;
      }
      continue;
    }
    if(!active)continue;
    const key=type+"|"+id;
    if(!payload||payload==="null")rows.delete(key);
    else rows.set(key,{type,id,v:JSON.parse(payload)});
  }
  if(section&&!found) throw Error("Missing schematic page: "+file);
  const attrs=new Map(), wires=new Set(), segments=[],components=[];
  let page=basename(file,extname(file)),unsupported=false;
  for(const {type,id,v} of rows.values()){
    if(type==="META" && v.title) page=v.title;
    if(type==="COMPONENT")components.push({id,v});
    if(type==="WIRE")wires.add(id);
    if(type==="LINE")segments.push(v);
    if(!["META","CANVAS","COMPONENT","ATTR","WIRE","LINE","TEXT"].includes(type))unsupported=true;
    if(type==="ATTR"){
      if(!attrs.has(v.parentId)) attrs.set(v.parentId,Object.create(null));
      const a=attrs.get(v.parentId);
      if(Object.hasOwn(a,v.key)&&a[v.key]!==v.value)throw Error("Conflicting attribute "+v.key);
      a[v.key]=v.value;
    }
  }
  const parts=[];
  for(const {id,v} of components){
    const a=attrs.get(id);
    if(!a?.Designator){unsupported=true;continue}
    parts.push({ref:a.Designator,id,page,x:v.x,y:v.y,value:a.Value,
      footprint:a.FootprintName||a.Footprint,
      identity:[v.partId,v.rotation??0,v.isMirror??false,a.Symbol,a.Device,v.attrs?.DeviceName,a.Footprint,a.FootprintName,v.attrs?.FootprintName,a.Name,v.yAxisDirection]});
  }
  return {page,parts,wires,segments,attrs,unsupported};
}
export function inventory(file){
  const {parts}=pageState(file);
  if(!parts.length) throw Error("No symbols with designators in "+file);
  return parts.map(({identity,...item})=>item);
}
function readPages(files){
  if(!files.length) throw Error("Supply all .esch2 pages");
  const pages=files.map(pageState);
  if(new Set(pages.map(p=>p.page)).size!==pages.length)throw Error("Duplicate page name");
  for(const p of pages) if(p.unsupported)throw Error("Unsupported page record or symbol without designator on "+p.page);
  return pages;
}
// This restricted path only accepts explicitly named, straight wire groups.
// Never infer a pin from rotations, nearest distances or crossed segments.
function netAtEndpoints(page){
  const endpoints=new Map(),seen=new Set(), lines=[];
  for(const s of page.segments){
    const id=s.lineGroup,n=page.attrs.get(id)?.NET;
    if(!page.wires.has(id)||typeof n!=="string"||!n.trim()||seen.has(id)||
      ![s.startX,s.startY,s.endX,s.endY].every(Number.isFinite)||s.yAxisDirection!=="up"||
        ((s.startX===s.endX)===(s.startY===s.endY)))
      throw Error("Need one named line per wire with upward Y on "+page.page+" / "+id);
    seen.add(id);
    const bounds={x1:Math.min(s.startX,s.endX),x2:Math.max(s.startX,s.endX),
                  y1:Math.min(s.startY,s.endY),y2:Math.max(s.startY,s.endY),n};
    for(const b of lines){
      if(b.n!==n&&b.x1<=bounds.x2&&b.x2>=bounds.x1&&b.y1<=bounds.y2&&b.y2>=bounds.y1)
        throw Error("Crossing or overlapping nets on "+page.page+" / "+id);
    }
    lines.push(bounds);
    for(const key of [s.startX+","+s.startY,s.endX+","+s.endY]){
      if(endpoints.has(key)&&endpoints.get(key)!==n)throw Error("Conflicting nets at "+page.page+" "+key);
      endpoints.set(key,n);
    }
  }
  if(seen.size!==page.wires.size)throw Error("Wire without line on "+page.page);
  return (x,y)=>{
    const n=endpoints.get(x+","+y);
    if(!n&&lines.some(b=>x>=b.x1&&x<=b.x2&&y>=b.y1&&y<=b.y2))
      throw Error("A pin lies inside a wire on "+page.page+" at "+x+","+y);
    return n??"";
  };
}
export function bind(input,files){
  const graph=normalize(input),pages=readPages(files);
  const binding={version:1,pages:pages.map(p=>p.page).sort(),parts:Object.create(null),groups:graph.groups};
  for(const {parts} of pages)for(const item of parts){
    const c=graph.parts[item.ref],s=c?.source;
    if(!s?.pinGeometry||s.id!==item.id||s.page!==item.page||s.x!==item.x||s.y!==item.y||
      JSON.stringify(Object.keys(c.pins).sort())!==JSON.stringify(Object.keys(s.pinGeometry).sort()))
      throw Error("Recapture Source geometry for "+item.ref);
    binding.parts[item.ref]={...item,source:s,defaultValue:c.value,pkg:c.pkg,cost:c.cost};
  }
  const check=offline(binding,files);
  const mismatch=diff(graph,check);
  if(mismatch.length)throw Error("Offline topology disagrees with EDA at "+mismatch[0].ref+" "+mismatch[0].field);
  return binding;
}
export function offline(binding,files){
  const pages=readPages(files);
  if(binding?.version!==1||JSON.stringify(binding.pages)!==JSON.stringify(pages.map(p=>p.page).sort()))
    throw Error("Supply the exact page set used by bind");
  const parts=Object.create(null);
  for(const p of pages){
    const nets=netAtEndpoints(p);
    for(const item of p.parts){
      const ref=item.ref,b=binding.parts[ref];
      if(parts[ref])throw Error("Duplicate designator: "+ref);
      if(!b?.source||["id","page","x","y"].some(k=>b[k]!==item[k])||
        JSON.stringify(b.identity)!==JSON.stringify(item.identity))
        throw Error("New or transformed component "+ref+" requires fresh Source geometry");
      const pins=Object.create(null);
      for(const [pin,pos] of Object.entries(b.source.pinGeometry)){
        if(!Number.isFinite(pos.x)||!Number.isFinite(pos.y))throw Error("Invalid geometry: "+ref);
        pins[pin]=nets(pos.x,pos.y);
      }
      parts[ref]={source:b.source,pkg:b.pkg,pins,value:item.value===b.value?b.defaultValue:(item.value??"")};
      if(b.cost!==undefined)parts[ref].cost=b.cost;
    }
  }
  const graph={parts};
  if(binding.groups)graph.groups=Object.fromEntries(Object.entries(binding.groups).map(([g,refs])=>[g,refs.filter(r=>parts[r])]));
  return normalize(graph);
}
