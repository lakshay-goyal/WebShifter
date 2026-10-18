/* Reference wiring: #scale mirrors its value into #scale-value; variant demos opt in with data-range-output. */
const scale=document.getElementById('scale');
if(scale&&document.getElementById('scale-value')){scale.addEventListener('input',()=>{document.getElementById('scale-value').value=scale.value+'%';});}
document.querySelectorAll('[data-range-output]').forEach(input=>{const output=document.getElementById(input.getAttribute('data-range-output'));if(output)input.addEventListener('input',()=>{output.value=input.value+'%';});});
