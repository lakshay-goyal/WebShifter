document.querySelectorAll('.ss-disclosure').forEach(disclosure=>{
if(disclosure.tagName!=='DETAILS'||disclosure.dataset.ssReady)return;
disclosure.dataset.ssReady='true';
disclosure.addEventListener('keydown',event=>{if(event.key!=='Escape'||!disclosure.open)return;const summary=disclosure.querySelector('summary');if(!summary)return;event.preventDefault();disclosure.open=false;summary.focus();});
});
