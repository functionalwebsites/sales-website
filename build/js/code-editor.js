// CodeMirror owns cursor, indentation, folding, completion, find/replace and typing history.
// File operations and switching back to the visual layout use the project undo stack.
// Scope by the parser at each token, not just the file extension. An HTML
// document can include style and script blocks and inline CSS/JS attributes.
const codeSyntax = (() => {
  const kit = EditorKit;
  const languages = {html:kit.html(), css:kit.css(), js:kit.js(), json:kit.json()};
  languages.webmanifest=languages.json;
  const t = kit.tags;
  const theme = kit.HighlightStyle.define([
    {tag:[t.tagName,t.keyword,t.heading,t.strong,t.propertyName],fontWeight:'bold'},
    {tag:[t.attributeName,t.className,t.number,t.function(t.variableName)],fontStyle:'italic'},
    {tag:t.comment,class:'syntax-comment'},
    {tag:[t.content,t.character],class:'syntax-text'},
    {tag:t.invalid,textDecoration:'underline wavy'}
  ]);
  const styles = ['html','css','js'].map(name=>kit.syntaxHighlighting(
    kit.HighlightStyle.define([], {scope:languages[name].language,all:'syntax-'+name})
  ));
  return extension=>[
    Object.hasOwn(languages,extension) ? languages[extension] : [],
    styles, kit.syntaxHighlighting(theme)
  ];
})();

// Smaller source fields share the same parsers and palette as file editing.
function compactCodeEditor(parent,language,doc,attributes,onChange,options={}) {
  const kit=EditorKit;
  let reflecting=false, saved;
  const extensions=[
    codeSyntax(language), kit.EditorView.lineWrapping, kit.history(), kit.bracketMatching(),
    options.live ? [kit.drawSelection(),kit.lineNumbers(),kit.highlightActiveLineGutter()] : [],
    options.readOnly ? [kit.EditorState.readOnly.of(true),kit.EditorView.editable.of(false)] : [],
    kit.keymap.of([...kit.historyKeymap,...kit.defaultKeymap]),
    kit.EditorView.contentAttributes.of({...attributes,spellcheck:'false',autocapitalize:'off',autocomplete:'off'}),
    kit.EditorView.updateListener.of(update=>{
      if (reflecting) return;
      if (update.docChanged) onChange(update.state.doc.toString());
      if (update.docChanged || update.selectionSet) options.onCursor?.(update.state.selection.main.head,update.docChanged);
    })
  ];
  const view=new kit.EditorView({parent,doc,extensions});
  return {
    focus:()=>view.focus(),
    destroy:()=>view.destroy(),
    get state(){return view.state;},
    select(from,to=from) {
      reflecting=true;
      try { view.dispatch({selection:{anchor:from,head:to},scrollIntoView:true}); }
      finally { reflecting=false; }
    },
    get value(){return view.state.doc.toString();},
    // Discard intermediate pointer samples before reflecting the single
    // committed change. They must never become individual undo steps.
    preview(value) {
      if (value!=null) {
        saved ??= view.state;
        this.reflect(value);
      } else if (saved) {
        view.setState(saved);
        saved=null;
      }
    },
    // Show the property edit in place, keeping focus on the control and
    // including the patch in this pane's undo history.
    reflect(value) {
      const before=this.value;
      if (before===value) return;
      let start=0,end=0;
      const limit=Math.min(before.length,value.length);
      while (start<limit && before[start]===value[start]) start++;
      while (end<limit-start && before.at(-1-end)===value.at(-1-end)) end++;
      reflecting=true;
      try {
        view.dispatch({changes:{from:start,to:before.length-end,insert:value.slice(start,value.length-end)},
          selection:{anchor:start,head:value.length-end},scrollIntoView:true});
      } finally { reflecting=false; }
    },
    set value(value){
      // Switching the edited CSS rule should never write into the previous one.
      if (value!==this.value) view.setState(kit.EditorState.create({doc:value,extensions}));
    }
  };
}

const sourceEditor = (() => {
  const kit = EditorKit;
  const wrap = new kit.Compartment();
  const wrapButton = document.getElementById('wrap-code');
  const container = document.getElementById('code-editor');
  let view;
  let silent = false;
  const wrapping = () => wrapButton.getAttribute('aria-pressed') === 'true' ? kit.EditorView.lineWrapping : [];
  function create(file, pos, language) {
    view?.destroy();
    view = null;
    wrapButton.hidden = document.getElementById('code-find').hidden = !!file.binary;
    if (file.binary) return;
    const extension = language || file.path.split('.').pop().toLowerCase();
    const doc = file.content.replace(/\r\n?/g,'\n');
    // Retain per-file undo and folds. Drop stale state after changes made by
    // project undo, file operations, or other editors.
    const previous = pos.state;
    const state = previous?.doc.toString() === doc
      ? previous.update({effects:wrap.reconfigure(wrapping())}).state
      : kit.EditorState.create({
          doc,
          selection:{anchor:Math.min(doc.length,pos.caret)},
          extensions:[
            codeSyntax(extension),
            kit.lineNumbers(), kit.foldGutter(), kit.history(), kit.drawSelection(),
            kit.highlightActiveLine(), kit.highlightActiveLineGutter(), kit.highlightSelectionMatches(),
            kit.indentOnInput(), kit.bracketMatching(), kit.closeBrackets(), kit.autocompletion(),
            wrap.of(wrapping()),
            kit.EditorView.contentAttributes.of({'aria-labelledby':'file-path','aria-describedby':'code-lesson',spellcheck:'false',autocapitalize:'off'}),
            kit.keymap.of([...kit.closeBracketsKeymap,...kit.completionKeymap,...kit.historyKeymap,{key:'Mod-g',run:kit.gotoLine},...kit.searchKeymap,
              ...kit.foldKeymap,{key:'Mod-]',run:kit.indentMore},{key:'Mod-[',run:kit.indentLess},...kit.defaultKeymap]),
            kit.EditorView.updateListener.of(update=>{
              if (update.docChanged && !silent) editSource();
              if (update.selectionSet || update.docChanged) updateCaret();
            })
          ]
        });
    view = new kit.EditorView({parent:container,state});
    view.scrollDOM.scrollLeft = pos.x;
    view.scrollDOM.scrollTop = pos.y;
  }
  wrapButton.onclick = () => {
    wrapButton.setAttribute('aria-pressed',String(wrapButton.getAttribute('aria-pressed') !== 'true'));
    view.dispatch({effects:wrap.reconfigure(wrapping())});
  };
  document.getElementById('code-find').onclick = () => kit.openSearchPanel(view);
  function select(from,to = from) {
    view.dispatch({selection:{anchor:from,head:to},scrollIntoView:true});
    view.focus();
  }
  return {
    create, select, focus:()=>view?.focus(),
    destroy(){ view?.destroy(); view = null; },
    get value(){ return view?.state.doc.toString() || ''; },
    get state(){ return view?.state; },
    get position(){ return view && {caret:view.state.selection.main.head,x:view.scrollDOM.scrollLeft,y:view.scrollDOM.scrollTop}; },
    replace(from,to,insert,preview = false){
      silent = preview;
      try {
        view.dispatch({changes:{from,to,insert}, selection:{anchor:from,head:from+insert.length},scrollIntoView:true});
      } finally { silent = false; }
      if (preview) editSource(false);
      else view.focus();
    }
  };
})();
