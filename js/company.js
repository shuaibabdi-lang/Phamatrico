/* js/company.js: company profile and logo settings */
(function(){
  var C=window.ncCompany,R=window.ncSalesReps;
  var $i=function(id){return document.getElementById(id)};
  var esc=function(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
  var money=function(v){return Number(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
  var pendingLogo=null,resetLogo=false;
  function defLogo(){var img=document.getElementById('invDefLogo');return img?img.getAttribute('src')||'':''}
  function msg(id,text,bad){var el=$i(id);if(!el)return;el.textContent=text;el.style.color=bad?'#c0392b':''}
  function fillForm(){
    var p=C.get(),inv=p.inv;
    $i('coName').value=p.name||'';$i('coKra').value=p.kra||'';$i('coEmail').value=p.email||'';$i('coPhone').value=p.phone||'';
    $i('coPobox').value=p.pobox||'';$i('coAddress').value=p.address||'';$i('coWeb').value=p.web||'';$i('coClosed').value=p.closedTo||'';var py=p.pay||{};$i('coBank').value=py.bank||'';$i('coAccName').value=py.accName||'';$i('coAccNo').value=py.accNo||'';$i('coPaybill').value=py.paybill||'';$i('coPayAcc').value=py.paybillAcc||'';
    $i('coLogoPrev').src=p.logo||defLogo();
    pendingLogo=null;resetLogo=false;
    $i('ivTitleCash').value=inv.titleCash||'';$i('ivTitleSales').value=inv.titleSales||'';
    $i('ivBatch').checked=!!inv.batch;$i('ivBonus').checked=!!inv.bonus;$i('ivDisc').checked=!!inv.disc;$i('ivVat').checked=!!inv.vat;
    $i('ivDue').checked=!!inv.due;$i('ivRef').checked=!!inv.ref;$i('ivOwed').checked=!!inv.outstanding;$i('ivSigs').checked=!!inv.sigs;
    [0,1,2,3].forEach(function(i){$i('ivTerm'+(i+1)).value=(inv.terms||[])[i]||''});
    [0,1,2,3].forEach(function(i){$i('ivSig'+i).value=(inv.sig||[])[i]||''});
  }
  function collectInv(){
    var p=C.get();
    var t=function(id,def){return $i(id).value.trim()||def};
    p.pay={bank:$i('coBank').value.trim(),accName:$i('coAccName').value.trim(),accNo:$i('coAccNo').value.trim(),paybill:$i('coPaybill').value.trim(),paybillAcc:$i('coPayAcc').value.trim()};
    p.inv={titleCash:t('ivTitleCash',C.DEF.inv.titleCash),titleSales:t('ivTitleSales',C.DEF.inv.titleSales),
      batch:$i('ivBatch').checked,bonus:$i('ivBonus').checked,disc:$i('ivDisc').checked,vat:$i('ivVat').checked,
      due:$i('ivDue').checked,ref:$i('ivRef').checked,outstanding:$i('ivOwed').checked,sigs:$i('ivSigs').checked,
      terms:[0,1,2,3].map(function(i){return $i('ivTerm'+(i+1)).value.trim()}),
      sig:[0,1,2,3].map(function(i){return $i('ivSig'+i).value.trim()||C.DEF.inv.sig[i]})};
    return p;
  }
  $i('coLogoFile').onchange=function(){
    var f=this.files&&this.files[0];if(!f)return;
    var rd=new FileReader();
    rd.onload=function(){
      var im=new Image();
      im.onload=function(){
        var max=320,sc=Math.min(1,max/Math.max(im.width,im.height));
        var cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(im.width*sc));cv.height=Math.max(1,Math.round(im.height*sc));
        var cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);cx.drawImage(im,0,0,cv.width,cv.height);
        pendingLogo=cv.toDataURL('image/png');resetLogo=false;$i('coLogoPrev').src=pendingLogo;
        msg('coMsg','Logo selected. Click Save company details to keep it.');
      };
      im.onerror=function(){msg('coMsg','That file is not an image.',true)};
      im.src=rd.result;
    };
    rd.readAsDataURL(f);
  };
  $i('coLogoReset').onclick=function(){resetLogo=true;pendingLogo=null;$i('coLogoPrev').src=defLogo();$i('coLogoFile').value='';msg('coMsg','The default logo will be used when you save.')};
  $i('coSave').onclick=function(){
    var name=$i('coName').value.trim();
    if(!name){msg('coMsg','Company name is required.',true);return}
    var email=$i('coEmail').value.trim();
    if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){msg('coMsg','Check the email address.',true);return}
    var p=C.get();
    p.name=name;p.kra=$i('coKra').value.trim().toUpperCase();p.email=email;p.phone=$i('coPhone').value.trim();
    p.pobox=$i('coPobox').value.trim();p.address=$i('coAddress').value.trim();p.web=$i('coWeb').value.trim();p.closedTo=$i('coClosed').value||'';
    if(pendingLogo!==null)p.logo=pendingLogo;
    if(resetLogo)p.logo='';
    if(!C.save(p)){msg('coMsg','Could not save. Browser storage may be full, so try a smaller logo.',true);return}
    pendingLogo=null;resetLogo=false;
    C.paint(p);
    msg('coMsg','Company details saved.');
  };
  $i('ivSave').onclick=function(){
    if(!C.save(collectInv())){msg('ivMsg','Could not save. Browser storage may be full.',true);return}
    msg('ivMsg','Invoice appearance saved.');
  };
  $i('ivSample').onclick=function(){
    C.save(collectInv());
    var ok=window.ncPrintSample();
    msg('ivMsg',ok?'Sample opened in the preview. It uses the settings you just saved.':'Could not open the preview.',!ok);
  };
  $i('ivReset').onclick=function(){
    var p=C.get();p.inv=C.clone(C.DEF.inv);C.save(p);fillForm();
    msg('ivMsg','Reset to the default invoice layout.');
  };

  /* Sales representatives page */
  var draft=[];
  function repsLoad(){draft=R.get().map(function(r){return {id:r.id,name:r.name,target:Number(r.target)||0}})}
  function repsRender(){
    $i('rpBody').innerHTML=draft.map(function(r,i){
      var got=R.month(r.name),pct=r.target>0?Math.round(got/r.target*100)+'%':'—';
      return '<tr><td><input type="text" data-i="'+i+'" data-f="name" maxlength="40" value="'+esc(r.name)+'"></td>'+
        '<td><input type="number" min="0" step="1000" data-i="'+i+'" data-f="target" value="'+r.target+'"></td>'+
        '<td class="num">'+money(got)+'</td><td class="num">'+pct+'</td>'+
        '<td><button type="button" class="co-ghost" data-del="'+i+'">Remove</button></td></tr>';
    }).join('')||'<tr><td colspan="5">No sales representatives yet. Add one above.</td></tr>';
  }
  window.ncRepsOpen=function(){repsLoad();repsRender();msg('rpMsg','')};
  $i('rpBody').oninput=function(e){
    var el=e.target,r=draft[+el.dataset.i];
    if(!r||el.dataset.f===undefined)return;
    if(el.dataset.f==='name')r.name=el.value;else r.target=Number(el.value)||0;
  };
  $i('rpBody').onchange=function(){repsRender()};
  $i('rpBody').onclick=function(e){
    var b=e.target.closest('button[data-del]');if(!b)return;
    var r=draft[+b.dataset.del];if(!r)return;
    ncConfirmDelete('Remove '+(r.name||'this representative')+' from the list? Past invoices keep their rep name.',function(){
    draft.splice(+b.dataset.del,1);repsRender();
    msg('rpMsg','Removed. Click Save representatives to keep the change.');},'Remove Representative');
  };
  $i('rpAdd').onclick=function(){
    var name=$i('rpNew').value.trim(),target=Number($i('rpNewTarget').value)||0;
    if(!name){msg('rpMsg','Enter the representative name.',true);return}
    if(draft.some(function(r){return String(r.name).toLowerCase()===name.toLowerCase()})){msg('rpMsg','That name is already in the list.',true);return}
    draft.push({id:'R'+Date.now(),name:name,target:target});
    $i('rpNew').value='';$i('rpNewTarget').value='';
    repsRender();msg('rpMsg','Added. Click Save representatives to keep it.');
  };
  $i('rpSave').onclick=function(){
    var seen={};
    for(var i=0;i<draft.length;i++){
      var r=draft[i];r.name=String(r.name||'').trim();
      if(!r.name){msg('rpMsg','Every representative needs a name.',true);return}
      var k=r.name.toLowerCase();
      if(seen[k]){msg('rpMsg','"'+r.name+'" appears twice.',true);return}
      seen[k]=true;
      if(!(r.target>=0)){msg('rpMsg','Targets cannot be negative.',true);return}
    }
    if(!R.save(draft)){msg('rpMsg','Could not save. Browser storage may be full.',true);return}
    repsLoad();repsRender();msg('rpMsg','Sales representatives saved.');
  };
  fillForm();
  repsLoad();
})();
