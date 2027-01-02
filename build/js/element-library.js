// A palette entry makes ordinary HTML. Keep the label, example and lesson
// together so keyboard search, Learn and Copy HTML teach the same thing.
// A fixed-size, self-contained picture keeps the pixel coordinates in the
// image map meaningful even in a new project with no uploaded assets.
const hotspotImage=encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="80"><circle cx="44" cy="40" r="32" fill="navy"/><rect x="106" y="10" width="60" height="60" fill="crimson"/></svg>');
const circleArea='<area shape="circle" coords="44,40,32" href="#@id-circle" alt="Circle coordinates">';
const hotspotExample='<figure><img width="180" height="80" alt="A circle and a square" usemap="#@id" src="data:image/svg+xml,'+hotspotImage+'">'+
  '<map name="@id" id="@id">'+circleArea+'<area shape="rect" coords="106,10,166,70" href="#@id-square" alt="Square coordinates"></map>'+
  '<figcaption><p id="@id-circle">Circle. Center (44, 40), radius 32.</p><p id="@id-square">Square. Corners (106, 10) and (166, 70).</p></figcaption></figure>';
const elementLibrary={
  'Structure':{
    main:['Main content','<main></main>','The central content of a page. Use one visible main landmark.'],
    address:['Contact information','<address><a href="mailto:hello@example.com">Email us</a></address>','Contact details for the author of a page or article.'],
    hgroup:['Heading with subtitle','<hgroup><h2>Headline</h2><p>Subtitle</p></hgroup>','Pair one heading with a subtitle or tagline.'],
    search:['Search area','<search><form method="get"><label>Search <input type="search" name="q"></label><button>Search</button></form></search>','Group search controls in a landmark. The form still needs somewhere to send the search.']
  },
  'HTML + CSS':{
    variables:['CSS variables','<div style="--accent: #184bc4;"><h2 style="color: var(--accent, purple);">One color, two jobs.</h2><mark style="background: var(--accent, purple); color: white;">Same color.</mark></div>','Define --accent on the parent. Both children inherit it. In Explore CSS, choose CSS variables to change it.'],
    flex:['Flexbox','<div style="display: flex; flex-wrap: wrap; gap: 1rem;"><div>Flex item 1</div><div>Flex item 2</div><div>Flex item 3</div></div>','Arrange children on one axis. Narrow Preview to watch them wrap.'],
    columns:['Newspaper columns','<div style="columns: 2; column-gap: 2em;"><p>Read down the first column.</p><p>Continue in the next column.</p></div>','Flow one story through multiple columns. The browser balances the text.']
  },
  'Interactive':{
    summary:['Disclosure title','<summary>Show details</summary>','The first child of details labels the control that opens and closes it.'],
    dialog:['Dialog','<dialog id="@id" open aria-label="Message"><p>Message</p><button type="button" commandfor="@id" command="close">Close</button></dialog>','An open, nonmodal dialog. In Preview, the button’s close command targets this dialog by id.'],
    popover:['Popover','<div><button type="button" popovertarget="@id">Show hint</button><div id="@id" popover>Press Escape to close this hint.</div></div>','The button targets a matching id. Try it in Preview, then press Escape. Find the hidden content in Layers.']
  },
  'Text details':{
    mark:['Highlight','<mark>Highlighted text</mark>','Mark a passage that matters here, like a search match.'],
    small:['Fine print','<small>Fine print</small>','Add a side comment or disclosure.'],
    abbr:['Abbreviation','<abbr title="HyperText Markup Language">HTML</abbr>','Expand the abbreviation in the surrounding text the first time you use it.'],
    time:['Date or time','<time datetime="09:30">9:30 am</time>','Show a friendly time and give software a precise datetime value.'],
    data:['Machine-readable value','<data value="42">Forty-two</data>','Pair a readable label with a value a script can use.'],
    q:['Short quote','<q>Quoted words</q>','Quote a phrase within a sentence. The browser adds the quotation marks.'],
    cite:['Title of a work','<cite>Title of a work</cite>','Identify the title of a book, film or other work.'],
    dfn:['Defined term','<dfn>Keyframe</dfn>','Mark the term you are defining in the surrounding sentence.'],
    sub:['Subscript','<sub>2</sub>','Lower a character, like the 2 in the formula for water.'],
    sup:['Superscript','<sup>2</sup>','Raise a character to write an exponent or footnote reference.'],
    kbd:['Keyboard input','<kbd>Enter</kbd>','Show what someone types or presses.'],
    samp:['Sample output','<samp>File saved</samp>','Quote output from a computer program.'],
    var:['Variable','<var>x</var>','Name a variable in a math or programming example.'],
    ins:['Inserted text','<ins>New wording</ins>','Show words added in a revision.'],
    del:['Deleted text','<del>Previous wording</del>','Keep a record of words removed in a revision.'],
    s:['Outdated text','<s>Sold out</s>','Signal information that is no longer true.'],
    b:['Bring attention','<b>Keyword</b>','Draw attention to a keyword. Use strong for importance.'],
    i:['Alternate voice','<i>Inner thought</i>','Set off a thought or a specialist term from the surrounding voice.'],
    u:['Annotation','<u>Annotated word</u>','Mark a non-textual annotation such as a spelling issue. Avoid making it look like a link.'],
    bdi:['Isolate direction','<bdi>اسم</bdi>','Isolate a name whose writing direction may differ from the surrounding words.'],
    bdo:['Reverse direction','<bdo dir="rtl">Mirror</bdo>','Force a span to read right to left or left to right.'],
    wbr:['Optional line break','<wbr>','Give the browser a place to break a long word if space runs out. Find it again in Layers.'],
    ruby:['Pronunciation','<ruby>水<rp>(</rp><rt>みず</rt><rp>)</rp></ruby>','Pair characters with a pronunciation or annotation.'],
    rt:['Ruby annotation','<rt>みず</rt>','The pronunciation or annotation inside ruby.'],
    rp:['Ruby fallback','<rp>(</rp>','Parentheses for browsers that display the annotation as plain text.']
  },
  'Lists and tables':{
    menu:['Command list','<menu><li><button type="button">Action</button></li></menu>','Group a list of commands. Add each button inside a list item.'],
    dl:['Description list','<dl><dt>HTML</dt><dd>The structure of a page.</dd></dl>','Pair terms and descriptions. Try a glossary, credits or product facts.'],
    dt:['Term','<dt>Term</dt>','Name something in a description list. Follow it with a description.'],
    dd:['Description','<dd>Description</dd>','Explain the preceding term in a description list.'],
    caption:['Table caption','<caption>Opening hours</caption>','Give a table a title. It belongs at the start of the table.'],
    colgroup:['Column group','<colgroup><col></colgroup>','Group table columns before the rows. Select them in Layers.'],
    col:['Table column','<col>','Style a table column by placing col inside colgroup. Try background-color.'],
    thead:['Table head','<thead><tr><th scope="col">Heading</th></tr></thead>','Group the rows that explain what the columns mean.'],
    tbody:['Table body','<tbody><tr><td>Cell</td></tr></tbody>','Group related rows of table data.'],
    tfoot:['Table foot','<tfoot><tr><td>Total</td></tr></tfoot>','Put totals or other summaries after the main rows.'],
    tr:['Table row','<tr><td>Cell</td></tr>','Add a row of cells inside a table body, head or foot.'],
    th:['Header cell','<th scope="col">Heading</th>','Use scope to tell readers whether a heading labels a row or a column.'],
    td:['Data cell','<td>Cell</td>','One value in a table row. Use colspan or rowspan to share space across cells.']
  },
  'Media':{
    map:['Image map',hotspotExample,'Turn parts of one image into links. The image’s usemap matches the map name. Coordinates are in pixels at this image size.'],
    area:['Clickable area',circleArea,'Create a hotspot on an image map. A circle takes a center x, y and radius. Give each link a useful alt label.'],
    picture:['Responsive picture','<picture><source media="(max-width: 40em)" srcset="small.jpg"><img src="large.jpg" alt="Describe this image"></picture>','Choose different images at different widths. Replace both file paths and the alt text.'],
    source:['Media source','<source src="audio.mp3" type="audio/mpeg">','Offer another file format inside audio or video. In picture, use srcset instead.'],
    track:['Video captions','<track kind="captions" src="captions.vtt" srclang="en" label="English">','Link a WebVTT file containing timed captions.'],
    figcaption:['Figure caption','<figcaption>Caption</figcaption>','Explain a figure with a visible caption before or after its contents.'],
    canvas:['Drawing surface','<canvas width="300" height="150" aria-label="Drawing">Description of the drawing</canvas>','A blank bitmap for JavaScript drawing. Try getContext("2d") in a script. For editable shapes choose SVG.'],
    math:['Math formula','<math><msup><mi>x</mi><mn>2</mn></msup><mo>+</mo><mn>1</mn></math>','Use MathML to describe an equation. In Layers, change the exponent inside msup.']
  },
  'Forms':{
    legend:['Fieldset title','<legend>Group name</legend>','The first child of a fieldset gives its controls a shared label.'],
    datalist:['Input suggestions','<div><label>City <input list="@id"></label><datalist id="@id"><option value="Huntington Beach"></option><option value="Long Beach"></option></datalist></div>','The list attribute connects an input to suggestions. Visitors can still enter another value.'],
    optgroup:['Option group','<optgroup label="Group"><option>Option</option></optgroup>','Group related choices under a label inside select.'],
    output:['Calculation result','<output>42</output>','Give a calculation a place to display its result. Update its value with JavaScript.']
  },
  'Input types':Object.fromEntries([
    ['checkbox','Checkbox','Select this option'],['radio','Radio button','Choose one'],
    ['color','Color picker','Pick a color'],['date','Date','Choose a date'],['time','Time','Choose a time'],
    ['datetime-local','Local date and time','Choose a date and time'],['month','Month','Choose a month'],['week','Week','Choose a week'],
    ['email','Email','Email address'],['url','Website','Website address'],['number','Number','Quantity'],
    ['tel','Phone','Phone number'],['password','Password','Password'],['file','File picker','Choose a file'],['search','Search input','Search']
  ].map(([type,label,prompt])=>['input-'+type,[label,'<label>'+prompt+' <input type="'+type+'" name="'+(type==='radio'?'choice':type)+'"></label>',
    type==='radio'?'Give radio buttons the same name so only one can be checked.':'Try this native '+type+' input in Preview. The surrounding label names the control.']]))
};

