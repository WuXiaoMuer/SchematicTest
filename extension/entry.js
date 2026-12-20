var edaEsbuildExportName = (() => ({
  activate() {},
  async review() {
    await eda.sys_IFrame.openIFrame(
      "/iframe/review.html",
      700,
      580,
      "schematictest-review",
    );
  },
}))();
