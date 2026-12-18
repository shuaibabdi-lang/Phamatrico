/* js/documents.js: document layouts: invoice, quotation, credit note, preview, print and PDF */
(function(){
  var DEF={name:'MED-AFRO SUPPLIES LIMITED',kra:'P052537177U',email:'medafrosuppliesltd@gmail.com',phone:'+254759999989',pobox:'',address:'Nairobi, Kenya',web:'',logo:'',pay:{bank:'',accName:'',accNo:'',paybill:'',paybillAcc:'2056749147'},
    inv:{titleCash:'CASH INVOICE',titleSales:'SALES INVOICE',batch:true,bonus:true,disc:true,vat:true,due:true,ref:true,outstanding:true,sigs:true,
      terms:['Goods once sold are not refundable.','{payment}','For any queries, contact us on the above numbers.','Check batch numbers, expiry dates and quantities on delivery. Report shortages or damage within 24 hours.'],
      sig:['Goods removed by','Confirmed by','Delivered by','Received by']}};
  function ld(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
  function clone(o){return JSON.parse(JSON.stringify(o))}
  function getProfile(){
    var saved={};try{saved=JSON.parse(localStorage.getItem('nc_company_profile'))||{}}catch(e){saved={}}
    var p=clone(DEF),k;
    for(k in saved){if(k!=='inv')p[k]=saved[k]}
    if(saved.inv&&typeof saved.inv==='object'){for(k in saved.inv)p.inv[k]=saved.inv[k]}
    if(saved.inv&&Array.isArray(saved.inv.terms)&&saved.inv.terms.length===3)p.inv.terms=p.inv.terms.concat([DEF.inv.terms[3]]);
    if(!p.pay||typeof p.pay!=='object')p.pay=clone(DEF.pay);
    if(p.pay.paybillAcc===undefined)p.pay.paybillAcc=DEF.pay.paybillAcc;
    if(/^med-?afro supplies (ltd|limited)\.?$/i.test(String(p.name||'').trim()))p.name=DEF.name;
    return p;
  }
  function saveProfile(p){try{localStorage.setItem('nc_company_profile',JSON.stringify(p));return true}catch(e){return false}}
  function paint(p){var h=document.querySelector('.co h2');if(h)h.textContent=p.name}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function money(v){return Number(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
  function pad(n){return ('0'+n).slice(-2)}
  function dm(d){var t=String(d||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:(d||'')}
  function termDays(t){var m=/(\d+)\s*day/i.exec(String(t||''));return m?+m[1]:0}
  function plusDays(iso,n){var p=String(iso||'').split('-');if(p.length!==3)return '';var d=new Date(+p[0],+p[1]-1,+p[2]+n);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
  function monYr(v){var m=/^(\d{4})-(\d{2})/.exec(String(v||''));return m?m[2]+'/'+m[1]:String(v||'')}
  function lineTot(l){var base=(+l.price||0)*(+l.qty||0),disc=base*(+l.disc||0)/100,vat=(base-disc)*(+l.vat||0)/100;return {base:base,disc:disc,vat:vat,total:base-disc+vat}}
  /* Unpaid part of one posted invoice. Credit terms (a number of days) with no tendered amount count as unpaid. */
  function unpaid(x){var amt=Number(x.amount||0);var paid=x.tendered==null?(termDays(x.payTerm)>0?0:amt):Number(x.tendered);var al=window.ncAllocApplied?window.ncAllocApplied('cust',x.acct,x.no):0;return Math.max(0,amt-paid-al)}
  window.ncInvoiceUnpaid=unpaid;
  function keyOf(x){return String(x.date||'')+' '+String(x.time||'')}
  /* Customer balance brought forward (stored bal) plus unpaid amounts of all posted cash and sales invoices dated on or before this one. */
  function outstanding(cur){
    var cust=ld('nc_customers').filter(function(c){return c.id===cur.acct})[0];
    var total=cust?Number(cust.bal||0):0;
    var curKey=keyOf(cur),stored=false;
    ld('nc_cash_invoices').concat(ld('nc_sales_invoices')).forEach(function(x){
      if(x.acct!==cur.acct)return;
      if(x.no===cur.no&&x.date===cur.date)stored=true;
      if(keyOf(x)<=curKey)total+=unpaid(x);
    });
    if(!stored)total+=unpaid(cur);
    ld('nc_credit_notes').forEach(function(x){if(x.bch&&x.acct===cur.acct&&keyOf(x)<=curKey)total-=Number(x.amount||0)});
    return total;
  }
  /* A customer is registered when its record says so. Documents for a customer who is not registered leave out company and payment details. */
  function regCust(c){return !!c&&Number(c.reg)===1}
  function plainDoc(r,kind){if(!r||r.sample||kind==='gr')return false;var id=kind==='quote'?r.customerId:r.acct;return !regCust(ld('nc_customers').filter(function(x){return x.id===id})[0])}
  function paySentence(r){var d=termDays(r.payTerm);return d>0?'Payment within '+d+' days from the date of invoice.':'Payment due on delivery.'}
  /* ---- Invoice layout. One markup is used for the preview, the print window and the downloaded file. ---- */
  function defLogoSrc(){var el=document.getElementById('invDefLogo');return el?el.getAttribute('src')||'':''}
  function hm(){var d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())}
  function dmd(d){return dm(d).split('/').join('-')}
  function vv(x){return x==null||x===''?'':esc(x)}
  /* Customer location as printed: county, then town (e.g. Garissa, Masalani). A blank part is left out. */
  function locLine(c){return [c.location,c.town].map(function(x){return String(x==null?'':x).trim()}).filter(Boolean).join(', ')}
  function kv(k,val){return '<div class="kv"><span class="k">'+k+'</span><span class="v">'+val+'</span></div>'}
  function sg(val,label){return '<div class="sg"><em>'+val+'</em><span>'+label+'</span></div>'}
  function invHtml(r,kind,copy){
    var p=getProfile(),inv=p.inv,pay=p.pay||{};
    var cust=ld('nc_customers').filter(function(c){return c.id===r.acct})[0]||{};
    var plain=!regCust(cust)&&!r.sample;
    var days=termDays(r.payTerm);
    var sub=0,disc=0,tax=0,body='';
    (r.items||[]).forEach(function(l){
      var x=lineTot(l);sub+=x.base;disc+=x.disc;tax+=x.vat;
      var batch=l.batch||l.batchNo||l.batchNumber||'';
      var exp=l.expiry||l.expiryDate||l.exp||'';
      var sl='';
      if(inv.batch){
        var bits=[];
        if(batch)bits.push('Batch: '+esc(batch));
        if(exp)bits.push('Exp: '+esc(monYr(exp)));
        bits.push(esc(l.pw||'W'));
        sl='<span class="subline">'+bits.join(' &nbsp;|&nbsp; ')+'</span>';
      }
      var qty=esc(l.qty||0)+(inv.bonus&&Number(l.bonus)>0?'<span class="subline">+ '+esc(l.bonus)+' bonus</span>':'');
      body+='<tr><td class="it"><b>'+esc(l.name||l.desc||l.code||'')+'</b>'+sl+'</td><td>'+qty+'</td><td class="num">'+money(l.price)+'</td><td>'+esc(l.disc||0)+'%</td><td>'+esc(l.vat||0)+'%</td><td class="num tot">'+money(x.total)+'</td></tr>';
    });
    if(!body)body='<tr><td colspan="6">No items</td></tr>';
    var grand=r.amount!=null?Number(r.amount):sub-disc+tax;
    var title=kind==='sales'?(inv.titleSales||DEF.inv.titleSales):(inv.titleCash||DEF.inv.titleCash);
    var tel=[];
    if(p.pobox)tel.push('P.O. BOX: '+esc(p.pobox));
    if(p.phone)tel.push('TEL: '+esc(p.phone));
    var co=[];
    if(tel.length)co.push(tel.join(' &nbsp;&nbsp; '));
    if(p.address)co.push('LOCATION: '+esc(p.address));
    if(p.email)co.push('Email: '+esc(p.email));
    if(p.kra)co.push('PIN No: '+esc(p.kra));
    if(p.web)co.push('Web: '+esc(p.web));
    var logo=p.logo||defLogoSrc();
    var head=plain?'':'<header class="ma-print-head">'+(logo?'<img class="ma-print-logo" src="'+esc(logo)+'" alt="">':'<div></div>')+
      '<div class="ma-print-co"><div class="nm">'+esc(p.name)+'</div>'+co.map(function(x){return '<div>'+x+'</div>'}).join('')+'</div></header>';
    var boxL=kv('Code',vv(r.acct))+kv('Name',vv(r.acctName||cust.name))+kv('Location / Town',vv(locLine(cust)))+kv('Phone',vv(cust.phone))+kv('PIN',vv(cust.pin));
    var boxR=kv('Invoice No.',vv(r.no))+kv('Invoice Date',dmd(r.date))+
      (inv.due?kv('Due Date',dmd(days>0?plusDays(r.date,days):r.date)):'')+
      (inv.ref&&r.acctRef?kv('Reference',vv(r.acctRef)):'')+
      (inv.ref&&(r.salesRep||r.doneBy)?kv('Sales Rep',vv(r.salesRep||r.doneBy)):'')+
      kv('Print Time',hm());
    var sigs=inv.sigs?
      '<section class="ma-print-sign">'+sg(vv(r.salesRep||r.doneBy),'Served By')+
        [0,1,2,3].map(function(i){return sg('',vv((inv.sig||[])[i]||DEF.inv.sig[i]))}).join('')+'</section>'+
      '<section class="ma-print-recv"><div>Received above items in good order and condition. Please sign over company rubber stamp.</div>'+
        '<div class="rl">'+sg('','Name')+sg('','Signature')+sg('','Date')+'</div></section>':'';
    var terms=(inv.terms||[]).filter(function(x){return String(x||'').trim()!==''}).map(function(x){return '<li>'+esc(x).split('{payment}').join(esc(paySentence(r)))+'</li>'}).join('');
    var pr=[['Bank Name',pay.bank],['Acc Name',pay.accName],['Acc No',pay.accNo],['MPESA PAYBILL NO',pay.paybill],['A/C NO',pay.paybillAcc||r.acct]]
      .filter(function(x){return x[0]==='A/C NO'||String(x[1]||'').trim()!==''})
      .map(function(x){return '<div class="pr"><b>'+x[0]+'</b><span>'+vv(x[1])+'</span></div>'}).join('');
    return '<article class="ma-print'+(inv.disc?'':' hide-disc')+(inv.vat?'':' hide-vat')+'">'+
      (plain?'':'<div class="ma-print-wm">'+esc(p.name)+'</div>')+head+
      '<div class="ma-print-title"><span class="t">'+esc(title)+'</span><span class="c">PRINT COPY - '+copy+'</span></div>'+
      '<section class="ma-print-boxes"><div class="ma-print-box">'+boxL+'</div><div class="ma-print-box">'+boxR+'</div></section>'+
      '<table class="ma-print-items"><thead><tr><th style="width:40%">DESCRIPTION</th><th style="width:12%">QTY</th><th style="width:13%">PRICE</th><th style="width:9%">DISC</th><th style="width:9%">VAT</th><th style="width:17%">TOTAL COST</th></tr></thead><tbody>'+body+'</tbody></table>'+
      '<section class="ma-print-foot"><div class="ma-print-terms"><div class="hdr">TERMS AND CONDITIONS OF SALE</div><ol>'+terms+'</ol></div>'+
        '<div class="ma-print-totals"><div><span>SUB TOTAL</span><b>'+money(sub)+'</b></div><div><span>TOTAL DISC</span><b>'+money(disc)+'</b></div>'+
        '<div><span>VAT TOTAL</span><b>'+money(tax)+'</b></div><div class="grand"><span>TOTAL</span><b>'+money(grand)+'</b></div>'+
        (inv.outstanding?'<div class="owed"><span>OUTSTANDING BALANCE</span><b>'+money(outstanding(r))+'</b></div>':'')+'</div></section>'+
      sigs+
      (plain?'':'<section class="ma-print-bottom">'+
        '<div class="ma-print-pay"><div class="hdr">PAYMENT DETAILS</div>'+pr+'</div></section>')+
      '</article>';
  }
  /* ---- Quotation layout, after the proforma reference: company block with logo, customer and quotation boxes, items, totals. Preview and print only. ---- */
  function quoteHtml(r){
    var p=getProfile();
    var cust=ld('nc_customers').filter(function(c){return c.id===r.customerId})[0]||{};
    var plain=!regCust(cust);
    var sub=0,disc=0,vat=0,tot=0,body='';
    (r.items||[]).forEach(function(l){
      var x=lineTot(l);sub+=x.base;disc+=x.disc;vat+=x.vat;tot+=x.total;
      var qty=esc(l.qty||0)+esc(l.pw||'W')+(Number(l.bns)>0?'<span class="subline">+ '+esc(l.bns)+' bonus</span>':'');
      body+='<tr><td><b>'+esc(l.name||l.code||'')+'</b></td><td>'+qty+'</td><td class="r">'+money(l.price)+'</td><td class="r">'+money(l.disc||0)+'</td><td class="r">'+money(l.vat||0)+'</td><td class="r tot">'+money(x.base-x.disc)+'</td></tr>';
    });
    if(!body)body='<tr><td colspan="6">No items</td></tr>';
    var co=[];
    if(p.pobox)co.push('P.O BOX: '+esc(p.pobox));
    if(p.phone)co.push('TEL: '+esc(p.phone));
    if(p.address)co.push(esc(p.address));
    if(p.email)co.push('Email: '+esc(p.email));
    if(p.kra)co.push('PIN No: '+esc(p.kra));
    if(p.web)co.push('Web: '+esc(p.web));
    var logo=p.logo||defLogoSrc();
    var head=plain?'':'<header class="qt-head"><div class="qt-co"><div class="nm">'+esc(p.name)+'</div>'+co.map(function(x){return '<div>'+x+'</div>'}).join('')+'</div>'+
      (logo?'<img class="qt-logo" src="'+esc(logo)+'" alt="">':'<div></div>')+'</header>';
    var cl=[['ADDRESS',cust.location],['PHONE',cust.phone],['TOWN',cust.town],['CONTACT',cust.email]]
      .filter(function(x){return String(x[1]||'').trim()!==''}).map(function(x){return '<div class="qkv"><span class="qk">'+x[0]+' :</span><span>'+esc(x[1])+'</span></div>'}).join('');
    var custBox='<div class="qnm">'+vv(r.customerName||cust.name)+'</div>'+cl;
    var docBox='<div class="qkv"><span class="qk">QUOTATION NUMBER :</span><span>'+vv(r.no)+'</span></div>'+
      '<div class="qkv"><span class="qk">DATE :</span><span>'+dmd(r.date)+'</span></div>'+
      '<div class="qkv"><span class="qk">SALES PERSON :</span><span>'+vv(r.salesRep)+'</span></div>';
    var n=new Date(),stamp=pad(n.getDate())+'/'+pad(n.getMonth()+1)+'/'+n.getFullYear()+' '+pad(n.getHours())+':'+pad(n.getMinutes())+':'+pad(n.getSeconds());
    var foot='<section class="qt-foot"><div class="qt-left"><div class="qt-com"><u><b>Comments:</b></u> '+vv(r.comments)+'</div><div class="qt-prep">Prepared by : <span>'+vv(r.doneBy)+'</span></div></div>'+
      '<div class="qt-totals"><div><span>SUB TOTAL</span><b>'+money(sub)+'</b></div><div><span>TOTAL DISC</span><b>'+money(disc)+'</b></div><div><span>TOTAL VAT</span><b>'+money(vat)+'</b></div><div class="grand"><span>TOTAL</span><b>'+money(tot)+'</b></div></div></section>';
    return '<article class="qt-doc">'+head+'<div class="qt-title">QUOTATION</div>'+
      '<section class="qt-boxes"><div class="qt-cust">'+custBox+'</div><div class="qt-docbox">'+docBox+'</div></section>'+
      '<table class="qt-items"><thead><tr><th style="width:38%">DESCRIPTION</th><th style="width:14%">QTY</th><th class="r" style="width:13%">PRICE</th><th class="r" style="width:11%">DISC (%)</th><th class="r" style="width:9%">VAT</th><th class="r" style="width:15%">TOTAL NET</th></tr></thead><tbody>'+body+'</tbody></table>'+
      foot+'<footer class="qt-stamp">'+stamp+'</footer></article>';
  }
  /* ---- Credit note and goods returned, on the company letterhead. Follows the credit note sample: company block with logo, customer and document boxes, lines, totals, prepared by and the reason. Preview and print only. ---- */
  function noteHtml(r,kind){
    var plain=plainDoc(r,kind);
    var p=getProfile(),isCn=kind==='cn',title=isCn?'CREDIT NOTE':'GOODS RETURNED';
    var cust=ld(isCn?'nc_customers':'nc_suppliers_v2').filter(function(c){return c.id===r.acct})[0]||{};
    var refs=[];(r.items||[]).forEach(function(l){if(l.src&&refs.indexOf(String(l.src))<0)refs.push(String(l.src))});
    var sub=0,vat=0,body='';
    (r.items||[]).forEach(function(l){
      var x=lineTot(l),nett=(+l.price||0)*(1-(+l.disc||0)/100);
      sub+=x.base-x.disc;vat+=x.vat;
      var bits=[];if(l.batch)bits.push('Batch: '+esc(l.batch));if(l.expiry)bits.push('Exp: '+esc(monYr(l.expiry)));
      body+='<tr><td><b>'+esc(l.name||l.code||'')+'</b>'+(bits.length?'<span class="subline">'+bits.join(' &nbsp;|&nbsp; ')+'</span>':'')+'</td>'+
        '<td class="r">'+esc(l.qty||0)+' '+esc(l.pw||'W')+'</td><td class="r">'+money(l.price)+'</td><td class="r">'+money(l.disc||0)+'</td>'+
        '<td class="r">'+money(nett)+'</td><td class="r">'+money(l.vat||0)+'</td><td class="r tot">'+money(x.total)+'</td></tr>';
    });
    if(!body)body='<tr><td colspan="7">No items</td></tr>';
    var co=[];
    if(p.pobox)co.push('P.O BOX: '+esc(p.pobox));
    if(p.phone)co.push('TEL: '+esc(p.phone));
    if(p.address)co.push(esc(p.address));
    if(p.email)co.push('Email: '+esc(p.email));
    if(p.kra)co.push('PIN No: '+esc(p.kra));
    if(p.web)co.push('Web: '+esc(p.web));
    var logo=p.logo||defLogoSrc();
    var head=plain?'':'<header class="qt-head"><div class="qt-co"><div class="nm">'+esc(p.name)+'</div>'+co.map(function(x){return '<div>'+x+'</div>'}).join('')+'</div>'+
      (logo?'<img class="qt-logo" src="'+esc(logo)+'" alt="">':'<div></div>')+'</header>';
    var custBox='<div class="qkv"><span class="qk">A/C :</span><span>'+vv(r.acct)+'</span></div>'+
      '<div class="qkv"><span class="qk">'+(isCn?'CUSTOMER':'SUPPLIER')+' :</span><span>'+vv(r.party||cust.name)+'</span></div>'+
      (locLine(cust)?'<div class="qkv"><span class="qk">LOCATION :</span><span>'+vv(locLine(cust))+'</span></div>':'')+
      (cust.phone?'<div class="qkv"><span class="qk">PHONE :</span><span>'+vv(cust.phone)+'</span></div>':'')+
      (cust.pin?'<div class="qkv"><span class="qk">PIN :</span><span>'+vv(cust.pin)+'</span></div>':'');
    var docBox='<div class="qkv"><span class="qk">'+title+' NO :</span><span><b>'+vv(r.no)+'</b></span></div>'+
      '<div class="qkv"><span class="qk">REFERENCE :</span><span><b>'+vv(refs.join(', '))+'</b></span></div>'+
      '<div class="qkv"><span class="qk">'+title+' DATE :</span><span><b>'+dmd(r.date)+'</b></span></div>';
    var n=new Date(),stamp=pad(n.getDate())+'/'+pad(n.getMonth()+1)+'/'+n.getFullYear()+' '+pad(n.getHours())+':'+pad(n.getMinutes())+':'+pad(n.getSeconds());
    var who=(document.getElementById('uname')||{}).textContent||'';
    var foot='<section class="qt-foot"><div class="qt-left"><div class="qt-com"><u><b>SPECIAL INSTRUCTIONS :</b></u></div>'+
      '<div style="border:1px solid #bbb;padding:6px 8px;min-height:34px;font-size:12px;margin-top:4px">'+vv(r.reason)+'</div>'+
      '<div class="qt-prep">'+title+' PREPARED BY : <span>'+vv(r.doneBy)+'</span></div></div>'+
      '<div class="qt-totals"><div><span>SUB TOTAL</span><b>'+money(sub)+'</b></div><div><span>VAT TOTAL</span><b>'+money(vat)+'</b></div>'+
      '<div><span>EXCISE DUTY</span><b>'+money(0)+'</b></div><div class="grand"><span>TOTAL</span><b>'+money(sub+vat)+'</b></div></div></section>';
    return '<article class="qt-doc cn-doc">'+head+'<div class="qt-title">'+title+'</div>'+
      '<section class="qt-boxes"><div class="qt-cust">'+custBox+'</div><div class="qt-docbox">'+docBox+'</div></section>'+
      '<table class="qt-items cn-items"><thead><tr><th style="width:34%">DESCRIPTION</th><th class="r" style="width:12%">QTY</th><th class="r" style="width:11%">PRICE</th><th class="r" style="width:9%">DISC %</th><th class="r" style="width:11%">NETT</th><th class="r" style="width:9%">VAT %</th><th class="r" style="width:14%">TOTAL VALUE</th></tr></thead><tbody>'+body+'</tbody></table>'+
      foot+'<footer class="qt-stamp">'+stamp+' &nbsp; '+esc(who)+'</footer></article>';
  }
  function docHtml(r,kind,copy){return kind==='quote'?quoteHtml(r):(kind==='cn'||kind==='gr')?noteHtml(r,kind):invHtml(r,kind,copy)}
  /* ---- Pages: the document is split into A4 pages for the preview (210mm) and print (198mm, inside the 6mm print margins). The item header repeats on each page, and "Page i of N" sits at the foot of every page. ---- */
  function docPages(r,kind,copy,printing){
    var holder=document.createElement('div');
    holder.innerHTML=docHtml(r,kind,copy);
    var article=holder.firstElementChild;
    if(!article)return holder.innerHTML;
    var pw=printing?198:210,limit=(printing?272:276)*96/25.4;
    var meas=document.createElement('div');
    meas.style.cssText='position:absolute;left:-20000px;top:0;width:'+pw+'mm;visibility:hidden';
    meas.appendChild(article);
    document.body.appendChild(meas);
    try{
      var table=article.querySelector('table.ma-print-items,table.qt-items');
      var wm=article.querySelector('.ma-print-wm');
      var kids=Array.prototype.slice.call(article.children);
      var idx=table?kids.indexOf(table):kids.length;
      var headKids=kids.slice(0,idx).filter(function(k){return k!==wm});
      var tailKids=table?kids.slice(idx+1):[];
      var rows=table?Array.prototype.slice.call(table.tBodies[0].rows):[];
      var tplTable=table?table.cloneNode(false):null;
      var thead=table&&table.tHead?table.tHead.cloneNode(true):null;
      var pages=[],body=null,tb=null;
      var fits=function(){return body.getBoundingClientRect().height<=limit+0.5};
      var newPage=function(){
        var pg=document.createElement('section');
        pg.className='pg-page'+(printing?' pg-print':'');
        if(wm)pg.appendChild(wm.cloneNode(true));
        body=document.createElement('div');body.className='pg-body';
        pg.appendChild(body);meas.appendChild(pg);pages.push(pg);
      };
      var openTable=function(){
        var t=tplTable.cloneNode(false);
        if(thead)t.appendChild(thead.cloneNode(true));
        tb=document.createElement('tbody');t.appendChild(tb);body.appendChild(t);
      };
      newPage();
      headKids.forEach(function(k){body.appendChild(k)});
      if(table){
        openTable();
        rows.forEach(function(row){
          tb.appendChild(row);
          if(!fits()&&tb.rows.length>1){
            tb.removeChild(row);newPage();openTable();tb.appendChild(row);
          }
        });
      }
      tailKids.forEach(function(k){
        body.appendChild(k);
        if(!fits()&&body.children.length>1){
          body.removeChild(k);newPage();body.appendChild(k);
        }
      });
      var n=pages.length;
      pages.forEach(function(pg,i){
        var num=document.createElement('div');num.className='pg-num';num.textContent='Page '+(i+1)+' of '+n;pg.appendChild(num);
      });
      var shell=article.cloneNode(false);
      shell.innerHTML=pages.map(function(pg){return pg.outerHTML}).join('');
      return shell.outerHTML;
    }finally{
      meas.remove();
    }
  }
  /* ---- PDF invoice. Drawn from the invoice record with standard fonts, so Download always gives a PDF file. ---- */
  var PDF_W=595.28,PDF_H=841.89,PDF_M=17,PDF_CW=PDF_W-2*PDF_M;
  var pdfCanvas=null;
  function pdfWidth(s,size,bold){
    if(!pdfCanvas)pdfCanvas=document.createElement('canvas').getContext('2d');
    pdfCanvas.font=(bold?'bold ':'')+'1000px Arial, Helvetica, sans-serif';
    return pdfCanvas.measureText(String(s==null?'':s)).width*size/1000;
  }
  function pdfText(s){
    var t=String(s==null?'':s).replace(/\s+/g,' '),out='';
    for(var i=0;i<t.length;i++){var c=t.charCodeAt(i);out+=c<256?t.charAt(i):'?'}
    return out.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
  }
  function pdfWrap(s,size,bold,maxW){
    var words=String(s==null?'':s).split(/\s+/).filter(function(w){return w!==''}),lines=[],cur='';
    words.forEach(function(w){
      var t=cur?cur+' '+w:w;
      if(!cur||pdfWidth(t,size,bold)<=maxW){cur=t}else{lines.push(cur);cur=w}
    });
    lines.push(cur);
    return lines;
  }
  function pdfLogo(src){
    return new Promise(function(res){
      if(!src){res(null);return}
      var im=new Image();
      im.onload=function(){
        try{
          var c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
          var g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0);
          var bin=atob(c.toDataURL('image/jpeg',0.92).split(',')[1]),bytes=new Uint8Array(bin.length);
          for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
          res({bytes:bytes,w:c.width,h:c.height});
        }catch(e){res(null)}
      };
      im.onerror=function(){res(null)};
      im.src=src;
    });
  }
  /* Faint company logo printed behind every page. The same pale image is drawn into PDF downloads. */
  var NC_WM_B64='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAM2A4QDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD9U6KKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAopMj1oyPWgBaKTI9aMigBaKT6UhdVGWYD8aAHUVF9pgHWZPzoFzATgTJn60WAlopiyI4yrK30NPoAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAopCwHUgfU0Zz0oAWikyKWgAopMiobi8gtlJkcZ9B1o3Ampkk0cQzJIqj3NY9zq08vyw/u1/U1RZmckuxOfU1ah3Fc3ZNVtI+N5Y+wqu2tqPuQE/U1k0VXIhXNI63JniAD8aP7bl/54L+dZtFPlQXNL+25f8AngtMbWLo/dCL+FUKKOVBcsSX93JndMwz6cVCXdvvOx+pptFVYQYxRRS7aAFjkkiOY3K/St/T7prmAO4AYHBrAzkVpaK2GlX2BFTNaXBPU16KQUtYlhRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFRyTRxDMkgTPqaAJKqajdNbW5ZD8zHap9KU6haAE+eOKydQvPtcgCAhF6Z71UY3Ymys0sjnc7sT65p6XVxGcpMw/GoqK2sSXU1e7TGSrfWn/21c/3ErPopcqAty6peSjG8J/u1VZmY7mJJPc0lFCSWwBRRRTAKKKKACiiigAooooAKKKKAAU+mU7PrxTQmIc5rS0UEySH0FZ6qXIVRknoK3dPtTbQ7WxvbkkfyqZuyHHUtDpS0UVgWFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAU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uTRmi4WHUmaCTnAoHPWi4WDrSEU6igEMxiignNFSUFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFaOkyq2+zlA2vyKzqdG7ROsinBU5pNXQEt3atazFDkqeVPqKt6LKqu8JOC3Iq5IkWpWoI4J5X2asVTJazgkEPGalPmVh7HT0UyJxIiuOjDNPrIoKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACqWp3PkW5Cn5n+UVcNYerzCS58sE4jGKqKuxMo0UUVsSFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRnvQA4CjijIzTT1p3FuOHrS0yii4WFJ9KUkHANNopXCwUUUUDCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigC/pN0YpTA5+R+mexq/f2Au13JgSDofX2rBBIIIPI5FdHZ3AuLdZO/Q/Ws5KzuhrsOtI3it443xuUYOKmoorMoKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKinnjgjMkjYA/WgBLm5S2iMjnp0Hqa5yR2kdpGPLHNS3l295JvYYUfdX0qCtoxsS3cKKKKoQUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRQMd6ACjjNFKDt5wKAEopSc54HNG4YxtFACUUUUAFFFGeMYoAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKt6defZZdrn92/B9veqlFJq4HVKwYAggg88UtYVhqLW+IpCTH+orbR1dQynIPQ1i42KvcdRRRSGFFFFABRRSUALRSUE464/OgBaKYZYx1dfzppuIQMmVaV0K6JaKh+12//PUUfa7f/nqKLoLomoqIXMLdJVpRNEeki0XQXRJRTdynowP40tMYtFFFABRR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FABRRRQBna1/qo/rWRWxrP8AqU+tZMYDSKrDIJ5rSLtG5L0FSNnPA49asRwqgz1PrT+AAo4Aoya5p1nPRbHPKbYHmgHFJRWJA7PWm0UuaAEooooAKKKKACiiigAooooAKQjApaRs00NGjpsoKGInkc1erCileFw6HBFbEE6TpuU/UelbweljopyurEtFFFWaBRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQA10V1KsMg1lTxGGQoenY1r1WvIRJHuA+ZeR9KiceZGdSPMjNooornOYKKKCcUABrSsp/NTafvL+tZeTUttMYZA3bvVwlZl05crNiikUgjI6UtdB1BRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFNkbapbGcAmnU11DKVPcYoA5maV5pWlc5ZjTKkniaGZ4m6qajroRAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFbWjf8erf71YtbWjf8erf71TPYaL1FFFYlBRRRQAUUUUAFFFFABRRRQAUUUUAFFFFAGfrP+pT61lQ/61PrWrrP+pT61lQ/61PrV/ZZEtmWqKKK4TlCiiigAooooAKKKKACiiigAooooAKKKKACkbrS0EU0CG0+KV4XDocEfrTKKos1YL6KXAb5W9Oxq1msCrlrfvGQkx3L69xWkZ9zWNTozUopFYMAR0NLWhqFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFIcY5paKAMe6j8qYr26iogavakgwsgHPQ1QrmmrM5JrllYXcaCSaSipJClpKKANaykDwDn7vBqxWdprfMyeozWjXTB3R1Qd4hRRRVFhRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUVDdzeRA8o6qOPrQBiamwa9kx2xVWlZmdi7nLHk0lbrREBRRRTAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAK2tG/49W/3qxa2tG/49W/3qiew0XqKKKyKCiiigAooooAKKKKACiiigAooooAKKKKAM/Wf9Sn1rKi/wBav1rV1n/Up9ayYuJV+tX9lkS6luiiiuE5QooooAKKKKACiiigAooooAKKKKACiiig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PqormOldHYsHtYm9VqKg0WKKKKyKCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKydb6RfjWtWbrMZNurj+FuaqO4mY1bWjf8erf71YtaGk3iws0ErYV+VPYGtJaoSNiijjsR+dH4j86xKCij8R+dHHt+dABRR+I/Oj8R+dABRR+I/Oj8R+dABRR+I/Oj8R+dABRR+I/Oj8R+dABRR+I/OgkDkkD8aAM/Wf9Sn1rJj/1i/Wruq3aTusUTZVOp9TVOEZcH0q9okS2ZYooorkOcKKKKACiiigAooooAKKKKAClVWdgqgkmpre0knPTC9ya04LaOAYQc+p61UYtlxg5Fe109VAeblvTsKu4AoJCjPTvVG5vwMpCcnu3+FaaQRrpBFi4uo4Byct2WsyaeSdtznjsOwpjMWOWJJpBWMpORhObkFFFFQQFFFFABRRU1vbPO2AMKOpppXBK+iI443lYKgyTWpbWqQDPVyOTT4YEhXagx7+tS1vGHLqzphTUdWFFFFWaBRRUc0qxRl27fzoDYbcXCQJk8k9B61ku7SMXY5JokkaRi7nJNNrnlLmOWc+YKUcHrSUVBBtQPvhRs54qSq1j/wAey/WrNdS2OyOqQUUUUxhRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUh6UtFAHPamQbxyPpVWrGoEG7kx/eNV63WxAUUUUwCtvR5Q9ts5yhrErR0WXbO0Rxhxx9amauho2qKKKxKCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKiuIVnhaJujD9alooA5eaJ4JDFIMEUyt++sEu1BztcdGrGuLWa2bbIvXoR3rZSTRL0IgzDgMfzo3v8A3j+dJRTQhd7/AN4/nRvf+8fzpKKAF3v/AHj+dG9/7x/OkooQC73/ALx/Oje/94/nQqsxwozUyQqB83JqZTUdxNpEO9/7x/Oje/8AeP51Y8tP7oo8tP7oqPbRJ50V97/3j+dG9/7x/OrHlp/dFHlp/dFHtohzor73/vH86CzHgsfzqx5af3RR5af3RR7aIc6K6qWOFFWEQIMd6UADoKWsp1ObREylcKKKKyICiiigAooooAKKKsW9lLMQWG1fU00rjSb2IFVnO1QST6VfttOA+efk9lq3BbxwLtRfx7mpCQBnIFaRhbc2jTtqwACgADGKjmuI4Vy7YPYdzVa51BUykPJ9e1Z7u0jbnJJoc7bBKoloia4vZJ+B8q+lQg5ptFZPUxeu46kalpp60kShRntS00HFOzQwYUUqqXOEBJrQtbEJh5QGb07CiMXIcYORDbWTSEPLwvp61ooioAqjAHQUoGKWt4xUdjpjFR2CiikJxVFC0lVZ7+OPKx/M36VTkvJ5P48D0FQ5pGcqkYmlLcRRDLt+A61m3N01wcYwo6CoSSxyxJNJWUpuRlOo5aBRRRUGYUUU+NGkcIoPJphualmu23QfjU9NRdqhfQYp1dK0R2JWVgooopjCiiigAooooAKKKKACiiigAooooAKKKKACiiigAoopD0oA52/AF3Jj+8ar1Z1IbbyQe+arVutiAooopgFSQSmGZJR/Cf0qOigDqUYOoZTkEZFOrP0m582DymPzR8fhWhWDVnYsKKKKQBRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFZeokedj0FaZ6Vk6j/x8n6ConsZ1PhKxCk8qDTDFGecEGn0VmpNbMxTaIzCh6Eik8gdmP5VLRVe0l3HzMi8gd2NOESA9KfRR7ST6hzMQAAYAxS0UVBIUUUUAFFFFABRRRQAUUUUAFFFFABRRSqjudqKSfagBKfDBLO22Nc+9XYNNHDTn/gIq6iKi7VAA9KtQvuaRpt7le3sI4juf529+gq1gCmySJGpZ2AAqhc6iWysHA/vd6u6iaNxgi3cXUUAw5y3ZRWbPeSznGdq+gqBmLHcxJJ9aKzcmzKU3IKKKKkgKKKKACiigAkgDqaACpre2knbA4HcmrNtp5OGn49BV9EVBtUYHpVxhfc0jTvqyOC2jhXCjnuamoorVKxslbYKKKKBiVn6hdEMYIzj+9V922qW9BmsORi7lj3OaibsrGdR2VhN3rS5FNpQO9YtHO0LRQaKkQUUUUAFaljB5cQcj5m5z7VmRgvIqjua3FGAB6DFa01rc2pR1uLRRRWxuFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUh6UtFAGDq6FbvfjhlFUq1tbi4jlHbINZNbRd0SwoooqhBRRRQBNZ3BtbhZe3RvpXRowZQynIIyDXLVq6Tej/AI9ZG/3Cf5VE431Gma1FIDmlrIoKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigArL1NcSh8dRWpVa+h82E7fvLyPepkromaujIooorE5gooooAKKKKACiiigAooooAKKKKACiiigAoooAJOAMk0AFKqsxwoJPtVqHTpX+aQ7F/WtCG3jgXEa49+9UoNmkabe5Qg052OZvlHoOtX4oI4hiNAPfvUnFVp76GIEZ3N6CtElE0SjAslgoyTgDvVO41BEG2L529e1UZrqaf77YHoKiqXPsRKp2HyzSTNukbNMoorMz3CiiigQUUUUAFFABY4AzV2304sd0/A7DuaaTew0nLYrQ28k7YReO5rTt7OODBIDP6mmTXcNsvlxAFh2HQVVgupGuleRjzxxVq0WaLli/M1aWkFLWhsFFFFABRRRQAyYZicD0NYXSt8jPXpWFKu2Rl9CazqGVXoNoBIoorMxCiiigAyfWiiigCxYpvuF9Bya1xVHTIiEaTGCeKv1rBWR0U1ZBRRRVlhRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFAFXUIRNayAjOBuFc9XVMAQQRweK5u7hNvcPGegORWkH0JZDRRRWggooooAKUEqQynBHSkooA39PvRdRYY/vF4YevvVyuXileGQSRsQRW/Z3kd2mVOG7r3FZSjYpMs0UUVAwooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKQ0tFAGTfW3lPvUfK36Gqtbc8ImjKEden1rFZWRirDBFYzVmYTjZiUUUVJmFFFFABRRRQAUUUUAFFFPjhklOI0JoGMpVRnOFUk+1XotM7zN+Aq7HDHEMIoWrUG9y1Tb3KEGmu2GmO0ener0VvFD/AKtAD696kyBVee+hhyAdzegq0lE0SjAscCq897DDxncfQVQmvZpcjO1fQVXqXPsTKp2LE97NMSAdq+gqvRRWbdzJtvcKKKKBBRRRQAUUU6ON5W2opJoGNqaC1lnPyjA9TVu304L805yfQU6e+ihXZCAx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8rhEGSaACKJ5XCIMk1r21skCbV5J6mi2tlt0wOWPU1PW0Y2OiEOXVhRRRVFhRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAmKCobqAfqKWigCCSytpuHhX8OKrvo9o2QgZKv0U7tBYyW0PH3LjJ9xULaNdjkMh/GtykwDT52Kxz7aZeL/yyJ+lRtZXa9bd66TAFH40+dhY5k284ODEw/CmmNwcFG/KuoxRtHcCn7QLHLbH/un8qNj/AN0/lXU7V/uj8qNq/wB0flR7QVmctsf+6fypRG5OAjflXUbV/uj8qNo7ACj2gWOZFvOTgRMfwpRaXR4Fu/5V0uKPxpc7HY55dOvG6QEfWnrpN438Kj6mt6jaPSjnYWMZdFnI+eRQalXREyC1wSPYVq0UudhYoLpFoPvKzfWp0sbVBhYV/GrFFK7CwwRoowqqPoKdilopDEwKWiigAooooAKKKKACiiigAooooAKiuVDQOPapaZMMxOPY0MGYVFB4OKK5zkCiiigAooooAKKKKACiiigAooooAKKKKACiiigBURnYIoyTWxbWyW6YHLH7xqtpsBAM5HJ4FaFawj1NqcerCiiirNQooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKQ0tFAGNeQeTMcD5W5FQVs3cAniK45HK/WsYggkHqKxkrM55x5WFFFFSQFFFFABRRRQAUUUUAFFFFABRRRQAUKCxCgcmirun2xYidxwPu+9NK7Gld2L0EflRLH/dFS0lLW51bBRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFACGse+TZcsAODzWwelY13L5s7MOgOBUT2M6uxDRRRWRgFFFFABRRRQAUUUUAFFFFABRRVy209pMPN8q+nc00r7DSb2GWdmZzvfhB+taqqFAAGAOgoVQoAAwB0HpTq2jGx0RjyoKKKKZQUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAyX7jf7prCPWt9gCDnuMVhzRmKRoz2NZ1DGr0GUUUVmZBRRR14FABRU0dncS8qmAe5qb+zJ/7y0+VspRb6FOirTadcr0Ab8aaun3R6xgfjRysOV9ivT4oZZjiNSavRaYoIMzbvYVcSNI12ooUegqlDuVGm3uV7awjh+d/mf8AQVaxS0VoklsbJJaIKKKKYwooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKrXdos65HDjoas0UmriavozDktpojhkP1FNWKRjhUJ/Ct0jNIFx0x+VR7Mz9l5mZDp0rnMvyD9avQ2kEP3UyfU81NS1SikWoJCYowPSloqigpKWigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD//Z';
  var NC_WM_PNG_B64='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';
  var NC_WM={w:900,h:822},NC_WM_BYTES=null;
  (function(){var st=document.createElement('style');st.textContent="@media print{body::before{content:'';position:fixed;left:50%;top:50%;width:66%;aspect-ratio:900/822;transform:translate(-50%,-50%);background:url(data:image/png;base64,"+NC_WM_PNG_B64+") center/contain no-repeat;opacity:.07;-webkit-print-color-adjust:exact;print-color-adjust:exact;z-index:2147483000;pointer-events:none}}";document.head.appendChild(st)})();
  function pdfWatermark(){
    if(!NC_WM_BYTES){var bin=atob(NC_WM_B64);NC_WM_BYTES=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)NC_WM_BYTES[i]=bin.charCodeAt(i)}
    return NC_WM_BYTES;
  }
  function pdfSerialize(pages,logo,noWm){
    var objs={},pageIds=[],wmId=logo?6:5,next=wmId+1;
    var ww=PDF_W*0.62,wh=ww*NC_WM.h/NC_WM.w,wx=(PDF_W-ww)/2,wy=(PDF_H-wh)/2;
    var wmOps=noWm?'':'q\n'+ww.toFixed(2)+' 0 0 '+wh.toFixed(2)+' '+wx.toFixed(2)+' '+wy.toFixed(2)+' cm\n/Wm Do\nQ\n';
    objs[1]='<< /Type /Catalog /Pages 2 0 R >>';
    objs[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    if(logo)objs[5]={dict:'<< /Type /XObject /Subtype /Image /Width '+logo.w+' /Height '+logo.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+logo.bytes.length+' >>',bytes:logo.bytes};
    var wmBytes=pdfWatermark();
    objs[wmId]={dict:'<< /Type /XObject /Subtype /Image /Width '+NC_WM.w+' /Height '+NC_WM.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+wmBytes.length+' >>',bytes:wmBytes};
    pages.forEach(function(pg){
      var pid=next++,cid=next++,content=wmOps+pg.ops.join('\n');
      objs[pid]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+PDF_W+' '+PDF_H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << '+(logo?'/Im1 5 0 R ':'')+'/Wm '+wmId+' 0 R >> >> /Contents '+cid+' 0 R >>';
      objs[cid]={dict:'<< /Length '+content.length+' >>',bytes:content};
      pageIds.push(pid);
    });
    objs[2]='<< /Type /Pages /Kids ['+pageIds.map(function(id){return id+' 0 R'}).join(' ')+'] /Count '+pages.length+' >>';
    var count=next-1,chunks=[],pos=0,offs=[];
    var str=function(s){var b=new Uint8Array(s.length);for(var i=0;i<s.length;i++)b[i]=s.charCodeAt(i)&255;return b};
    var push=function(b){chunks.push(b);pos+=b.length};
    push(str('%PDF-1.4\n%âãÏÓ\n'));
    for(var id=1;id<=count;id++){
      var o=objs[id];offs[id]=pos;
      push(str(id+' 0 obj\n'));
      if(typeof o==='string'){push(str(o+'\n'))}
      else{push(str(o.dict+'\nstream\n'));push(typeof o.bytes==='string'?str(o.bytes):o.bytes);push(str('\nendstream\n'))}
      push(str('endobj\n'));
    }
    var xref=pos,x='xref\n0 '+(count+1)+'\n0000000000 65535 f \n';
    for(var j=1;j<=count;j++){x+=('0000000000'+offs[j]).slice(-10)+' 00000 n \n'}
    x+='trailer\n<< /Size '+(count+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
    push(str(x));
    var out=new Uint8Array(pos),at=0;
    chunks.forEach(function(c){out.set(c,at);at+=c.length});
    return out;
  }
  /* ---- Credit note and goods returned PDF. Drawn with the same layout as the preview and print. ---- */
  function notePdfBytes(r,kind){
    var p=getProfile(),isCn=kind==='cn',title=isCn?'CREDIT NOTE':'GOODS RETURNED';
    var plain=plainDoc(r,kind);
    var cust=ld(isCn?'nc_customers':'nc_suppliers_v2').filter(function(c){return c.id===r.acct})[0]||{};
    var refs=[];(r.items||[]).forEach(function(l){if(l.src&&refs.indexOf(String(l.src))<0)refs.push(String(l.src))});
    var who=(document.getElementById('uname')||{}).textContent||'';
    var n=new Date(),stamp=pad(n.getDate())+'/'+pad(n.getMonth()+1)+'/'+n.getFullYear()+' '+pad(n.getHours())+':'+pad(n.getMinutes())+':'+pad(n.getSeconds());
    return pdfLogo(plain?null:(p.logo||defLogoSrc())).then(function(logo){
      var pages=[],pg=null,y=0;
      var f=function(v){return Number(v).toFixed(2)};
      var ty=function(top){return PDF_H-top};
      function newPage(){pg={ops:[]};pages.push(pg);y=PDF_M}
      function text(x,base,s,o){
        o=o||{};
        var size=o.size||8,bold=!!o.bold,w=o.w||0,tx=x;
        if(o.align==='right')tx=x+w-pdfWidth(s,size,bold);
        else if(o.align==='center')tx=x+(w-pdfWidth(s,size,bold))/2;
        pg.ops.push('0 g BT /F'+(bold?2:1)+' '+size+' Tf 1 0 0 1 '+f(tx)+' '+f(ty(base))+' Tm ('+pdfText(s)+') Tj ET');
      }
      function rect(x,top,w,h,lw){pg.ops.push('0 G '+lw+' w '+f(x)+' '+f(ty(top+h))+' '+f(w)+' '+f(h)+' re S')}
      function hline(x1,x2,top,lw,gray){pg.ops.push((gray||0)+' G '+lw+' w '+f(x1)+' '+f(ty(top))+' m '+f(x2)+' '+f(ty(top))+' l S')}
      function vline(x,top1,top2,lw){pg.ops.push('0 G '+lw+' w '+f(x)+' '+f(ty(top1))+' m '+f(x)+' '+f(ty(top2))+' l S')}

      /* Header: company block on the left, logo on the right */
      newPage();
      var logoH=0;
      if(logo){
        var sc=Math.min(72/logo.w,72/logo.h),logoW=logo.w*sc;logoH=logo.h*sc;
        pg.ops.push('q '+f(logoW)+' 0 0 '+f(logoH)+' '+f(PDF_W-PDF_M-logoW)+' '+f(ty(y+logoH))+' cm /Im1 Do Q');
      }
      var co=[];
      if(p.pobox)co.push('P.O BOX: '+p.pobox);
      if(p.phone)co.push('TEL: '+p.phone);
      if(p.address)co.push(p.address);
      if(p.email)co.push('Email: '+p.email);
      if(p.kra)co.push('PIN No: '+p.kra);
      if(p.web)co.push('Web: '+p.web);
      if(!plain){
        text(PDF_M,y+14,String(p.name||''),{size:14,bold:true});
        co.forEach(function(l,i){text(PDF_M,y+30+i*11,l,{size:8})});
      }
      y+=plain?0:Math.max(logoH,30+co.length*11)+8;

      /* Title */
      text(PDF_M,y+12,title,{size:12,bold:true});
      hline(PDF_M,PDF_M+PDF_CW,y+18,0.6,0.6);
      y+=26;

      /* Customer box and document box */
      var bw=(PDF_CW-12)/2;
      var left=[['A/C :',r.acct],[isCn?'CUSTOMER :':'SUPPLIER :',r.party||cust.name]];
      if(locLine(cust))left.push(['LOCATION :',locLine(cust)]);
      if(cust.phone)left.push(['PHONE :',cust.phone]);
      if(cust.pin)left.push(['PIN :',cust.pin]);
      var right=[[title+' NO :',r.no],['REFERENCE :',refs.join(', ')],[title+' DATE :',dmd(r.date)]];
      var bh=Math.max(left.length,right.length)*13+10;
      [[PDF_M,left,false],[PDF_M+bw+12,right,true]].forEach(function(b){
        rect(b[0],y,bw,bh,0.6);
        var vx=b[0]+7+Math.max.apply(null,b[1].map(function(kv){return pdfWidth(kv[0],7.5,false)}))+10;
        b[1].forEach(function(kv,i){
          var base=y+6+i*13+10;
          text(b[0]+7,base,kv[0],{size:7.5});
          text(vx,base,kv[1]==null?'':String(kv[1]),{size:8,bold:b[2]});
        });
      });
      y+=bh+12;

      /* Lines: DESCRIPTION, QTY, PRICE, DISC %, NETT, VAT %, TOTAL VALUE */
      var cols=[{k:'desc',t:'DESCRIPTION',p:34,al:'l'},{k:'qty',t:'QTY',p:12,al:'r'},{k:'price',t:'PRICE',p:11,al:'r'},
        {k:'disc',t:'DISC %',p:9,al:'r'},{k:'nett',t:'NETT',p:11,al:'r'},{k:'vat',t:'VAT %',p:9,al:'r'},{k:'total',t:'TOTAL VALUE',p:14,al:'r'}];
      var psum=cols.reduce(function(a,c){return a+c.p},0),cx=PDF_M;
      cols.forEach(function(c){c.w=PDF_CW*c.p/psum;c.x=cx;cx+=c.w});
      var colOf=function(k){return cols.filter(function(c){return c.k===k})[0]};
      var LIMIT=PDF_H-PDF_M-40;
      function tableHead(){
        var h=16;
        rect(PDF_M,y,PDF_CW,h,0.6);
        cols.forEach(function(c,i){
          if(i>0)vline(c.x,y,y+h,0.6);
          text(c.x+(c.al==='r'?0:4),y+11,c.t,{size:7,bold:true,align:c.al==='r'?'right':'left',w:c.w-(c.al==='r'?4:0)});
        });
        hline(PDF_M,PDF_M+PDF_CW,y+h,1.5,0);
        y+=h;
      }
      tableHead();
      var sub0=0,nettSum=0,vatSum=0,items=r.items||[];
      if(!items.length){text(PDF_M+4,y+12,'No items',{size:8});y+=20}
      items.forEach(function(l){
        var x=lineTot(l),nett=(+l.price||0)*(1-(+l.disc||0)/100);
        sub0+=x.base-x.disc;vatSum+=x.vat;
        var bits=[];if(l.batch)bits.push('Batch: '+l.batch);if(l.expiry)bits.push('Exp: '+monYr(l.expiry));
        var dl=pdfWrap(l.name||l.code||'',8.5,true,colOf('desc').w-8);
        var h=Math.max(dl.length*10.5+(bits.length?9:0),10)+9;
        if(y+h>LIMIT){newPage();tableHead()}
        var b0=y+4,dc=colOf('desc');
        dl.forEach(function(t,i){text(dc.x+4,b0+8+i*10.5,t,{size:8.5,bold:true})});
        if(bits.length)text(dc.x+4,b0+8+(dl.length-1)*10.5+9,bits.join('  |  '),{size:7});
        text(colOf('qty').x,b0+8,(l.qty||0)+' '+(l.pw||'W'),{size:8,align:'right',w:colOf('qty').w});
        text(colOf('price').x,b0+8,money(l.price),{size:8,align:'right',w:colOf('price').w});
        text(colOf('disc').x,b0+8,money(l.disc||0),{size:8,align:'right',w:colOf('disc').w});
        text(colOf('nett').x,b0+8,money(nett),{size:8,align:'right',w:colOf('nett').w});
        text(colOf('vat').x,b0+8,money(l.vat||0),{size:8,align:'right',w:colOf('vat').w});
        text(colOf('total').x,b0+8,money(x.total),{size:8,bold:true,align:'right',w:colOf('total').w});
        hline(PDF_M,PDF_M+PDF_CW,y+h,0.4,0.67);
        y+=h;
      });

      /* Reason box on the left, totals on the right */
      var tbw=250,rowH=17,tbx=PDF_M+PDF_CW-tbw,termW=PDF_CW-tbw-12;
      var rowsT=[['SUB TOTAL',money(sub0),false],['VAT TOTAL',money(vatSum),false],['EXCISE DUTY',money(0),false],['TOTAL',money(sub0+vatSum),true]];
      var reason=pdfWrap(r.reason||'',8,false,termW-14);
      var reasonH=Math.max(34,12+reason.length*10);
      var blockH=Math.max(reasonH+34,rowsT.length*rowH);
      if(y+blockH>LIMIT){newPage()}
      text(PDF_M,y+10,'SPECIAL INSTRUCTIONS :',{size:7.5,bold:true});
      rect(PDF_M,y+16,termW,reasonH,0.6);
      var ry=y+28;
      reason.forEach(function(t){text(PDF_M+7,ry,t,{size:8});ry+=10});
      text(PDF_M,y+16+reasonH+14,title+' PREPARED BY : ',{size:7.5,bold:true});
      text(PDF_M+pdfWidth(title+' PREPARED BY : ',7.5,true),y+16+reasonH+14,String(r.doneBy||''),{size:8,bold:true});
      rowsT.forEach(function(rw,i){
        var top=y+i*rowH;
        text(tbx+8,top+12,rw[0],{size:rw[2]?8.5:8,bold:rw[2]});
        text(tbx+8,top+12,rw[1],{size:rw[2]?8.5:8,bold:rw[2],align:'right',w:tbw-16});
      });
      rect(tbx,y,tbw,rowsT.length*rowH,0.6);
      y+=blockH+14;

      /* Footer on every page: print stamp and user, Page i of N */
      var nPg=pages.length;
      pages.forEach(function(pgx,i){
        pg=pgx;
        pg.ops.push('0 g BT /F1 7 Tf 1 0 0 1 '+f(PDF_M)+' '+f(PDF_M-6)+' Tm ('+pdfText(stamp+'   '+who)+') Tj ET');
        var s2='Page '+(i+1)+' of '+nPg,w2=pdfWidth(s2,7.5,false);
        pg.ops.push('0 g BT /F1 7.5 Tf 1 0 0 1 '+f(PDF_W-PDF_M-w2)+' '+f(PDF_M-6)+' Tm ('+pdfText(s2)+') Tj ET');
      });
      return pdfSerialize(pages,logo,plain);
    });
  }
  function invPdfBytes(r,kind,copy){
    var p=getProfile(),inv=p.inv,pay=p.pay||{};
    var cust=ld('nc_customers').filter(function(c){return c.id===r.acct})[0]||{};
    var days=termDays(r.payTerm),plain=!regCust(cust)&&!r.sample;
    return pdfLogo(plain?null:(p.logo||defLogoSrc())).then(function(logo){
      var pages=[],pg=null,y=0;
      var f=function(n){return Number(n).toFixed(2)};
      var ty=function(top){return PDF_H-top};
      function newPage(){
        pg={ops:[]};pages.push(pg);
        var wm=String(p.name||'').toUpperCase(),wsz=38,ww=pdfWidth(wm,wsz,true);
        var x0=PDF_W/2-(ww/2)*0.866,y0=PDF_H*0.56-(ww/2)*0.5;
        if(!plain)pg.ops.push('q 0.94 g BT /F2 '+wsz+' Tf 0.866 0.5 -0.5 0.866 '+f(x0)+' '+f(y0)+' Tm ('+pdfText(wm)+') Tj ET Q');
        y=PDF_M;
      }
      function text(x,base,s,o){
        o=o||{};
        var size=o.size||8,bold=!!o.bold,w=o.w||0,tx=x;
        if(o.align==='right')tx=x+w-pdfWidth(s,size,bold);
        else if(o.align==='center')tx=x+(w-pdfWidth(s,size,bold))/2;
        pg.ops.push((o.color||'0')+' g BT /F'+(bold?2:1)+' '+size+' Tf 1 0 0 1 '+f(tx)+' '+f(ty(base))+' Tm ('+pdfText(s)+') Tj ET');
      }
      function rect(x,top,w,h,lw,fill){
        var s=[];
        if(fill!=null)s.push(fill+' g '+f(x)+' '+f(ty(top+h))+' '+f(w)+' '+f(h)+' re f');
        if(lw)s.push('0 G '+lw+' w '+f(x)+' '+f(ty(top+h))+' '+f(w)+' '+f(h)+' re S');
        if(s.length)pg.ops.push(s.join('\n'));
      }
      function hline(x1,x2,top,lw,gray){pg.ops.push((gray||0)+' G '+lw+' w '+f(x1)+' '+f(ty(top))+' m '+f(x2)+' '+f(ty(top))+' l S')}
      function vline(x,top1,top2,lw){pg.ops.push('0 G '+lw+' w '+f(x)+' '+f(ty(top1))+' m '+f(x)+' '+f(ty(top2))+' l S')}

      /* Header */
      newPage();
      var logoH=0;
      if(logo){
        var sc=Math.min(72/logo.w,72/logo.h),logoW=logo.w*sc;logoH=logo.h*sc;
        pg.ops.push('q '+f(logoW)+' 0 0 '+f(logoH)+' '+f(PDF_M)+' '+f(ty(y+logoH))+' cm /Im1 Do Q');
      }
      var cx0=PDF_M+(logo?84:0),co=[],tel=[];
      if(p.pobox)tel.push('P.O. BOX: '+p.pobox);
      if(p.phone)tel.push('TEL: '+p.phone);
      if(tel.length)co.push(tel.join('     '));
      if(p.address)co.push('LOCATION: '+p.address);
      if(p.email)co.push('Email: '+p.email);
      if(p.kra)co.push('PIN No: '+p.kra);
      if(p.web)co.push('Web: '+p.web);
      if(!plain)text(cx0,y+14,String(p.name||'').toUpperCase(),{size:14,bold:true});
      if(!plain)co.forEach(function(l,i){text(cx0,y+32+i*11,l,{size:7.5})});
      y+=plain?0:Math.max(logoH,32+co.length*11)+8;

      /* Title and copy number */
      var title=kind==='sales'?(inv.titleSales||DEF.inv.titleSales):(inv.titleCash||DEF.inv.titleCash);
      var tsz=12,tbw0=pdfWidth(title,tsz,true)+28,tx0=PDF_M+(PDF_CW-tbw0)/2;
      rect(tx0,y,tbw0,22,0.9,null);
      text(tx0,y+15,title,{size:tsz,bold:true,align:'center',w:tbw0});
      text(PDF_M,y+15,'PRINT COPY - '+copy,{size:7.5,bold:true,align:'right',w:PDF_CW});
      y+=32;

      /* Customer and invoice boxes */
      var bw=(PDF_CW-12)/2;
      var left=[['Code',r.acct],['Name',r.acctName||cust.name],['Location / Town',locLine(cust)],['Phone',cust.phone],['PIN',cust.pin]];
      var right=[['Invoice No.',r.no],['Invoice Date',dmd(r.date)]];
      if(inv.due)right.push(['Due Date',dmd(days>0?plusDays(r.date,days):r.date)]);
      if(inv.ref&&r.acctRef)right.push(['Reference',r.acctRef]);
      if(inv.ref&&(r.salesRep||r.doneBy))right.push(['Sales Rep',r.salesRep||r.doneBy]);
      right.push(['Print Time',hm()]);
      var bh=Math.max(left.length,right.length)*13+10;
      [[PDF_M,left],[PDF_M+bw+12,right]].forEach(function(b){
        rect(b[0],y,bw,bh,0.6,null);
        b[1].forEach(function(kv,i){
          var base=y+6+i*13+10;
          text(b[0]+7,base,kv[0],{size:7.5,bold:true});
          text(b[0]+92,base,kv[1]==null?'':String(kv[1]),{size:8});
        });
      });
      y+=bh+12;

      /* Items */
      var cols=[{k:'desc',t:'DESCRIPTION',p:40},{k:'qty',t:'QTY',p:12},{k:'price',t:'PRICE',p:13},
        {k:'disc',t:'DISC',p:9,on:!!inv.disc},{k:'vat',t:'VAT',p:9,on:!!inv.vat},{k:'total',t:'TOTAL COST',p:17}]
        .filter(function(c){return c.on!==false});
      var psum=cols.reduce(function(a,c){return a+c.p},0),cxs=PDF_M;
      cols.forEach(function(c){c.w=PDF_CW*c.p/psum;c.x=cxs;cxs+=c.w});
      var colOf=function(k){return cols.filter(function(c){return c.k===k})[0]};
      function tableHead(){
        var h=16;
        rect(PDF_M,y,PDF_CW,h,0.6,null);
        cols.forEach(function(c,i){
          if(i>0)vline(c.x,y,y+h,0.6);
          text(c.x,y+11,c.t,{size:7,bold:true,align:'center',w:c.w});
        });
        hline(PDF_M,PDF_M+PDF_CW,y+h,1.5,0);
        y+=h;
      }
      tableHead();
      var items=r.items||[];
      if(!items.length){text(PDF_M+4,y+12,'No items',{size:8});y+=20}
      items.forEach(function(l){
        var x=lineTot(l);
        var batch=l.batch||l.batchNo||l.batchNumber||'',exp=l.expiry||l.expiryDate||l.exp||'';
        var sub=[];
        if(inv.batch){
          var bits=[];
          if(batch)bits.push('Batch: '+batch);
          if(exp)bits.push('Exp: '+monYr(exp));
          bits.push(String(l.pw||'W'));
          sub.push(bits.join('  |  '));
        }
        var dl=pdfWrap(l.name||l.desc||l.code||'',8.5,true,colOf('desc').w-8);
        var ql=[String(l.qty==null?0:l.qty)];
        if(inv.bonus&&Number(l.bonus)>0)ql.push('+ '+l.bonus+' bonus');
        var h=Math.max(dl.length*10.5+sub.length*9,ql.length*10)+9;
        if(y+h>PDF_H-PDF_M){newPage();tableHead()}
        var b0=y+4,dc=colOf('desc');
        dl.forEach(function(s,i){text(dc.x+4,b0+8+i*10.5,s,{size:8.5,bold:true})});
        var sb=b0+8+(dl.length-1)*10.5+9;
        sub.forEach(function(s,i){text(dc.x+4,sb+i*9,s,{size:7})});
        var qc=colOf('qty');
        text(qc.x,b0+8,ql[0],{size:8,align:'center',w:qc.w});
        if(ql[1])text(qc.x,b0+18,ql[1],{size:7,align:'center',w:qc.w});
        var pc=colOf('price');
        text(pc.x,b0+8,money(l.price),{size:8,align:'right',w:pc.w});
        if(colOf('disc'))text(colOf('disc').x,b0+8,(l.disc||0)+'%',{size:8,align:'center',w:colOf('disc').w});
        if(colOf('vat'))text(colOf('vat').x,b0+8,(l.vat||0)+'%',{size:8,align:'center',w:colOf('vat').w});
        var tc=colOf('total');
        text(tc.x,b0+8,money(x.total),{size:8,bold:true,align:'right',w:tc.w});
        hline(PDF_M,PDF_M+PDF_CW,y+h,0.4,0.67);
        y+=h;
      });

      /* Totals, with terms in the space beside them */
      var sub0=0,dsc=0,tax=0;
      items.forEach(function(l){var x=lineTot(l);sub0+=x.base;dsc+=x.disc;tax+=x.vat});
      var grand=r.amount!=null?Number(r.amount):sub0-dsc+tax;
      var rowsT=[['SUB TOTAL',money(sub0),''],['TOTAL DISC',money(dsc),''],['VAT TOTAL',money(tax),''],['TOTAL',money(grand),'grand']];
      if(inv.outstanding)rowsT.push(['OUTSTANDING BALANCE',money(outstanding(r)),'owed']);
      var rowH=17,tbw=250,tbh=rowsT.length*rowH,tbx=PDF_M+PDF_CW-tbw,termW=PDF_CW-tbw-12;
      var terms=(inv.terms||[]).filter(function(x){return String(x||'').trim()!==''}).map(function(x){return String(x).split('{payment}').join(paySentence(r))});
      var tl=terms.map(function(t,i){return pdfWrap((i+1)+'. '+t,7.5,false,termW-26)});
      var nLines=tl.reduce(function(a,ls){return a+ls.length},0);
      var boxH=Math.max(24+nLines*10+6,tbh);
      if(y+boxH>PDF_H-PDF_M){newPage()}
      rect(PDF_M,y,termW,boxH,0.6,null);
      text(PDF_M+7,y+12,'TERMS AND CONDITIONS OF SALE',{size:7.5,bold:true});
      hline(PDF_M+7,PDF_M+termW-7,y+17,0.6,0);
      var tyy=y+27;
      tl.forEach(function(ls){ls.forEach(function(s){text(PDF_M+7,tyy,s,{size:7.5});tyy+=10})});
      rowsT.forEach(function(rw,i){if(rw[2]==='grand')rect(tbx,y+i*rowH,tbw,rowH,0,0)});
      rowsT.forEach(function(rw,i){
        var top=y+i*rowH,bold=rw[2]==='grand'||rw[2]==='owed',sz=bold?8.5:8,col=rw[2]==='grand'?'1':'0';
        text(tbx+8,top+12,rw[0],{size:sz,bold:bold,color:col});
        text(tbx+8,top+12,rw[1],{size:sz,bold:bold,color:col,align:'right',w:tbw-16});
      });
      rect(tbx,y,tbw,tbh,0.6,null);
      if(inv.outstanding)hline(tbx,tbx+tbw,y+(rowsT.length-1)*rowH,1.5,0);
      y+=boxH+14;

      /* Signatures and receipt block */
      if(inv.sigs){
        if(y+90>PDF_H-PDF_M){newPage()}
        var slots=[{v:r.salesRep||r.doneBy||'',l:'Served By'}];
        [0,1,2,3].forEach(function(i){slots.push({v:'',l:(inv.sig||[])[i]||DEF.inv.sig[i]||''})});
        var gap=10,sw=(PDF_CW-gap*4)/5;
        slots.forEach(function(s,i){
          var sx=PDF_M+i*(sw+gap);
          if(s.v)text(sx,y+11,String(s.v),{size:8,align:'center',w:sw});
          hline(sx,sx+sw,y+18,0.6,0);
          text(sx,y+28,s.l,{size:7,bold:true,align:'center',w:sw});
        });
        y+=38;
        var rh=50;
        if(y+rh>PDF_H-PDF_M){newPage()}
        rect(PDF_M,y,PDF_CW,rh,0.6,null);
        text(PDF_M+8,y+14,'Received above items in good order and condition. Please sign over company rubber stamp.',{size:8});
        var rg=14,rw2=(PDF_CW-16-2*rg)/3;
        ['Name','Signature','Date'].forEach(function(l,i){
          var rx=PDF_M+8+i*(rw2+rg);
          hline(rx,rx+rw2,y+36,0.6,0);
          text(rx,y+45,l,{size:7,bold:true,align:'center',w:rw2});
        });
        y+=rh+14;
      }

      /* Payment details */
      if(!plain){
      var prRows=[['Bank Name',pay.bank],['Acc Name',pay.accName],['Acc No',pay.accNo],['MPESA PAYBILL NO',pay.paybill],['A/C NO',pay.paybillAcc||r.acct]]
        .filter(function(x){return x[0]==='A/C NO'||String(x[1]||'').trim()!==''});
      var payH=20+prRows.length*11+4;
      if(y+payH>PDF_H-PDF_M){newPage()}
      text(PDF_M,y+10,'PAYMENT DETAILS',{size:7.5,bold:true});
      hline(PDF_M,PDF_M+termW,y+15,0.6,0);
      prRows.forEach(function(rw,i){
        var base=y+25+i*11;
        text(PDF_M,base,rw[0],{size:7.5,bold:true});
        text(PDF_M+110,base,rw[1]==null?'':String(rw[1]),{size:7.5});
      });
      }
      var nPg=pages.length;
      pages.forEach(function(pg,i){var s='Page '+(i+1)+' of '+nPg,w=pdfWidth(s,7.5,false);pg.ops.push('0 g BT /F1 7.5 Tf 1 0 0 1 '+f(PDF_W-PDF_M-w)+' '+f(PDF_M-6)+' Tm ('+pdfText(s)+') Tj ET')});
      return pdfSerialize(pages,logo,plain);
    });
  }

  /* Preview window: shows the invoice as it will print, with zoom, Print and Download. */
  var PV={r:null,kind:'cash',onIssue:null,zoom:1};
  function pvEl(id){return document.getElementById(id)}
  function pvCopy(){return (PV.r.printed||0)+1}
  function pvMsg(text){var m=pvEl('ipvMsg');m.textContent=text||'';m.hidden=!text}
  function pvZoomShow(){pvEl('ipvSheet').style.zoom=String(PV.zoom);pvEl('ipvZoom').textContent=Math.round(PV.zoom*100)+'%'}
  function pvRender(){
    pvEl('ipvSheet').innerHTML=docPages(PV.r,PV.kind,pvCopy(),false);
    pvEl('ipvTitle').textContent=PV.kind==='quote'?('Quotation '+(PV.r.no||'')):(PV.kind==='cn'||PV.kind==='gr')?((PV.kind==='cn'?'Credit Note ':'Goods Returned ')+(PV.r.no||'')):((PV.r.no||'Invoice')+' · '+(PV.kind==='sales'?'Sales':'Cash')+' invoice');
    pvEl('ipvDownload').hidden=PV.kind==='quote';
    pvZoomShow();
  }
  window.ncPreviewInvoice=function(r,kind,onIssue){
    if(!r)return false;
    PV.r=r;PV.kind=kind==='sales'?'sales':'cash';PV.onIssue=onIssue||null;
    pvMsg('');
    pvEl('invPrev').hidden=false;
    var w=pvEl('ipvStage').clientWidth-48;
    PV.zoom=Math.round(Math.min(1,Math.max(.4,w/794))*20)/20;
    pvRender();
    pvEl('ipvClose').focus();
    return true;
  };
  window.ncPreviewQuotation=function(r){
    if(!r)return false;
    PV.r=r;PV.kind='quote';PV.onIssue=null;
    pvMsg('');
    pvEl('invPrev').hidden=false;
    var w=pvEl('ipvStage').clientWidth-48;
    PV.zoom=Math.round(Math.min(1,Math.max(.4,w/794))*20)/20;
    pvRender();
    pvEl('ipvClose').focus();
    return true;
  };
  window.ncPreviewNote=function(r,kind){
    if(!r)return false;
    PV.r=r;PV.kind=kind==='gr'?'gr':'cn';PV.onIssue=null;
    pvMsg('');
    pvEl('invPrev').hidden=false;
    var w=pvEl('ipvStage').clientWidth-48;
    PV.zoom=Math.round(Math.min(1,Math.max(.4,w/794))*20)/20;
    pvRender();
    pvEl('ipvClose').focus();
    return true;
  };
  function pvClose(){pvEl('invPrev').hidden=true;PV.r=null;PV.onIssue=null;pvMsg('')}
  function pvIssue(){if(PV.onIssue)PV.onIssue();pvRender()}
  function pvBy(d){PV.zoom=Math.round(Math.min(2.5,Math.max(.4,PV.zoom+d))*100)/100;pvZoomShow()}
  function pvPrint(){
    if(!PV.r)return;
    var plain=plainDoc(PV.r,PV.kind);
    var host=pvEl('invPrintHost');
    if(!host){host=document.createElement('div');host.id='invPrintHost';document.body.appendChild(host)}
    host.innerHTML=docPages(PV.r,PV.kind,pvCopy(),true);
    var root=document.documentElement;
    var done=function(){
      window.removeEventListener('afterprint',done);
      document.body.classList.remove('inv-printing');root.classList.remove('inv-printing');document.body.classList.remove('nc-plain');
      host.innerHTML='';
    };
    window.addEventListener('afterprint',done);
    document.body.classList.add('inv-printing');root.classList.add('inv-printing');
    document.body.classList.toggle('nc-plain',plain);
    pvIssue();
    window.print();
  }
  function pvDownload(){
    if(!PV.r||PV.kind==='quote')return;
    var rec=PV.r,kind=PV.kind,copy=pvCopy(),issue=PV.onIssue;
    var name=String(rec.no||'invoice').replace(/[^A-Za-z0-9_-]+/g,'-')+'-'+(kind==='sales'?'sales':'cash')+'-invoice.pdf';
    if(kind==='cn'||kind==='gr')name=String(rec.no||'document').replace(/[^A-Za-z0-9_-]+/g,'-')+(kind==='cn'?'-credit-note.pdf':'-goods-returned.pdf');
    (kind==='cn'||kind==='gr'?notePdfBytes(rec,kind):invPdfBytes(rec,kind,copy)).then(function(bytes){
      var url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      var a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();
      setTimeout(function(){URL.revokeObjectURL(url);a.remove()},1500);
      if(issue)issue();
      if(PV.r===rec)pvRender();
    }).catch(function(e){pvMsg('Could not create the PDF: '+(e&&e.message?e.message:e))});
  }
  /* Dialog with buttons. Resolves with the value of the button pressed; Escape resolves null. */
  window.ncAsk=function(o){
    return new Promise(function(resolve){
      var back=document.getElementById('askBack'),box=document.getElementById('askBtns'),first=null;
      function done(v){back.hidden=true;box.innerHTML='';window.removeEventListener('keydown',onKey,true);resolve(v)}
      function onKey(e){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();done(null)}}
      document.getElementById('askTitle').textContent=o.title||'';
      document.getElementById('askText').textContent=o.text||'';
      box.innerHTML='';
      (o.options||[]).forEach(function(op){
        var b=document.createElement('button');b.type='button';b.textContent=op.label;
        if(op.primary)b.className='ask-p';
        if(op.primary)first=b;
        b.onclick=function(){done(op.value)};
        box.appendChild(b);
      });
      back.hidden=false;
      window.addEventListener('keydown',onKey,true);
      (first||box.firstChild).focus();
    });
  };
  /* Prints a document through the same routine as the preview's Print button. */
  window.ncPrintDoc=function(r,kind,onIssue){
    if(!r)return;
    var keep=[PV.r,PV.kind,PV.onIssue];
    PV.r=r;PV.kind=kind;PV.onIssue=onIssue||null;
    try{pvPrint()}finally{PV.r=keep[0];PV.kind=keep[1];PV.onIssue=keep[2]}
  };
  var POST_NAME={cash:'Cash invoice',sales:'Sales invoice',quote:'Quotation',cn:'Credit note',gr:'Goods returned'};
  /* After a document posts: Print or Cancel. */
  window.ncPostPrint=function(kind,r,onIssue){
    if(!r||!POST_NAME[kind])return;
    window.ncAsk({title:POST_NAME[kind]+' '+(r.no||'')+' posted',text:'Print this document now, or cancel to close.',options:[{label:'Cancel',value:false},{label:'Print',value:true,primary:true}]}).then(function(v){if(v)window.ncPrintDoc(r,kind,onIssue)});
  };
  /* Price list PDF (Inventory Reports). Each row: code, name, pack size, the chosen price and VAT. */
  window.ncPriceListPdf=function(list,priceLabel){
    var p=getProfile(),n=new Date();
    var asAt=pad(n.getDate())+'/'+pad(n.getMonth()+1)+'/'+n.getFullYear();
    var stamp=asAt+' '+pad(n.getHours())+':'+pad(n.getMinutes());
    var who=(document.getElementById('uname')||{}).textContent||'';
    var money=function(v){return (Number(v)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    var cols=[{t:'ItemCode',w:78},{t:'Item Name',w:0},{t:'PkSz',w:46,r:1},{t:priceLabel,w:118,r:1},{t:'VAT',w:78}];
    cols[1].w=PDF_CW-(cols[0].w+cols[2].w+cols[3].w+cols[4].w);
    var cx=PDF_M;cols.forEach(function(c){c.x=cx;cx+=c.w});
    return pdfLogo(p.logo||defLogoSrc()).then(function(logo){
      var pages=[],pg=null,y=0;
      var f=function(v){return Number(v).toFixed(2)};
      var ty=function(top){return PDF_H-top};
      function newPage(){pg={ops:[]};pages.push(pg);y=PDF_M}
      function text(x,base,s,o){
        o=o||{};
        var size=o.size||8,bold=!!o.bold,w=o.w||0,tx=x;
        if(o.align==='right')tx=x+w-pdfWidth(s,size,bold);
        pg.ops.push('0 g BT /F'+(bold?2:1)+' '+size+' Tf 1 0 0 1 '+f(tx)+' '+f(ty(base))+' Tm ('+pdfText(s)+') Tj ET');
      }
      function hline(x1,x2,top,lw,gray){pg.ops.push((gray||0)+' G '+lw+' w '+f(x1)+' '+f(ty(top))+' m '+f(x2)+' '+f(ty(top))+' l S')}
      newPage();
      var logoH=0;
      if(logo){
        var sc=Math.min(72/logo.w,72/logo.h),logoW=logo.w*sc;logoH=logo.h*sc;
        pg.ops.push('q '+f(logoW)+' 0 0 '+f(logoH)+' '+f(PDF_W-PDF_M-logoW)+' '+f(ty(y+logoH))+' cm /Im1 Do Q');
      }
      var co=[];
      if(p.pobox)co.push('P.O BOX: '+p.pobox);
      if(p.phone)co.push('TEL: '+p.phone);
      if(p.address)co.push(p.address);
      if(p.email)co.push('Email: '+p.email);
      if(p.kra)co.push('PIN No: '+p.kra);
      if(p.web)co.push('Web: '+p.web);
      text(PDF_M,y+14,String(p.name||''),{size:14,bold:true});
      co.forEach(function(l,i){text(PDF_M,y+30+i*11,l,{size:8})});
      y+=Math.max(logoH,30+co.length*11)+12;
      text(PDF_M,y+12,'PRICE LIST',{size:12,bold:true});
      text(PDF_M,y+12,'As at '+asAt,{size:8,align:'right',w:PDF_CW});
      hline(PDF_M,PDF_M+PDF_CW,y+18,0.6,0.6);
      y+=26;
      var head=function(){
        cols.forEach(function(c){text(c.x+3,y+10,c.t,{size:8,bold:true,align:c.r?'right':'',w:c.w-6})});
        hline(PDF_M,PDF_M+PDF_CW,y+16,0.8,0);
        y+=22;
      };
      head();
      list.forEach(function(r){
        var nameLines=pdfWrap(r.name||'',8,false,cols[1].w-8);
        var h=Math.max(14,nameLines.length*10+4);
        if(y+h>PDF_H-PDF_M-30){newPage();head()}
        var base=y+10;
        text(cols[0].x+3,base,r.code||'',{size:8});
        nameLines.forEach(function(t,i){text(cols[1].x+3,base+i*10,t,{size:8})});
        text(cols[2].x+3,base,String(r.pk==null?'':r.pk),{size:8,align:'right',w:cols[2].w-6});
        text(cols[3].x+3,base,money(r.price),{size:8,align:'right',w:cols[3].w-6});
        text(cols[4].x+3,base,r.vat||'',{size:8});
        hline(PDF_M,PDF_M+PDF_CW,y+h,0.3,0.7);
        y+=h;
      });
      if(!list.length){text(PDF_M+4,y+12,'No items to show',{size:8});y+=20}
      var nPg=pages.length;
      pages.forEach(function(pgx,i){
        pg=pgx;
        pg.ops.push('0 g BT /F1 7 Tf 1 0 0 1 '+f(PDF_M)+' '+f(PDF_M-6)+' Tm ('+pdfText(stamp+'   '+who)+') Tj ET');
        var s2='Page '+(i+1)+' of '+nPg,w2=pdfWidth(s2,7.5,false);
        pg.ops.push('0 g BT /F1 7.5 Tf 1 0 0 1 '+f(PDF_W-PDF_M-w2)+' '+f(PDF_M-6)+' Tm ('+pdfText(s2)+') Tj ET');
      });
      return pdfSerialize(pages,logo);
    });
  };
  document.addEventListener('click',function(e){
    var t=e.target&&e.target.closest?e.target.closest('#invPrev button'):null;
    if(!t)return;
    var id=t.id;
    if(id==='ipvClose')pvClose();
    else if(id==='ipvPrint')pvPrint();
    else if(id==='ipvDownload')pvDownload();
    else if(id==='ipvZoomIn')pvBy(.1);
    else if(id==='ipvZoomOut')pvBy(-.1);
  });
  window.addEventListener('keydown',function(e){
    if(e.key!=='Escape'||pvEl('invPrev').hidden)return;
    e.preventDefault();e.stopImmediatePropagation();pvClose();
  },true);

  /* Sample invoice from the current settings (Setups > Invoice appearance). */
  window.ncPrintSample=function(){
    var d=new Date(),iso=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
    var sample={sample:true,no:'SAMPLE-0001',date:iso,time:'',acct:'__sample__',acctName:'SAMPLE CUSTOMER',salesRep:'Admin',acctRef:'',payTerm:'30 days',tendered:null,
      items:[{name:'Paracetamol 500mg',batch:'P250901',expiry:'2027-09-30',qty:100,bonus:10,price:12,disc:5,vat:16},
             {name:'Amoxicillin 500mg',batch:'AM250801',expiry:'2027-08-31',qty:50,bonus:0,price:45,disc:0,vat:16}]};
    sample.amount=Math.round(sample.items.reduce(function(a,l){return a+lineTot(l).total},0)*100)/100;
    return window.ncPreviewInvoice(sample,'cash');
  };
  window.ncInvoiceHtml=invHtml;


  /* Sales representatives: name and monthly target. Stored in nc_sales_reps. */
  var REP_KEY='nc_sales_reps';
  var REP_DEF=[{id:'R1',name:'Admin',target:0},{id:'R2',name:'Shuaib',target:0}];
  function getReps(){try{var v=JSON.parse(localStorage.getItem(REP_KEY));if(Array.isArray(v))return v}catch(e){}return clone(REP_DEF)}
  function saveReps(list){try{localStorage.setItem(REP_KEY,JSON.stringify(list));return true}catch(e){return false}}
  function repOptions(){return '<option value=""></option>'+getReps().map(function(r){return '<option value="'+esc(r.name)+'">'+esc(r.name)+'</option>'}).join('')}
  function monthSales(name){
    var d=new Date(),pre=d.getFullYear()+'-'+pad(d.getMonth()+1);
    return ld('nc_cash_invoices').concat(ld('nc_sales_invoices')).reduce(function(a,x){
      return a+((x.salesRep===name&&String(x.date||'').indexOf(pre)===0)?Number(x.amount||0):0)},0);
  }
  window.ncSalesReps={get:getReps,save:saveReps,options:repOptions,month:monthSales};
  window.ncCompany={DEF:DEF,get:getProfile,save:saveProfile,clone:clone,paint:paint};
  paint(getProfile());
})();
