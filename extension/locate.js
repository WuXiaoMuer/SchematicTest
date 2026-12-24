// Pure report parsing shared by the panel and the offline tests.
export function readReport(snapshot) {
  const list = snapshot?.results ?? snapshot?.failures;
  if (!Array.isArray(list) || (!list.length && snapshot?.failed !== 0))
    throw Error("请选择 snapshot、assert 或 regress 的 JSON 输出");
  const failures = [];
  for (const result of list) {
    if (
      !result ||
      typeof result.id !== "string" ||
      typeof result.pass !== "boolean"
    )
      throw Error("断言结果格式错误");
    if (result.pass) continue;
    const old = snapshot.prior?.[result.id] ?? [];
    const live = result.evidence ?? [];
    if (
      ![old, live].every(Array.isArray) ||
      [...old, ...live].some((a) => !a || typeof a.ref !== "string")
    )
      throw Error("来源证据格式错误");
    const targets = old.map((a) => ({ ...a, origin: "baseline" }));
    for (const item of live) {
      if (!item.page && old.some((a) => a.ref === item.ref)) continue;
      if (item.ref !== "*") targets.push({ ...item, origin: "current" });
    }
    failures.push({
      id: result.id,
      rule: result.rule,
      actual: result.actual,
      targets,
    });
  }
  if (snapshot.failed != null && snapshot.failed !== failures.length)
    throw Error("失败总数不一致，请重新导出完整报告");
  return failures;
}

// This function also runs as-is under "lceda-pro invoke" for integration tests.
export async function locate(api, target) {
  if (!api?.dmt_Project) throw Error("请在嘉立创EDA 专业版中打开面板");
  const baseline = target.origin === "baseline";
  if (!(await api.dmt_Project.waitForReady())) throw Error("工程尚未就绪");
  const project = await api.dmt_Project.getCurrentProjectInfo();
  if (!project?.uuid) throw Error("请先打开对应工程");
  const sheets = await api.dmt_Schematic.getAllSchematicsInfo();
  const candidates = [];
  for (const sheet of sheets) {
    if (target.schematic && sheet.name !== target.schematic) continue;
    for (const page of sheet.page) {
      if (target.page && page.name !== target.page) continue;
      candidates.push({ sheet, page });
    }
  }
  if (target.page && candidates.length > 1)
    throw Error("多个原理图存在同名图页，请重新采集带原理图名的快照");
  if (
    baseline &&
    (!target.page || !Number.isFinite(target.x) || !Number.isFinite(target.y))
  )
    throw Error("基准缺少图页或坐标，无法标记旧位置");
  const matches = [];
  for (const { sheet, page } of candidates) {
    if (baseline) {
      matches.push({ page, point: target });
      break;
    }
    const result = await api.sch_SourcePrimitiveComponent.get({
      projectId: project.uuid,
      schematicName: sheet.name,
      pageName: page.name,
      designator: target.ref,
    });
    if (!result.ok && result.error?.code === "PRIMITIVE_NOT_FOUND") continue;
    if (!result.ok) throw Error(result.error?.message ?? "图元查询失败");
    matches.push({ page, point: result.value });
  }
  if (matches.length !== 1)
    throw Error("未找到唯一的图页或位号，请核对工程及快照版本");
  const {
    page,
    point: { x, y, primitiveId },
  } = matches[0];
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw Error("无有效坐标");
  if (
    !baseline &&
    (!primitiveId || (target.page && target.id && target.id !== primitiveId))
  )
    throw Error("当前图元与快照不符，请核对工程或重新采集后再定位");
  const editor = api.dmt_EditorControl;
  const tab = await editor.openDocument(page.uuid);
  if (
    !tab ||
    !(await editor.waitForDocumentReady(tab)) ||
    !(await editor.activateDocument(tab))
  )
    throw Error("无法激活目标图页");
  if (
    !(await api.sch_Document.waitForAllDocsConsistent()).ok ||
    (await api.dmt_Project.getCurrentProjectInfo())?.uuid !== project.uuid
  )
    throw Error("工程已切换或画布尚未同步");
  let selected = false;
  if (!baseline) {
    const selection = api.sch_SelectControl;
    selected =
      (await selection.doSelectPrimitives([primitiveId])) &&
      (await selection.getAllSelectedPrimitives_PrimitiveId()).includes(
        primitiveId,
      );
    if (!selected) throw Error("未能确认选中图元，请重新采集后重试");
  }
  // Two corner points define the surrounding context for auto-zoom.
  const marker = await editor.generateIndicatorMarkers(
    [
      { type: "circle", x, y, r: 25 },
      { type: "point", x: x - 130, y: y - 95 },
      { type: "point", x: x + 130, y: y + 95 },
    ],
    baseline
      ? { r: 40, g: 150, b: 240, alpha: 1 }
      : { r: 255, g: 130, b: 19, alpha: 1 },
    2,
    true,
    tab,
  );
  if (!marker) throw Error("画布未生成指示标记");
  return { tab, page: page.name, x, y, selected, marker };
}
