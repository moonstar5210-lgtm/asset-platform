(function(){
 const modal=document.getElementById('assetAddModal');
 const open=document.getElementById('openAssetAdd');
 const close=document.getElementById('closeAssetAdd');
 if(!modal||!open||!close)return;
 const hide=()=>modal.classList.remove('open');
 open.addEventListener('click',()=>modal.classList.add('open'));
 close.addEventListener('click',hide);
 modal.addEventListener('click',e=>{if(e.target===modal)hide()});
 document.getElementById('assetForm').addEventListener('submit',()=>{setTimeout(hide,80)});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
})();
