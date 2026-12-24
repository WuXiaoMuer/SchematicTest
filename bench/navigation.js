// A local, advisory navigation task. Do not send the user's design or use answers as gates.
import fs from "node:fs";
import assert from "node:assert/strict";
import { board, rules, scenario } from "../examples.js";
import { run } from "../core.js";

const models = ["gemma3:1b","llama3.2:1b","qwen2.5:0.5b","smollm2:360m"];
const root = new URL("./navigation/",import.meta.url);
const baseline = run(board,rules);
const tests = [
  ["clean","NONE"],["missing","C2"],["bridge","R2"],["eco","C1"],
  ["U1","U1"],["R1","R1"],["J1","J1"],["C8","C8"],
];
const shapes = ["exists","value","pkg","pinmap"];
const cases=tests.map(([name,expected],i)=>{
  const graph=scenario(i<4?name:"clean");
  if(i===4) graph.parts.U1.pins[4]="";
  if(i===5) graph.parts.R1.value="10k";
  if(i===6) graph.parts.J1.pkg="SWAP";
  if(i===7) delete graph.parts.C8;
  const report=run(graph,rules,baseline);
  const failed=report.results.filter(x=>!x.pass&&shapes.includes(x.rule.op)).map(x=>x.id);
  assert.equal(failed.length?failed[0].split(".")[0]:"NONE",expected);
  const prompt = [
    "Return only the component reference before the dot of the FIRST failed check. Empty list means NONE.",
    "Checks: U7.pinmap, R9.value\nComponent: U7",
    "Checks: (empty)\nComponent: NONE",
    "Checks: C5.pkg\nComponent: C5",
    "Checks: "+(failed.join(", ")||"(empty)")+"\nComponent:"
  ].join("\n");
  return {name,prompt,expected};
});
const options={temperature:0,seed:42,num_predict:16,num_ctx:1024};
const format={type:"string",enum:["NONE","C1","C2","C8","U1","R1","R2","J1","U3","R14","Q2","D1"]};
const port=Number(process.env.OLLAMA_PORT||11434);
async function api(path,body){
  const r=await fetch("http://127.0.0.1:"+port+"/api/"+path,body?{method:"POST",body:JSON.stringify(body),headers:{"Content-Type":"application/json"}}:{});
  if(!r.ok)throw Error(await r.text());
  return r.json();
}
async function measure(model){
  const info=(await api("tags")).models.find(m=>m.name===model);
  if(!info)throw Error("Missing local model: "+model);
  const results=[];
  for(const item of cases){
    const r=await api("generate",{model,prompt:item.prompt,stream:false,format,options,keep_alive:"1m"});
    let answer;
    try{answer=JSON.parse(r.response)}catch{answer=r.response.trim()}
    results.push({...item,answer,inputTokens:r.prompt_eval_count,outputTokens:r.eval_count,ms:Math.round(r.total_duration/1e6)});
  }
  return {model,digest:info.digest,engine:(await api("version")).version,options,format,results};
}
const live=process.argv.includes("--live");
if(live)fs.mkdirSync(root,{recursive:true});
for(const model of models){
  const file=new URL(model.replace(":","_")+".json",root);
  const data=live?await measure(model):JSON.parse(fs.readFileSync(file));
  assert.equal(data.model,model);
  assert.match(data.digest,/^[0-9a-f]{64}$/);
  assert.deepEqual(data.options,options);
  assert.deepEqual(data.format,format);
  assert.deepEqual(data.results.map(({name,prompt,expected})=>({name,prompt,expected})),cases);
  for(const r of data.results)for(const k of ["inputTokens","outputTokens","ms"])assert.ok(Number.isInteger(r[k])&&r[k]>0);
  const score=data.results.filter(r=>r.answer===r.expected).length;
  const sum=k=>data.results.reduce((n,r)=>n+r[k],0);
  console.log("|",model,"|",score+"/8","|",sum("inputTokens"),"|",sum("outputTokens"),"|",sum("ms"),"|",data.results.map(r=>r.answer).join(" · "),"|");
  if(live)fs.writeFileSync(file,JSON.stringify(data,null,2)+"\n");
}
