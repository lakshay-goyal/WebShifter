/* Only the embedding catalog may control this preview. Never persist these values. */
const allowed=new Set(['--ss-color-action','--ss-color-on-action','--ss-color-text','--ss-color-surface','--ss-color-canvas','--ss-color-border','--ss-color-focus','--ss-font-body','--ss-font-heading','--ss-type-body','--ss-radius-control','--ss-radius-card','--ss-layout-gap','--ss-border-thin','--ss-control-height']);
let prior=[];
window.addEventListener('message',event=>{
 if(window.parent===window||event.source!==window.parent)return;
 if(location.origin!=='null'&&event.origin!==location.origin)return;
 const data=event.data;if(!data||data.type!=='ss-preview-theme')return;
 const root=document.documentElement;
 if(typeof data.brand==='string'&&/^[a-z0-9-]+$/.test(data.brand))root.dataset.brand=data.brand;
 if(['light','dark'].includes(data.mode))root.dataset.mode=data.mode;
 if(['comfortable','compact'].includes(data.density))root.dataset.density=data.density;
 prior.forEach(key=>root.style.removeProperty(key));prior=[];
 if(data.overrides&&typeof data.overrides==='object')Object.entries(data.overrides).forEach(([key,value])=>{if(allowed.has(key)&&typeof value==='string'&&value.length<200&&!/[;{}<>]/.test(value)){root.style.setProperty(key,value);prior.push(key);}});
});
