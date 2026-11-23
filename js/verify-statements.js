/* js/verify-statements.js: posting verification, delete confirmation, credit control, supplier and customer statements */
(function(){
  var $=function(id){return document.getElementById(id)};
  var verifyDone=null,verifySelf=null,deleteDone=null;

  /* Posting: asks for a username and password. The action runs only after the credentials match a user. */
  function openVerify(onOk,label,selfEmail){
    verifyDone=onOk;verifySelf=selfEmail||null;
    $('ncVerSub').textContent='Enter your username and password to '+(label||'continue')+'.';
    $('ncVerUser').value=(($('uname')&&$('uname').textContent)||'').trim();
    $('ncVerPass').value='';$('ncVerErr').textContent='';$('ncVerOk').disabled=false;
    $('ncVerify').hidden=false;
    ($('ncVerUser').value?$('ncVerPass'):$('ncVerUser')).focus();
  }
  function closeVerify(){$('ncVerify').hidden=true;verifyDone=null;verifySelf=null;$('ncVerPass').value=''}
  $('ncVerifyForm').addEventListener('submit',async function(e){
    e.preventDefault();
    var done=verifyDone;if(!done)return;
    var btn=$('ncVerOk');btn.disabled=true;$('ncVerErr').textContent='';
    var found=null;
    try{found=await window.ncFindLogin($('ncVerUser').value,$('ncVerPass').value)}catch(err){found=null}
    btn.disabled=false;
    if(!found){$('ncVerErr').textContent='Username or password is incorrect.';$('ncVerPass').select();return}
    if(verifySelf&&String(found).toLowerCase()!==String(verifySelf).toLowerCase()){$('ncVerErr').textContent='Enter your own username and password to sell below minimum price.';$('ncVerPass').select();return}
    closeVerify();done();
  });
  $('ncVerClose').onclick=closeVerify;
  $('ncVerify').addEventListener('mousedown',function(e){if(e.target===this)closeVerify()});

  /* Deleting: a Confirm / Cancel dialog. Nothing is removed until Confirm is pressed. */
  function openDelete(message,onOk,title){
    deleteDone=onOk;
    $('ncDelTitle').textContent=title||'Delete Transaction';
    $('ncDelText').textContent=message||'Are you sure you want to delete this record? This action cannot be undone.';
    $('ncDelete').hidden=false;
    $('ncDelCancel').focus();
  }
  function closeDelete(){$('ncDelete').hidden=true;deleteDone=null}
  $('ncDelOk').onclick=function(){var done=deleteDone;closeDelete();if(done)done()};
  $('ncDelCancel').onclick=closeDelete;
  $('ncDelete').addEventListener('mousedown',function(e){if(e.target===this)closeDelete()});

  document.addEventListener('keydown',function(e){
    if(e.key!=='Escape')return;
    if(!$('ncDelete').hidden){closeDelete();return}
    if(!$('ncVerify').hidden)closeVerify();
  });
  window.ncVerify=openVerify;
  window.ncConfirmDelete=openDelete;
})();

  /* ---------- Credit control: payment terms and credit limit ----------
     A customer or supplier that is past its payment terms cannot be posted to, and neither can an invoice that takes the balance over the credit limit. A limit of 0 means no limit is set.
     Payments are applied to the newest invoices first, as the ageing does, so only what is left after the invoices not yet due counts as overdue. Opening balances have no due date and do not count as overdue. */
  (function creditControl(){
    function ld(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
    function cents(x){return Math.round((+x||0)*100)}
    function pad(n){return ('0'+n).slice(-2)}
    function termDays(t){var m=/(\d+)\s*day/i.exec(String(t||''));return m?+m[1]:0}
    function dueOf(date,days){var p=String(date||'').split('-');if(p.length!==3)return '';var d=new Date(+p[0],+p[1]-1,+p[2]+days);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
    function money(v){return 'KSh '+(Number(v)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    /* kind 'cust' or 'sup'. amount is the invoice total. onCredit says whether a customer invoice is on credit (its pay term has days); a cash invoice adds nothing to the balance. Returns the reason it cannot be posted, or ''. */
    window.ncCreditCheck=function(kind,acct,amount,onCredit){
      var isCust=kind==='cust',today=window.ncLedger.today(),amt=+amount||0;
      var add=isCust?(onCredit?amt:0):amt;
      var id=String(acct||'').trim().toUpperCase();
      var list=isCust?(window.ncCustomers?window.ncCustomers():[]):(window.ncSuppliers?window.ncSuppliers():[]);
      var party=list.filter(function(x){return String(x.id||'').toUpperCase()===id})[0];
      if(!id||!party)return '';
      var total=window.ncActualBalance(isCust,party.id),notDue=0;
      var opening=isCust?Number(party.bal||0):Number(party.balance||0);
      if(isCust){
        ld('nc_cash_invoices').concat(ld('nc_sales_invoices')).forEach(function(x){
          if(!x.batched||String(x.acct||'').toUpperCase()!==id)return;
          var bal=window.ncInvoiceUnpaid?(+window.ncInvoiceUnpaid(x)||0):0,days=termDays(x.payTerm);
          if(bal>0&&days>0&&dueOf(x.date,days)>=today)notDue+=bal;
        });
      }else{
        window.ncOpenInvoices('sup',id).forEach(function(o){
          var rec=ld('nc_supplier_invoices_v2').filter(function(x){return String(x.no)===String(o.no)&&String(x.acct||'').toUpperCase()===id})[0];
          var pd=rec&&rec.payDue?String(rec.payDue):'';
          if(!pd||pd>=today)notDue+=o.balance;
        });
      }
      var overdue=Math.max(0,total-opening-notDue);
      if(cents(overdue)>0)return isCust
        ?'Payment terms exceeded: '+party.name+' has '+money(overdue)+' past its payment terms. Clear the overdue balance before posting.'
        :'Payment terms exceeded: invoices from '+party.name+' have '+money(overdue)+' past their pay due date. Settle them before posting.';
      var limit=Number(isCust?party.limit:party.credit)||0;
      /* A limit of 0 allows no credit: every invoice on credit is refused until a limit is set. */
      if(add>0&&limit<=0)return isCust
        ?'No credit limit for '+party.name+', so credit invoices are blocked. Set a credit limit in Customer Setup.'
        :'No credit limit for '+party.name+', so supplier invoices are blocked. Set a credit limit in Supplier Setup.';
      if(limit>0&&cents(total+add)>cents(limit))return 'Credit limit exceeded for '+party.name+': the balance would be '+money(total+add)+' against a limit of '+money(limit)+'.';
      return '';
    };
  })();

/* ===== Supplier Statements and Customer Statements ===== */
(function statements(){
  var $s=function(id){return document.getElementById(id)};
  var esc=function(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
  function ld(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
  function cents(x){return Math.round((+x||0)*100)}
  function money(c){var a=Math.abs(c),s=String(Math.floor(a/100)).replace(/\B(?=(\d{3})+(?!\d))/g,','),f=('0'+(a%100)).slice(-2);return (c<0?'-':'')+s+'.'+f}
  function pad(n){return ('0'+n).slice(-2)}
  function todayIso(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
  function stampNow(){var d=new Date();return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear()+' '+pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds())}
  function isoDmy(iso){var p=String(iso||'').split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:''}
  function isoSlash(iso){var p=String(iso||'').split('-');return p.length===3?p[0]+'/'+p[1]+'/'+p[2]:''}
  function monthNo(iso){var p=String(iso).split('-');return (+p[0])*12+(+p[1])-1}
  function companyName(){try{return (window.ncCompany&&window.ncCompany.get().name)||''}catch(e){return ''}}
  function supList(){return (window.ncSuppliers&&window.ncSuppliers())||[]}
  function custList(){return (window.ncCustomers&&window.ncCustomers())||[]}

  /* Posted movements only.
     Supplier: invoices raise the balance (CREDIT), payments lower it (DEBIT).
     Customer: invoices raise it (DEBIT), receipts lower it (CREDIT). Cash invoices also show the cash tendered (CSH). */
  function supplierRows(){
    var out=[];
    (window.ncSupplierInvoices?window.ncSupplierInvoices():ld('nc_supplier_invoices_v2')).forEach(function(r){
      if(!r.bch)return;var a=cents(r.amount);
      out.push({acct:String(r.acct),date:String(r.date||''),kind:0,type:'INV',ref:r.ref||'',desc:r.no||'',dr:0,cr:a,gross:a});
    });
    (window.ncSupplierPayments?window.ncSupplierPayments():ld('nc_supplier_payments')).forEach(function(r){
      if(!r.bch)return;
      out.push({acct:String(r.acct),date:String(r.date||''),kind:1,type:'PAY',ref:r.ref||r.no||'',desc:r.note||r.ref||r.no||'',dr:cents(r.amount),cr:0,gross:0});
    });
    ld('nc_goods_returned').forEach(function(r){
      if(!r.bch)return;
      out.push({acct:String(r.acct),date:String(r.date||''),kind:1,type:'GRT',ref:r.no||'',desc:'Goods returned',dr:cents(r.amount),cr:0,gross:0});
    });
    return out;
  }
  function customerRows(){
    var out=[];
    function inv(r){var a=cents(r.amount);out.push({acct:String(r.acct),date:String(r.date||''),kind:0,type:'INV',ref:r.acctRef||'',desc:r.no||'',dr:a,cr:0,gross:a});return a}
    ld('nc_sales_invoices').forEach(function(r){if(r.batched)inv(r)});
    ld('nc_cash_invoices').forEach(function(r){
      if(!r.batched)return;
      var a=inv(r),t=Math.min(cents(r.tendered),a);
      if(t>0)out.push({acct:String(r.acct),date:String(r.date||''),kind:2,type:'CSH',ref:r.no||'',desc:'Cash tendered',dr:0,cr:t,gross:0});
    });
    (window.ncCustomerReceipts?window.ncCustomerReceipts():ld('nc_customer_receipts')).forEach(function(r){
      if(!r.bch)return;
      out.push({acct:String(r.acct),date:String(r.date||''),kind:1,type:'RCP',ref:r.ref||r.no||'',desc:r.note||r.ref||r.no||'',dr:0,cr:cents(r.amount),gross:0});
    });
    ld('nc_credit_notes').forEach(function(r){
      if(!r.bch)return;
      out.push({acct:String(r.acct),date:String(r.date||''),kind:1,type:'CRN',ref:r.no||'',desc:'Credit note',dr:0,cr:cents(r.amount),gross:0});
    });
    return out;
  }
  function delta(e,isCust){return isCust?e.dr-e.cr:e.cr-e.dr}
  /* Actual balance: the stored opening balance plus every posted movement, read from the same rows the statements use.
     asOf (YYYY-MM-DD) limits the movements to that date and earlier. */
  /* True when a customer or supplier already has any saved transaction (posted or still a draft), so it must not be deleted. */
  window.ncHasActivity=function(isCust,acct){
    var id=String(acct);
    function rowsOf(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return[]}}
    var stores=isCust?['nc_sales_invoices','nc_cash_invoices','nc_customer_receipts','nc_credit_notes']:['nc_supplier_invoices_v2','nc_supplier_payments','nc_goods_returned'];
    if(stores.some(function(k){return rowsOf(k).some(function(r){return String(r.acct)===id})}))return true;
    if(isCust&&rowsOf('nc_quotations').some(function(r){return String(r.customerId)===id}))return true;
    var al={};try{al=JSON.parse(localStorage.getItem('nc_allocations'))||{}}catch(e){al={}}
    var pre=(isCust?'cust:':'sup:')+id.toUpperCase()+':';
    return Object.keys(al).some(function(k){return k.indexOf(pre)===0&&Number(al[k])>0});
  };
  window.ncActualBalance=function(isCust,acct,asOf){
    var id=String(acct),list=isCust?custList():supList();
    var acc=list.filter(function(x){return String(x.id)===id})[0];
    var c=cents(acc?(isCust?acc.bal:acc.balance):0);
    (isCust?customerRows():supplierRows()).forEach(function(e){
      if(e.acct===id&&(!asOf||e.date<=asOf))c+=delta(e,isCust);
    });
    return c/100;
  };

  /* Ageing: invoices dated in the end month and the two months before it fill the first three boxes,
     newest first, capped at the total due. The 3 MONTHS box takes whatever is left. */
  function ageing(total,gross){
    var cap=total,b=[0,0,0],i;
    for(i=0;i<3;i++){b[i]=Math.max(0,Math.min(gross[i],cap));cap-=b[i]}
    return [b[0],b[1],b[2],total-b[0]-b[1]-b[2]];
  }
  function statementFor(rows,acct,opening,start,end,isCust){
    var bf=opening,total=opening,inRange=[],gross=[0,0,0];
    rows.forEach(function(e,i){
      if(e.acct!==acct||!e.date||e.date>end)return;
      e._seq=i;
      var d=delta(e,isCust);
      total+=d;
      if(e.date<start)bf+=d;else inRange.push(e);
      if(e.type==='INV'){var off=monthNo(end)-monthNo(e.date);if(off>=0&&off<3)gross[off]+=e.gross}
    });
    inRange.sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:(a.kind-b.kind)||(a._seq-b._seq)});
    var bal=bf;
    var lines=inRange.map(function(e){bal+=delta(e,isCust);return {date:e.date,type:e.type,ref:e.ref,desc:e.desc,dr:e.dr,cr:e.cr,bal:bal}});
    return {bf:bf,lines:lines,total:total,boxes:ageing(total,gross)};
  }
  function groupRows(rows){var g={};rows.forEach(function(e){(g[e.acct]=g[e.acct]||[]).push(e)});return g}
  function balanceAt(g,acct,opening,end,isCust){
    var t=opening;(g[acct]||[]).forEach(function(e){if(e.date&&e.date<=end)t+=delta(e,isCust)});return t;
  }

  function sheetHtml(o){
    var st=o.st,bf=st.bf;
    var dr0=o.isCust?Math.max(bf,0):Math.max(-bf,0),cr0=o.isCust?Math.max(-bf,0):Math.max(bf,0);
    var lab=['CURRENT MONTH','1 MONTH','2 MONTHS','3 MONTHS'];
    var h="<div class='st-sheet'>"+
      (o.reg===false?'':"<div class='st-co'>"+esc(companyName())+"</div>")+
      "<div class='st-title'>"+o.title+"</div>"+
      "<div class='st-acct'>Account No: "+esc(o.acct)+"</div>"+
      "<div class='st-name'>"+esc(o.name)+"</div>"+
      "<div class='st-period'>Period : "+isoSlash(o.start)+" to "+isoSlash(o.end)+"</div>"+
      "<table class='st-tbl'><thead><tr><th>DATE</th><th>TYPE</th><th>REFERENCE</th><th>DESCRIPTION</th><th class='r'>DEBIT</th><th class='r'>CREDIT</th><th class='r'>RUNNING BALANCE</th></tr></thead><tbody>"+
      "<tr><td>"+isoDmy(o.start)+"</td><td>B/F</td><td>B/F</td><td>Balance Brought Forward</td><td class='r'>"+money(dr0)+"</td><td class='r'>"+money(cr0)+"</td><td class='r'>"+money(bf)+"</td></tr>";
    st.lines.forEach(function(r){
      h+="<tr><td>"+isoDmy(r.date)+"</td><td>"+r.type+"</td><td>"+esc(r.ref)+"</td><td>"+esc(r.desc)+"</td><td class='r'>"+money(r.dr)+"</td><td class='r'>"+money(r.cr)+"</td><td class='r'>"+money(r.bal)+"</td></tr>";
    });
    if(!st.lines.length)h+="<tr><td colspan='7' class='st-empty'>No posted transactions in this period.</td></tr>";
    h+="</tbody></table><div class='st-due'><span>TOTAL DUE:</span><span>"+money(st.total)+"</span></div>"+
      "<div class='st-age'>"+st.boxes.map(function(v,i){return "<div><b>"+lab[i]+"</b><span>"+money(v)+"</span></div>"}).join('')+"</div>"+
      "<div class='st-stamp'>"+stampNow()+"</div></div>";
    return h;
  }

  /* Shared account picker (Supplier List / Customer List) */
  var pick={items:[],shown:[],sel:null,choose:null};
  function closePicker(){$s('stPick').hidden=true}
  function renderPick(){
    var q=$s('stPickQ').value.trim().toUpperCase();
    var items=pick.items.filter(function(x){return !q||x.id.toUpperCase().indexOf(q)>-1||x.name.toUpperCase().indexOf(q)>-1});
    pick.shown=items;
    $s('stPickRows').innerHTML=items.map(function(x){return "<tr data-id='"+esc(x.id)+"'"+(pick.sel===x.id?" class='on'":'')+"><td>"+esc(x.id)+"</td><td>"+esc(x.name)+"</td><td class='r'>"+money(x.bal)+"</td><td class='r'>"+x.n+"</td></tr>"}).join('')||"<tr><td colspan='4' class='st-empty'>No matches.</td></tr>";
    $s('stPickCount').textContent=items.length+' of '+pick.items.length+' shown';
  }
  $s('stPickQ').addEventListener('input',function(){pick.sel=null;renderPick()});
  $s('stPickQ').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();var first=pick.sel||(pick.shown[0]&&pick.shown[0].id);if(first)pick.choose(first)}});
  $s('stPickRows').addEventListener('click',function(e){var tr=e.target.closest('tr[data-id]');if(!tr)return;pick.sel=tr.getAttribute('data-id');renderPick()});
  $s('stPickRows').addEventListener('dblclick',function(e){var tr=e.target.closest('tr[data-id]');if(tr)pick.choose(tr.getAttribute('data-id'))});
  $s('stPickSel').addEventListener('click',function(){if(!pick.sel){$s('stPickCount').textContent='Select a row first.';return}pick.choose(pick.sel)});
  $s('stPickCancel').addEventListener('click',closePicker);
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$s('stPick').hidden)closePicker()});

  function mount(o){
    var P=o.prefix,el=function(s){return $s(P+s)};
    function resolve(text){
      var t=String(text||'').trim().toUpperCase();if(!t)return null;
      var list=o.list(),i;
      for(i=0;i<list.length;i++){if(String(list[i].id).toUpperCase()===t)return list[i]}
      for(i=0;i<list.length;i++){if(String(list[i].name||'').toUpperCase()===t)return list[i]}
      return null;
    }
    function setErr(m){el('Err').textContent=m||''}
    function apply(){
      var hit=resolve(el('Acct').value),from=el('From').value,to=el('To').value;
      if(!hit){setErr(o.label+' not found. Press Enter in the '+o.label.toLowerCase()+' box to open the list.');return}
      if(!from||!to){setErr('Enter both the start and end dates.');return}
      if(from>to){setErr('The start date is after the end date.');return}
      setErr('');
      var acct=String(hit.id),opening=o.opening(hit),st=statementFor(o.rows(),acct,opening,from,to,o.isCust);
      el('Sheet').innerHTML=sheetHtml({st:st,isCust:o.isCust,title:o.title,acct:acct,name:String(hit.name||'').toUpperCase(),start:from,end:to,reg:o.isCust?Number(hit.reg)===1:true});
    }
    function openPicker(filter){
      var end=el('To').value||todayIso(),g=groupRows(o.rows()),st=el('Status').value,
          list=o.list().filter(function(x){var b=!!(x.blk||x.blocked);return st==='all'||(st==='blocked'?b:!b)});
      pick.items=list.map(function(x){var id=String(x.id);return {id:id,name:String(x.name||''),bal:balanceAt(g,id,o.opening(x),end,o.isCust),n:(g[id]||[]).length}})
        .sort(function(a,b){return a.id<b.id?-1:a.id>b.id?1:0});
      pick.sel=null;
      pick.choose=function(id){closePicker();el('Acct').value=id;el('Acct').focus()};
      $s('stPickT').textContent=o.pickTitle;
      $s('stPickQ').value=filter||'';
      renderPick();
      $s('stPick').hidden=false;
      $s('stPickQ').focus();
    }
    el('Find').addEventListener('click',function(){openPicker(el('Acct').value.trim())});
    el('Acct').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();openPicker(el('Acct').value.trim())}});
    el('From').addEventListener('keydown',function(e){if(e.key==='Enter')apply()});
    el('To').addEventListener('keydown',function(e){if(e.key==='Enter')apply()});
    el('Apply').addEventListener('click',apply);
    el('Print').addEventListener('click',function(){
      if(!el('Sheet').querySelector('.st-sheet')){setErr('Apply a statement before printing.');return}
      var done=function(){document.body.classList.remove('st-printing','nc-plain');window.removeEventListener('afterprint',done)};
      window.addEventListener('afterprint',done);
      document.body.classList.add('st-printing');
      document.body.classList.toggle('nc-plain',!el('Sheet').querySelector('.st-co'));
      window.print();
    });
    return function open(){
      /* Each visit starts clear: the previous customer or supplier is not shown again. Dates are kept. */
      closePicker();
      el('Acct').value='';
      setErr('');
      el('Sheet').innerHTML="<div class='st-empty'>Choose a "+o.label.toLowerCase()+" and press Apply to view the statement.</div>";
      if(!el('From').value)el('From').value=new Date().getFullYear()+'-01-01';
      if(!el('To').value)el('To').value=todayIso();
    };
  }

  window.supplierStatementOpen=mount({prefix:'ss',isCust:false,label:'Supplier',pickTitle:'Supplier List',title:'SUPPLIER STATEMENTS',
    rows:supplierRows,list:supList,opening:function(x){return cents(x.balance)}});
  window.customerStatementOpen=mount({prefix:'cs',isCust:true,label:'Customer',pickTitle:'Customer List',title:'CUSTOMER STATEMENTS',
    rows:customerRows,list:custList,opening:function(x){return cents(x.bal)}});
})();
