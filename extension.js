const vscode = require('vscode');
const { findSettingsError, findEdits } = require('./convert');

function readSettings(document) {
  const config = vscode.workspace.getConfiguration('pxToFluid', document);
  return {
    viewportWidth: config.get('viewportWidth'),
    maxWidth: config.get('maxWidth'),
    unitPrecision: config.get('unitPrecision'),
    clampMinRatio: config.get('clampMinRatio'),
    minFontSize: config.get('minFontSize'),
  };
}

async function toggle(target) {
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
  const { edits, skippedFontSizes } = findEdits(document.getText(), ranges, target, settings);
  if (skippedFontSizes > 0) {
    vscode.window.showInformationMessage(
      `px-to-fluid: Skipped ${skippedFontSizes} font size(s) with a maximum at or below ${settings.minFontSize}px.`
    );
  } else if (edits.length === 0) {
    vscode.window.showInformationMessage('px-to-fluid: No values to convert.');
  }
  if (edits.length === 0) return;

  const applied = await editor.edit((builder) => {
    for (const { start, end, text } of edits) {
      builder.replace(new vscode.Range(document.positionAt(start), document.positionAt(end)), text);
    }
  });
  if (!applied) {
    vscode.window.showErrorMessage('px-to-fluid: Could not edit the document.');
    return;
  }

  const [{ start, select }] = edits;
  if (edits.length === 1 && select) {
    editor.selection = new vscode.Selection(
      document.positionAt(start + select.start),
      document.positionAt(start + select.end)
    );
  }
}

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand('pxToFluid.toggleVw', () => toggle('vw')),
    vscode.commands.registerCommand('pxToFluid.toggleMin', () => toggle('min')),
    vscode.commands.registerCommand('pxToFluid.toggleClamp', () => toggle('clamp'))
  );
}

module.exports = { activate };