const elementExamples=Object.assign({},...Object.values(elementLibrary));
const companionTags={
  li:'ul ol menu',dt:'dl',dd:'dl',summary:'details',legend:'fieldset',figcaption:'figure',
  area:'map',rt:'ruby',rp:'ruby',source:'audio video picture',track:'audio video',option:'select datalist optgroup',
  optgroup:'select',caption:'table',colgroup:'table',col:'colgroup',thead:'table',tbody:'table',tfoot:'table',
  tr:'table thead tbody tfoot',td:'tr',th:'tr'
};
function paletteTag(key) {
  if (key.startsWith('input-') || key==='range') return 'input';
  if (['grid','flex','columns','popover','variables'].includes(key)) return 'div';
  return key;
}
function exampleId(key) {
  const used=new Set(layerNodes.flatMap(({node})=>[node.attrs.id,node.attrs.name]));
  let n=1;
  while (['','-circle','-square'].some(suffix=>used.has(key+'-'+n+suffix))) n++;
  return key+'-'+n;
}

// A bare table cell would disappear when parsed at page level. Supply the
// smallest useful context, unless the insertion point already supplies it.
function withCompanions(key,markup,parent) {
  if (!Object.hasOwn(companionTags,key)) return markup;
  if (key==='area') return parent==='map' ? '<area shape="rect" coords="0,0,20,20" href="#" alt="New link">' : htmlSnippet('map');
  if (parent==='picture' && key==='source') return '<source media="(max-width: 40em)" srcset="small.jpg">';
  if (key==='col' && parent==='table') return '<colgroup>'+markup+'</colgroup>';
  if (['td','th'].includes(key)) {
    if (parent==='table') return '<tbody><tr>'+markup+'</tr></tbody>';
    if (['thead','tbody','tfoot'].includes(parent)) return '<tr>'+markup+'</tr>';
  }
  if (companionTags[key].split(' ').includes(parent)) {
    return parent==='table' && key==='tr' ? '<tbody>'+markup+'</tbody>' : markup;
  }
  const row='<tr><td>Cell</td></tr>';
  const body='<tbody>'+row+'</tbody>';
  const parts={
    summary:'<details>'+markup+'<p>Details</p></details>',
    legend:'<fieldset>'+markup+'<label>Name <input name="name"></label></fieldset>',
    figcaption:'<figure><img alt="Describe this image">'+markup+'</figure>',
    dt:'<dl>'+markup+'<dd>Description</dd></dl>', dd:'<dl><dt>Term</dt>'+markup+'</dl>',
    rt:'<ruby>水'+markup+'</ruby>',rp:elementExamples.ruby[1],
    source:'<audio controls>'+markup+'</audio>',track:'<video controls>'+markup+'</video>',
    caption:'<table>'+markup+body+'</table>',colgroup:'<table>'+markup+body+'</table>',
    col:'<table><colgroup>'+markup+'</colgroup>'+body+'</table>',
    thead:'<table>'+markup+body+'</table>',tfoot:'<table>'+body+markup+'</table>',
    tr:'<table><tbody>'+markup+'</tbody></table>',
    td:'<table><tbody><tr>'+markup+'</tr></tbody></table>',
    th:'<table><thead><tr>'+markup+'</tr></thead>'+body+'</table>'
  };
  if (parts[key]) return parts[key];
  const root=companionTags[key].split(' ')[0];
  return '<'+root+'>'+markup+'</'+root+'>';
}

