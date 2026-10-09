const wizardPages=['matrix','chip','download'];
const matrixConfig=document.querySelector('.matrix-config');
matrixConfig.append($('matrixSettings'));
document.querySelector('.split-config-panel').append($('splitGroupSummary'));
function showWizardPage(name,{focus=false}={}){
  if(!wizardPages.includes(name))return;
  for(const id of wizardPages){
    const active=id===name,tab=$('stepTab-'+id),panel=$('page-'+id);
    tab.classList.toggle('active',active);tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;panel.hidden=!active;
  }
  if(focus)$('stepTab-'+name).focus();
  window.scrollTo({top:0,behavior:'smooth'});
}
for(const id of wizardPages){
  const tab=$('stepTab-'+id);
  tab.addEventListener('click',()=>showWizardPage(id));
  tab.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();
    const current=wizardPages.indexOf(id),next=event.key==='Home'?0:event.key==='End'?wizardPages.length-1:(current+(event.key==='ArrowRight'?1:-1)+wizardPages.length)%wizardPages.length;
    showWizardPage(wizardPages[next],{focus:true});
  });
}
