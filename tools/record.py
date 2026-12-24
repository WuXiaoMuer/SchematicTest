"""Record real file:// interactions and script outputs. No network or audio."""
import html
import json
import os
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
os.chdir(root)
work = root / "out" / "recording"
work.mkdir(exist_ok=True, parents=True)
assets = root / "assets"
ffmpeg = shutil.which("ffmpeg")
if not ffmpeg:
    import imageio_ffmpeg
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()


def command(*args, code=0):
    p = subprocess.run(["node", "st.js", *map(str,args)], capture_output=True, encoding="utf8")
    if p.returncode != code:
        raise ValueError(p.stderr or p.stdout[:300])
    return json.loads(p.stdout)


def save(name, obj):
    path = work / (name+".json")
    path.write_text(json.dumps(obj), encoding="utf8")
    return path


board = "examples/board.net"
rules = save("rules",command("init"))
base = save("base",command("snapshot",board,rules))
missing = save("missing",command("demo","missing"))
report = command("regress",missing,rules,base,code=1)
pcb = command("compare", board, "examples/pcb.json")
assert report["failed"] == 6 and not pcb["failed"]
graph = command("esir",board)
c = graph["parts"]["C2"]
assert len(command("templates")) == 52
location = report["prior"]["C2.exists"][0]
assert (location["x"],location["y"]) == (450,740)
scenes = []
esc = html.escape
# The host is local so its iframes can load the actual pages without a server.
host = work / "film.html"
host.write_text("""<!doctype html><meta charset="utf-8">
<style>
*{box-sizing:border-box}body{margin:0;color:#112d40;background:#edf3f6;font:24px "Microsoft YaHei",sans-serif;overflow:hidden}
iframe,main{border:0;width:1600px;height:786px;background:#edf3f6;display:block}
iframe{width:1760px;height:865px;transform:scale(.90909);transform-origin:0 0}
main{padding:48px 95px}main>div{display:flex;gap:45px;align-items:center}
h1{font-size:58px;letter-spacing:-2px;line-height:1.25;margin:0 0 40px}
h2{font-size:35px;margin:15px 0}p{margin:10px 0;line-height:1.6;color:#435f70}
b{color:#0758a2}pre{margin:0;padding:36px 45px;color:#e4f3ff;background:#0b2539;border-radius:12px;font:25px/1.30 Consolas,monospace}
em{color:#78ebda;font-style:normal}aside{max-width:570px}img{object-fit:contain;width:880px;border:1px solid #d1dce1;border-radius:10px}
footer{z-index:5;position:fixed;bottom:0;left:0;right:0;display:flex;align-items:center;gap:32px;height:114px;background:#0b2539;color:#f9fbfa;font:bold 31px "Microsoft YaHei";padding:0 55px}
footer b{color:#78ebda;font-size:23px;white-space:nowrap;border-right:1px solid #527485;padding-right:32px}
#cursor{display:none;position:absolute;pointer-events:none;z-index:4;transform:translate(-10px,-7px)}
#cursor::after{content:"";position:absolute;left:-16px;top:-19px;height:50px;width:50px;border-radius:50%;background:#ffb85055;border:2px solid #ffad41}
[hidden]{display:none!important}
</style>
<iframe></iframe><main hidden></main>
<div id="cursor"><svg width="36" height="42" viewBox="0 0 36 42"><path d="M8 4 L31 24 L20 24 L25 35 L19 38 L14 26 L6 33 Z" fill="#162634" stroke="white" stroke-width="2"/></svg></div>
<footer><b></b><span></span></footer>""", encoding="utf8")

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.environ.get("ST_BROWSER", "msedge" if os.name=="nt" else "chromium"))
    page = browser.new_page(viewport={"width":1600,"height":900}, device_scale_factor=1.2)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(host.as_uri())
    frame = page.frame_locator("iframe")

    def show(path):
        page.locator("main").evaluate("e=>e.hidden=true")
        page.locator("iframe").evaluate("(e,url)=>{e.hidden=false;e.src=url}",(root/path).as_uri())
        page.wait_for_timeout(350)
        frame.locator("#tabs button").first.wait_for(timeout=5000)

    def card(title,body):
        page.locator("iframe").evaluate("e=>e.hidden=true")
        page.locator("main").evaluate("(e,text)=>{e.hidden=false;e.innerHTML=text}",
            "<h1>"+esc(title)+"</h1><div>"+body+"</div>")

    def hold(seconds,label,caption):
        page.locator("footer b").evaluate("(e,s)=>e.textContent=s",label)
        page.locator("footer span").evaluate("(e,s)=>e.textContent=s",caption)
        assert page.locator("footer span").evaluate("e=>e.offsetHeight")<92
        if page.locator("main").is_visible():
            assert page.locator("main>div").evaluate("e=>e.getBoundingClientRect().bottom") < 780, label
        page.wait_for_timeout(120)
        name = f"shot-{len(scenes):02d}.png"
        page.screenshot(path=work/name, animations="disabled")
        scenes.append((name,seconds))

    def point(locator):
        box=locator.bounding_box()
        page.locator("#cursor").evaluate("""(e,box)=>{e.style.display='block';e.style.left=box.x+box.width*.68+'px';e.style.top=box.y+box.height*.56+'px'}""",box)

    def hide():
        page.locator("#cursor").evaluate("e=>e.style.display='none'")

    def select(i,seconds,label,caption):
        tab=frame.locator("#tabs button").nth(i)
        point(tab)
        hold(.6,label,caption)
        tab.click()
        hold(.8,label,caption)
        hide()
        hold(seconds-1.4,label,caption)

    show("index.html")
    hold(6,"SchematicTest","硬件工程师审核改版时，怎样在打样前发现漏掉的一颗电容？")
    card("核对呼吸灯板的两份独立导出",
        '<pre><em>$ node st.js esir examples/board.net</em>\n\nC2   '+esc(json.dumps(c,indent=2))+
        '</pre><aside><h2>嘉立创 EDA 专业版</h2><p>工程副本经 CLI 读取。Source 提供图页、图元和引脚坐标，画布网表提供网络。</p><h2>45 个器件，34 个非空网络</h2><p>取出左侧的 C2 记录。它的两个引脚分别接到 VBUS 和 GND。</p><p><b>与 PCB 网表逐项比较，差异为 '+str(pcb["failed"])+'。</b></p></aside>')
    hold(7,"读取输入","原理图和 PCB 各导出一份网表。C2 位于 P1 的 (450, 740)。")
    show("index.html")
    select(0,6,"通过基准","两只电容跨接 VBUS 和 GND。基准板通过全部 183 条规则。")
    select(1,7,"移除 C2","在副本中删除 C2，只重跑 6 条规则。旁路电容只剩 1 只，检查失败。")
    d=frame.get_by_text("查看规则和证据",exact=True).first
    point(d)
    hold(.6,"复核证据","展开失败条目，核对规则、实测值和基准位置。")
    d.click()
    hide()
    hold(5.4,"复核证据","展开失败条目，核对规则、实测值和基准位置。")
    card("从失败条目回查 P1 上的 C2",
        '<img src="../../extension/c2.png"><aside><h2>基准板实测画布</h2><p>橙圈标记仍在图中的 C2。CLI 在工程副本中调用面板的定位函数，确认选中的图元 ID。</p><h2>如果器件已经删除</h2><p>载入带基准的快照，以旧坐标标记原位置。旧位置不执行选中。</p><p><b>已验证定位接口，未安装扩展实测菜单。</b></p></aside>')
    hold(7,"定位图元","这是基准工程的实际画布。删除器件后，可按快照中的坐标回查原位置。")
    show("index.html")
    select(2,6,"合并网络","R2 的 1 脚误接 CC1，配置通道隔离和引脚映射同时失败。")
    select(3,6,"替换物料","R1 从 5.1k 换成 51k，C1 从 C0805 换成 C0402。两处错误都被拦截。")
    select(4,6,"恢复检查","回到缺件案例，恢复 C2。与缺件快照比对，6 条规则恢复通过。")
    show("stage.html")
    select(1,7,"双网表对照","PCB 上仍有 C2。右侧回放本地模型的判断，放行只看断言结果。")
    card("让提交检查拦下这次缺件",
         '<pre><em>$ node st.js demo missing &gt; missing.json</em>\n<em>$ node st.js regress missing.json rules.json base.json</em>\n\n'+
         esc(json.dumps({k:report[k] for k in ["failed","executed","broken"]},indent=2))+
         '</pre><aside><h2>返回码为 1</h2><p>检查未通过，CI 停止放行。另存 SARIF、HTML 和 JSON 快照，留给评审复核。</p><h2>用同一份规则重跑</h2><p>全部通过返回 0。输入损坏或缺少基准返回 2。</p></aside>')
    hold(7,"CI 门禁","左侧为命令和实际结果节选。生成报告后仍需执行 assert 或 regress。")
    card("实测覆盖了哪些情况？",
        '<aside><h2>10 个公开工程，2 组独立对照</h2><p>程序向内存副本注入 120 个指定缺陷，均触发目标规则。120 个位置和 ID 对照没有误报。</p><h2>4 个模型，同一批输入</h2><p>SmolLM2 提取首条失败规则答对 4/4。四个模型的故障分类各答对 1/4。</p></aside><pre><em>node bench/seeds.js</em>\n\n120 / 120   detected\n  0 / 120   false alarms\n\n<em>node bench/summary.js</em>\n\n  4 /   4   SmolLM2 · first rule\n  1 /   4   SmolLM2 · classification</pre>')
    hold(8,"验证范围","十板测试结合原理图属性与 PCB 焊盘网络。结果只适用于指定样本。")
    card("在自己的电脑上复现",
        '<pre><em>github.com/WuXiaoMuer/SchematicTest</em>\n\n$ npm test\n$ npm run demo\n\nindex.html      /   stage.html\n\n<em>#嘉立创EDA AI生态热身赛</em></pre><aside><h2>Node.js 22 或 24</h2><p>在仓库根目录运行这两条命令，打开 index.html 试用。也可导入自己的网表和规则。</p><h2>边界</h2><p>支持 52 条可复用模板。离线图页需要已校验的引脚几何和显式网名。工具不验证 PCB 走线、阻抗或实物性能。</p></aside>')
    hold(8,"复现方法","在项目目录运行测试和演示。接入自己的板子时，请先复核规则和基准。")
    assert not errors, errors
    browser.close()

playlist = work / "frames.txt"
playlist.write_text("".join(f"file '{file}'\nduration {duration:.2f}\n" for file,duration in scenes)+f"file '{scenes[-1][0]}'\n",encoding="utf8")
length=round(sum(t for _,t in scenes))
print(len(scenes),"frames,",length,"seconds")
subprocess.run([ffmpeg,"-v","error","-y","-f","concat","-safe","0","-i",str(playlist),"-t",str(length),"-vf","fps=15,format=yuv420p","-c:v","libx264","-crf","16","-preset","veryfast","-threads","5","-an","-movflags","+faststart","-metadata","comment=#嘉立创EDA AI生态热身赛",str(work/"demo.mp4")],check=True)
shutil.copyfile(work/"demo.mp4",assets/"demo.mp4")
shutil.copyfile(work/"shot-00.png",assets/"cover.png")
