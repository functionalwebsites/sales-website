// CodeMirror virtualizes long documents. Read the whole draft and type via
// the real editable surface so preview and save both receive the changes.
export function sectionEditor(page) {
  return codeInput(page,page.locator('#section-source .cm-content'));
}
export function codeInput(page,input) {
  return {
    inputValue:()=>input.evaluate(el=>EditorKit.EditorView.findFromDOM(el).state.doc.toString()),
    async fill(text) {
      await input.press('ControlOrMeta+a');
      await page.keyboard.insertText(text);
    }
  };
}
