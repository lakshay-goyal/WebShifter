document.querySelectorAll('[data-tabs]').forEach(root=>{
const list=root.querySelector('.ss-tab-list'),tabs=[...list.querySelectorAll('button')];
list.setAttribute('role','tablist');
const panels=tabs.map(tab=>root.querySelector('#'+CSS.escape(tab.getAttribute('aria-controls'))));
const activate=tab=>{tabs.forEach((t,i)=>{const selected=t===tab;t.setAttribute('aria-selected',String(selected));t.tabIndex=selected?0:-1;panels[i].hidden=!selected;});};
tabs.forEach((tab,i)=>{tab.setAttribute('role','tab');panels[i].setAttribute('role','tabpanel');panels[i].tabIndex=0;
tab.addEventListener('click',()=>activate(tab));
tab.addEventListener('keydown',event=>{let next=i;if(event.key==='ArrowRight')next=(i+1)%tabs.length;else if(event.key==='ArrowLeft')next=(i-1+tabs.length)%tabs.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=tabs.length-1;else return;event.preventDefault();tabs[next].focus();});});
activate(tabs[0]);
});
