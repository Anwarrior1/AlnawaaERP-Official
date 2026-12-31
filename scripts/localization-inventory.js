'use strict';
// Source inventory only: exact presentation literals and reviewed exclusions.
// This is not a JavaScript AST, and its counts are not runtime coverage claims.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const readJSON = file => JSON.parse(read(file));
const catalog = require('../public/localization-catalog');
const aliases = readJSON('docs/localization/source-aliases.json');
const staticExclusions = readJSON('docs/localization/static-exclusions.json');
const reviews = readJSON('docs/localization/source-exclusions.json');
const identity = value => JSON.stringify([value.file, value.surface, value.value]);
const reviewed = new Map(reviews.map(value => [identity(value), value]));
const records = [], templates = [], backend = [];
const sources = new Map();
const source = file => { if (!sources.has(file)) sources.set(file, read(file)); return sources.get(file); };
const lineAt = (text, offset) => text.slice(0, offset).split('\n').length;
const letters = /[A-Za-z\u0600-\u06ff]/;
const entityNames = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0',times:'×',mdash:'—',ndash:'–',hellip:'…',copy:'©',larr:'←',rarr:'→'};
function decode(text) { return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, name) => name.startsWith('#') ? String.fromCodePoint(parseInt(name.slice(name[1].toLowerCase() === 'x' ? 2 : 1), name[1].toLowerCase() === 'x' ? 16 : 10)) : (entityNames[name] ?? all)); }
function add(value, file, line, surface, extra = {}) {
  value = decode(value).replace(/\s+/g, ' ').trim();
  if (value && letters.test(value)) records.push({value, file, line, surface, ...extra});
}
function html(text, file, offset = 0) {
  text = text.replace(/<!--[\s\S]*?-->|<![^>]*>/g, match => match.replace(/[^\n]/g, ' '));
  const skipped = [];
  for (const token of text.matchAll(/<\/?([a-z][\w:-]*)\b([^>]*?)>|([^<]+)/gis)) {
    const line = offset + lineAt(text, token.index);
    if (token[1]) {
      const tag = token[1].toLowerCase();
      if (token[0].startsWith('</')) { const i = skipped.indexOf(tag); if (i !== -1) skipped.splice(i, 1); continue; }
      if (['script', 'style'].includes(tag)) skipped.push(tag);
      for (const attr of token[2].matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
        if (['title','placeholder','alt','aria-label','aria-description'].includes(attr[1].toLowerCase())) add(attr[2] ?? attr[3] ?? attr[4] ?? '', file, line, 'attribute:' + attr[1].toLowerCase());
      }
    } else if (!skipped.length) add(token[3], file, line, 'html-text');
  }
}
function scan(text, file) {
  const n = text.length;
  function literal(start, quote) {
    let i = start + 1, chunk = i, end = n;
    const parts = [], expressions = [];
    while (i < n) {
      if (text[i] === '\\') { i += 2; continue; }
      if (text[i] === quote) { parts.push(text.slice(chunk, i)); end = i + 1; break; }
      if (quote === '`' && text.slice(i, i + 2) === '${') {
        parts.push(text.slice(chunk, i)); const begin = i + 2; i = code(begin, true);
        expressions.push(text.slice(begin, i - 1)); parts.push('{p' + (expressions.length - 1) + '}'); chunk = i; continue;
      }
      i++;
    }
    if (i >= n) parts.push(text.slice(chunk));
    const value = parts.join('').replaceAll('\\n','\n').replaceAll("\\'", "'").replaceAll('\\"', '"');
    const line = lineAt(text, start);
    if (value.includes('<') && value.includes('>')) html(value, file, line - 1);
    else add(value, file, line, quote === '`' ? 'js-template' : 'js-literal', expressions.length ? {expressions} : {});
    if (expressions.length) templates.push({file,line,key:value.replace(/\s+/g,' ').trim(),expressions:expressions.map((expression,i)=>({parameter:'p'+i,expression}))});
    return end;
  }
  function code(i, stop = false) {
    let depth = 0;
    while (i < n) {
      if (text.slice(i,i+2) === '//') { const next = text.indexOf('\n',i+2); i = next < 0 ? n : next+1; continue; }
      if (text.slice(i,i+2) === '/*') { const next = text.indexOf('*/',i+2); i = next < 0 ? n : next+2; continue; }
      if (['"',"'",'`'].includes(text[i])) { i = literal(i,text[i]); continue; }
      if (text[i] === '{') depth++;
      if (text[i] === '}') { if (stop && depth === 0) return i+1; depth--; }
      i++;
    }
    return i;
  }
  code(0);
}
html(source('public/index.html'), 'public/index.html');
for (const file of ['public/app.js','public/accounting-workspace.js','public/accounting-settings.js','public/accounting-period-controls.js','public/accounting-subledger-contracts.js','public/accounting-subledgers.js','public/accounting-specialist-contracts.js','public/accounting-specialist.js','public/accounting-posted-reports.js','public/accounting-financial-statements.js','public/accounting-automatic-posting.js','public/accounting-journals.js','public/accounting-chart.js','public/accounting-account-management.js','public/customer-statement-layout.js','public/localized-dialogs.js']) scan(source(file), file);
for (const file of ['server.js', ...fs.readdirSync(path.join(root,'lib')).filter(file=>file.endsWith('.js')).sort().map(file=>'lib/'+file)]) {
  const text = source(file);
  for (const [regex,surface] of [[/\b(?:throwError|fail|badRequest|securityError|(?:new\s+)?Error)\s*\(\s*(["'`])((?:\\.|(?!\1).)*?)\1/gs,'api-error'],[/\berror\s*:\s*(["'`])((?:\\.|(?!\1).)*?)\1/gs,'api-error-response']]) {
    for (const m of text.matchAll(regex)) backend.push({value:m[2].replace(/\s+/g,' ').trim(),file,line:lineAt(text,m.index),surface});
  }
  if (file === 'server.js') for (const m of text.matchAll(/\blabel\s*:\s*"([^"]+)"/g)) add(m[1],file,lineAt(text,m.index),'api-display-label');
}
for (const item of backend) {
  const expressions = [];
  item.key = item.value.replace(/\$\{([^{}]+)\}/g, (_, expression) => {expressions.push(expression);return '{p'+(expressions.length-1)+'}';});
  if (expressions.length) item.expressions = expressions.map((expression,i)=>({parameter:'p'+i,expression}));
  item.reviewStatus = Object.hasOwn(catalog,item.key) ? 'reviewed-translation' : 'requires-presentation-mapping';
  if (Object.hasOwn(catalog,item.key)) add(item.key,item.file,item.line,'api-error');
}
const reverse = {};
for (const [key,entry] of Object.entries(catalog)) if (!Object.hasOwn(reverse,entry.ar)) reverse[entry.ar] = key;
const lookup = {...reverse,...aliases};
const entries = Object.fromEntries(Object.entries(catalog).map(([key,value])=>[key,{key,...value,parameters:[...value.en.matchAll(/\{([A-Za-z]\w*)\}/g)].map(m=>m[1]),sources:[],reviewStatus:'reviewed-translation'}]));
const exclusions = [], unknown = [];
for (const record of records) {
  const mapping = {};
  const value = record.value.replace(/\{(p\d+)\}/g, (_,name) => {if (!Object.hasOwn(mapping,name)) mapping[name] = 'p'+Object.keys(mapping).length; return '{'+mapping[name]+'}';});
  if (value !== record.value) Object.assign(record,{sourceValue:record.value,parameterMapping:mapping,value});
  const prefix = record.file === 'public/accounting-automatic-posting.js' ? 'auto.' : record.file === 'public/accounting-financial-statements.js' ? 'fs.' : record.file.startsWith('public/accounting-specialist') ? 'sp.' : record.file === 'public/accounting-subledgers.js' ? 'sl.' : '';
  const scoped = prefix && [prefix + value, ...(prefix === 'fs.' ? ['sp.' + value] : []), 'sl.' + value].find(key => Object.hasOwn(catalog,key));
  const key = Object.hasOwn(catalog,value) ? value : scoped || (Object.hasOwn(lookup,value) ? lookup[value] : null);
  if (key) {const {value:ignored,...ref}=record;entries[key].sources.push(ref);continue;}
  if (record.file === 'public/index.html' && Object.hasOwn(staticExclusions,value)) {const [category,reason]=staticExclusions[value];exclusions.push({...record,category,reason,reviewStatus:'reviewed'});continue;}
  const review = reviewed.get(identity(record));
  if (review) {exclusions.push({...record,category:review.category,reason:review.reason,reviewStatus:'reviewed'});continue;}
  unknown.push({...record,reviewStatus:'unresolved-source-candidate',category:/ [A-Za-z]{3,}|[\u0600-\u06ff]/.test(value)?'application-prose-review':'technical-context-review',sourceContext:source(record.file).split('\n')[record.line-1]?.trim().slice(0,350)||''});
}
const sections = new Map([...sources].map(([file,text])=>[file,[...text.matchAll(/^(?:async\s+)?function\s+(\w+)\s*\(/gm)].map(m=>[lineAt(text,m.index),m[1]])]));
for (const collection of [Object.values(entries),exclusions,unknown,backend]) for (const item of collection) for (const ref of item.sources || [item]) if (ref.file) ref.sourceSection = sections.get(ref.file).filter(([line])=>line<=ref.line).at(-1)?.[1] || 'document/bootstrap';
const sourceFiles = [...new Set([...records,...backend].map(item=>item.file))].sort();
const sourceSnapshots = sourceFiles.map(file=>({file,sha256:crypto.createHash('sha256').update(source(file)).digest('hex')}));
const summary = {catalogEntries:Object.keys(catalog).length,sourceOccurrences:records.length,localizedSourceOccurrences:Object.values(entries).reduce((n,e)=>n+e.sources.length,0),reviewedStaticExclusions:exclusions.filter(e=>e.file==='public/index.html').length,classifiedTechnicalOccurrences:exclusions.length,unresolvedFrontendCandidates:unknown.length,backendErrorOccurrences:backend.length,backendErrorsMapped:backend.filter(e=>Object.hasOwn(catalog,e.key)).length};
const limitations = [
  'The lexer inventories nested JavaScript strings/templates and HTML text/attributes; regex literals and context-dependent fragments require separate source/runtime review. Counts are source occurrences, not screen coverage.',
  'Exclusions apply only to an individually reviewed exact value/file/surface, never an entire module. Extraction cannot prove that a known technical token is never reused as display prose.',
  'Backend inventory covers literal throwError/fail/badRequest/securityError/Error calls and error properties, including startup diagnostics. Variable-built, database and third-party failures remain outside this literal denominator.',
  'Stored/user text, identifiers, enums and exact amounts remain data. Browser/OS file pickers, password managers, calendar popups and menus follow browser/OS locale.',
  'The approved fixed-Arabic customer-statement artwork/shared PDF retains its existing Arabic output and geometry in either application language. Its surrounding application controls are bilingual.',
  'No browser coverage is implied by this catalog-only report; runtime integration and real-browser evidence are separate gates.'
];
if (process.argv.includes('--check')) console.log(JSON.stringify({summary,unresolvedCandidates:unknown,unmappedBackendErrors:backend.filter(e=>!Object.hasOwn(catalog,e.key))}));
else {fs.writeFileSync(path.join(root,'docs/localization/catalog-inventory.json'),JSON.stringify({schemaVersion:1,scope:'Presentation source inventory; source extraction does not establish runtime coverage.',sourceSnapshots,summary,entries:Object.values(entries),arabicSourceAliases:aliases,dynamicTemplates:templates,exclusions,unresolvedCandidates:unknown,backendErrors:backend,limitations},null,2)+'\n');console.log(JSON.stringify(summary,null,2));}