// Offer the same legal direct children in the context menu and palette.
const limitedChildren={
  ul:'li',ol:'li',menu:'li',select:'option optgroup hr',optgroup:'option',datalist:'option',
  table:'caption colgroup thead tbody tfoot',thead:'tr',tbody:'tr',tfoot:'tr',tr:'td th',colgroup:'col',
  picture:'source img',dl:'dt dd div',hgroup:'h1 h2 h3 h4 h5 h6 p'
};
function siblingAnchor(entry) {
  // Keep an input and its enclosing label together when adding another field.
  if (entry?.parent?.node.tag==='label' && entry.parent.block===entry.block &&
      ['input','textarea','select','button'].includes(entry.node.tag)) return entry.parent;
  return entry;
}
function paletteMarkup(key,label,parent) {
  const markup=withCompanions(key,htmlSnippet(key,label),parent);
  // Only format our own structural examples. Inline runs and the author's
  // surrounding whitespace stay intact.
  return /^<(div|table|thead|tbody|tfoot|tr|select|optgroup|datalist|details|dl|ul|ol|menu|hgroup)\b/.test(markup)
    ? indentSectionHTML(markup) : markup;
}
function insertPaletteItem(key,label,custom=false) {
  const placement=insertPosition.value;
  const entry=placement==='page' ? null : currentLayer();
  const parent=placement==='inside' ? entry : siblingAnchor(entry)?.parent;
  if (key==='main') {
    const main=layerNodes.find(n=>n.node.tag==='main');
    if (main) return selectLayer(main);
    if (layerPage().codeHTML==null) return toast('FW already wraps this page in <main>. Add a section inside it.','info');
    if (parent) return toast('Choose End of page to add the main landmark.','info');
  }
  const markup=custom ? '<'+key+'>'+label+'</'+key+'>' : paletteMarkup(key,label,parent?.node.tag);
  if (parent) {
    const tag=parent.node.tag;
    const root=markup.match(/^<([a-z0-9]+)/)?.[1];
    if (Object.hasOwn(limitedChildren,tag) && !limitedChildren[tag].split(' ').includes(root)) {
      return toast('Inside <'+tag+'> try '+limitedChildren[tag].split(' ').join(', ')+'.','info');
    }
    if (['summary','legend','caption','figcaption','thead','tfoot'].includes(root)) {
      const existing=parent.children.find(child=>child.node.tag===root);
      if (existing) return selectLayer(existing);
    }
    if (tag==='picture' && root==='img' && parent.children.some(child=>child.node.tag==='img')) {
      return toast('A picture has one fallback image. Choose Source to add an alternative.','info');
    }
    if (placement==='inside' && ['summary','legend','caption','colgroup','thead','tbody','source'].includes(root)) {
      const after={colgroup:['caption','colgroup'],thead:['caption','colgroup'],tbody:['caption','colgroup','thead','tbody','tr'],source:['source']};
      const first=parent.children.find(child=>!(after[root] || []).includes(child.node.tag));
      if (first && first.block===parent.block) {
        return insertSourceMarkup(layerPage(),first,'before',[mkBlock('element',{code:markup})],paletteTag(key));
      }
    }
  }
  insertMarkup(markup,custom ? key : paletteTag(key));
}
