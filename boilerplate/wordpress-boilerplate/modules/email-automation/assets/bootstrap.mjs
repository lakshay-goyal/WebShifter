import { mountEmailEditor } from './ui.mjs';
const root=document.getElementById('agency-email-editor');
if(root)mountEmailEditor(root,JSON.parse(document.getElementById('agency-email-initial').textContent),root.dataset.endpoint);
