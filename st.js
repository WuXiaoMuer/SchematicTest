#!/usr/bin/env node
import { inventory,bind,offline } from "./offline.js";
import fs from "node:fs";
import { normalize,run,lock,diff } from "./core.js";
import { rules,scenario } from "./examples.js";
import { templates } from "./library.js";
import { html } from "./view.js";
const [cmd,...args]=process.argv.slice(2);
const [file,ruleFile,baseline]=args;
const read=f=>{
  if(!f)throw Error("Missing input file. See st --help");
  return JSON.parse(fs.readFileSync(f,"utf8").trim());
};
const load=f=>normalize(read(f));
const usage=`SchematicTest · 原理图电气回归
  st demo clean|missing|bridge|eco
  st init [netlist]                   示例规则 / 锁定指定设计
  st templates [selections.json]      设计意图模板
  st esir netlist                     网表转 ESIR
  st compare schematic pcb            双向比对器件与每个引脚
  st inventory pages.esch2...         图页位号及属性
  st bind capture.json pages.esch2... 建立 Source 几何映射
  st offline geometry.json pages.esch2...
  st assert|snapshot|sarif|report netlist rules.json [baseline.json]
  st regress|impact netlist rules.json baseline.json
门禁命令 assert、regress、compare 通过返回 0，差异或断言失败返回 1，输入错误返回 2。`;
function sarif(r){
  return {
    $schema:"https://json.schemastore.org/sarif-2.1.0.json",
    version:"2.1.0",
    runs:[{tool:{driver:{name:"SchematicTest",informationUri:"https://github.com/WuXiaoMuer/SchematicTest"}},
    results:r.results.filter(x=>!x.pass).map(x=>{
      const prior=r.prior[x.id]||[];
      const evidence=[...prior,...x.evidence];
      const where=evidence.filter(a=>a.page).map(a=>a.ref+" @ "+a.page+" ("+a.x+", "+a.y+")"+(a.origin==="baseline"?" [baseline]":"")).join(", ");
      return {
        ruleId:x.id,level:"error",
        message:{text:x.id+" expected "+JSON.stringify(x.rule.want??x.rule.op)+" observed "+JSON.stringify(x.actual)+(where?" · "+where:"")},
        properties:{evidence,rule:x.rule,actual:x.actual,regression:r.broken.includes(x.id)}
      };
    })}]
  };
}
function main(){
  if(!cmd||["help","-h","--help"].includes(cmd))return usage;
  if(cmd==="inventory"){
    if(!args.length)throw Error("Supply one or more .esch2 pages");
    return args.flatMap(inventory);
  }
  if(cmd==="bind")return bind(read(file),args.slice(1));
  if(cmd==="offline")return offline(read(file),args.slice(1));
  if(cmd==="init")return file?lock(load(file)):rules;
  if(cmd==="templates")return templates(file?read(file):undefined);
  if(cmd==="demo")return scenario(file);
  if(cmd==="esir")return load(file);
  if(cmd==="compare"){
    const changes=diff(load(file),load(ruleFile)).filter(c=>!["cost","groups"].includes(c.field));
    process.exitCode=changes.length?1:0;
    return {failed:changes.length,changes};
  }
  if(!["assert","snapshot","regress","impact","report","sarif"].includes(cmd))throw Error("Unknown command. See st --help");
  if(args.length>3)throw Error("Too many arguments. See st --help");
  if(["regress","impact"].includes(cmd)&&!baseline)throw Error("Missing snapshot");
  const base=baseline?read(baseline):undefined;
  const r=run(load(file),read(ruleFile),base);
  if(cmd==="snapshot")return r;
  if(cmd==="report")return html([["回归审查",r]],{baseline:base});
  if(cmd==="impact")return {changes:r.changes,changed:r.changed,executed:r.executed,added:r.added,removed:r.removed};
  if(cmd==="sarif")return sarif(r);
  process.exitCode=r.failed?1:0;
  const {failed,broken,fixed,added,removed,changes,prior}=r;
  return {failed,broken,fixed,added,removed,changes,prior,executed:r.executed.length,failures:r.results.filter(x=>!x.pass)};
}
try {
  const output=main();
  console.log(typeof output==="string"?output:JSON.stringify(output,null,2));
} catch(e) {
  console.error(e.message);
  process.exitCode=2;
}
