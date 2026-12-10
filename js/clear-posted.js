/* js/clear-posted.js: Clear Posted Records (Admin Mgr). Removes posted documents and posted inventory journal lines after a confirm and the signed-in user's own password. Drafts, items, suppliers, customers, company details and users are kept. */
(function(){
  var $=function(id){return document.getElementById(id)};
  var SESSION_KEY='login_demo_session';
  var DOCS=[
    ['nc_supplier_invoices_v2','Supplier invoices'],
    ['nc_sales_invoices','Sales invoices'],
    ['nc_cash_invoices','Cash invoices'],
    ['nc_quotations','Quotations'],
    ['nc_credit_notes','Credit notes'],
    ['nc_goods_returned','Goods returned'],
    ['nc_supplier_payments','Supplier payments'],
    ['nc_customer_receipts','Customer receipts'],
    ['nc_expenses','Expenses']
  ];
  var JKEY='nc_inventory_journals';
  var JLABEL='Inventory journal lines';
  var ALL=DOCS.map(function(d){return d[0]}).concat([JKEY]);

  function read(k){var raw=localStorage.getItem(k);if(raw===null)return [];try{var v=JSON.parse(raw);return Array.isArray(v)?v:null}catch(e){return null}}
  function session(){try{return JSON.parse(localStorage.getItem(SESSION_KEY))||{}}catch(e){return{}}}
  function posted(r){return !!(r&&(r.bch||r.batched||r.posted))}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function msg(t){$('clrMsg').textContent=t||''}

  // What a clear would remove. Returns null when any stored list cannot be read, so nothing is touched.
  function plan(){
    var data={},bad=false;
    ALL.forEach(function(k){data[k]=read(k);if(data[k]===null)bad=true});
    if(bad)return null;
    var nums={},keep={},counts={},total=0;
    DOCS.forEach(function(d){
      var k=d[0];
      keep[k]=data[k].filter(function(r){return !posted(r)});
      counts[k]=data[k].length-keep[k].length;
      data[k].forEach(function(r){if(posted(r)&&r.no!=null)nums[String(r.no)]=true});
    });
    // Journal lines that are posted, or that point at a removed document, go too.
    keep[JKEY]=data[JKEY].filter(function(j){return !posted(j)&&!(j.ref&&nums[String(j.ref)])});
    counts[JKEY]=data[JKEY].length-keep[JKEY].length;
    ALL.forEach(function(k){total+=counts[k]});
    return {keep:keep,counts:counts,total:total};
  }

  function render(){
    var p=plan(),body=$('clrBody'),btn=$('clrBtn');
    var done=sessionStorage.getItem('nc_clear_done');
    sessionStorage.removeItem('nc_clear_done');
    if(!p){
      body.innerHTML='<tr><td colspan="2">Some saved data cannot be read, so nothing can be cleared safely.</td></tr>';
      btn.disabled=true;msg('');return;
    }
    body.innerHTML=DOCS.concat([[JKEY,JLABEL]]).map(function(d){
      return '<tr><td>'+esc(d[1])+'</td><td>'+p.counts[d[0]]+'</td></tr>';
    }).join('');
    btn.disabled=p.total===0;
    msg(done||(p.total===0?'No posted records to clear.':''));
  }

  function clearNow(){
    var p=plan();
    if(!p){msg('Some saved data cannot be read. Nothing changed.');return}
    if(!p.total){render();return}
    var backup={};
    ALL.concat(['nc_allocations']).forEach(function(k){backup[k]=localStorage.getItem(k)});
    var a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'}));
    a.download='phamatrico-backup-before-posted-clear.json';
    a.click();
    ALL.forEach(function(k){localStorage.setItem(k,JSON.stringify(p.keep[k]))});
    // Receipt and payment allocations come only from posted records, so none can stay.
    localStorage.setItem('nc_allocations','{}');
    sessionStorage.setItem('nc_clear_done','Cleared '+p.total+' posted records. A backup file was downloaded.');
    sessionStorage.setItem('nc_open_view','sec-clear');
    setTimeout(function(){location.reload()},800);
  }

  $('clrBtn').onclick=function(){
    var p=plan();
    if(!p){msg('Some saved data cannot be read. Nothing changed.');return}
    if(!p.total){render();return}
    var self=session().email;
    if(!self){msg('Sign in first.');return}
    var parts=DOCS.concat([[JKEY,JLABEL]]).filter(function(d){return p.counts[d[0]]}).map(function(d){return d[1]+': '+p.counts[d[0]]});
    window.ncConfirmDelete('Remove '+p.total+' posted records ('+parts.join('; ')+'). Drafts, items, suppliers, customers, company details and users are kept. A backup file downloads first. This cannot be undone in the app.',function(){
      window.ncVerify(clearNow,'clear posted records',self);
    },'Clear Posted Records');
  };

  window.ncClearOpen=render;
  // The app may have opened this screen before this script loaded (after a clear, for example).
  if(!$('v-clear').hidden)render();
})();
