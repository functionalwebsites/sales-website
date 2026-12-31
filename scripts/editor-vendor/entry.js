// Rebuild the offline browser dependency bundle here with npm ci && npm run bundle.
export {parse, parseFragment} from 'parse5';
export {EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection} from '@codemirror/view';
export {EditorState, Compartment} from '@codemirror/state';
export {highlightSelectionMatches, searchKeymap, openSearchPanel, gotoLine} from '@codemirror/search';
export {history, historyKeymap, defaultKeymap, indentMore, indentLess} from '@codemirror/commands';
export {autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap} from '@codemirror/autocomplete';
export {bracketMatching, syntaxHighlighting, HighlightStyle, foldGutter, foldKeymap, indentOnInput} from '@codemirror/language';
export {tags} from '@lezer/highlight';
export {html} from '@codemirror/lang-html';
export {css} from '@codemirror/lang-css';
export {javascript as js} from '@codemirror/lang-javascript';
export {json} from '@codemirror/lang-json';
