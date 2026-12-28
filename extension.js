const vscode = require('vscode');
const { findSettingsError, findVwToggleEdits } = require('./convert');

function readSettings(document) {
  const config = vscode.workspace.getConfiguration('pxToFluid', document);
  return {
    viewportWidth: config.get('viewportWidth'),
    unitPrecision: config.get('unitPrecision'),
    clampMinRatio: config.get('clampMinRatio'),
    minFontSize: config.get('minFontSize'),
  };
}

async function toggleVw() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const { document } = editor;
  const settings = readSettings(document);
  const settingsError = findSettingsError(settings);
  if (settingsError) {
    vscode.window.showErrorMessage(`px-to-fluid: ${settingsError}`);
    return;
  }

  const ranges = editor.selections.map((selection) => ({
    start: document.offsetAt(selection.start),
    end: document.offsetAt(selection.end),
  }));
  const edits = findVwToggleEdits(document.getText(), ranges, settings);
  if (edits.length === 0) {
    vscode.window.showInformationMessage('px-to-fluid: No values to convert.');
    return;
  }

  const applied = await editor.edit((builder) => {
    for (const { start, end, text } of edits) {
      builder.replace(new vscode.Range(document.positionAt(start), document.positionAt(end)), text);
    }
  });
  if (!applied) vscode.window.showErrorMessage('px-to-fluid: Could not edit the document.');
}

function activate(context) {
  context.subscriptions.push(vscode.commands.registerCommand('pxToFluid.toggleVw', toggleVw));
}

module.exports = { activate };
