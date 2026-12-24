import assert from "node:assert/strict";
import fs from "node:fs";
import {board,rules,scenario} from "../examples.js";
import {run} from "../core.js";
const files=["gemma3_1b","llama3.2_1b","qwen2.5_0.5b","smollm2_360m"];
const baseline=run(board,rules);
const inputs=["clean","missing","bridge","eco"].map(name=>{
  const failures=run(scenario(name),rules,baseline).results.filter(x=>!x.pass);
  return {name,evidence:JSON.stringify(failures.map(x=>[x.id,x.actual])),first:failures[0]?.id??"NONE"};
});
for(const folder of ["","extract/"]){
  console.log(folder?"首条失败规则":"报告分类");
  console.log("| 模型 | 命中 | 输入 token | 输出 token | 合计 ms | 逐项答案 |\n| --- | ---: | ---: | ---: | ---: | --- |");
  let template;
  for(const file of files){
    const data=JSON.parse(fs.readFileSync(new URL(folder+file+".json",import.meta.url)));
    const {results,model,digest,correct}=data;
    assert.equal(model.replace(":","_"),file);
    assert.match(digest,/^[0-9a-f]{64}$/);
    assert.equal(results.length,4);
    template??=results.map(x=>x.prompt);
    assert.deepEqual(results.map(x=>x.prompt),template);
    for(const [i,x] of results.entries()){
      const {name,evidence,first}=inputs[i];
      assert.equal(x.name,name);
      assert.ok(x.prompt.includes((folder?"Input: ":"Failures: ")+evidence));
      assert.equal(x.expected,folder?first:["PASS","MISSING","SHORT","BOM"][i]);
      assert.equal(x.correct,x.answer===x.expected);
      for(const field of ["inputTokens","outputTokens","ms"])assert.ok(Number.isInteger(x[field])&&x[field]>0);
    }
    assert.equal(correct,results.filter(x=>x.correct).length);
    const sum=k=>results.reduce((n,x)=>n+x[k],0);
    console.log("| "+[model,correct+"/4",sum("inputTokens"),sum("outputTokens"),sum("ms"),results.map(x=>x.answer).join(" · ")].join(" | ")+" |");
  }
}
