var edaEsbuildExportName = (() => ({
  activate() {},
  async review() {
    return eda.sys_IFrame.openIFrame(
      "/iframe/review.html",
      480,
      590,
      "schematictest-review",
      {
        minimizeButton: true,
        maximizeButton: true,
        grayscaleMask: false,
        x: 32,
        y: 96,
      },
    );
  },
}))();
