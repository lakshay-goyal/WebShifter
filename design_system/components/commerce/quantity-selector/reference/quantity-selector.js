document.querySelectorAll('[data-quantity]').forEach(root=>{
const input=root.querySelector('input'),minus=root.querySelector('[data-step="-1"]'),plus=root.querySelector('[data-step="1"]');
const sync=()=>{minus.disabled=Number(input.value)<=Number(input.min);plus.disabled=Boolean(input.max)&&Number(input.value)>=Number(input.max);};
root.querySelectorAll('[data-step]').forEach(button=>button.addEventListener('click',()=>{if(!input.checkValidity()){input.reportValidity();return;}if(button.dataset.step==='1')input.stepUp();else input.stepDown();input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}));
input.addEventListener('input',sync);sync();
});
