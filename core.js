// Shared by the CLI, MCP and the standalone report. Keep this module browser-safe.
const entries = Object.entries, keys = Object.keys;
const own = (obj, key) => obj && Object.hasOwn(obj,key) ? obj[key] : undefined;
const object = v => !!v && typeof v === "object" && !Array.isArray(v);
const label = s => typeof s === "string" && s.trim().length > 0;
const number = v => label(v) || Number.isSafeInteger(v);
const labels = a => Array.isArray(a) && a.every(label) && new Set(a).size === a.length;
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const sorted = o => Object.fromEntries(entries(o).sort(([a],[b])=>compare(a,b)));
const union = (a,b) => new Set([...keys(a || {}), ...keys(b || {})]);
const hasPins = o => object(o) && entries(o).every(([p,n]) => label(p) && !p.includes(".") && typeof n === "string" && (n === "" || label(n)));
function equal(a,b) {
  if (a===b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a)!==Array.isArray(b)) return false;
  const names=keys(a);
  return names.length===keys(b).length && names.every(k=>Object.hasOwn(b,k) && equal(a[k],b[k]));
}
function validate(g) {
  if(!object(g?.parts) || !keys(g.parts).length) throw Error("Empty graph");
  for(const [ref,c] of entries(g.parts)) {
    if(!label(ref) || !object(c) || !hasPins(c.pins) ||
      (c.source!==undefined && !object(c.source)) ||
      ["value","pkg"].some(k=>c[k]!==undefined && typeof c[k]!=="string"))
      throw Error("Invalid component or pin map: "+ref);
    const geom=c.source?.pinGeometry;
    if(geom!==undefined && (!object(geom) || keys(geom).length!==keys(c.pins).length ||
      keys(c.pins).some(k=>!Object.hasOwn(geom,k)||!Number.isFinite(geom[k]?.x)||!Number.isFinite(geom[k]?.y))))
      throw Error("Pin geometry disagrees with netlist: "+ref);
  }
  if(g.groups!==undefined && (!object(g.groups) || entries(g.groups).some(([k,a])=>!label(k)||!labels(a))))
    throw Error("Invalid functional groups");
  return g;
}
export function esir(input) {
  if (!object(input?.components)) throw Error("Expected a JLCEDA components object");
  const parts = Object.create(null), groups = Object.create(null);
  for (const [id, c] of entries(input.components)) {
    const a = c?.props, ref = a?.Designator;
    if (!label(ref) || parts[ref]) throw Error("Missing or duplicate designator: " + ref);
    if(!object(c.pinInfoMap)) throw Error("Missing pinInfoMap: " + ref);
    const pins = Object.create(null);
    for (const [key, p] of entries(c.pinInfoMap)) {
      if(!object(p)) throw Error("Invalid pin on "+ref);
      const n = (p.number == null || p.number === "") ? key : p.number;
      if(typeof p.net!=="string") throw Error("Expected explicit net for "+ref+"."+n);
      const net=p.net;
      if(!number(n) || (Object.hasOwn(pins, n) && pins[n] !== net)) throw Error("Conflicting pin "+ref+"."+n);
      pins[n] = net;
    }
    const source={id:c.primitiveId || id};
    for(const k of ["schematic","page","x","y","pinGeometry"]) if(c[k]!=null) source[k]=c[k];
    parts[ref] = {
      value: a.Value || a.Name || "",
      pkg: a.FootprintName || a["Supplier Footprint"] || a.Footprint || "",
      pins: sorted(pins), source
    };
    if(c.cost!=null) parts[ref].cost=c.cost;
    if(c.groups!=null){
      if(!labels(c.groups)) throw Error("Invalid groups: "+ref);
      for(const name of c.groups) (groups[name]??=[]).push(ref);
    }
  }
  const g={parts:sorted(parts)};
  if(keys(groups).length) {
    for(const a of Object.values(groups)) a.sort();
    g.groups=sorted(groups);
  }
  return validate(g);
}
export function normalize(input) {
  if (input?.ok === false) throw Error(input.error?.message || "EDA capture failed");
  const data=input?.ok===true ? input.value : input;
  return data?.parts ? validate(data) : esir(data);
}
export function index(g) {
  const nets = new Map();
  for(const [ref,c] of entries(g.parts)) for(const [pin,n] of entries(c.pins)) {
    if(!n) continue;
    if(!nets.has(n)) nets.set(n,[]);
    nets.get(n).push(ref+"."+pin);
  }
  for(const a of nets.values()) a.sort();
  return nets;
}
export function lock(g, strict=true) {
  validate(g);
  const rules=[];
  if(strict) rules.push({id:"board.roster",op:"roster",want:keys(g.parts).sort()});
  for (const [ref,c] of entries(g.parts)) {
    for (const op of ["exists","value","pkg","pinmap"]) {
      const want=op==="exists"?true:op==="pinmap"?{...c.pins}:c[op];
      if (strict || want!==undefined) rules.push({id:ref+"."+op, ref, op, want:want??null});
    }
  }
  return rules;
}
const netOps = new Set(["caps","fanout","maxFanout","members"]);
const pairOps = new Set(["same","separate"]);
// An unrecognized option (for example, a misspelled ground) must not silently
// select the default circuit. Allow only fields read by the chosen operator.
const fields = {
  budget:["want"], group:["group","want"], roster:["want"],
  caps:["net","ground","want"], fanout:["net","want"], maxFanout:["net","want"],
  members:["net","want"], diffPair:["positive","negative","want"],
  same:["ref","pin","other","second"], separate:["ref","pin","other","second"],
  pin:["ref","pin","want"], connected:["ref","pin","want"],
  exists:["ref","want"], pinmap:["ref","want"], value:["ref","want"], pkg:["ref","want"]
};
export function validateRule(r) {
  if(!object(r) || !label(r.id) || !label(r.op)) throw Error("Malformed assertion");
  const {op,want,ref,pin,other,second,net}=r;
  const require=(ok,what)=>{if(!ok)throw Error("Invalid "+what+" in "+r.id)};
  const options=own(fields,op);
  if(!options) throw Error("Unknown assertion "+op);
  for(const field of keys(r)) if(field!=="id"&&field!=="op"&&!options.includes(field))
    throw Error("Unexpected field "+field+" in "+r.id);
  if(netOps.has(op)) {
    require(label(net),"network");
    if(op==="members") require(labels(want)&&want.length,"endpoint list");
    else require(Number.isSafeInteger(want) && want>=1,"network threshold");
    if(op==="caps") require((r.ground===undefined || label(r.ground)) && net!==(r.ground??"GND"),"supply / return");
    return;
  }
  require(net===undefined,"unexpected net");
  switch(op){
    case "budget": return require(Number.isFinite(want) && want>=0,"budget");
    case "group": require(label(r.group),"group"); // fall through
    case "roster": return require(labels(want)&&want.length,"component list");
    case "diffPair":
      require(label(r.positive)&&label(r.negative)&&r.positive!==r.negative,"pair nets");
      require(Array.isArray(want)&&want.length>=2 && want.every(p=>Array.isArray(p)&&p.length===2&&p.every(label))&&labels(want.flat()),"paired endpoints");
      return;
    case "exists": require(typeof want==="boolean","existence");break;
    case "pinmap": require(hasPins(want),"pin map");break;
    case "pin": require(number(pin)&&typeof want==="string","pin / expected net");break;
    case "value": case "pkg": require(want===null||typeof want==="string","expected text or null");break;
    case "connected": require(number(pin)&&typeof want==="boolean","pin / connection");break;
    case "same":case "separate": require(number(pin)&&label(other)&&number(second)&&want===undefined,"pair endpoints");break;
    default: throw Error("Unknown assertion "+op);
  }
  require(label(ref),"component reference");
}
function deps(r){
  if(r.op==="budget" || r.op==="roster" || r.op==="group") return ["*"];
  if(r.op==="diffPair") return ["@"+r.positive,"@"+r.negative];
  if(netOps.has(r.op)) return ["@"+r.net];
  return pairOps.has(r.op)?[r.ref,r.other]:[r.ref];
}
function evidence(g,refs) {
  return [...new Set(refs)].map(ref=>{
    const source=own(g.parts,ref)?.source || {};
    const {pinGeometry,...location}=source;
    return {...location,ref};
  });
}
const refsFor = points => [...new Set(points.map(p=>p.slice(0,p.lastIndexOf("."))))];
function check(g,nets,r) {
  const part=k=>own(g.parts,k), c=part(r.ref);
  const pin=(k,n)=>own(part(k)?.pins,n);
  const points=nets.get(r.net) || [];
  let refs=netOps.has(r.op)?refsFor(points):deps(r), actual,pass;
  switch(r.op) {
    case "exists": actual=!!c; break;
    case "value":case "pkg":
      actual=c?.[r.op];
      if(r.want===null)pass=!!c&&actual===undefined;
      break;
    case "pin": actual=pin(r.ref,r.pin);break;
    case "connected": {const n=pin(r.ref,r.pin);actual=n===undefined?null:!!n;break;}
    case "pinmap": actual=c?.pins;break;
    case "same":case "separate":{
      const a=pin(r.ref,r.pin),b=pin(r.other,r.second);
      actual=[a??null,b??null];
      pass=!!a&&!!b&&(a===b)===(r.op==="same");break;
    }
    case "caps":
      actual=refs.filter(k=>/^C\d/i.test(k)&&Object.values(part(k)?.pins||{}).includes(r.ground??"GND")).length;
      pass=actual>=r.want;break;
    case "fanout":case "maxFanout":
      actual=points.length;
      pass=r.op==="fanout"?actual>=r.want:actual>0&&actual<=r.want;break;
    case "members": actual=points;pass=equal(actual,[...r.want].sort());break;
    case "diffPair":{
      const pos=nets.get(r.positive)||[], neg=nets.get(r.negative)||[];
      actual={positive:pos,negative:neg};refs=refsFor([...pos,...neg,...r.want.flat()]);
      pass=[pos,neg].every((list,i)=>equal(list,r.want.map(pair=>pair[i]).sort()));break;
    }
    case "group":case "roster":{
      const names=r.op==="group"?own(g.groups,r.group):keys(g.parts);
      actual=names?[...names].sort():null;
      pass=equal(actual,[...r.want].sort())&&actual.every(k=>!!part(k));
      const wanted=new Set(r.want),observed=new Set(actual||[]);
      refs=pass?[]:[...observed,...wanted].filter(k=>!part(k)||!wanted.has(k)||!observed.has(k));
      if(r.op==="group"&&!refs.length) refs=actual||[];
      break;
    }
    case "budget":{
      const all=keys(g.parts).sort();
      refs=all.filter(k=>!Number.isFinite(part(k).cost)||part(k).cost<0);
      const sum=all.reduce((s,k)=>s+(typeof part(k).cost==="number"?part(k).cost:0),0);
      actual=refs.length||!Number.isFinite(sum)?null:Number(sum.toPrecision(15));
      pass=actual!==null&&actual<=r.want;
      if(!pass&&!refs.length) refs=all;
      break;
    }
  }
  return {id:r.id,pass:pass??(actual!==undefined&&equal(actual,r.want)),actual:actual??null,rule:r,evidence:evidence(g,refs)};
}
// Metadata, including page coordinates and UUIDs, cannot change electrical identity.
export function diff(before,after) {
  const changes=[];
  const add=(ref,field,a,b)=>changes.push({ref,field,before:a??null,after:b??null});
  const describe=c=>c&&({value:c.value,pkg:c.pkg,pins:c.pins,...(c.cost!=null?{cost:c.cost}:{})});
  for(const ref of union(before.parts,after.parts)){
    const a=own(before.parts,ref), b=own(after.parts,ref);
    if(!a||!b) {add(ref,"part",describe(a),describe(b));continue;}
    for(const k of ["value","pkg","cost"]) if(a[k]!==b[k]) add(ref,k,a[k],b[k]);
    for(const p of union(a.pins,b.pins)){
      const x=own(a.pins,p),y=own(b.pins,p);
      if(x!==y)add(ref,"pins."+p,x,y);
    }
  }
  for(const group of union(before.groups,after.groups)){
    const a=own(before.groups,group),b=own(after.groups,group);
    if(!equal(a&&[...a].sort(),b&&[...b].sort()))add(group,"groups",a,b);
  }
  return changes;
}
// Never trust pass flags imported from disk, an MCP client, or a web upload.
function freezeTree(value){
  if(value && typeof value === "object" && !Object.isFrozen(value)){
    Object.freeze(value);
    for(const item of Object.values(value))freezeTree(item);
  }
  return value;
}
const issued = new WeakSet();
function restore(base){
  if(issued.has(base)) return base;
  if(!Array.isArray(base?.results)||!base.results.length) throw Error("Invalid baseline snapshot");
  return run(base.graph,base.results.map(x=>x.rule));
}
export function run(graph,rules,base){
  validate(graph);
  if(!Array.isArray(rules)||!rules.length)throw Error("Require a nonempty assertion array");
  rules.forEach(validateRule);
  const ids=new Set(rules.map(r=>r.id));
  if(ids.size!==rules.length) throw Error("Require unique rule IDs");
  if(base!==undefined)base=restore(base);
  const nets=index(graph),changed=new Set();
  const cache=new Map(base?.results.map(x=>[x.id,x]));
  const dirtyRefs=new Set();
  const changes=base?diff(base.graph,graph):[];
  for(const {ref,field} of changes){
    if(field==="groups"){changed.add("#"+ref);continue;}
    if(dirtyRefs.has(ref)) continue;
    dirtyRefs.add(ref);
    changed.add(ref);
    for(const g of [base.graph,graph]) for(const net of Object.values(own(g.parts,ref)?.pins||{})) if(net)changed.add("@"+net);
  }
  const executed=[],broken=[],fixed=[],added=[],prior=Object.create(null);
  const removed=[...cache.keys()].filter(id=>!ids.has(id));
  const results=rules.map(r=>{
    const old=cache.get(r.id);
    let now;
    if(old && equal(old.rule,r) && !deps(r).some(k=>k==="*"||changed.has(k))){
      const updated=evidence(graph,old.evidence.map(x=>x.ref));
      now=equal(old.evidence,updated)?old:{...old,rule:r,evidence:updated};
    } else {
      executed.push(r.id);
      now=check(graph,nets,r);
    }
    if(base&&!old)added.push(r.id);
    if(old?.pass&&!now.pass)broken.push(r.id);
    if(old&&!old.pass&&now.pass)fixed.push(r.id);
    if(old&&!now.pass){
      const lost=old.evidence.filter(a=>own(base.graph.parts,a.ref)&&!own(graph.parts,a.ref));
      if(lost.length)prior[r.id]=lost.map(a=>({...a,origin:"baseline"}));
    }
    return now;
  });
  // Results shared with an issued baseline are deeply frozen. Clone changed
  // entries together with the graph so caller-owned objects remain mutable.
  const updates=[];
  const retained=results.map((row,i)=>{
    if(cache.get(row.id)===row)return row;
    updates.push([i,row]);
    return null;
  });
  const {updates:copies,...snapshot}=structuredClone({graph,updates,changes,changed:[...changed],executed,broken,fixed,added,removed,prior,failed:results.filter(x=>!x.pass).length});
  for(const [i,row] of copies)retained[i]=row;
  snapshot.results=retained;
  freezeTree(snapshot);
  issued.add(snapshot);
  return snapshot;
}
