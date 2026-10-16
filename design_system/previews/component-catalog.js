/* Catalog state is temporary; JSON/CSS source changes remain explicit. */
const {entries,brands}=window.SS_CATALOG;
const root=document.documentElement,frame=document.getElementById('reference-frame');
const search=document.getElementById('catalog-search'),list=document.getElementById('catalog-list');
const controls=['brand','mode','density'].map(id=>document.getElementById(id));
const fonts={system:'system-ui, -apple-system, "Segoe UI", sans-serif',serif:'Georgia, "Times New Roman", serif'};
let selected=entries[0],overrides={};
brands.forEach(brand=>{const option=document.createElement('option');option.value=brand;option.textContent=brand.replaceAll('-',' ');controls[0].append(option);});
const state=()=>({brand:controls[0].value,mode:controls[1].value,density:controls[2].value,overrides});
function send(){if(frame.contentWindow)frame.contentWindow.postMessage({type:'ss-preview-theme',...state()},location.origin==='null'?'*':location.origin);}
function exportCSS(){const s=state();document.getElementById('css-output').value=`/* Load after the system CSS. Preview only; verify all states. */\n:root[data-brand="${s.brand}"][data-mode="${s.mode}"] {\n${Object.entries(overrides).map(([key,value])=>`  ${key}: ${value};`).join('\n')||'  /* No local overrides. */'}\n}`;}
function apply(){const s=state();root.dataset.brand=s.brand;root.dataset.mode=s.mode;root.dataset.density=s.density;Object.entries(overrides).forEach(([k,v])=>root.style.setProperty(k,v));exportCSS();send();}
function hex(value){const rgb=value.match(/[\d.]+/g);return rgb&&rgb.length>=3?'#'+rgb.slice(0,3).map(n=>Math.round(Number(n)).toString(16).padStart(2,'0')).join(''):'#000000';}
function syncInputs(){const style=getComputedStyle(root);document.querySelectorAll('input[data-token]').forEach(input=>{let v=style.getPropertyValue(input.dataset.token).trim();if(input.type==='color')input.value=v.startsWith('#')?v:hex(v);else{let n=parseFloat(v);if(v.endsWith('rem'))n*=parseFloat(style.fontSize);input.value=String(n);document.getElementById(input.id+'-value').value=input.value+'px';}});for(const which of ['body','heading'])document.getElementById(which+'-font').value=style.getPropertyValue('--ss-font-'+which).includes('Georgia')?'serif':'system';}
function reset(){Object.keys(overrides).forEach(k=>root.style.removeProperty(k));overrides={};apply();syncInputs();}
function render(){const q=search.value.toLowerCase().trim();const visible=entries.filter(e=>[e.id,e.title,e.category,e.kind].join(' ').toLowerCase().includes(q));list.replaceChildren();document.getElementById('catalog-count').textContent=`${visible.length} of ${entries.length} references`;const groups=new Map();visible.forEach(e=>{const key=e.kind+' / '+e.category;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(e);});for(const [name,items] of groups){const heading=document.createElement('h2');heading.textContent=name;const ul=document.createElement('ul');for(const e of items){const li=document.createElement('li'),button=document.createElement('button');button.type='button';button.textContent=e.title;button.dataset.id=e.id;if(e.id===selected.id)button.setAttribute('aria-current','true');button.addEventListener('click',()=>select(e));li.append(button);ul.append(li);}list.append(heading,ul);}}
function select(e){selected=e;document.getElementById('preview-title').textContent=e.title;document.getElementById('preview-kind').textContent=e.kind+' / '+e.category;document.getElementById('contract-link').href='../'+e.doc;document.getElementById('source-link').href='../'+e.html;frame.title=e.title+' reference';frame.src='../'+e.html;list.querySelectorAll('button').forEach(b=>{if(b.dataset.id===e.id)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');});}
search.addEventListener('input',render);controls.forEach(c=>c.addEventListener('change',reset));
document.querySelectorAll('input[data-token]').forEach(input=>input.addEventListener('input',()=>{overrides[input.dataset.token]=input.value+(input.dataset.unit||'');apply();if(input.type==='range')document.getElementById(input.id+'-value').value=input.value+'px';}));
for(const which of ['body','heading'])document.getElementById(which+'-font').addEventListener('change',e=>{overrides['--ss-font-'+which]=fonts[e.target.value];apply();});
document.getElementById('reset').addEventListener('click',reset);
document.getElementById('viewport').addEventListener('change',e=>{frame.style.inlineSize=e.target.value;});
frame.addEventListener('load',send);
document.getElementById('copy-css').addEventListener('click',async()=>{const output=document.getElementById('css-output');try{await navigator.clipboard.writeText(output.value);document.getElementById('copy-status').textContent='CSS copied. Save it in the project theme.';}catch{output.focus();output.select();document.getElementById('copy-status').textContent='CSS selected. Use your browser’s copy command.';}});
apply();syncInputs();render();select(selected);
