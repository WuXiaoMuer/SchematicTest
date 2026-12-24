// Verify the same navigation function as the EDA panel, without installing it.
// Supply your own dedicated, hidden CLI session on an engineering copy.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { locate } from "./locate.js";

const [session, ref = "C2", image] = process.argv.slice(2);
if (!session)
  throw Error("Usage: node extension/verify.js SESSION [REF] [capture.png]");

function cli(args, input) {
  const raw = execFileSync("lceda-pro", args, {
    windowsHide: true,
    input,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  const result = JSON.parse(raw);
  if (!result.ok) throw Error(result.error?.message || "CLI unavailable");
  return result.value;
}
const info = cli(["session", "list"]).find((s) => s.sessionId === session);
if (!info?.headless || info.origin !== "cli" || !info.path)
  throw Error("Expected a dedicated headless CLI session with a local project");

function invoke(code) {
  return cli(["invoke", "--session", session, "--code-file", "-"], code);
}
const result = invoke(`
  // A newly opened headless session can briefly have no active project.
  const deadline = Date.now() + 15000
  while (await eda.dmt_Project.getReadyState() === "notLoaded" && Date.now() < deadline)
    await new Promise(resolve => setTimeout(resolve, 150))
  ${locate.toString()}
  const target = ${JSON.stringify({ ref })};
  const live = await locate(eda, target);
  return { ref: target.ref, ...live, version: eda.sys_Environment.getEditorCurrentVersion() };
`);
const { tab, ...summary } = result;
if (!tab || !summary.marker || !summary.selected)
  throw Error("Expected a confirmed selection and marker");
if (image) {
  // A hidden canvas can return the previous frame on the first capture.
  invoke(
    `return Boolean(await eda.dmt_EditorControl.getCurrentRenderedAreaImage(${JSON.stringify(tab)}));`,
  );
  const png = invoke(`
    const blob = await eda.dmt_EditorControl.getCurrentRenderedAreaImage(${JSON.stringify(tab)});
    if (!blob) throw Error("Capture failed");
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
  `);
  const bytes = Buffer.from(png.split(",")[1], "base64");
  if (bytes.readUInt32BE() !== 0x89504e47)
    throw Error("Expected a PNG screenshot");
  writeFileSync(image, bytes, { flag: "wx" });
}
console.log(JSON.stringify(summary, null, 2));
