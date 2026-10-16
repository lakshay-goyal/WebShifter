document.querySelectorAll('[data-open-dialog]').forEach(trigger=>{
const dialog=document.getElementById(trigger.dataset.openDialog);
trigger.addEventListener('click',()=>{if(!dialog.open){dialog.showModal();}});
dialog.querySelectorAll('[data-close-dialog]').forEach(button=>button.addEventListener('click',()=>dialog.close()));
dialog.addEventListener('close',()=>{if(trigger.isConnected)trigger.focus();});
});
