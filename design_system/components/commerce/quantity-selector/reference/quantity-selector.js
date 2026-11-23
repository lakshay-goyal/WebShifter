document.querySelectorAll('[data-quantity]').forEach(root=>{
if(root.dataset.ssReady)return;root.dataset.ssReady='true';
const input=root.querySelector('input'),minus=root.querySelector('[data-step="-1"]'),plus=root.querySelector('[data-step="1"]');
if(!input)return;
const sync=()=>{
if(input.disabled){if(minus)minus.disabled=true;if(plus)plus.disabled=true;return;}
if(minus)minus.disabled=Number(input.value)<=Number(input.min);
if(plus)plus.disabled=Boolean(input.max)&&Number(input.value)>=Number(input.max);
};
root.querySelectorAll('[data-step]').forEach(button=>button.addEventListener('click',()=>{
if(input.disabled)return;
if(!input.checkValidity()){input.reportValidity();return;}
if(button.dataset.step==='1')input.stepUp();else input.stepDown();
input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
}));
input.addEventListener('input',sync);sync();
});
