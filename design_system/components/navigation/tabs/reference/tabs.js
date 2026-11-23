document.querySelectorAll('[data-tabs]').forEach(root=>{
if(root.dataset.ssReady)return;
const list=root.querySelector('.ss-tabs-list,.ss-tab-list');if(!list)return;
const tabs=[...list.querySelectorAll('button')];if(!tabs.length)return;
root.dataset.ssReady='true';
list.setAttribute('role','tablist');
const panels=tabs.map(tab=>{const id=tab.getAttribute('aria-controls');return id?root.querySelector('#'+CSS.escape(id)):null;});
const activate=tab=>{tabs.forEach((t,i)=>{const selected=t===tab;t.setAttribute('aria-selected',String(selected));t.tabIndex=selected?0:-1;if(panels[i])panels[i].hidden=!selected;});};
tabs.forEach((tab,i)=>{tab.setAttribute('role','tab');if(panels[i]){panels[i].setAttribute('role','tabpanel');panels[i].tabIndex=0;}
tab.addEventListener('click',()=>activate(tab));
tab.addEventListener('keydown',event=>{let next=i;if(event.key==='ArrowRight')next=(i+1)%tabs.length;else if(event.key==='ArrowLeft')next=(i-1+tabs.length)%tabs.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=tabs.length-1;else return;event.preventDefault();tabs[next].focus();});});
activate(tabs[0]);
});
