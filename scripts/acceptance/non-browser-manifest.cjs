'use strict';
// AST-only enumeration: never imports/evaluates a test module, table callback or expression.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),ts=require('typescript');
function registrations(source,file){
 const a=ts.createSourceFile(file,source,99,true,ts.ScriptKind.JS),out=[];
 const fail=()=>{throw Error('Unsupported dynamic registration: '+file);};
 function title(node,bindings){
  if(ts.isStringLiteralLike(node))return node.text;
  if(!ts.isTemplateExpression(node))return fail();
  return node.head.text+node.templateSpans.map(span=>{if(!ts.isIdentifier(span.expression)||typeof bindings.get(span.expression.text)!=='string')return fail();return bindings.get(span.expression.text)+span.literal.text;}).join('');
 }
 function dynamicTable(n){let found=false;function seek(x){if(ts.isCallExpression(x)&&x.arguments[0]&&ts.isTemplateExpression(x.arguments[0])&&/^(test|pgTest|pgBrowserTest|browserTest|t\.test)$/.test(x.expression.getText(a)))found=true;ts.forEachChild(x,seek);}seek(n.statement);return found;}
 function walk(n,parents=[],bindings=new Map(),contexts=new Map()){
  if(ts.isForOfStatement(n)&&dynamicTable(n)){
   if(n.awaitModifier||!ts.isArrayLiteralExpression(n.expression)||!ts.isVariableDeclarationList(n.initializer)||!(n.initializer.flags&ts.NodeFlags.Const)||n.initializer.declarations.length!==1)return fail();
   const pattern=n.initializer.declarations[0].name;
   for(const row of n.expression.elements){
    if(ts.isOmittedExpression(row)||ts.isSpreadElement(row))return fail();const values=new Map(bindings);
    if(ts.isIdentifier(pattern)){if(!ts.isStringLiteralLike(row))return fail();values.set(pattern.text,row.text);}
    else if(ts.isArrayBindingPattern(pattern)&&ts.isArrayLiteralExpression(row)){
     pattern.elements.forEach((element,i)=>{if(ts.isOmittedExpression(element))return;if(element.dotDotDotToken||element.initializer||!ts.isIdentifier(element.name))return fail();const value=row.elements[i];values.set(element.name.text,value&&ts.isStringLiteralLike(value)?value.text:undefined);});
    }else return fail();
    walk(n.statement,parents,values,contexts);
   }return;
  }
  if(ts.isCallExpression(n)){
   const callee=n.expression.getText(a),nested=ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='test'&&ts.isIdentifier(n.expression.expression)&&contexts.get(n.expression.expression.text)===true;
   if(/^(test|pgTest|pgBrowserTest|browserTest)$/.test(callee)||nested){
    // Known forwarding wrappers are definitions, not case registrations.
    if(callee==='test'&&n.arguments[0]?.getText(a)==='name'){
     let p=n.parent;while(p&&!ts.isVariableDeclaration(p)&&!ts.isFunctionDeclaration(p))p=p.parent;
     assert.ok(p&&['pgTest','pgBrowserTest','browserTest'].includes(p.name.getText(a)),'Unreviewed forwarding wrapper '+file+':'+(a.getLineAndCharacterOfPosition(n.getStart(a)).line+1));return;
    }
    const names=[...parents,title(n.arguments[0],bindings)],fn=n.arguments.find(x=>ts.isArrowFunction(x)||ts.isFunctionExpression(x));assert.ok(fn,'Missing callback');
    out.push({file,names,line:a.getLineAndCharacterOfPosition(n.getStart(a)).line+1});
    const child=new Map(contexts),values=new Map(bindings);for(const parameter of fn.parameters)if(ts.isIdentifier(parameter.name)){child.set(parameter.name.text,false);values.delete(parameter.name.text);}
    if(fn.parameters[0]&&ts.isIdentifier(fn.parameters[0].name))child.set(fn.parameters[0].name.text,true);
    walk(fn.body,names,values,child);return;
   }
  }
  if(ts.isArrowFunction(n)||ts.isFunctionExpression(n)||ts.isFunctionDeclaration(n)){
   const child=new Map(contexts),values=new Map(bindings);for(const parameter of n.parameters)if(ts.isIdentifier(parameter.name)){child.set(parameter.name.text,false);values.delete(parameter.name.text);}
   if(n.body)walk(n.body,parents,values,child);return;
  }
  ts.forEachChild(n,x=>walk(x,parents,bindings,contexts));
 }
 walk(a);const ids=out.map(e=>JSON.stringify([e.file,...e.names]));assert.equal(new Set(ids).size,ids.length,'Ambiguous source');return out;
}
function audit(config,root){
 const m=JSON.parse(fs.readFileSync(config,'utf8'));assert.equal(m.version,1);root=fs.realpathSync(root||m.root);
 const files=fs.readdirSync(path.join(root,'test')).filter(n=>n.endsWith('.test.js')).map(n=>'test/'+n).sort();assert.deepEqual(files,Object.keys(m.files).sort(),'Roster drift');
 const actual=[];for(const file of files){const source=fs.readFileSync(path.join(root,file),'utf8');assert.equal(crypto.createHash('sha256').update(source).digest('hex'),m.files[file],'Source drift');actual.push(...registrations(source,file).map(e=>JSON.stringify([file,...e.names])));}
 const expected=m.entries.map(e=>JSON.stringify([e.file,...e.names]));assert.equal(new Set(expected).size,expected.length,'Ambiguous manifest');assert.deepEqual(actual.sort(),expected.sort(),'Unknown or unmatched source case');return m;
}
module.exports={audit,registrations};if(require.main===module)audit(process.argv[2],process.env.ALNAWAA_NON_BROWSER_ROOT);
