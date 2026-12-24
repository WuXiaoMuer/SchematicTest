#!/usr/bin/env node
import {createInterface} from "node:readline";
import {normalize,run} from "./core.js";
import {pathToFileURL} from "node:url";
import {realpathSync} from "node:fs";
const descriptions={
  esir:"Normalize a JLCEDA netlist, CLI capture or ESIR graph. Supply JSON objects, not paths.",
  assert:"Evaluate electrical rules. Return a full snapshot, including location evidence, for use as baseline.",
  regress:"Compare against a previous assert snapshot and report broken, fixed, added and removed rules.",
  impact:"List changed components, fields, nets and rules that must be rerun."
};
const tools=Object.entries(descriptions).map(([name,description])=>{
  const properties={input:{type:"object"}};
  if(name!=="esir")properties.rules={type:"array",minItems:1,items:{type:"object"}};
  if(name==="regress"||name==="impact")properties.baseline={type:"object"};
  return {name,description,inputSchema:{type:"object",properties,required:Object.keys(properties)}};
});
function reject(code,message){throw Object.assign(Error(message),{code})}
export function handle({method,params}){
  if(method==="initialize") return {protocolVersion:"2024-11-05",capabilities:{tools:{}},serverInfo:{name:"schematictest",version:"0.2.0"}};
  if(method==="ping")return {};
  if(method==="tools/list")return {tools};
  if(method!=="tools/call") reject(-32601,"Method not found");
  const tool=tools.find(t=>t.name===params?.name);
  if(!tool)reject(-32602,"Unknown tool");
  const args=params.arguments;
  if(tool.inputSchema.required.some(k=>args?.[k]==null))reject(-32602,"Missing input, rules or baseline");
  const {input,rules,baseline}=args;
  const g=normalize(input);
  const result=tool.name==="esir"?g:run(g,rules,tool.name==="assert"?undefined:baseline);
  const data=tool.name==="impact"?{changed:result.changed,changes:result.changes,executed:result.executed,added:result.added,removed:result.removed}:result;
  return {content:[{type:"text",text:JSON.stringify(data)}]};
}
export function respond(line){
  let req;
  try{req=JSON.parse(line)}catch{return {jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}}}
  if(req?.jsonrpc!=="2.0"||typeof req.method!=="string")return {jsonrpc:"2.0",id:null,error:{code:-32600,message:"Invalid Request"}};
  if(req.id===undefined)return;
  const {id}=req;
  try{return {jsonrpc:"2.0",id,result:handle(req)}}catch(e){
    return {jsonrpc:"2.0",id,error:{code:Number.isInteger(e.code)?e.code:-32602,message:e.message}};
  }
}
if(process.argv[1]&&pathToFileURL(realpathSync(process.argv[1])).href===import.meta.url){
  for await(const line of createInterface({input:process.stdin})){
    const reply=respond(line);
    if(reply)console.log(JSON.stringify(reply));
  }
}
