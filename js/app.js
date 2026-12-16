/* js/app.js: main application: users, inventory, sales, customers, suppliers, quotations, reports */
window.ncFmt2=function(v){var n=Number(v);return (v===''||v==null||!isFinite(n))?'':n.toFixed(2)};
document.addEventListener('DOMContentLoaded',function(){
  ['qItemPrice','qItemDisc','qItemVat','ciPrice','ciDisc','ciVat','siPrice','siDisc','siVat','vItemPrice','vItemDisc','vItemVat','spAmt','crAmt'].forEach(function(id){
    var el=document.getElementById(id);if(!el)return;
    el.addEventListener('blur',function(){var t=String(el.value).trim();if(t===''){return}var n=Number(t);if(isFinite(n)&&n>=0)el.value=n.toFixed(2)});
  });
});
(function(){
  var USERS_KEY="login_demo_users", SESSION_KEY="login_demo_session";
  var $=function(id){return document.getElementById(id)};

  function read(key){try{var v=localStorage.getItem(key);return v?JSON.parse(v):null}catch(e){return null}}
  function write(key,val){try{localStorage.setItem(key,JSON.stringify(val));return true}catch(e){return false}}
  function drop(key){try{localStorage.removeItem(key)}catch(e){}}

  function toHex(buf){return Array.from(new Uint8Array(buf)).map(function(b){return b.toString(16).padStart(2,"0")}).join("")}
  function fromHex(h){var a=new Uint8Array(h.length/2);for(var i=0;i<a.length;i++)a[i]=parseInt(h.substr(i*2,2),16);return a}
  async function hash(password,saltHex){
    var salt=saltHex?fromHex(saltHex):crypto.getRandomValues(new Uint8Array(16));
    var key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
    var bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:salt,iterations:150000,hash:"SHA-256"},key,256);
    return {salt:toHex(salt),hash:toHex(bits)};
  }

  function say(text,kind){var m=$("msg");m.textContent=text||"";m.className="msg"+(kind?" "+kind:"")}

  /* The built-in demo account has been removed. A browser that still holds the old demo record drops it here (it is the record the old seed created: name Demo, no role, no status). */
  async function dropDemoRecord(){
    var users=read(USERS_KEY)||{},u=users["demo@example.com"];
    if(u&&u.name==="Demo"&&!("role" in u)&&!("active" in u)){delete users["demo@example.com"];write(USERS_KEY,users)}
  }
  /* The Administrator for this site. Only its salt and hash are in the code, never the password. It is added to a browser that has no active Administrator, so the sign-in screen always works. */
  var OWNER={email:"medafrosuppliesltd@gmail.com",name:"ADMIN",role:"admin",active:true,salt:"d9351da2acd8c91d7ff25b0abd333972",hash:"aacfcfe95e07f480b2acf39be44dffa12999b6aac4da6118d2a1e6ed096aec21"};
  function seedOwner(){
    var users=read(USERS_KEY)||{};
    if(users[OWNER.email]||hasActiveAdmin(users))return;
    users[OWNER.email]=Object.assign({created:Date.now()},OWNER);
    write(USERS_KEY,users);
  }
  var ready=dropDemoRecord().then(seedOwner);
  // Used by the verification dialog before posting: matches a username (name, email or email prefix) and password.
  // Returns the email of the account whose username and password match, or null.
  window.ncFindLogin=async function(name,pw){
    await ready;
    var users=read(USERS_KEY)||{},key=String(name||'').trim().toLowerCase(),found=null;
    Object.keys(users).forEach(function(e){var x=users[e];if(!found&&(e.toLowerCase()===key||String(x.name||'').toLowerCase()===key||e.split('@')[0].toLowerCase()===key))found=e});
    if(!found||!pw||users[found].active===false)return null;
    var c=await hash(pw,users[found].salt);
    return c.hash===users[found].hash?found:null;
  };
  window.ncCheckLogin=async function(name,pw){return !!(await window.ncFindLogin(name,pw))};
  // Persistent light/dark theme controls in the top-right company header.
  function setNovaTheme(mode){
    var chosen=mode==='dark'?'dark':'light';
    document.documentElement.setAttribute('data-theme',chosen);
    try{localStorage.setItem('phamatrico_theme',chosen)}catch(e){}
    var toggle=$('themeToggle');
    if(toggle){toggle.textContent=chosen==='dark'?'☀ Light Mode':'☾ Dark Mode';toggle.setAttribute('aria-label',chosen==='dark'?'Switch to light mode':'Switch to dark mode');toggle.title=toggle.getAttribute('aria-label')}
  }
  var savedTheme='light';try{savedTheme=localStorage.getItem('phamatrico_theme')||'light'}catch(e){}
  setNovaTheme(savedTheme);
  $('themeToggle').addEventListener('click',function(){var current=document.documentElement.getAttribute('data-theme')||'light';setNovaTheme(current==='dark'?'light':'dark')});

  /* Sign-in only: the screen always starts at Log in. Accounts are added by an Administrator under Users & Roles. */
  function hasActiveAdmin(users){return Object.keys(users).some(function(e){var u=users[e];return !!u&&(u.role||"admin")==="admin"&&u.active!==false})}

  function showHome(user){
    document.querySelector('main').hidden=true;document.body.classList.add('app');
    $('home').hidden=false;applyNav();show(takeOpenView()||'dash');
    $('uname').textContent=(user.name||user.email.split('@')[0]).toUpperCase();
  }
  /* After a successful sign-in the Log in page itself melts off the top-left corner in a liquid flow, and the dashboard (already loaded) shows underneath. An SVG ripple filter warps it while it moves. Skipped when the user prefers reduced motion. */
  function loginPageReveal(mainEl,parent,next,look){
    if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    var NS='http://www.w3.org/2000/svg';
    var svg=document.createElementNS(NS,'svg');
    svg.setAttribute('aria-hidden','true');svg.setAttribute('width','0');svg.setAttribute('height','0');
    svg.style.position='absolute';svg.style.width='0';svg.style.height='0';
    svg.innerHTML='<defs><filter id="ncLiquid" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">'+
      '<feTurbulence type="fractalNoise" baseFrequency="0.004 0.012" numOctaves="2" seed="7" result="noise">'+
        '<animate attributeName="baseFrequency" values="0.004 0.012;0.01 0.022;0.004 0.012" dur="1.2s" fill="freeze"/>'+
      '</feTurbulence>'+
      '<feDisplacementMap in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G">'+
        '<animate attributeName="scale" values="0;90;170;60" keyTimes="0;0.4;0.8;1" dur="1.2s" fill="freeze"/>'+
      '</feDisplacementMap></filter></defs>';
    document.body.appendChild(svg);
    var sheet=document.createElement('div');
    sheet.className='nc-login-sheet';sheet.setAttribute('aria-hidden','true');
    sheet.style.backgroundImage=look.image;sheet.style.backgroundColor=look.color;
    sheet.style.filter='url(#ncLiquid)';
    mainEl.hidden=false;
    sheet.appendChild(mainEl);
    document.body.appendChild(sheet);
    var done=false;
    function finish(){
      if(done)return;done=true;
      mainEl.hidden=true;
      parent.insertBefore(mainEl,next&&next.parentNode===parent?next:null);
      sheet.remove();svg.remove();
    }
    sheet.addEventListener('animationend',function(e){if(e.target===sheet)finish()});
    setTimeout(finish,1700);
    sheet.classList.add('go');
  }

  function showAuth(){
    $('home').hidden=true;document.querySelector('main').hidden=false;document.body.classList.remove('app');
    $('form').reset();say('');
  }

  $("toggle").onclick=function(){
    var p=$("password"),show=p.type==="password";
    p.type=show?"text":"password";
    this.textContent=show?"Hide":"Show";
    this.setAttribute("aria-label",show?"Hide password":"Show password");
  };

  $("form").addEventListener("submit",async function(e){
    e.preventDefault();
    var email=$("email").value.trim().toLowerCase(), pw=$("password").value;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){say("Enter a valid email address.","error");return}
    if(!pw){say("Enter your password.","error");return}
    var btn=$("submit");btn.disabled=true;say("");
    try{
      var users=read(USERS_KEY)||{};
      await ready;
      users=read(USERS_KEY)||{};
      var u=users[email];
      var check=u?await hash(pw,u.salt):null;
      if(!u||check.hash!==u.hash){say("Email or password is incorrect.","error");return}
      if(u.active===false){say("This account is disabled. Ask an administrator to enable it.","error");return}
      if(!inAccessHours(u)){var hr=roleHours(u);say("Sign-in for this account is allowed only between "+hr.from+" and "+hr.to+".","error");return}
      write(SESSION_KEY,{email:email});
      var loginLook=getComputedStyle(document.body),loginMain=document.querySelector('main');
      var look={image:loginLook.backgroundImage,color:loginLook.backgroundColor};
      var mainParent=loginMain.parentNode,mainNext=loginMain.nextSibling;
      showHome(u);
      loginPageReveal(loginMain,mainParent,mainNext,look);
    }catch(err){
      say("Something went wrong. Try again.","error");
    }finally{btn.disabled=false}
  });

  $('logout').onclick=function(){drop(SESSION_KEY);$('umenu').hidden=true;showAuth()};
  $('umb').onclick=function(e){e.stopPropagation();$('umenu').hidden=!$('umenu').hidden};
  document.addEventListener('click',function(){$('umenu').hidden=true});
  $('burger').onclick=function(){$('home').classList.toggle('collapsed')};
  $('home').classList.remove('collapsed');
  var items=[['◔','Mada Tech Solutions Analysis',[['dash','Dashboard','◧']]],['▲','Inventory',[['inv-setup','Inventory Setup','⚙'],['inv-journal','Inventory Adjustments','▤'],['st-mgr','Stock Audit','▣'],['st-entry','Stock Audit Entry','⊞'],['stock-mgr','Stock Manager','☷'],['price-formula','Price Formula','☑'],['stock-move','Stock Movement','✥'],['inv-reports','Inventory Reports','▦']]],['◉','Customers',[['s-cust-setup','Customer Acct Setup','⚙'],['s-quotes','Quotations','$'],['s-invoice','Sales Invoice','▦'],['s-dnote','Delivery Note','▣'],['s-cash-inv','Cash Invoice','▬'],['s-credit','Credit Notes','↩'],['s-journals','Customer Journals','▤'],['s-ageing','Customer Ageing','▨'],['s-statement','Customer Statement','☰'],['s-reports','Sales Reports','▦']]],['▬','Supplier',[['p-supplier-setup','Supplier Account Setup','⚙'],['p-supplier-invoices','Supplier Invoices','▤'],['p-goods-returned','Goods Returned','↩'],['p-supplier-journals','Supplier Journals','▤'],['p-supplier-ageing','Supplier Ageing','▨'],['p-supplier-statements','Supplier Statements','☰'],['p-purchases-reports','Purchases Reports','▦']]],['▣','Cashbook',[['cb-acc-setup','Cashbook Acc Setup','⚙'],['cb-customer-receipts','Customer Receipts','▤'],['cb-supplier-payments','Supplier Payments','▤']]],['▦','Financial Records',[['gl-exp-setup','Expense Account Setup','⚙'],['gl-expenses','Expenses','▤']]],['⚙','Admin &amp; Users',[['sec-users','Users &amp; Roles','⚿'],['co-details','Company Details','⚙'],['co-invoice','Invoice Appearance','▤'],['co-reps','Sales Representatives','☰'],['sec-clear','Clear Posted Records','⊘']]]];
  var VT={},PN={};
  $('nav').innerHTML=items.map(function(i,n){
    var sub=i[2]?`<div class='sub${n?'':' open'}' id='sub${n}'>`+i[2].map(function(s){VT[s[0]]=s[1];PN[s[0]]=i[1];return `<button data-view='${s[0]}'>${s[2]?`<span>${s[2]}</span>`:''}${s[1]}</button>`}).join('')+'</div>':'';
    return `<button${i[2]?` data-open='${n}'`:''}${n?'':` class='openb'`}><span>${i[0]}</span><b class='nl'>${i[1]}</b><em></em></button>`+sub}).join('');
  $('nav').onclick=function(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.dataset.view){show(b.dataset.view);return}
    var sel=b.dataset.open;
    if(sel!==undefined)$('home').classList.remove('collapsed');
    document.querySelectorAll('.sub.open').forEach(function(s){if(s.id!=='sub'+sel){s.classList.remove('open');s.previousElementSibling.classList.remove('openb')}});
    if(sel!==undefined){b.classList.toggle('openb',$('sub'+sel).classList.toggle('open'))}
  };
  function show(v){
    document.body.classList.toggle('plain-list',['p-supplier-invoices','s-cash-inv','s-invoice','inv-journal'].indexOf(v)>-1);
    if(!canView(v))v=firstView()||'noaccess';
    /* Always close the full-screen New/Edit Quotation workspace before changing modules.
       This keeps the quotation overlay from covering Dashboard, Inventory, Customers, etc. */
    var quotationOverlay=$('qModal');
    if(quotationOverlay) quotationOverlay.hidden=true;
    if($('crModal'))$('crModal').hidden=true;if($('spModal'))$('spModal').hidden=true;
    $('v-dash').hidden=v!=='dash';$('v-invrep').hidden=v!=='inv-reports';$('v-ij').hidden=v!=='inv-journal';$('v-stm').hidden=v!=='stock-move';if(v!=='stock-move'&&window.stmClose)window.stmClose();$('v-cn').hidden=v!=='s-credit';$('v-gr').hidden=v!=='p-goods-returned';if(v==='s-credit'&&window.cnOpen)window.cnOpen();if(v==='p-goods-returned'&&window.grOpen)window.grOpen();$('v-sm').hidden=v!=='stock-mgr';$('v-inv').hidden=v!=='inv-setup';$('v-cust').hidden=v!=='s-cust-setup';$('v-quotes').hidden=v!=='s-quotes';$('v-cash').hidden=v!=='s-cash-inv';$('v-sinv').hidden=v!=='s-invoice';$('v-supinv').hidden=v!=='p-supplier-invoices';$('v-supay').hidden=v!=='cb-supplier-payments';$('v-crec').hidden=v!=='cb-customer-receipts';$('v-sstmt').hidden=v!=='p-supplier-statements';$('v-cstmt').hidden=v!=='s-statement';$('v-cbacc').hidden=v!=='cb-acc-setup';$('v-supplier').hidden=String(v).indexOf('p-')!==0||v==='p-supplier-invoices'||v==='p-supplier-statements'||v==='p-goods-returned';if($('ciModal'))$('ciModal').hidden=true;if($('siModal'))$('siModal').hidden=true;$('v-users').hidden=v!=='sec-users';$('v-clear').hidden=v!=='sec-clear';$('v-noaccess').hidden=v!=='noaccess';$('v-co').hidden=!(v==='co-details'||v==='co-invoice'||v==='co-reps');$('coDetails').hidden=v!=='co-details';$('coInvoice').hidden=v!=='co-invoice';$('coReps').hidden=v!=='co-reps';if(v==='co-details'||v==='co-invoice'||v==='co-reps'){$('coTitle').textContent=VT[v];if(v==='co-reps'&&window.ncRepsOpen)window.ncRepsOpen()}$('v-page').hidden=(v==='gl-exp-setup'||v==='gl-expenses'||v==='price-formula'||v==='stock-move'||v==='co-details'||v==='co-invoice'||v==='co-reps'||v==='dash'||v==='inv-journal'||v==='stock-mgr'||v==='inv-setup'||v==='s-cust-setup'||v==='s-quotes'||v==='s-cash-inv'||v==='s-invoice'||v==='s-credit'||v==='p-supplier-invoices'||v==='cb-acc-setup'||v==='cb-supplier-payments'||v==='cb-customer-receipts'||v==='s-statement'||v==='sec-users'||v==='sec-clear'||v==='noaccess'||String(v).indexOf('p-')===0);if(String(v).indexOf('p-')===0&&v!=='p-supplier-invoices'&&v!=='p-goods-returned'&&window.supplierPurchaseOpen)window.supplierPurchaseOpen(v);
    if(v==='dash'&&window.dashOpen)window.dashOpen();
    if(v==='inv-journal'&&window.ijOpen)window.ijOpen();
    if(v==='stock-move'&&window.stmOpen)window.stmOpen();
    if(v==='stock-mgr'&&window.smOpen)window.smOpen();
    if(v==='inv-reports'&&window.irOpen)window.irOpen();
    if(v==='s-quotes'&&window.quotesOpen)window.quotesOpen();
    if(v==='s-cash-inv'&&window.cashOpen)window.cashOpen();if(v==='s-invoice'&&window.salesOpen)window.salesOpen();
    if(v==='p-supplier-invoices'&&window.supplierInvoicesOpen)window.supplierInvoicesOpen();
    if(v==='cb-supplier-payments'&&window.supplierPaymentsOpen)window.supplierPaymentsOpen();
    if(v==='cb-customer-receipts'&&window.customerReceiptsOpen)window.customerReceiptsOpen();
    if(v==='p-supplier-statements'&&window.supplierStatementOpen)window.supplierStatementOpen();
    if(v==='s-statement'&&window.customerStatementOpen)window.customerStatementOpen();
    if(v==='cb-acc-setup'&&window.cbAccOpen)window.cbAccOpen();if(v==='sec-users'&&window.ncUsersOpen)window.ncUsersOpen();if(v==='sec-clear'&&window.ncClearOpen)window.ncClearOpen();
    if(v==='s-cust-setup'&&window.ncCustomersOpen)window.ncCustomersOpen();
    if(v==='p-supplier-setup'&&window.ncSuppliersOpen)window.ncSuppliersOpen();
    ['gl-exp-setup','gl-expenses','price-formula'].forEach(function(k){$('v-'+k).hidden=v!==k});
    if(v==='gl-exp-setup'&&window.glExpSetupOpen)window.glExpSetupOpen();
    if(v==='gl-expenses'&&window.glExpensesOpen)window.glExpensesOpen();
    if(v==='price-formula'&&window.pfOpen)window.pfOpen();
    $('pgt').innerHTML=VT[v];
    $('crumbTxt').innerHTML='Home / '+PN[v]+' / <u>'+VT[v]+'</u>';
    document.querySelectorAll('.sub button').forEach(function(x){x.classList.toggle('on',x.dataset.view===v)});
  }
  var usd=function(n){return 'KSh '+n.toLocaleString('en-US')};
  (function cust(){
    var KEY='nc_customers';
    var CATS=['TRADE DEBTORS','CASH DEBTORS'],CNAMES=['RETAIL CUSTOMERS','WHOLESALE CUSTOMERS','GOVERNMENT'];
    var SEED=[['CUS0072','ABSHA PHARMACY','254','',0,0,200000,0,'',1],['CUS0081','AFRONEXT PHARMA LIMITED','254','',0,0,100000,0,'',1],['CUS0094','AGIMED CHEMIST','254','',0,0,100000,0,'',1],['CUS0013','AIBLE PHARMACY','254','',0,0,100000,14864,'',1],['CUS0036','AL-BASRAH HOSPITAL','254','Kenya',0,1,1000000,178587.39,'',1],['CUS0086','AMEKECHEM CHEMIST','254','',0,0,100000,0,'',1],['CUS0105','APPLEWOOD MEDICAL CENTRE','254','',0,0,50000,0,'',1],['CUS0074','ATIKA MEDICAL CLINIC','254','',0,0,100000,0,'',1],['CUS0005','BALAMBALA SUB - COUNTY HOSP','254724486366','Kenya',0,2,1000000,0,'',1],['CUS0004','BALAMBALA SUB-COUNTY HOSPITAL','2547','Kenya',1,2,1000000,0,'',0],['CUS0114','BARNOS MEDICARE','254','',0,0,100000,-0.001,'',1],['CUS0090','BEHRUZ GENERAL TRADING COMPANY LTD','254','',1,1,10000000000,0,'',1],['CUS0054','BIAFRA LIONS DISPENSARY','254','',0,2,1000000,0,'',1],['CUS0001','MED-AFRO SUPPLIES LIMITED','254','',0,1,1000000,253220,'',1],['CUS0008','BIOTRUST PHARMACY','254721122945','Kenya',0,0,1000000,0,'',1],['CUS0113','BROCARE MEDICAL CENTRE','254','',1,0,100000,6456,'',0],['CUS0011','CANA HOSPITAL','254722278268','Kenya',0,0,2100000,1783543.25,'',1],['CUS0109','CAREVIBE COMPANY LIMITED','254','',0,0,100000,0,'',1],['CUS0070','CARLTONS CHEMIST LTD-WILSON AIRPORT','254742404648','Kenya',0,0,150000,140245.46,'P052291357Z',1],['CUS0029','CAROCEL PHARMACEUTICAL','254','',0,1,1000000,12307.87,'',1]];
    var list=null;
    try{list=JSON.parse(localStorage.getItem(KEY))}catch(e){}
    if(!Array.isArray(list))list=SEED.map(function(r){return {id:r[0],name:r[1],email:'',phone:r[2],country:r[3],location:'',cat:CATS[r[4]],cn:CNAMES[r[5]],cur:'Home Currency',limit:r[6],bal:r[7],pin:r[8],blk:0,reg:r[9],zr:0}});
    list.forEach(function(c){if(c.location==null)c.location=''});
    window.ncCustomers=function(){return list};
    function actualBal(c){return window.ncActualBalance?window.ncActualBalance(true,c.id):Number(c.bal||0)}
    window.ncCustomersOpen=function(){render()};
    function save(){try{localStorage.setItem(KEY,JSON.stringify(list))}catch(e){}}
    var sel={},page=0,delArm=0,delT=null,mT=null,editing=null;
    var esc=function(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    var fm=function(n){return Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    var selKeys=function(){return Object.keys(sel).filter(function(k){return sel[k]})};
    var byId=function(id){return list.filter(function(c){return c.id===id})[0]};
    function note(t){$('cMsg').textContent=t;clearTimeout(mT);mT=setTimeout(function(){$('cMsg').textContent=''},4000)}
    function resetDel(){delArm=0;$('cDel').textContent='Delete'}
    function genId(){var mx=0;list.forEach(function(c){var t=/^CUS([0-9]+)$/.exec(c.id);if(t&&+t[1]>mx)mx=+t[1]});return 'CUS'+('0000'+(mx+1)).slice(-4)}
    function opts(id,arr,all){$(id).innerHTML=(all?`<option value=''>${all}</option>`:'')+arr.map(function(x){return `<option>${x}</option>`}).join('')}
    opts('cFName',CNAMES,'All category names');opts('kCatName',CNAMES);var COUNTIES=['Baringo','Bomet','Bungoma','Busia','Elgeyo-Marakwet','Embu','Garissa','Homa Bay','Isiolo','Kajiado','Kakamega','Kericho','Kiambu','Kilifi','Kirinyaga','Kisii','Kisumu','Kitui','Kwale','Laikipia','Lamu','Machakos','Makueni','Mandera','Marsabit','Meru','Migori','Mombasa','Murang’a','Nairobi','Nakuru','Nandi','Narok','Nyamira','Nyandarua','Nyeri','Samburu','Siaya','Taita-Taveta','Tana River','Tharaka-Nithi','Trans Nzoia','Turkana','Uasin Gishu','Vihiga','Wajir','West Pokot'];opts('kLocation',COUNTIES,'Select county');
    function view(){
      var q=$('cq').value.trim().toLowerCase(),b=$('cFName').value;
      return list.filter(function(c){return (!b||c.cn===b)&&(!q||(c.id+' '+c.name+' '+c.phone+' '+c.cn).toLowerCase().indexOf(q)>-1)}).sort(function(x,y){return x.name.localeCompare(y.name)});
    }
    var HEAD=['CustomerID','CustomerName','Email','Phone','Location','CategoryName','CreditLimit','Balance','Pin','Blocked','Registered'];
    function chk(v,l){return `<td><input type='checkbox' disabled ${v?'checked':''} aria-label='${l}'></td>`}
    function render(){
      var l=view(),n=+$('cRows').value,pages=Math.max(1,Math.ceil(l.length/n));
      if(page>=pages)page=pages-1;
      var from=page*n,rows=l.slice(from,from+n),all=rows.length>0&&rows.every(function(c){return sel[c.id]});
      $('cCount').innerHTML=`<b>${rows.length}</b> customers displayed out of <b>${list.length}</b> customers`;
      $('ct').innerHTML=`<thead><tr><th><input type='checkbox' id='cAllCb' aria-label='Select all on page' ${all?'checked':''}></th>${HEAD.map(function(h,i){return `<th class='${i===5||i===6?'r':''}'>${h}</th>`}).join('')}</tr></thead><tbody>`+(rows.length?rows.map(function(c){return `<tr class='${sel[c.id]?'sel':''}' data-code='${esc(c.id)}'><td><input type='checkbox' data-sel='${esc(c.id)}' ${sel[c.id]?'checked':''} aria-label='Select ${esc(c.id)}'></td><td><button class='lk' data-edit='${esc(c.id)}'>${esc(c.id)}</button></td><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td>${esc(c.phone)}</td><td>${esc(c.location||'')}</td><td>${esc(c.cn)}</td><td class='r'>${fm(c.limit)}</td><td class='r'>${fm(actualBal(c))}</td><td>${esc(c.pin)}</td>${chk(c.blk,'Blocked')}${chk(c.reg,'Registered')}</tr>`}).join(''):`<tr><td class='empty' colspan='12'>No customers match your search.</td></tr>`)+'</tbody>';
      $('cRange').textContent=l.length?`${from+1}-${from+rows.length} of ${l.length}`:'0-0 of 0';
      $('cPrev').disabled=page===0;$('cNext').disabled=page>=pages-1;
    }
    /* A customer is a cash customer or a sales (credit) customer. Records without a stored type get one from their terms and limit. */
    function typeOf(c){
      if(c&&(c.ctype==='cash'||c.ctype==='sales'))return c.ctype;
      return (Number(c&&c.limit)>0||(!!(c&&c.payTerm)&&c.payTerm!=='Cash on Delivery'))?'sales':'cash';
    }
    window.ncCustType=function(x){var c=typeof x==='string'?list.filter(function(r){return r.id===x})[0]:x;return c?typeOf(c):null};
    function selType(t){
      $('kCType').value=t||'';
      document.querySelectorAll('.ctype-btn').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.ctype===t?'true':'false')});
    }
    document.querySelectorAll('.ctype-btn').forEach(function(b){b.addEventListener('click',function(){
      var t=this.dataset.ctype;selType(t);
      if(t==='cash')$('kPayTerm').value='Cash on Delivery';
      else if($('kPayTerm').value==='Cash on Delivery')$('kPayTerm').value='30 days';
      $('kErr').textContent='';
    })});
    function openForm(id){
      var c=id?byId(id):null;editing=c?c.id:null;
      $('cFt').textContent=c?'Edit customer':'New customer';
      $('kName').value=c?c.name:'';$('kId').value=c?c.id:genId();$('kPhone').value=c?(c.phone||''):'254';
      $('kEmail').value=c?(c.email||''):'';
      $('kLocation').value=c?(c.location||''):'';$('kTown').value=c?(c.town||''):'';selType(c?typeOf(c):'');
      $('kCatName').value=c?c.cn:CNAMES[0];
      $('kLimit').value=c?c.limit:'';$('kPayTerm').value=c?(c.payTerm||'Cash on Delivery'):'Cash on Delivery';$('kBal').value=c?fm(c.bal):'0.00';$('kPin').value=c?c.pin:'';
      $('kReg').checked=c?!!c.reg:true;
      $('kErr').textContent='';$('cModal').hidden=false;$('kName').focus();
    }
    function setBlk(v){var k=selKeys();if(!k.length){note('Select the customers first.');return}list.forEach(function(c){if(sel[c.id])c.blk=v});save();render();note(k.length+' customer(s) '+(v?'blocked':'unblocked')+'.')}
    $('ct').onchange=function(e){
      var t=e.target;
      if(t.id==='cAllCb'){var n=+$('cRows').value;view().slice(page*n,page*n+n).forEach(function(c){sel[c.id]=t.checked?1:0})}
      else if(t.dataset.sel!==undefined){sel[t.dataset.sel]=t.checked?1:0}
      render();
    };
    $('ct').onclick=function(e){
      var b=e.target.closest('[data-edit]');if(b){openForm(b.dataset.edit);return}
      if(e.target.closest('input,button'))return;
      var tr=e.target.closest('tbody tr[data-code]');if(!tr)return;
      var k=tr.dataset.code,only=sel[k]&&selKeys().length===1;sel={};if(!only)sel[k]=1;render();
    };
    $('cq').oninput=function(){page=0;render()};
    $('cqx').onclick=function(){$('cq').value='';page=0;render();$('cq').focus()};
    ['cFName','cRows'].forEach(function(id){$(id).onchange=function(){page=0;render()}});
    $('cPrev').onclick=function(){page--;render()};
    $('cNext').onclick=function(){page++;render()};
    $('cFilter').onclick=function(){$('cFilt').hidden=!$('cFilt').hidden};
    $('cNew').onclick=function(){openForm(null)};
    $('cEdit').onclick=function(){var k=selKeys();if(k.length!==1){note('Select one customer to edit.');return}openForm(k[0])};
    $('cAct').onclick=function(e){e.stopPropagation();$('cMenu').hidden=!$('cMenu').hidden};
    $('cBlk').onclick=function(){setBlk(1)};
    $('cUnb').onclick=function(){setBlk(0)};
    document.addEventListener('click',function(){$('cMenu').hidden=true});
    $('cDel').onclick=function(){
      var k=selKeys();
      if(!k.length){note('Select the customers to delete first.');return}
      var busyC=k.filter(function(id){return window.ncHasActivity(true,id)});
      if(busyC.length){note(busyC.join(', ')+(busyC.length===1?' has':' have')+' transactions and cannot be deleted. Nothing was deleted.');return}
      ncConfirmDelete('Are you sure you want to delete '+k.length+' customer(s)? This action cannot be undone.',function(){
      list=list.filter(function(c){return !sel[c.id]});sel={};save();resetDel();render();note(k.length+' customer(s) deleted.');});
    };
    /* Customer listing: [name, phone, county, town]. Rows with no county were left out at import. */
    var LISTING=[["AALIM MEDICAL CENTRE","254701885118","Nairobi",""],["AARAN PHARMACY","254722724992","Nairobi",""],["ABADOL HEALHCARE","254700000258","Nairobi",""],["ABDI ADAN","254727461561","Nairobi",""],["ABDI MAHAT","25400000","Nairobi",""],["ABDIFATAH CHOKAA","254718661605","Nairobi","CBD"],["ABDIMAHAT(XAYAAT)","254731506410","Garissa","Hagadera"],["ABDIRAHMAN / SIYAT DHGLY","254798872244","Garissa",""],["ABDIWAHAB","254700003575","Nairobi",""],["ABDULLAHI JANNAGALE-DAGAHLEY","2540000","Garissa",""],["ABMALI PHARMACEUTICALS","254722328472","Nairobi",""],["ABRAAJ PHARMACY","254714435767","Nairobi",""],["ABRAPHARMA","254716288439","Nairobi",""],["ABRAR HEALTH SERVICES","254721977609","Nairobi",""],["ABRAR HEALTH SERVICES -DONHOLM GREEN","254721977604","Nairobi",""],["ABYAN HOSPITAL- JUJA B ESTATE","254799991228","Nairobi",""],["ACE NORTHERN HOSPITAL LIMITED","254714575574","Mombasa",""],["ACHUDAN MEDICAL CENTER MLOLONGO","254721671675","Nairobi",""],["ADDIS PHARMACY","254721970867","Marsabit","Moyale"],["ADHI ISIOLO","254011478831","Isiolo",""],["ADHI ISIOLO TOWN","254011478831","Isiolo",""],["AFMADOW HOSPITAL","254","Nairobi","CBD"],["AFNAAN HEALTHCARE","254711730547","Garissa",""],["AFRICARE PHARMCY - DAGORETTI CORNER","254721533483","Nairobi",""],["AFROMED PHARMACY","254722985756","Nairobi",""],["AGAPHARM PHARMACEUTICALS","254716825414","Nairobi",""],["AHLI HOSPITAL - KITENGELA","254720750918","Nairobi",""],["AHWAN PHARMACEUTICALS LIMITED","254213456789","Nairobi",""],["AINUL QAMAR PHARMACY","254721589734","Garissa",""],["AJMAL PHARMACY","254768914400","Nairobi",""],["AJMIM PHARMACY","254722406547","Nairobi",""],["AKMAL PHARMA LIMITED","254","Isiolo",""],["AL ABRASH PHARMACEUTICALS LTD","254727277269","Garissa",""],["AL AQSAN CHEMIST- LAMU","254740395484","Lamu",""],["AL -ASWAD PHARMACY","254792490544","Nairobi",""],["AL BASRAH HOSPITAL","254797962012","Nairobi",""],["AL DAYAH-GARISSA","254727962988","Garissa",""],["AL -FATAH HAGADER","254","Garissa","Hagadera"],["AL FURQAN PHARMACEUTICALS LTD","254720277306","Wajir",""],["AL GHANIM HOSPITAL -DAGAHLEY","254654645","Garissa",""],["AL HABIB MASALAANI","254727783667","Garissa",""],["AL HAMDU DOBLEY","254","Garissa","Hagadera"],["AL- HIDDAYA PHAR LTD","254788888882","Nairobi",""],["AL HUDA","254743756275","Garissa","Dadaab"],["AL ISRA MEDICAL CENTRE SECTION 3","254748746621","Nairobi",""],["AL- KHEIRAT PHAMACY LTD","254725316626","Garissa",""],["AL MANAR MEDICAL CENTRE","254855555555","Nairobi",""],["AL NAAFIC PHARMACY LTD","254725343052","Garissa",""],["AL NACIIM MEDICAL -DADAAB","254724679993","Garissa","Dadaab"],["AL NAJAH PHARMACY","254114018076","Nairobi","CBD"],["AL RAQEEB PHARMACY","254727262492","Nairobi",""],["AL-AQSA HOSPITAL EASTLEIGH- SECTION 1","254727429999","Nairobi",""],["AL-AZHAR PHARMACY","254721454003","Nairobi",""],["AL-AZHAR PHARMACY LTD","254721454002","Nairobi",""],["ALBAMA CHEMIST","254729526425","Nairobi",""],["ALBANI HOSPITAL","254780668763","Isiolo",""],["ALFA KING PHARMACY","254720148278","Nairobi",""],["AL-FAJRI PHARMACEUTICALS LIMITED-","25417364425","Garissa",""],["ALFI ULTRAPHARM COMPANY LTD","254714131886","Kajiado","Kitengela"],["AL-HIDAYA-HABASWEINE","254258588856","Wajir",""],["ALI HAGAR PHARMACY GARISSA","254717341165","Garissa",""],["AL-IBRAR PHARMCY SECTION 3","254722873054","Nairobi",""],["AL-JALEEL MEDICAL CARE AND PHARMACY","254725026628","Nairobi",""],["AL-KHAIF PHARMACY LTD","254723450059","Nairobi","CBD"],["ALLIANCE HOSPITAL-EASTLEIGH","254792424408","Nairobi",""],["ALLIUM PHARMCY","254728162948","Nairobi",""],["ALLIUM PHARMCY","254728162947","Nairobi",""],["ALPHA CHEMIST BABADOGO","254720685677","Nairobi",""],["AL-RIYAQ MEDICAL CLINIC SECTION 3","254721678529","Nairobi",""],["AL-SHUKRI PHARMACY-HAGARDERA","254748132788","Garissa",""],["ALTONS PHARMACY - FEDHA","254796944645","Nairobi",""],["ALWADI MEDICAL","254729422864","Nairobi",""],["ALWADI MEDICAL","254729422865","Nairobi",""],["AMAC PHARMACY-KAJIADO","254102340041","Kajiado",""],["AMANSAN MASALAANI","254723395970","Garissa",""],["AMC MEDICAL CENTER- EASTLEIH 19TH STREET","254703301238","Nairobi",""],["AMILAX PHARMA 2","254797946369","Isiolo",""],["AMILAX PHARMACEUTICALS","0","Nairobi",""],["AMIN - DHOBLEY","254100000000","Garissa","Hagadera"],["AMIRA MEDICAL CLINIC","254729668988","Nairobi",""],["ANAYA PHARMACEUTICALS","254708327139","Nairobi",""],["ANDRON CHEMIST","254720028957","Nairobi",""],["ANFAC NURSING HOME-GARISSA","254726174184","Garissa",""],["ANKARA DDD","254722661","Garissa","Dadaab"],["ANTIDOTE CLINIC","254724229572","Nairobi",""],["APOLLO MEDICARE- BURUBURU","254718642279","Nairobi",""],["APTUS LIMITED","254720","Kajiado","Ongata Rongai"],["ARAREST HEALTHCARE LIMITED","254723143016","Mombasa",""],["ARFAAT PHARMACY-JAMSTREET","254722830804","Nairobi",""],["ARINEX PHARMACY LTD","254792171883","Bungoma",""],["ARQAM MEDICAL CENTRE","254","Garissa",""],["ASAD HOSPITAL-HAGARDERA","254716866870","Garissa",""],["ASNAN DENTAL CLINIC","254748463110","Isiolo",""],["ASPEN HOSPITAL","254098675432","Nairobi",""],["ASTER HEALTHCARE CHAKA MALL LIMITED","254","Nairobi",""],["ATOM PHARMACEUTICALS LTD","254721229032","Mombasa",""],["AUKA PHARMACY MOWLEM","254726521166","Nairobi",""],["AVILA CHEMISTS LIMITED","254711304299","Nairobi",""],["AYANLE PHARMACY DONHOLM","254722382595","Nairobi",""],["BABA DOGO MEDICAL CLINIC","254723866778","Nairobi",""],["BAITUL SHIFAC MEDICAL","254743901670","Garissa",""],["BAITUL TIBA","254717071822","Nairobi",""],["BAMED MEDICAL CENTRE LIMITED","254721429996","Nairobi",""],["BAMS PHARMACY","254729377680","Nairobi",""],["BARAKA PHARMACY-LUNGALUNGA","254723064631","Nairobi",""],["BARTON PHAMACY","254722571685","Nairobi",""],["BASMA MEDICAL CENTER","254720447885","Nairobi",""],["BAYYINAH PHARMACEUTICALS LTD","254742006386","Marsabit","Moyale"],["BEBRAMED PHARMACEUTICALS","254799415238","Nairobi",""],["BEIN MEDS","254766666554","Nairobi",""],["BETAHEALTHCARE- KOSGEI","254729452295","Nairobi",""],["BETHANY PHARMACY -KAWANGWARE","254728972388","Nairobi",""],["BETTER LIFE MEDICAL-GSA","254","Garissa",""],["BIAFRA SPECIALITY HOSPITAL","254708404746","Nairobi",""],["BIDOMS CHEMIST- D0 KAYOLE","254722741051","Nairobi","Kayole"],["BIGPHARMA PHARMACY","254702326575","Nairobi",""],["BILLAN PHARMACY","254","Isiolo",""],["BINGWA PHARMACY","254728556404","Nairobi",""],["BIOJOS PHARMACY- SOSSIAN","254707778009","Nairobi",""],["BIONET PHARMA LIMITED","254720676006","Garissa",""],["BIONICHE LIMITED","254716153530","Nairobi",""],["BIOPHASE KENYA LIMITED","254718816219","Nairobi","Westlands"],["BISHAR PHARMACY","254729698189","Garissa",""],["BIYON 2 PHARMACY","254721668272","Nairobi",""],["BIYON HEALTH CARE LTD","254721668","Nairobi",""],["BLOOM HEALTHCARE LTD-MACHAKOS","254733506626","Machakos",""],["BLUE RIDGE MEDICAL LTD","254733506629","Nairobi",""],["BLUE VALLEY SPRINGS","254726752031","Nairobi",""],["BOJI MEDICAL CENTER","254742836061","Mandera",""],["BOMA MEDICARE LTD","254720307518","Migori",""],["BONAFYA PHARMACY","254700057991","Nairobi",""],["BOSH MEDICAL CENTRE LIMITED","254720728171","Nairobi",""],["BOSONGO MEDICAL CENTRE","254728469650","Kisii",""],["BRAYKIM PHARMACY","254756348289","Nairobi",""],["BRENCH CHEMIST-HURUMA","254712017502","Nairobi",""],["BRIGHTWELL ENTERPRISES","254721899689","Nairobi",""],["BRIMAXA HOSPITAL LIMITED - BUSIA","254722896599","Busia",""],["BRIPAMU PHARMACY- PIPELINE","254722674001","Nairobi",""],["BRIXTON CHEMIST EASTLEIGH","254720356689","Nairobi",""],["BROM CHEMIST - MAASAI GATE","254717103547","Nairobi",""],["BUJAGALI PHARMACY","254787719080","Nairobi",""],["BUJUKHALIFA HEALTHCARE","254722919778","Mandera",""],["BULA JUU PHARMACY","254714156941","Wajir","Habaswein"],["BULSHAWI PHARMACY- HAGDERA","254724232234","Garissa",""],["BUNGOMA CHEMIST LTD","254722202484","Bungoma",""],["BURHAN ESTATE MEDICAL GATE B","254722165961","Nairobi",""],["BUTHUL PHARMACY & DENTAL","254711881120","Nairobi",""],["BY FAITH CHEMIST -BABADOGO","254","Nairobi",""],["CADIZ PHARMACY","254723603355","Nairobi","CBD"],["CAINE DECHA LTD","254798431131","Nairobi",""],["CAJWA PHARMACY","254721506888","Nairobi",""],["CAMEL PHARMACEUTICALS","25421357634","Wajir",""],["CANA HOSPITAL","254717446171","Nairobi",""],["CARESPHERE CHEMIST","254719567864","Nairobi",""],["CARMEL HOSPITAL","254729428648","Nairobi",""],["CASSIA PHARMACY- SOUTH C","254790168195","Nairobi",""],["CEISTEIN PHARMACY","254","Nairobi",""],["CELESTIAL PHARMACY-KASARANI","254708606384","Nairobi",""],["CELLY PHARMACY","254724582518","Nairobi",""],["CHALEMWAS PHARMACY LTD","254723041400","Nairobi",""],["CHAMALO MEDICAL CLINIC - KILIFI","254721891811","Kilifi",""],["CHENZEN GENERAL SUPPLIERS LTD","254727968712","Bungoma",""],["CISTEIN PHARMACEUTICALS (K) LIMITED","254722854321","Nairobi",""],["CITY LINK PHARMA LTD - LIKONI ROAD","254727623732","Nairobi",""],["CITY STAR PHARMACY","254723353416","Nairobi",""],["CLAD CARE MEDICAL(KASARANI)","254700474709","Nairobi",""],["CLEVERHEAL COTTAGE HOSPITAL-JOSKA,","254725722968","Nairobi",""],["CMC MEDICAL CENTRE","254723399849","Nairobi",""],["COCO DENTAL-FEISAL","254722357439","Nairobi",""],["CODIRECT COURIER AND FULFILLMENT CENTRE","254722889925","Nairobi",""],["COLEV PHARMACY","254712843369","Nairobi",""],["COMMUNITY MEDICAL CENTER","254720150166","Mandera",""],["CONTRACT PHARMACEUTICALS-ATHIRIVER","254723913410","Machakos","Athi River"],["COSGUROW","254787878785","Nairobi",""],["COUNTY LINK PHARMACEUTICALS LTD","254720847847","Garissa",""],["COUNTY MEDICAL(ABDI FAREY )-IFO","254723303616","Garissa","Hagadera"],["COXI AFRICA LIMITED","25417050759","Nairobi",""],["CRESIB PHARMACY","254792714839","Nairobi",""],["CROWN SPECIALIST CENTRE LIMITED","254722163777","Nairobi",""],["CUREQUEST PHARMACY","254790560730","Nairobi",""],["CURESPAN PHARMA LIMITED","254718592278","Nairobi",""],["CURESPAN PHARMA LIMITED","254718592270","Nairobi",""],["DACCAL PHARMACY - IMARA","254740137394","Nairobi",""],["DADAAB MEDICAL CLINIC- DADAAB","254721669744","Nairobi",""],["DAGAN PHARMACY- GAR","254704353212","Garissa",""],["DAHLIA PHARMACY","254798390130","Nairobi",""],["DAJAL PHARMACY","254112848182","Nairobi",""],["DALMUS CHEMIST - VOI","254222","Nairobi",""],["DALNURSHE PHARMACY- GARISSA","254715507828","Garissa",""],["DANMED PHARMACEUTICALS LTD","254746664017","Nairobi",""],["DANTEZ MEDICAL CENTRE- MLOLONGO","254706010637","Nairobi",""],["DARILIFE HEALTHCARE LTD","254740546483","Nairobi",""],["DARUL SALAM PHARMACY","254799661699","Nairobi",""],["DARUU AL-SHIFAA","254724370647","Garissa",""],["DASHINI PHARMA- GREATWALL","254700713495","Nairobi",""],["DASPHARM CHEMISTS","254724936009","Nairobi",""],["DAWAFIRST HOSPITAL-PANGANI","254724907003","Nairobi",""],["DAWAFLOW PHARMA LTD","254721816068","Nairobi",""],["DAWANEX PANGANI","254712345672","Nairobi",""],["DAWANEX PHARMACEUTICALS -PANGANI","254706337186","Nairobi",""],["DAWASAFE HOSPITAL","254722131656","Nairobi",""],["DAYAH PHARMACY","254721117798","Nairobi",""],["DAYMED PHARMACY-MATHARE AREA","254759262114","Nairobi",""],["DEEGAN PHARMACY GARISSA","254978757646","Garissa",""],["DEEQ RABI IFO","254721487176","Garissa","Hagadera"],["DELACHEM PHARMACY","254713140914","Nairobi",""],["DELCHEM PHARMACY-SOWETO OPPOSITE","254723718067","Nairobi",""],["DENTOCRAFT HEALTHCARE-USHIRIKA","254729060479","Nairobi",""],["DE-RIGNA DIAGNOSTIC & GENERAL SUPPLIES","254716090793","Nairobi",""],["DRUG SURG PHARMCY","254728703289","Nairobi",""],["EAGLES MEDICAL CLINIC-KANGEMI","254718298150","Nairobi",""],["EASTON PHARMACY","254720003726","Nairobi",""],["EDEN CHEMIST-SOUTH B OPP KENYA KIDS","254723963765","Nairobi",""],["EDEN PRESTIGE FAMILY CHEMIST","254727461735","Nairobi",""],["EDGE PHARMACY","254704239107","Nairobi",""],["EGYPTIAN SPECIALIST MEDICAL CENTER","25471301752","Nairobi",""],["EL MECCA","254","Garissa",""],["EL MUTALIB PHARMACY(KUSSOW)","254720711208","Nairobi",""],["EL NAAZ","254","Garissa",""],["ELAMA PHARMACY","254721596900","Nairobi",""],["ELIKIM","254726788349","Nairobi",""],["ELYMOL CHEMIST CANDARIA BABADOGO","25400000000","Nairobi",""],["EMARA PHARMACY","254758294227","Nairobi",""],["EMBASSY DAGAHLEY","254705516770","Nairobi",""],["EMMY PHARM - SECTION 3","25421152257","Nairobi",""],["EMOMED PHARMACY","254719225522","Nairobi",""],["EMPAGOOD CUSTOMER","254","Nairobi",""],["ENNOVO PHARMACY","254722851480","Nairobi",""],["ENTALLOS PHARMACY","254733224608","Nairobi",""],["EQUITY AFIA","254765100000","Kajiado",""],["ERIANI SUPPLIES","254720762323","Nairobi",""],["EXCELL NURSING HOME","254790530099","Garissa",""],["FADLCARDA LEUKEMIA FOUNDATION","254768115508","Nairobi",""],["FAHAD NURSING HOME","254727312664","Nairobi",""],["FAIRFIELD MEDICAL CENTRE KITENGELA LTD","254729986736","Kajiado","Kitengela"],["FAIRVIEW MEDICAL CENTRE LIMITED","254721717225","Nairobi",""],["FAJ PHARMACY - KARIOBANGI","254708675753","Nairobi",""],["FAJR PHARMACY","254722262030","Nairobi",""],["FAMILY CARE MEDICAL","254722780015","Nairobi",""],["FAMILY FARE","254726256603","Nairobi",""],["FAMILY FARE CLINIC LIMITED","254727032840","Nairobi",""],["FASTHEAL PHARMACY","254726042173","Nairobi",""],["FASTMED PHARMACY UMOJA","254727170279","Nairobi",""],["FATUMA ALI HEALTHCARE-HAGADER(DR","254704341980","Garissa","Hagadera"],["FAVOUR MEDICAL SERVICES LTD","254725415981","Nairobi",""],["FAYYA NURSING HOME","25420757352","Marsabit","Moyale"],["FAZA PHARMACY & MEDICAL CENTER-","254713737635","Nairobi",""],["FEISAL IFO","254743470631","Garissa","Hagadera"],["FEMOMED PHARMACY","254790247376","Nairobi",""],["FEMURS ELENA PHARMACY","254720408365","Isiolo",""],["FIGTREE MEDICAL CLINIC","254722576878","Nairobi",""],["FIL-CARE CHEMIST","254726932814","Nairobi",""],["FIRST COMMUNITY PHARMACY","254724013385","Nairobi",""],["FLASH PHARMACY CARLIFONIA","254745395315","Nairobi",""],["FOKAS HOSPITAL MIHANGO","254711695550","Nairobi",""],["FRONTLINE MEDICAL CENTRE- MAJOR MURITHI","254722510606","Nairobi",""],["FUAD PHARMACEUTICALS LIMITED","254","Wajir",""],["GAKENIA MEDICAL CLINIC","254714461398","Nairobi",""],["GALA PHARMCY","25427305510","Nairobi",""],["GALAXY HOSPITAL","254718042995","Machakos","Athi River"],["GALAXY HOSPITAL LIMITED","254700","Isiolo",""],["GAMAN HEALTHCARE SECTION 3","254725242229","Nairobi",""],["GAMAN HEALTHCARE SERVICES","254785545464","Nairobi",""],["GANANA HEALTHCARE LTD SOUTH B","254706337180","Nairobi",""],["GARGAR MEDICAL CLINIC","254728415752","Mandera",""],["GARISA CHEMIST (HASSAN NOOR)","254720980346","Garissa",""],["GARISA CHILDREN HOSPITAL","254720847846","Garissa",""],["GARISSA - DOCTORS PLAZA","254721572868","Garissa",""],["GARISSA CHEMIST- ( HASSAN NOOR)","254720980340","Garissa",""],["GARISSA CHILDREN HOSPITAL","254700000001","Garissa",""],["GARISSA COUNTY REFERRAL HOSPITAL","254758722007","Garissa",""],["GARISSA DOCTORS PLAZA","254721572865","Garissa",""],["GARISSA ONCOLOGY - (HASSAN MAKKAH)","254729319856","Garissa",""],["GARISSA PHARMACY & NURSING LIMITED","254722126428","Garissa",""],["GATE PHARMACY","254768964199","Nairobi",""],["GATUNDU PHARMACY","25472284064","Nairobi",""],["GAZA DRUG MART LIMITED","254724832990","Marsabit","Moyale"],["GEDWEL HOSPITAL","2547101006","Nairobi",""],["GEEL PHARMA LIMITED","254722472728","Nairobi",""],["GENELO PHARMACY- TASIA","254722635510","Nairobi",""],["GENESIS CHEMIST-KANGEMI","254717420225","Nairobi",""],["GENOVILLE HEALTH CENTRE LTD","254718261339","Nairobi",""],["GERAFAX PHARMACY LTD","254","Nairobi",""],["GESAN PHARMACEUTICALS","254722297028","Nairobi",""],["GETLIFE CHEMIST","254715735344","Nairobi","Eastlands"],["GIFTED CHEMIST","254724347860","Nairobi",""],["GITHURAI CHEMISTS","254","Nairobi",""],["GITHURAI KIMBO CHEMIST","254720700565","Nairobi",""],["GLAD HEALTHCARE KENYA LIMITED","254254721702","Nairobi",""],["GLOBECARE HOSPITAL","25427251895","Nairobi",""],["GOLDCARE MED SUPPLIES LTD","254782714633","Nairobi",""],["GOLDEN SMILE PHARMACEUTICALS","254704323775","Nairobi",""],["GOODSTRAIN PHARMA LIMITED","254735720051","Nairobi",""],["GOODVIEW","254","Garissa","Hagadera"],["GRANDO MED CHEMIST","254254254","Nairobi",""],["GREENLIFE PHARMA LTD (c)","254708773205","Nairobi",""],["GUARDIAN CHEMIST","254728853805","Kiambu","Thika"],["GUARDIAN HOSPITAL LIMITED","254","Meru",""],["GUCCI PHARMACY","254726774295","Nairobi",""],["GULFWAY CARE CLINIC- EASTLEIGH SECTION 3","254743373369","Nairobi",""],["GWENA PHARMACY","254704763845","Nairobi",""],["HABIB DENTAL CLINIC- EASTLEIGH","254728102715","Nairobi",""],["HALANE PHARMACEUTICALS","254258787545","Nairobi",""],["HAMLINK HOSPITAL","254724753705","Nairobi",""],["HANZEL & SON","254720470282","Nairobi",""],["HARMONY MEDICAL","25471315424","Nairobi",""],["HASAF HEALTH CARE","254724360639","Nairobi",""],["HASHIM PHARMACEUTICALS- CBD","254733708693","Nairobi","CBD"],["HAVANA HOSPITAL LIMITED","254716238109","Marsabit",""],["HAYAT - IFO","254000098768","Nairobi",""],["HEALTHCARE CHEMIST- DUKA MOJA","254745491706","Nairobi",""],["HEALTHGATE HOSPITAL-PUMWANI","254790648980","Nairobi",""],["HEALTHGUARD PHARMACY","254790540867","Nairobi",""],["HEALTHHAVEN PHARMACEUTICAL LIMITED","254726389162","Garissa",""],["HELLGATE HOSPITAL","254785854623","Nairobi",""],["HESTON PHARMACY EASTLEIGH","254705046774","Nairobi",""],["HIBAQ MESTINON","254675753467","Nairobi","CBD"],["HIGHCARE MEDICAL","254722991193","Garissa","Hagadera"],["HIGHWAY PHARMACEUTICALS- WAJIR","254720502163","Wajir",""],["HIKMAS PHARMA","254722866407","Nairobi",""],["HILL WOOD HEALTHCARE LTD","254723604933","Kwale",""],["HILLOWCARE HOSPITAL LTD","254712345669","Wajir",""],["HIRSI WAJIR","254","Wajir",""],["HISH PHARMACY","254715729320","Garissa",""],["HOPE MEDICAL -CHALA TAVETA","254111476326","Nairobi",""],["HOPE PHARMACY","254714881996","Nairobi",""],["HORN AFRICA","254","Garissa",""],["HORSEET PHARMACY","254729387739","Nairobi",""],["HOTHAN MEDICAL CENTRE-WAJIR","2542222112","Wajir",""],["HOTHAN MEDICAL CENTRE--WAJIR","254525252","Wajir",""],["HUDO PHARMACY","254713140912","Nairobi",""],["HUKARE PHARMACY","254118418306","Nairobi",""],["HUMEIRA PHARMCY","254720720362","Nairobi",""],["HUSSEIN HAGADER","254725086011","Garissa",""],["IBAADO PHARMACEUTICALS","254788888097","Nairobi",""],["IBNU HAJJI CHEMIST","254722720401","Mombasa",""],["IBNUSINA PHARMACY","254722420496","Nairobi",""],["ICONIC PHARMACY - SECTION 3","254726060150","Nairobi",""],["IDEAL MEDICAL CLINIC","254722404404","Nairobi",""],["IFRAAZ PHARMACY LTD","254729802353","Garissa",""],["IFTIN EAST MEDICAL GARISSA","254721211024","Garissa",""],["IFTIN EAST PHARMACY","254710172483","Nairobi",""],["IKHLAS PHARMACY -ISIOLO","254722368949","Isiolo",""],["IKHWAN CHEMIST","254726125252","Nairobi",""],["IKHWAN PHARMACY- JUJA B","254723977973","Nairobi",""],["ILARA HEALTHCARE LTD","254712345676","Nairobi",""],["ILHAAM MEDICAL AND RECOVERY CENTER","254","Garissa",""],["ILSAN MEDICAL CENTRE","254723999991","Nairobi",""],["IMAN PHARMACEUTICALS","0726698510","Nairobi",""],["INNERCORE MEDICAL CENTER","254721242926","Nairobi",""],["INSPECTOR PHARMACEUTICALS","254726563674","Nairobi",""],["INSTACARE MEDICAL CENTRE","254700000009","Nairobi",""],["IRSHAD PHARMACY-BOMA YANGU","254722420496","Nairobi",""],["ISIOLO DRUGMART","254729940326","Isiolo",""],["ISMIR HOSPITAL -PARK ROAD","254710449062","Nairobi",""],["ISTAHIL MEDICAL CENTER","254721374016","Nairobi",""],["JAAMAC HAGADER","254703844348","Garissa","Hagadera"],["JACKLINE WAENI","254745678845","Nairobi",""],["JAGENYA PHARMACY","254701392661","Nairobi",""],["JAMAC PHARMACY HAGAR DERE","254703844343","Nairobi",""],["JAMARAT PHARMACY","254729162800","Nairobi",""],["JAMBO CHEMIST-WATAMU","254751505834","Kilifi",""],["JAMII HOSPITAL - IMARA","254723797444","Nairobi",""],["JAMLINK PHARMCY","254722399421","Nairobi",""],["JANAY CHEMIST LTD- KIBERA LAINI SABA NEAR","254727293655","Nairobi",""],["JANDAL PHARMACEUTICALS LTD","254721267004","Nairobi",""],["JASBED PHARMACEUTICALS-KEROKA/","254713448740","Kisii",""],["JAZAKA PHARMACY","254729571841","Nairobi",""],["JEMKAS PHARMA KENYA LIMITED","254796106142","Nairobi",""],["JIBRIL PHARMACY","254721566610","Nairobi",""],["JIRANI CARE HOSPITAL","254708832600","Nairobi",""],["JOCARE PHARMACY LIMITED","254115111436","Nairobi",""],["JOLICHEM PHARMACY","254720757323","Nairobi",""],["JORABIOTIC PHARMACEUTICALS STORES","254791442994","Nairobi",""],["JOSCHEM PHARMACY LIMITED","254723107943","Nairobi",""],["JULIE CHEMIST- HURUMA","254722471919","Nairobi",""],["JUNAID PHARMACY- GARISSA","254722281859","Garissa",""],["KAAFI DHOBLEY","254785421356","Garissa","Hagadera"],["KAJLAB PHARMACY-KAJIADO","254710774158","Kajiado",""],["KAKAMEGA FOREST HERITAGE FOUNDATION","254722849416","Nairobi",""],["KALALIO NURSING HOME","254254254254","Mandera",""],["KALALIO NURSING HOME-MANDERA","254722458208","Mandera",""],["KALIDAH PHARMACY","254704332005","Nairobi",""],["KAMOS PHARMACY","254720844968","Nairobi",""],["KAMWANGI CHEMIST- KAMWANGI TOWN - OPP","254722872435","Kiambu","Gatundu"],["KASARANI NURSING HOME","254798405820","Nairobi",""],["KASHE PHARMA LIMITED","254720488733","Nairobi",""],["KASUE PHARMACY LIMITED","254743265973","Kitui",""],["KATHIANI PHARMACY LIMITED","254722719426","Machakos",""],["KAYOLE PHARMACY","254","Nairobi",""],["KEATONS PHARMACEUTICAL LTD","254","Nairobi",""],["KEFFARR PHARMACEUTICALS","254708566773","Nairobi",""],["KEINDRASHA HEALTHCARE LTD","254703368550","Kajiado",""],["KEYSANE PHARMACY HAGARDERE","254719570071","Garissa",""],["KHALIFA BIN JASIM *HIGHSCHOOL*","254728147954","Kajiado","Ongata Rongai"],["KHALIFA BIN JASIM PRIMARY SCHOOL","254708283658","Kajiado","Ongata Rongai"],["KHALIFAH MEDICAL CENTRE","25428292343","Nairobi",""],["KHEYBAR PHARMACEUTICALS","254723200017","Nairobi",""],["KHULUD MEDICAL CLINIC","254714312145","Nairobi",""],["KIMANA ULTRACARE HOSPITAL LIMITED","254721873510","Nairobi",""],["KINGDOM PHARMACEUTICALS","25471062227","Nairobi",""],["KINOTI CHEMIST","254721819946","Nairobi",""],["KINSEN PHARMACEUTICALS LIMITED","254719774566","Nairobi",""],["KITGUM","254712277240","Nairobi",""],["KOMA MEDICAL CENTER- NEAR KOMAROCK","254717089524","Nairobi",""],["KUUN PHARMA LTD","254722811827","Nairobi","Parklands"],["KWA VONZA COTTAGE HOSPITAL LTD","254724764770","Machakos",""],["KWITU CHEMIST","254714130414","Nairobi",""],["KYLE PHARMA (K) LIMITED","254722480417","Machakos",""],["LABIKUS MEDICAL & DENTAL CARE","254720098804","Nairobi",""],["LAC PHARMACEUTICAL","254726402401","Vihiga",""],["LADNAN HOSPITAL LTD","2547672407","Nairobi",""],["LAISAMIS CATHOLIC HOSPITAL","2547008050","Isiolo",""],["LANDMARK PHARMACY-CALIFORNIA","254723047062","Nairobi",""],["LANEV COMPANY LIMITED","254701148111","Uasin Gishu","Eldoret"],["LATE NIGHT CHEMIST MAIIMAHIU","254711251592","Nairobi",""],["LATE NIGHT MINJILA","25471881677","Nairobi",""],["LATIA PHARMACY","254000000000","Nairobi",""],["LATIA-2 PHARMACY- CALIFORNIA","254792674708","Nairobi",""],["LATIVION HEALTHCARE LIMITED","254728649481","Nairobi",""],["LAXIS PHARMACY","254728673497","Nairobi",""],["LEBILLE PHARMACY- EASTLEIGH","254715571723","Garissa",""],["LENEXA HEALTHCARE LIMITED","254","Nairobi",""],["LESHAN CLINIC-KITENGELA","254715280081","Nairobi",""],["LIBAN HAGADER","254","Garissa","Hagadera"],["LIDO PHARMACEUTICALS","254711498563","Nairobi",""],["LIGHT HOUSE CHEMIST-PANGANI","254724455375","Nairobi",""],["LIGHT SHEPHERD HOSPITAL LTD","254701506640","Narok",""],["LINKAL CHEMIST -LUCKY SUMMER","254728760287","Nairobi",""],["LIYANA HEALTH CARE LIMITED","254725563221","Kiambu","Thika"],["LOSHAD PHARMA LTD","254724944560","Garissa",""],["LUTION CLINIC - TANA RIVER","25471845006","Nairobi",""],["LUXENBURG PHARMACY - BEE CENTRE","254798886761","Nairobi",""],["M.A.2 -","254784546541","Garissa","Hagadera"],["MAARUF MEDICARE CLINIC AND PHARMACY","254721867875","Wajir",""],["MAAZ CARE LIMITED","254","Nairobi",""],["MAAZ CARE LTD","254","Nairobi",""],["MACCABEEES HEALTHCARE LIMITED","254764567569","Nairobi",""],["MADINA HOSPITAL LTD","254721918141","Nairobi",""],["MADIWA HEALTHCARE","254712641575","Nairobi",""],["MADOGASHE MEDICAL SERVICES","254740771496","Garissa",""],["MADOGASHE SUB-COUNTY HOSPITAL","254737648078","Garissa",""],["MAHAT DHOBLEY","254","Garissa","Hagadera"],["MAHMED PHARMACY","254254745232","Nairobi",""],["MAIDA PHARMACY","254","Nairobi",""],["MAKKAAH (K) PHARMA LTD","254725549307","Garissa",""],["MALEZI HEALTHCARE","254729546068","Nairobi",""],["MAMA IBADO CHARITY","254712345671","Nairobi",""],["MANGA PHARM-ATHI RIVER","25472288954","Machakos","Athi River"],["MANIPAL MEDICAL CENTER","254791600802","Nairobi",""],["MARASMIO PHARMACY","254724965615","Taita-Taveta","Wundanyi"],["MARHABA PHARMACY","254724317936","Nairobi",""],["MARKAZ PHARMACEUTICALS","254725491177","Garissa",""],["MARKAZ PHARMACEUTICALS LTD 2","254254725491","Garissa",""],["MARKWEL MEDICAL CLINIC","254722510287","Nairobi",""],["MARSABIT LIBAN CHEMIST AND OPTICAL","254711370395","Marsabit",""],["MARWA CHEMIST BUSIA","254722225526","Busia",""],["MASSCARE PHARMACY LTD","254741551331","Nairobi",""],["MATFID PHARMA LIMITED-KATIKO POINT","254716510820","Nairobi",""],["MATHARE HOSPITAL","254700000000","Nairobi",""],["MATRAMAO PHARMACY","254","Mandera",""],["MAXIMA CLINC","254726473996","Nairobi",""],["MBUSYANI CHEMIST","254722535863","Kitui",""],["ME & DAN","254725153910","Nairobi",""],["MECCA HOSPITAL","254","Nairobi",""],["MEDIBANK MEDICAL CENTRE LIMITED","254704002268","Nairobi",""],["MEDICAL CAMPS -BIOGEX","254757370471","Nairobi",""],["MEDICAL LINK HOSPITAL-LUNGA LUNGA","254722323147","Nairobi",""],["MEDI-CREST","254242424242","Nairobi","CBD"],["MEDICYL HOSPITAL CARE LIMITED","254","Mandera",""],["MEDILAM HEALTHCARE","254728211286","Nairobi",""],["MEDINA DDD","254721214152","Garissa","Hagadera"],["MEDINA PHARMACY-HURUMA","254721801983","Nairobi",""],["MEDIOCARE PHARMACEUTICALS LTD","254723247626","Kisumu",""],["MEDIPOST PHARMACY- MATHARE STAGE","254726688006","Nairobi",""],["MEDITOP POINT HEALTHCARE LIMITED-","254722504759","Nairobi",""],["MEDIZEN PHARMACEUTICALS","254795316765","Nairobi",""],["MEDPOINT PHARMACY","254722500759","Nairobi",""],["MEDREAL MEDICAL CENTRE LIMITED","254721668272","Nairobi",""],["MEDSERV AFRICA LIMITED","254724040388","Nairobi",""],["MEGALIFE HOSPITAL LTD","254715472566","Nairobi",""],["MELIZAS PHARMACY CARE CENTRE","254728332242","Nairobi",""],["MERCILIN CLINIC","254720924333","Nairobi",""],["MERU FAMILY MEDICAL CENTRE LIMITED","254715804112","Meru",""],["METRALIFE KENYA LIMITED","254909","Nairobi","CBD"],["MEVER PHARMACY","254713083839","Nairobi",""],["MICRAJ HEALTH CARE","254722712864","Nairobi",""],["MIDLIFE PHARMA -EASTLEIGH 12TH STREET","254113088202","Nairobi",""],["MIDPOINT MEDICAL CENTRE LIMITED","254746242524","Wajir",""],["MIKULINZI HOSPITAL MOWLEM, KANGUNDIO","254725722969","Nairobi",""],["MILLAT PHARMACEUTICALS LIMITED","254724270076","Garissa",""],["MINHAJ PHARMA","254741170010","Nairobi",""],["MINHAJ PHARMACY","254741170010","Nairobi",""],["MINI DADAAB MEDICAL CENTRE-DADAAB","254729771474","Garissa","Dadaab"],["MINI DADAAB MEDICAL CENTRE--DADAAB","254729771474","Garissa","Dadaab"],["MIREMA DRUG STORE","254720003554","Nairobi",""],["MISSION CARE NURSING HOME","254720970425","Nairobi",""],["MK MEDICAL - DANDORA","254712666036","Nairobi",""],["MKUNGA MATERNITY AND NURSING HOME","254723533386","Nairobi",""],["MODOGASHE SUB-COUNTY HOSPITAL","254720977953","Garissa",""],["MODULE (2016) PHARMACEUTICAL","254720452099","Nairobi",""],["MOGNYARA CHEMISTS - PIPELINE","254719581814","Nairobi",""],["MOHA","254725424358","Garissa",""],["MOHAMED AMIN","254721874159","Nairobi",""],["MOHAMED IBRAHIM HAROON","254724541260","Nairobi",""],["MOHAMED IFO","254713038990","Garissa",""],["MOHAMED PHARMACY-HAGADER","254799480395","Garissa","Hagadera"],["MOJI PHARMACARE LIMITED","25472361828","Nairobi",""],["MOMENTS PHARMACEUTICALS","254722119947","Nairobi",""],["MOPA PHARMACY","254726039055","Nairobi","CBD"],["MOTHERLAND HOSPITAL","254722369039","Nairobi",""],["MOYALE NURSING HOME","254722151888","Marsabit","Moyale"],["MTITO CHEMIST","254702147637","Nairobi",""],["MUBARAK DOBLEY","254723947339","Garissa","Dadaab"],["MUBARAK PHARMACY- DAGAHLEY(LOCATION","254765439976","Garissa","Hagadera"],["MUDU IFO","254567890","Garissa","Hagadera"],["MUGOS MEDICAL CLINIC","254729667547","Lamu",""],["MUGURE CHEMIST-BABADOGO","254111111111","Nairobi",""],["MUI CHEMISTS","254701283215","Machakos",""],["MUKARAM PHARMACY LIMITED","25416263609","Garissa",""],["MULTICHOICE PHARMA LIMITED- GARISSA","254723386145","Garissa",""],["MUNEER PHARMACEUTICALS LTD","254724090465","Garissa",""],["MUNGOMA HOSPITAL VIHIGA","254700250652","Vihiga",""],["MUQIT PHARMACY AND CLINIC LIMITED","254748967328","Isiolo",""],["MUSDAF HABASWEYNE","254888665422","Wajir","Habaswein"],["MWASH ENTERPRISES OTC","254722173009","Nairobi",""],["MWIHOKO CHEMIST- GITHURAI 45","254715081255","Nairobi",""],["MWINGI SPECIALITY HOSPITAL(M.S)","254717007015","Kitui","Mwingi"],["NAGELLE PHARMACEUTICALS LTD","254721322314","Marsabit","Moyale"],["NAIPHARM","254707498032","Nairobi",""],["NAIROBI ADVENTIST HOSPITAL","254710740712","Nairobi",""],["NAIROBI HOSPICE","254732690077","Nairobi",""],["NAJRAN MEDICAL CENTRE AND NURSING HOME","254728876688","Wajir",""],["NANO CHEM","254721536782","Nairobi",""],["NASCHEM CHEMIST","254","Nairobi","CBD"],["NASHAT MEDICAL CENTRE","254722178794","Marsabit",""],["NASRA MEDICAL","254745772067","Nairobi",""],["NASRU DIN MEDICARE","254724989140","Garissa",""],["NELLY KARIOKOR","254723211075","Nairobi","CBD"],["NEP COLLEGE","254","Garissa",""],["NEPHROMED MEDICAL CENTRE","254737787878","Nairobi",""],["NESA PHARMACY","254702940384","Machakos",""],["NESH PHARMA","254723303940","Nairobi",""],["NGARA MEDICAL CENTER- KASARANI","254721699505","Nairobi",""],["NGONG ROAD HEALTH CENTRE","254","Nairobi",""],["NIA NJEMA CHEMIST LIMITED","254726773385","Meru",""],["NIBRAZ PHARMACY","254722984251","Garissa",""],["NIMOLI MEDICAL SERVICES LTD","254722641925","Nairobi",""],["NIZAMUDIN PHARMACY & MEDICAL CENTRE","254722890550","Nairobi",""],["NJIRU-PHARMACY H","254729617358","Nairobi",""],["NO. 4 MEDICAL CLINIC","25472594609","Nairobi",""],["NOOR DADAAB","254242424243","Garissa","Dadaab"],["NOOR DAGAHLEY","254546876221","Garissa","Hagadera"],["NORTHERN MEDICAL CENTER-GARISSA","254712345679","Garissa",""],["NORTHGATE PHARMACEUTICALS LTD","254720200045","Garissa",""],["NOURISH AND BLOOM PHARMACY","254074535745","Nairobi",""],["NUNO PHARMACEUTICALS LIMITED","254790557002","Nairobi",""],["NURIS MEDICAL CENTRE","25488888888","Machakos","Athi River"],["OAKVIEW FAMILY CARE","254793780161","Nairobi",""],["OASIS SURGICAL CENTRE","2547","Turkana","Lodwar"],["OMNICARE PHARMACY -SOUTH C","254791069000","Nairobi",""],["ONESTOP CARE CLINIC AND PHARMACY","254720937445","Nairobi",""],["OTHAYA CHEMISTS LIMITED","254714495768","Nyeri",""],["PAMOL CHEMIST BABADOGO","254723447","Nairobi",""],["PASTRA PHARMACY","254743177112","Nairobi",""],["PEFAKA CHEMIST - GATUNDU","254722840642","Nairobi",""],["PEFRIC (E.A) LTD","254720560031","Nairobi",""],["PELEM CHEMIST","254798065809","Nairobi",""],["PENPHARM PHARMACY","254715476989","Nairobi",""],["PERTH HEALTHCARE SERVICES","254715667717","Nairobi",""],["PHARMA BRANDING LTD","254","Nairobi",""],["PHARMABAY","254","Nairobi","CBD"],["PHARMAJEY- SECTION 3","254722735030","Nairobi",""],["PHARMASELL LIMITED","254202623805","Nairobi",""],["PHARMASWIFT PHARMACY","254729201095","Nairobi",""],["PHARMSTORE PHARMACY","254722768551","Nairobi",""],["PHILADELPHIA NURSING CLINIC-WAITHAKA","254719338720","Nairobi",""],["PHILMED LIMITED","254713376086","Nairobi",""],["PILLBOX PHARMACY","254707840248","Nairobi",""],["PILOT PHARMACEUTICALS LTD","254722652221","Uasin Gishu","Eldoret"],["PRIDE HUB PHARMA LTD","254721400089","Nairobi","CBD"],["PRIMECHOICE PHARMACY","254720208080","Nairobi",""],["PRIMO MEDICAL CENTER","254712345678","Nairobi",""],["PRIMO MEDICAL PHARMACY","254727721564","Nairobi",""],["PRIMO PHARMACY LTD","254","Nairobi",""],["PRIMUS PHARMACY","254721624249","Nairobi",""],["QAALANE PHARMACY AND MEDICAL CENTRE","254720410736","Nairobi",""],["QALANE PHARMACEUTICALS","254720410737","Nairobi",""],["QMED PHARMACEUTICALS","2541","Nairobi",""],["QUALITY EVEN PHARMA","254720883118","Nairobi",""],["QUICK EASE MEDICAL","254756210210","Nairobi",""],["QUMBI MEDICAL CLINIC","254700784274","Marsabit","Moyale"],["RABEHA PHARMACEUTICALS","254722155705","Nairobi",""],["RAFIKI MEDICAL & DENTAL -EASTLEIGH","254723176864","Nairobi",""],["RAFIKI PHARMACY-DOBLEY","254712034567","Garissa",""],["RAHISI HEALTHCARE KIBERA","254723996655","Nairobi",""],["RAJ PHARMACY LTD","254","Nairobi",""],["RAMADHAN PHARMACY","254768910095","Nairobi",""],["RAMLA PHARMACY","254724784300","Nairobi",""],["RANANI PHARMACY","254723605077","Nairobi",""],["RAPHA MAKUENI NURSING HOME","254713846228","Machakos",""],["RASHMI LINK PHARMACY LTD & MEDICAL","254734567909","Nairobi",""],["REDGES MEDICAL CLINIC","254726698510","Nairobi",""],["REGACARE MBOONI CHEMIST","254713743743","Nairobi",""],["REMITEK MEDICAL CENTRE","254720471116","Nairobi",""],["RIVERGULF NURSING HOME","254722148610","Garissa",""],["RIVERWAY CHEMIST","254710676511","Nairobi",""],["RKA SPECIALIST HOSPITAL LIMITED","254725140821","Machakos",""],["ROBLE DAGAHLEY","254855454545","Garissa","Hagadera"],["ROYA AID MEDICAL CLINIC-RUIRU MATANGI","254726866196","Kiambu","Ruiru"],["ROYAL EYE & EAR CLINIC","254716414291","Nairobi",""],["ROYALSTAR FAMILY HOSPITAL LTD- WOTE","254725666872","Makueni","Makindu"],["ROYPHARM PHARMACY","254726706552","Nairobi",""],["RUIRU NURSING HOSPITAL","254721813141","Nairobi",""],["RUMEYSA PHARMA MEDICAL","254726779859","Nairobi",""],["RUZANA PHARMACY","254725246030","Nairobi",""],["RYCHE PHARMACEUTICAL","254712343995","Nairobi",""],["SADIQ -GARISSA","254799752265","Garissa",""],["SAFNAN PHARMACY","254722422313","Nairobi",""],["SAFWAH PHARMACEUTICALS LTD","254793042098","Nairobi",""],["SAFWAN MEDICAL CENTRE","254716381037","Nairobi",""],["SAGEM CHEMIST LIMITED","254712118402","Isiolo",""],["SAID OSMAN","254723819581","Nairobi",""],["SAKAWA PHARMACY","254720035624","Nairobi",""],["SAKINA CITY HEALTH CENTER LIMITED","254721544269","Nairobi",""],["SALIX PHARMA LIMITED","254111571428","Meru",""],["SAMARA PHARMACY","254721572866","Garissa",""],["SANIFY PHARMA","254713017521","Nairobi","Komarock"],["SANO PHARMACEUTICALS","254721676457","Nairobi",""],["SANTUR DOBLEY","254700555457","Garissa","Dadaab"],["SARAH OPINYO","254721838724","Nairobi",""],["SARAP BISLE HAGARDER","254724967795","Garissa",""],["SARAP PHARMACEUTICALS GARISSA","254791855283","Garissa",""],["SARBET PHARMACEUTICALS AND GENERAL","254115528456","Nairobi",""],["SAVANNAH MEDICAL","254722596516","Nairobi",""],["SAVANNAH ROYAL HOSPITAL GARISSA LIMITED","254712345677","Garissa",""],["SAY1D POLY CLINIC-DHOBLEY","254717399500","Garissa","Dadaab"],["SCANDIC MEDICAL CENTER- OPP JUBA","254722959615","Nairobi",""],["SCORP MEDITECH LIMITED","254369","Nairobi",""],["SETIA KIARA PHARMACY","254718228218","Nairobi",""],["SHAAB MEDICAL CLINIC LIMITED","254724317936","Nairobi",""],["SHABAHA MEDICAL","254769187574","Nairobi",""],["SHAFICI MEDICAL CENTRE-SECTION 3","25427503686","Nairobi",""],["SHAJARA PHARMACY- MARSABIT","254792413281","Isiolo",""],["SHAMA\u0422\u0410 \u0421\u041e\u041cMUNITY MEDICAL CENTRE","254715774295","Nairobi",""],["SHEMIGEN PHARMACY-MOWLEM KWA CHIEF","254712063532","Nairobi",""],["SHOLLEM MEDICAL CLINIC","254720570153","Nairobi",""],["SHREE RAM OVERSEAS LTD","254708185931","Nairobi",""],["STATE BRIDGE PHARMA LTD","254722626623","Nairobi",""],["STENA CHEMIST- HURUMA","254721340959","Nairobi",""],["SUHAIM PHARMACY- NAMANGA","254","Kajiado","Namanga"],["SUHEYLA PHARMACEUTICALS & MEDICAL","254702504201","Lamu",""],["SUNDUS PHARMACY","254722562747","Nairobi",""],["SWG PHARMACY LIMITED","254780402720","Nairobi",""],["SYMBIO HEALTHCARE LIMITED","254795019935","Nairobi",""],["TABACAN COMPANY LTD","254758631224","Nairobi",""],["TABASAM MEDICAL CENTER","254727072712","Nairobi",""],["TABIB SPECIALIST CENTRE","254722919818","Nairobi",""],["TAHIDI CHEMIST SOUTH B","254722231376","Nairobi",""],["TAHLIL PHARMACY LTD","254723278015","Nairobi",""],["TAIF PHARMACY","254727785161","Nairobi",""],["TAIF PHARMACY- SECTION 3","254722503151","Nairobi",""],["TAMALAKI CLINIC","254725278459","Nairobi",""],["TAMAM PHARMACY & DENTAL-4TH STREET","254722166501","Nairobi",""],["TAMRA PHARMACY- HAGADERE","254723642939","Garissa",""],["TAMRA PHARMACY IFO","254721503032","Garissa","Hagadera"],["TAMRA PHARMACY(HASSAN)-DAGAHLEY","254721503031","Garissa",""],["TAQABAL MEDICAL CENTRE LIMITED","254722499992","Nairobi",""],["TARADISE PHARMA LIMITED","254708845925","Nairobi",""],["TASSPHARM PHARMACY- FEDHA","254720370287","Nairobi",""],["TAWAKAL PHARMACY","254728299287","Nairobi",""],["TAWHEED NURSING HOME-GARSEN","254720998420","Garissa",""],["TAYO PHARMACEUTICAL LTD","254727124898","Nairobi",""],["TELEMED PHARMACY _SUNTON","254","Nairobi",""],["TELISA PHARM LIMITED","254724088228","Nairobi",""],["TESORIES HOSPITAL WAJIR","254721859178","Wajir",""],["TIBYAN MEDICAL CENTRE","254","Nairobi",""],["TILDA HEALTHCARE PHARMACY","25427061322","Nairobi",""],["TIMESTAR HOSPITAL LIMITED","25472076575","Nairobi",""],["TOGDEER PHARMACY- EASTLEIGH","254725125007","Nairobi",""],["TOGWEINE NURSING HOME-MADOGASHE","2547","Garissa",""],["TORONTO PHARMACY","254742222020","Nairobi",""],["VITAL MEDIQUIP LIMITED","254702921058","Nairobi",""],["WALIZ PHARMACY (C)","254798314751","Nairobi",""],["WANAAG MEDICAL CENTRE","254741044474","Nairobi",""],["WARSAME PHARMACY HAGADERE","254722201208","Garissa","Hagadera"],["WARSAME PHARMACY- HAGADERE","254722201208","Garissa","Hagadera"],["WASHINGTON PHARMACY","254724715452","Nairobi",""],["WELL SPRING PHARMACY- KILELESHWA","254721288107","Nairobi",""],["WESTLANDS SPECIALIST HOSPITAL","254746913505","Nairobi","Westlands"],["WHITESAND PHARMACY","254725387733","Kilifi",""],["WILKITSON PHARMACEUTICALS LIMITED","25470571488","Nairobi",""],["WILLMAX CHEMIST","254703559492","Nairobi",""],["WILSON AIRPORT HOSPITAL","254110095297","Nairobi",""],["WIN MEDICAL CENTER","254723938191","Nairobi",""],["WISEMANS PHARMACY","254700000011","Nairobi",""],["WISEMAN'S PHARMACY LTD","254722700471","Nairobi",""],["WYNBERG PHARMACEUTICALS LIMITED","254706730557","Nairobi",""],["YADAH PHARMACY- SUBUKIA NAKURU","254721279346","Nakuru",""],["YAQEEN MEDICAL CENTER","254796550024","Nairobi",""],["YASSIR PHARMACEUTICALS AND AGROVET","254721851646","Nairobi",""],["YASSIR PHARMACEUTICALS AND AGROVET LTD-","254","Nairobi",""],["YUHAMO PHARMACY","254727095724","Nairobi",""],["YUSKIDAHI PHARMACY","254","Nairobi",""],["YUSUF HAGADER-NEW","254","Garissa","Hagadera"],["ZABEK PHARMACY LIMITED","254852145242","Kajiado","Kitengela"],["ZABIIB PHARMACY-HASSAN ASKARI DAGAHLEY","254728363184","Garissa","Hagadera"],["ZAHARA PHARMACY- MOMBASA ROAD","254720922612","Nairobi",""],["ZAHRA PHARMACY- TOWN","254720468694","Nairobi",""],["ZALU CHEMIST- UMOJA ONE MARKET","254736324027","Nairobi",""],["ZANAKI PHARMACY","254678909876","Nairobi",""],["ZAWADI HEALTHCARE LTD","254","Nairobi",""],["ZEIN MED PHARMACY","254746076122","Nairobi",""],["ZEMELLA CHEMISTS LIMITED","254727616248","Busia",""],["ZETCHEM HEALTHCARE PHARMACY","254","Kajiado",""],["ZUBEIR HAGADER","254724779006","Garissa","Hagadera"],["ZUBI CARE- SOUTH C","254729034657","Nairobi",""]];
    var LISTING_SKIPPED=46;
    /* Adds customers that are not in the list yet and sets county and town on those that are (matched by name). Nothing is deleted. */
    $('cImport').onclick=function(){
      var nk=function(t){return String(t||'').toUpperCase().replace(/\s+/g,' ').trim()};
      var byName={};list.forEach(function(c){var k=nk(c.name);if(!byName[k])byName[k]=c});
      var seen={},added=0,updated=0,dup=0;
      LISTING.forEach(function(r){
        var k=nk(r[0]);
        if(seen[k]){dup++;return}
        seen[k]=true;
        var c=byName[k];
        if(c){c.location=r[2];if(r[3])c.town=r[3];updated++;return}
        var o={id:genId(),name:r[0],email:'',phone:r[1],location:r[2],cn:CNAMES[0],limit:0,payTerm:'Cash on Delivery',bal:0,pin:'',blk:0,reg:0,ctype:'cash',town:r[3]||''};
        list.push(o);byName[k]=o;added++;
      });
      save();render();
      note('Import: '+added+' added, '+updated+' updated, '+LISTING_SKIPPED+' skipped (no location)'+(dup?', '+dup+' duplicate name(s) skipped':'')+'.');
    };
    $('cInq').onclick=function(){
      var k=selKeys();if(k.length!==1){note('Select one customer for an inquiry.');return}
      var c=byId(k[0]),avail=c.limit-actualBal(c);
      $('qT').textContent=c.name;
      var rows=[['Customer ID',c.id],['Category',c.cn],['Location',c.location||'-'],['Town',c.town||'-'],['Customer type',typeOf(c)==='cash'?'Cash invoice':'Sales invoice'],['Phone',c.phone||'-'],['Email',c.email||'-'],['PIN',c.pin||'-'],['Credit limit','KSh '+fm(c.limit)],['Pay term',c.payTerm||'Cash on Delivery'],['Balance','KSh '+fm(actualBal(c))],['Available credit','KSh '+fm(avail)],['Status',(c.blk?'Blocked':'Active')+(c.reg?', registered':', not registered')]];
      $('qB').innerHTML='<dl class="qdl">'+rows.map(function(r){return `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`}).join('')+'</dl>';
      $('cInqM').hidden=false;$('qClose').focus();
    };
    $('qClose').onclick=function(){$('cInqM').hidden=true};
    $('kCancel').onclick=function(){$('cModal').hidden=true};
    document.addEventListener('keydown',function(e){if(e.key==='Escape'){$('cModal').hidden=true;$('cInqM').hidden=true;$('cMenu').hidden=true}});
    $('cForm').onsubmit=function(e){
      e.preventDefault();
      var name=$('kName').value.trim(),limit=$('kLimit').value===''?0:+$('kLimit').value,email=$('kEmail').value.trim(),err='';
      if(!name)err='Enter the customer name.';
      else if(!(limit>=0))err='Credit limit must be 0 or more.';
      else if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))err='Enter a valid email address.';
      if(!err&&!$('kCType').value)err='Choose Cash invoice or Sales invoice for this customer.';
      if(err){$('kErr').textContent=err;return}
      var old=editing?byId(editing):null;
      var o={id:editing||genId(),name:name,email:email,phone:$('kPhone').value.trim(),location:$('kLocation').value,cn:$('kCatName').value,limit:limit,payTerm:$('kPayTerm').value,bal:old?old.bal:0,pin:$('kPin').value.trim().toUpperCase(),blk:old?old.blk:0,reg:$('kReg').checked?1:0,ctype:$('kCType').value,town:$('kTown').value.trim()};
      if(old)list[list.indexOf(old)]=o;else list.push(o);
      save();$('cModal').hidden=true;render();note(old?'Customer updated.':'Customer added with ID '+o.id+'.');
    };
    save();
    render();
  })();
  (function inv(){
    var KEY='nc_inventory_items';
    var SEED=[["R11218","*RENOVA* PARACETAMOL 125MG SUPP 10\"",10,"Pain Killer"],["S10995","10CC SYRINGES 100`S",100,"Non-pharm"],["212917","20CC SYRINGES 100'S",100,"Injectables"],["210412","2CC SYRINGES 100`S",100,"Injectables"],["311321","3D KIT (RABEPRAZOLE+LEVOFLOXACIN+AMOXI)7'S",7,"Antibiotics"],["S10970","5CC SYRINGES 100`S",100,"Non-pharm"],["611041","60CC SYRINGES PLAIN WITH CATHER TIP 25'",25,"Non-pharm"],["A11240","A.P.C TABS 100'S",100,"Pain Killer"],["A11475","ABZ SUSPENSION 10ML",1,"Antibiotics"],["A12857","ABZ TABLET 1`s",1,"Antibiotics"],["A11003","ACECLOFENAC TABS 100MG 30'S",30,"Pain Killer"],["A11246","ACECLOPYN-PLUS 10'S",10,"Pain Killer"]];
    var FL=[['inc','Inclusive'],['phy','Physical'],['ctl','Controlled'],['blk','Blocked']];
    var FF=FL.filter(function(f){return f[0]!=='blk'});
    var items=null;
    try{items=JSON.parse(localStorage.getItem(KEY))}catch(e){}
    if(!Array.isArray(items))items=SEED.map(function(r){return {code:r[0],bar:'',desc:r[1],unit:r[2],ing:'-',sub:r[3],tax:'VAT 0 %',inc:0,pl:0,phy:1,ctl:0,blk:0,eco:0}});
    items.forEach(function(i){i.sub=i.sub==='Non-pharm'?'Non-pharm':'Pharmaceutical'});
    /* One-time import of the 06/15/2026 inventory listing. Every listed item is added with its pack size (stored in Unit).
       A code already in the app gets the listed name, pack size and subgroup; price, cost, tax and flags are kept.
       Runs once per browser (flag below), so items deleted later are not brought back. */
    (function importListing(){
      var FLAG='nc_inventory_import_2026_06_15';
      var LIST=[["M11217","METROGYL (METRONIDAZOLE ) I.V 100ML",1,"Pharmaceutical"],["A12857","ABZ TABLET 1`s",1,"Pharmaceutical"],["A12858","AZITHROMYCIN 500MG 3'S",3,"Pharmaceutical"],["S10972","SEPTRIN SYRUP 50ML",1,"Pharmaceutical"],["M12856","METRONIDAZOLE 400MG TABS 100`s",100,"Pharmaceutical"],["A12859","ALBENDAZOLE TABS 1'S (ALBENCEL)",1,"Pharmaceutical"],["C11192","CLAVCON 625MG",14,"Pharmaceutical"],["A11475","ABZ SUSPENSION 10ML",1,"Pharmaceutical"],["A12875","AMOXICILLIN CAPS 500MG 100`s(SPAMOX)",100,"Pharmaceutical"],["A11014","AMOXICILLIN + CLAVULANIC ACID 1GM(ACINET) 10`S",1,"Pharmaceutical"],["F12876","FLUCLOXACILIN 500MG TABS 30`S",100,"Pharmaceutical"],["L11018","LEVOFLOXACIN 500MG TABS",100,"Pharmaceutical"],["F11238","FLUCLOXACILIN SYRUP 100ML *FLUXAVID-125*",1,"Pharmaceutical"],["M11202","METRONIDAZOLE 200MG/5ML SUSP 60ML(DANGYL)",1,"Pharmaceutical"],["D10937","DEXAMETHASONE + GENTAMYCIN EYE DROP",1,"Pharmaceutical"],["D11023","DOXYCLCLINE 100MG 100s",100,"Pharmaceutical"],["M10454","METRONIDAZOLE INJ 5MG",1,"Pharmaceutical"],["C11242","CIPROFLOXACIN 500MG 100`S (SYNER)",100,"Pharmaceutical"],["A9999","AMOXICILLIN 250MG CAPS 100`S",100,"Pharmaceutical"],["L12902","LOPERAMIDE CAPS 6`S",1,"Pharmaceutical"],["F9999","FLUCONAZOLE CAPS 200MG 10`S",10,"Pharmaceutical"],["F10990","FLUCONAZOLE CAPS 150MG",1,"Pharmaceutical"],["C11549","CEFTRIAXONE 1G INJ",1,"Pharmaceutical"],["S12987","SECNIDAZOLE TABS 1GM 2`S",2,"Pharmaceutical"],["A10922","AMOXIL SUSP 100ML GN",1,"Pharmaceutical"],["E10585","ERYTHROMYCIN TABS 250MG 100`S",100,"Pharmaceutical"],["C11412","CLARITHROMYCIN 5OOMG 10'S",100,"Pharmaceutical"],["F11298","FINEMOX CV 625 TABS 10`S",10,"Pharmaceutical"],["A11547","AZITHROMYCIN 500MG 3S (AGYCIN)",3,"Pharmaceutical"],["O13280","OLWORM TABS",1,"Pharmaceutical"],["O10576","OCULAST EYE DROPS 5ML",1,"Pharmaceutical"],["O11608","OLSOLONE WHITE BLISTER PACK 100`S",1,"Pharmaceutical"],["O10926","OTOBIOTIC EAR DROPS",1,"Pharmaceutical"],["P11321","PROBETA-N EYE/EAR DROPS",1,"Pharmaceutical"],["F11569","FUCLEAR V PASSERIES 6`S",6,"Pharmaceutical"],["D10595","DIRACIP M DS TABS 15`S",15,"Pharmaceutical"],["N10939","NIPOZIN SUSP 100ML",1,"Pharmaceutical"],["F10571","FLAGIN (METRONIDAZOLE) SUSP 100ML",1,"Pharmaceutical"],["L10598","*LEVOSAF* LEVOFLOXACIN 750MG TABS 10`S",10,"Pharmaceutical"],["C9998","CEFIXIME 200MG TABS 10`S",10,"Pharmaceutical"],["S10479","SILDENAFIL 50MG TABS 4`S zaga",4,"Pharmaceutical"],["C10529","CEFIXIME(FIX-100) 50MG/5ML SUSP 50ML",1,"Pharmaceutical"],["Z11009","ZETRO SUSP 200MG/5ML 15ML",1,"Pharmaceutical"],["L11767","LABCLAV 625MG TABS 10`S",10,"Pharmaceutical"],["Z10567","ZITHROMAX 500MG TABS 3`S",3,"Pharmaceutical"],["C13027","CEFIXIME 400MG TABS 10`S",10,"Pharmaceutical"],["S13028","CO-TRIMOXAZOLE DS 960MG 100`S",100,"Pharmaceutical"],["D13029","DESEFIN I.V 1G",1,"Pharmaceutical"],["G13060","GENTAMICIN EYE/EAR DROPS 5ML",1,"Pharmaceutical"],["A13063","AMPICLOX SUSP 100ML",1,"Pharmaceutical"],["C11396","CEPHALEXIN TABS 100`S 500MG",1,"Pharmaceutical"],["C10238","CEPHALEXIN SUSP 100ML",1,"Pharmaceutical"],["A13062","AMPICLOX TABS 500MG 100`S",100,"Pharmaceutical"],["N10933","TEEFLOX (NORFLOXACIN) 400MG 100`S",1,"Pharmaceutical"],["C11394","CIPROFLOXACIN I.V 100ML",1,"Pharmaceutical"],["Z13064","ZINNAT SUSP 125MG/5ML 100ML",1,"Pharmaceutical"],["A11407","ACINET 375MG 10`S",1,"Pharmaceutical"],["Z11630","ZINNAT SUSP 250MG/5ML 50ML",1,"Pharmaceutical"],["E10934","ERYTHROMYCIN TABS 500MG 100`S",100,"Pharmaceutical"],["A10600","AUGMENTIN 1GM TABS 14`S",14,"Pharmaceutical"],["A10956","AMARYL TABS 1 MG 30`S",30,"Pharmaceutical"],["T13400","TAGERA FORTE TABS 2`S",2,"Pharmaceutical"],["A13406","AMOXIL SYP FORTE 250MG/5ML100ML",1,"Pharmaceutical"],["F11781","FLUCLOXACILIN 500MG TABS 100`S",100,"Pharmaceutical"],["S10957","SOLUWAX EAR DROPS 10ML",1,"Pharmaceutical"],["P11439","PYRIDOXINE 50MG TABS 100\"S",100,"Pharmaceutical"],["P11670","PREDNISOLONE SYRUP 50ML",1,"Pharmaceutical"],["A10494","AUGMENTIN 625GM TABS 14`S",14,"Pharmaceutical"],["K11475","KETOCONAZOLE TABS 200MG 30`S",30,"Pharmaceutical"],["P10973","P-ALAXIN TABS 9`S",9,"Pharmaceutical"],["X10603","XARTAN 50MG TABS 30`S",30,"Pharmaceutical"],["C11020","CLAXY 625 TABS 10`S",10,"Pharmaceutical"],["C10986","CLOTRINE V6 PESSARIES 100MG",6,"Pharmaceutical"],["A13195","AMOXICILLIN SUSP 60ML",1,"Pharmaceutical"],["E12086","ERYTHROMYCIN SUSP 60ML",1,"Pharmaceutical"],["A10438","ACINET 228MG DRY SYRUP",1,"Pharmaceutical"],["A10990","ACINET 457 DRY SYRUP 100ML",1,"Pharmaceutical"],["A10265","AUGMENTIN BD SYRUP 457MG 5ML",1,"Pharmaceutical"],["A10611","AUGMENTIN BD SYRUP 228MG/5ML",1,"Pharmaceutical"],["Z11756","ZITHROMAX SUSP 200MG/5ML 15ML",1,"Pharmaceutical"],["Z11543","ZITHROMAX SUSP 30ML",1,"Pharmaceutical"],["A10075","AMOXIL 125MG 100ML GSK",1,"Pharmaceutical"],["K9999","KETOCONAZOLE TABS 200MG 100`S",100,"Pharmaceutical"],["A10496","ACYCLOVIR TABS 200MG 30`S",1,"Pharmaceutical"],["F11777","FLUCONAZOLE SUSP 60ML",1,"Pharmaceutical"],["C10272","COTRIMOX 100ML SUSP",1,"Pharmaceutical"],["C11031","COTRIMOX 50ML SUSP",1,"Pharmaceutical"],["C10936","CEFIXIL (CEFUROXIME) SUSP 125MG/5ML 50ML",1,"Pharmaceutical"],["C13298","CURADOX (CEFPODOXIME) 100MG DRY SYRUP 60ML",1,"Pharmaceutical"],["C10931","FINEMOX (CO-AMOXICLAV) 228.5MG/5ML 70ML",1,"Pharmaceutical"],["I11642","INDOMETHACIN CAPS 25MG 100`S",100,"Pharmaceutical"],["C10583","CANDID EAR DROPS 15ML",1,"Pharmaceutical"],["I10440","IVERMECTAOL 3MG TABS 1`S",1,"Pharmaceutical"],["C11852","CARBIMAZOLE 5MG TABS 100`S (CARBIMEX)",100,"Pharmaceutical"],["S11032","SECNIDA FORTE",1,"Pharmaceutical"],["D11915","DEXANEO DROPS 5ML",1,"Pharmaceutical"],["M10435","METHYLDOPA TABS 250MG 100`S",100,"Pharmaceutical"],["C10436","CEFTRIAXONE + SALBACTUM 1.5 INJ",1,"Pharmaceutical"],["F11757","FLUCLOXACILIN 500MG CAPS 30`S",30,"Pharmaceutical"],["P10921","P-SOLON (PREDNISOLONE) EYE DROPS 5ML",1,"Pharmaceutical"],["Z10957","ZAHA TABS 500MG 3`S",1,"Pharmaceutical"],["P10956","PHARMASOLONE OPTHALMIC SUSP DROPS 5ML",1,"Pharmaceutical"],["C11745","CIPROFLOXACIN 500MG 100`S GEN",100,"Pharmaceutical"],["Z11752","ZAHA TABS 250MG 6`S",6,"Pharmaceutical"],["Z11765","ZINNAT TABS 500MG 10`S",10,"Pharmaceutical"],["F11751","FLUCLOXACILLIN 500MG CAPS 20`S",20,"Pharmaceutical"],["K10653","KETOLAC EYE DROPS",1,"Pharmaceutical"],["Z11777","ZINNAT SUSP 125MG/5ML 50ML",1,"Pharmaceutical"],["X11758","X-BETA NDROPS 5ML",1,"Pharmaceutical"],["D11945","DENTINOX TEETHING GEL",1,"Pharmaceutical"],["R12194","RISEK SATCHETS 20MG 10`S",10,"Pharmaceutical"],["V12125","VERMOX 500MG TABS 1`S",1,"Pharmaceutical"],["C11016","CLARITEK 500MG TABS 10`S",10,"Pharmaceutical"],["A11012","AMOKLAVIN 1G TABS 14`S",14,"Pharmaceutical"],["A11174","ALZENA (ALBENDAZOLE) SUSP 10ML",10,"Pharmaceutical"],["C10668","CLAXY SUSP 228.5MG 100ML",1,"Pharmaceutical"],["F10945","FLEMING 625MG TABS 14`S",14,"Pharmaceutical"],["P10986","PROXIMEXA 500MG TABS 10`S",10,"Pharmaceutical"],["A10716","AVELOX 400MG TABS 5`S",5,"Pharmaceutical"],["C11015","CIPROBAY 500MG TABS 10`S",10,"Pharmaceutical"],["C10717","CIPROBAY XR TABS 500MG 3`S",3,"Pharmaceutical"],["B12166","BIOTRIM SUSPENSION 50ML",1,"Pharmaceutical"],["P12168","PRAZIQUANTEL TABLETS 600MG 8`S",8,"Pharmaceutical"],["A10964","ALPHAGAN PURITE EYE DROPS 5ML",1,"Pharmaceutical"],["R10951","REFRESH LIQUIGEL EYE DROPS",1,"Pharmaceutical"],["R11023","ROWATINEX CAPS 50`S",50,"Pharmaceutical"],["C11850","AUGYCLAV 625MG 10`S",10,"Pharmaceutical"],["C11000","CIPROFLOXACIN 500MG 100`S (CIPRODIN)",100,"Pharmaceutical"],["X12311","XATRAL LP 10MG TABS 30'S",30,"Pharmaceutical"],["M11874","MAXIDEX EYE DROPS 1MG/ML 5ML",1,"Pharmaceutical"],["X10953","XOLA EYE DROPS",1,"Pharmaceutical"],["N12012","NILACID SYRUP 100ML",1,"Pharmaceutical"],["B10624","BEVACIZUMAB 100MG INJ 1'S",1,"Pharmaceutical"],["X11878","XOLAMOL EYE DROPS 5ML",1,"Pharmaceutical"],["S13474","SICCAPOS GEL 10G",1,"Pharmaceutical"],["C10965","CARBOMER EYE GEL 10G",1,"Pharmaceutical"],["T11446","TIMOLOL EYE DROPS 5ML",1,"Pharmaceutical"],["C11876","COMBIGAN EYE DROPS 5ML",1,"Pharmaceutical"],["F10968","FLAREX 0.1% EYE DROPS 5ML",1,"Pharmaceutical"],["O12011","OLOPATADINE EYE DROPS 5ML",1,"Pharmaceutical"],["C10625","CEFADROXIL 500MG TABS 10`S",10,"Pharmaceutical"],["S10966","SHAL`ARTEM DRY SYRUP",1,"Pharmaceutical"],["C13475","CO-ARTESIANE SYRUP 60ML",1,"Pharmaceutical"],["C12021","CLINDAMYCIN 150MG CAPS 10`S",10,"Pharmaceutical"],["N13480","NATOA 100MG TABS 6`S",6,"Pharmaceutical"],["C11887","CLINDAMYCIN 300MG CAPS 10`S",10,"Pharmaceutical"],["N10511","NEUROCARE D CAPS 30`S",30,"Pharmaceutical"],["F11934","FLAGYL SYRUP 100ML*ORG",1,"Pharmaceutical"],["F13511","FLUCONAZOLE SUSP (CRIPTOCAN)35ML",1,"Pharmaceutical"],["L10689","SAFELEVO (LEVOFLOXACIN) 500MG TABS 10`S",10,"Pharmaceutical"],["T10980","TETRACYCLINE CAPS 250MG 100`S",100,"Pharmaceutical"],["C11501","CYCLOVIR 400MG TABS 30`S (COSMOS)",1,"Pharmaceutical"],["M11567","METRONIDAZOLE 400MG SUGAR COATED 100`S",100,"Pharmaceutical"],["C10929","CANDITRAL CAPS 100MG 12`S",12,"Pharmaceutical"],["H10966","HEMSAMIC 500MG CAPS 20`S",20,"Pharmaceutical"],["F10960","FLUOROURACIL (5 FU) 250MG",1,"Pharmaceutical"],["L12114","LEVOFLOXACIN I.V 500MG/ 100ML",1,"Pharmaceutical"],["D10948","DABORAL 125MG/5ML 60ML SYRUP",1,"Pharmaceutical"],["E12088","EPHEDRINE NASAL DROPS ADULT 10ML",1,"Pharmaceutical"],["Z10941","ZEDCORIL EXPECTORANT 100ML",1,"Pharmaceutical"],["T10983","TOBREX EYE DROPS 5ML",1,"Pharmaceutical"],["D12038","DIAMISOLE SUSP 100ML",1,"Pharmaceutical"],["N10926","NITROFURANTOIN 100MG TABS 100`S",100,"Pharmaceutical"],["L10546","LEVOFLOXACIN 500MG TABS 10's",10,"Pharmaceutical"],["M11073","MESACOL 400MG TABS 50'S",50,"Pharmaceutical"],["C10975","C-LEVO (LEVOFLOXACIN) 500MG 10'S",10,"Pharmaceutical"],["S10927","SYNERCEF (CEFUROXIME) SUSP 125MG/5ML 50ML",1,"Pharmaceutical"],["M12121","MALODAR TABS 3`S",3,"Pharmaceutical"],["O10530","ORELOX 100MG TABS 10`S",10,"Pharmaceutical"],["C10995","CEFIX 200MG TABS 10`S",10,"Pharmaceutical"],["C10945","CIPROBAY 750MG TABS 10`S",10,"Pharmaceutical"],["F11528","FLEMING 1GM TABS 14`S",14,"Pharmaceutical"],["O12089","ORELOX 200MG TABS 10`S",10,"Pharmaceutical"],["C10719","CIPRO-DENK 500MG TABS 10`S",10,"Pharmaceutical"],["L11541","LEFLOX 500MG TABS 10`S",10,"Pharmaceutical"],["L12170","LAMISIL 250MG TABS 14`S",14,"Pharmaceutical"],["F12171","FLAGENTYL 500MG TABS 4`S",4,"Pharmaceutical"],["C12118","COSOPT EYE DROP 5ML",1,"Pharmaceutical"],["I12175","INFA-V PESSARIES 8`S",8,"Pharmaceutical"],["V10999","VERMOX 100MG TABS 6`S",6,"Pharmaceutical"],["L12168","LEFLOX 750MG TABS 10`S",10,"Pharmaceutical"],["D12113","DALACIN-C 300MG CAPS 16`S",16,"Pharmaceutical"],["D10721","DALACIN-C 150MG CAPS 16`S",16,"Pharmaceutical"],["T12114","TAVANIC 500G TABS 5`S",5,"Pharmaceutical"],["F12115","FLOXAPEN 500MG TABS 100`S",100,"Pharmaceutical"],["D10010","DIFLUCAN 200MG CAPS 7`S",1,"Pharmaceutical"],["G11038","GLEVONIX 500MG TABS 10`S",10,"Pharmaceutical"],["G11157","GLEVONIX 750MG TABS 10`S",10,"Pharmaceutical"],["D12116","DIFLUCAN 150MG CAPS 1`S",1,"Pharmaceutical"],["C12173","COARTEM 80/480 TABS 6`S",6,"Pharmaceutical"],["I11158","CLINDAZED ( CLINDAMYCIN ) 300MG/2ML inj 1's",1,"Pharmaceutical"],["V11040","VEDROX DRY 125MG/100ML",1,"Pharmaceutical"],["Z10947","ZINNAT 250MG 10`S TABS",10,"Pharmaceutical"],["A11023","AMPICLOX 250MG/5ML *ORG",1,"Pharmaceutical"],["O11025","ORELEX DRY SUSP 40MG/5ML 50ML",1,"Pharmaceutical"],["A11160","AMPICLOX CAPS 500 100`S *ORG",100,"Pharmaceutical"],["D11008","DOBESIL 500MG CAPS 50`S",50,"Pharmaceutical"],["V10488","VISINE EYE DROPS 15ML",1,"Pharmaceutical"],["L12193","LEVOBACT 750MG TABS 10`S",1,"Pharmaceutical"],["L10727","LEVOBACT 500MG TABS 10`S",10,"Pharmaceutical"],["C12200","CIPRO-T TABLETS 10`S",1,"Pharmaceutical"],["U12152","URISOL SATCHETS 10`S",10,"Pharmaceutical"],["D12153","DAZOLIC 500MG TABS 100`S",100,"Pharmaceutical"],["Z12229","ZOVIRAX SUSP 200MG/5ML 125ML",1,"Pharmaceutical"],["G10641","GANFORT EYE DROPS 3ML",1,"Pharmaceutical"],["B12167","BIOTRIM SUSPENSION 100ML",1,"Pharmaceutical"],["C10992","CIPROINTA 500MG TABS 10`S",10,"Pharmaceutical"],["E11018","EPIDERM CREAM 30G",1,"Pharmaceutical"],["D10656","DABORAL 250MG TABS 30`S",30,"Pharmaceutical"],["C12352","CLARIWIN 500 TABS 10'S",10,"Pharmaceutical"],["A11083","AVELOX 400MG TABS 10'S",10,"Pharmaceutical"],["C10771","CEFUROXIME SUSP 125MG/5ML 60ML",1,"Pharmaceutical"],["S10928","SEPTRIN 'O' SYRUP 50ML",1,"Pharmaceutical"],["C11003","CLARIWIN 250MG TABS 10'S",10,"Pharmaceutical"],["A11054","AMOXICILIN 100ML (ELYMOX)",1,"Pharmaceutical"],["D12298","DROX CAPS 500MG 100'S",10,"Pharmaceutical"],["O10491","OPTIDEX -T OPTHALMIC",1,"Pharmaceutical"],["C12201","CLINDAR-T PLUS GEL",1,"Pharmaceutical"],["O10463","OFLODEX EYE DROPS 5ML",11,"Pharmaceutical"],["M11050","MAMALAIT GRANULES 100MG",1,"Pharmaceutical"],["V10499","VAGID-CL PESSARIES 3`S",3,"Pharmaceutical"],["O10780","OMASTIN SUSPENSION 35ML",1,"Pharmaceutical"],["I11103","ITRACONAZOLE 100MG 10'S",10,"Pharmaceutical"],["A10980","ACYCLOVIR TABS 800MG 10`S",10,"Pharmaceutical"],["D10966","DYNOCIN-50 (MINOCYCLINE HCL) CAPS",30,"Pharmaceutical"],["O10336","OTTO-TULLE (STERILE DRESSING) 10CM*10CM 10'S",1,"Pharmaceutical"],["A11335","(ACIRAX) ACECLOFENAC CREAM 10GM",1,"Pharmaceutical"],["S13153","STERODERM LOTION 60ML",1,"Pharmaceutical"],["U12235","URZOLID TABLETS",1,"Pharmaceutical"],["C10482","CLAV 625MG TABLETS 10'S",10,"Pharmaceutical"],["A12448","AMPICLOX SUSP 60ML",1,"Pharmaceutical"],["S11040","SEPTRIN DS FORTE 10`S",10,"Pharmaceutical"],["C10925","CEFIXIME 50MG/5ML SUSP 100ML (EVERCEF)",1,"Pharmaceutical"],["O10986","ONDASETRON TABS 4MG 20'S",20,"Pharmaceutical"],["A12292","AMPICLOX GEN DRY SYRUP 60ML",1,"Pharmaceutical"],["B11692","BEECLAV 228 SYRUP",1,"Pharmaceutical"],["O10918","OG KIT TABS",1,"Pharmaceutical"],["C10926","CIALIS 20MG TABS 2'S",2,"Pharmaceutical"],["A12463","AMOKLAVIN 625 TABS 14`S",14,"Pharmaceutical"],["A10959","ALCOMET 500MG TABS 30'S",30,"Pharmaceutical"],["C10960","CEFUROXIME 500MG TABS 10`S (ZOCEF)",10,"Pharmaceutical"],["O12467","OXYBUTIN 5MG TABS 100'S",100,"Pharmaceutical"],["L10929","LINEZOLID 600MG/300ML I.V INFUSION 1'S",1,"Pharmaceutical"],["L10542","LULICONA CREAM",1,"Pharmaceutical"],["T11642","TANZOL TABS 400MG",1,"Pharmaceutical"],["N10989","NEFROSAVE PLUS TABS 10'S",10,"Pharmaceutical"],["C13515","COTRICEL (CO-TRIMOXAZOLE ) susp 60ML",1,"Pharmaceutical"],["H10691","HEPAGARD 70MG TABS 30'S",30,"Pharmaceutical"],["C10915","CLOBAZAM 10MG TABS 30'S",30,"Pharmaceutical"],["A11121","ACYCLOVIR EYE OINTMENT",1,"Pharmaceutical"],["C12515","CEFUROXIME 500MG TABS (CEFURIGHT) 10'S",10,"Pharmaceutical"],["C10934","CLINDAMYCIN 300MG CAPS 100'S",100,"Pharmaceutical"],["C11661","CLINDAMYCIN 150MG CAPS 100'S",100,"Pharmaceutical"],["A10686","AZITHRAX SUSP",1,"Pharmaceutical"],["A10924","AMOXICILIN SYP DS 100ML",1,"Pharmaceutical"],["T11201","TIDILOR 10MG 10'S",10,"Pharmaceutical"],["A11685","AMOKLAVIN 457 SYRUP",1,"Pharmaceutical"],["A10914","CLAV (AMOXICLAV) 1G 10'S",10,"Pharmaceutical"],["C10976","CLAV 457 SYRUP 70ML",1,"Pharmaceutical"],["C11034","CONTIFLO OD TABS 10'S",10,"Pharmaceutical"],["D10922","D-TAM TABS 30'S",30,"Pharmaceutical"],["A10926","ANDOLEX-C SPRAY 30ML",1,"Pharmaceutical"],["V12646","VAGICLIN (VAGIPLUS) SUPP",7,"Pharmaceutical"],["A11103","AMOXICLAV 156.25 (KOACT) SUSP 100ML",1,"Pharmaceutical"],["A10991","ACYCLOVIR TABS 400MG 30`S",30,"Pharmaceutical"],["G11002","GTN 400MCG SPRAY",1,"Pharmaceutical"],["P12779","PANGARF 1MG CAPS 60'S",60,"Pharmaceutical"],["D10938","DOXAZOSIN 1MG TABS 28'S",28,"Pharmaceutical"],["C11057","CIPROFLOXACIN 500MG 10'S",10,"Pharmaceutical"],["B11100","BIOGERMINA SUSPENSION 10'S",10,"Pharmaceutical"],["C11764","CEFIXIME 100MG SUSP 60ML (CEFRAZ)",1,"Pharmaceutical"],["E11071","EVISOH CREAM 50GM",1,"Pharmaceutical"],["L10949","LUMIGAN 0.03% EYE DROP 30ML",1,"Pharmaceutical"],["C12802","CLOFORT 125MG/5L SUSP 75ML",1,"Pharmaceutical"],["C10985","CO-AMOXICLAV 1.2MG (BACTIZED) INJ",1,"Pharmaceutical"],["S11398","SPAMOX ORAL SUSP 100ML",1,"Pharmaceutical"],["A11555","AMPICILLIN 500MG 100S",100,"Pharmaceutical"],["A11306","AMPICILLIN 250MG 100'S",100,"Pharmaceutical"],["B11025","BIOGAIA GASTRUS TABS 30'S",30,"Pharmaceutical"],["N11326","NORATECH (NORADRENALINE) INJ 10's",10,"Pharmaceutical"],["D10947","DERIHALER INHALER 100MCG",1,"Pharmaceutical"],["A10026","ACYCLOVIR TABLETS 400MG 30S-COSMOS",30,"Pharmaceutical"],["A11048","ADDYZOA CAPS 20S",20,"Pharmaceutical"],["A10929","AZITHROMYCIN 250MG 3S (AGYCIN)",3,"Pharmaceutical"],["C10808","CLARITEK SYRUP 250MG/5ML",1,"Pharmaceutical"],["F13236","FLUCONAZOLE INFUSION 100ML.",1,"Pharmaceutical"],["L11114","LACTULAC SYRUP 200ML",1,"Pharmaceutical"],["A10893","AMOKLAVIN 228 SYRUP",1,"Pharmaceutical"],["D10894","DICLOGENTA EYE/EAR DROPS",1,"Pharmaceutical"],["R11262","RIVAMOX 125MG SYRUP",1,"Pharmaceutical"],["C13288","CEREGARD FORTE TABS 10'S",10,"Pharmaceutical"],["C11274","CLINDAMYCIN 300MG INJ 5'S",5,"Pharmaceutical"],["A13139","AUROZIL 125MG 60ML",1,"Pharmaceutical"],["C11676","CEFO-L (CEFIXIME ) SUSP",1,"Pharmaceutical"],["O11908","ORNILOX TABS 10'S",10,"Pharmaceutical"],["O13335","OFLOXACIN TABS 10'S",10,"Pharmaceutical"],["C13349","CEPHADROXIL SYRUP 100ML",1,"Pharmaceutical"],["011464","OPTICID GEL 200ML",1,"Pharmaceutical"],["V11468","VONOCID 20MG TABS 20`S",20,"Pharmaceutical"],["C12894","CYPRO B PLUS SYRUP 200ML",1,"Pharmaceutical"],["G11248","GAVISCON SYRUP DOUBLE ACTION",1,"Pharmaceutical"],["G9999","GAVISCON SYRUP PEPPER MINT",1,"Pharmaceutical"],["P0001","PREDNISOLONE 5MG 100`S (COSMOS) BLUE",100,"Pharmaceutical"],["T0002","TEXAKIND(HEMSAMIC) INJ 500MG 4`s",5,"Pharmaceutical"],["L0002","LATEX GLOVE POWDERED 100`S",100,"Pharmaceutical"],["X0001","XTRADERM CREAM 20GM",1,"Pharmaceutical"],["O11026","OMEPRAZOLE CAPS 20MG 100`S",100,"Pharmaceutical"],["M11027","METOCLOPROMIDE TABS 10MG 100`s",5,"Pharmaceutical"],["L9999","LANSOPRAZOLE TABS 15MG",1,"Pharmaceutical"],["L11249","LACTULIN SYRUP 100ML",1,"Pharmaceutical"],["B11496","BISACODYL TABS 5MG 100`S",100,"Pharmaceutical"],["O11610","ONDANSETRON INJ 8MG 5`s",5,"Pharmaceutical"],["T10486","TAMOXIFEN TABS 20MG 100`S",100,"Pharmaceutical"],["E12958","ESOMCON 20MG 28`S",28,"Pharmaceutical"],["E12959","ESOMCON 40MG 14`S",14,"Pharmaceutical"],["F12988","FUCLEAR (TERBINAFINE) 1% CREAM",1,"Pharmaceutical"],["E13072","ESOMAC 20MG TABS 28`S",28,"Pharmaceutical"],["P10426","PIROXICAM CAPS 100`S",100,"Pharmaceutical"],["N10577","NOSIC TABS 20`S",20,"Pharmaceutical"],["T11811","TAMDURA TABS 30`S",30,"Pharmaceutical"],["A10527","APRAZOLE PLUS SACHET 20/1680MG 20`S",20,"Pharmaceutical"],["R9999","ROBIDOM-SR CAPS 30`S",1,"Pharmaceutical"],["W11008","WOODWARDS GRIPE WATER 100ML",1,"Pharmaceutical"],["O11456","ONECID SYRUP 100ML",1,"Pharmaceutical"],["N11695","NYLON SUTURES 1 RC",1,"Pharmaceutical"],["P11307","POLY SUTURES 3/0 RB",1,"Pharmaceutical"],["P10598","PEPTIGO GEL 200ML",1,"Pharmaceutical"],["C10469","CITRO SODA REGULAR 60GM",1,"Pharmaceutical"],["O11008","OCID 20MG CAPS 100`S",100,"Pharmaceutical"],["P10421","POLYGLACTIN SUTURES 3/0 RC",1,"Pharmaceutical"],["B10424","BABY DIAPERS S/M/L",1,"Pharmaceutical"],["510966","SYRINGES 5CC WITH NEEDLES 100`S",100,"Pharmaceutical"],["O10486","OCID 20MG CAPS 100S",30,"Pharmaceutical"],["F10497","FOLLEYS CATHETER 2WAY FG10",1,"Pharmaceutical"],["N11696","NYLON SUTURES 2/0 RC",1,"Pharmaceutical"],["P10610","POLY SUTURES 1 RB",1,"Pharmaceutical"],["P10611","POLYGLACTIN SUTURES 4 RC",1,"Pharmaceutical"],["G11530","GASTROGEL SUSP 100ML",1,"Pharmaceutical"],["Z10933","Z-OFLOX-OZ",10,"Pharmaceutical"],["G11027","GLUCOPHAGE 1000MG TABS 60`S",60,"Pharmaceutical"],["N11764","NEXIUM SACHET 10MG 28`S",28,"Pharmaceutical"],["E13211","ESOMAC 40MG TABS 14`S",1,"Pharmaceutical"],["A13221","ANTACID TABS 100`S",1,"Pharmaceutical"],["D10432","DIRACIP M SUSP 100ML",1,"Pharmaceutical"],["L11654","LACTULAC SYRUP 100ML",1,"Pharmaceutical"],["Z11734","ZINCAT SUSP 100ML",1,"Pharmaceutical"],["S10915","SUCRAFIL O GEL 100ML",1,"Pharmaceutical"],["E11934","ESOVIT TABS 7`S",7,"Pharmaceutical"],["C13401","CARDACE 10MG TABS 28`S",28,"Pharmaceutical"],["P11422","PEPSOL CAPS 30`S",30,"Pharmaceutical"],["L13415","LABETALOL 200MG TABLETS 56`S",56,"Pharmaceutical"],["E12139","ESOSE HP KIT 7`S",7,"Pharmaceutical"],["G12137","GASTRO GEL SUSP 200ML",1,"Pharmaceutical"],["S10636","STREPSILS LOZENGES HONEY&LEMON 100`S",100,"Pharmaceutical"],["S12222","STREPSILS LOZENGES REGULAR 100`S",100,"Pharmaceutical"],["C12134","CATOXYMAG-N SUSP 200ML",1,"Pharmaceutical"],["D12217","DIGEVA-F SYRUP 170ML",1,"Pharmaceutical"],["P12136","PANTOCID 40MG TABLETS 50`S",50,"Pharmaceutical"],["E10530","ESOSE 40MG TABS 10`S",10,"Pharmaceutical"],["E11776","ESOME 20MG TABS 14`S",14,"Pharmaceutical"],["S10654","SCOTTS EMULSION ORANGE 100ML",1,"Pharmaceutical"],["M11985","MICROENEMA 10ML",1,"Pharmaceutical"],["R10992","RISEK 20MG CAPS 14`S",14,"Pharmaceutical"],["V12176","VEDROX 500MG CAPS 20`S",20,"Pharmaceutical"],["D12190","DUPHALAC SYRUP 200ML",1,"Pharmaceutical"],["O12191","OSMOLAX SOLUTION 100ML",1,"Pharmaceutical"],["M12138","MILK OF MAGNESIA (METROMAG) 100ML",1,"Pharmaceutical"],["R12221","RABEMAC 20MG TABS 30`S",30,"Pharmaceutical"],["R10459","REME-D SUSPENSION 114ML",1,"Pharmaceutical"],["M11964","MAALOX PLUS TABLETS 200MG 40`S",40,"Pharmaceutical"],["S10958","SIGN KIT 7`S",7,"Pharmaceutical"],["N12010","NEXIOLE 20MG TABS 30'S",14,"Pharmaceutical"],["D12196","DEGASTROL 30MG 28`S",28,"Pharmaceutical"],["M12203","MAGSIM ORAL SUSP 100ML",1,"Pharmaceutical"],["N12002","NEXIUM 40MG TABS 14`S",1,"Pharmaceutical"],["S12009","SOMPRAZ IT CAPS 30`S",30,"Pharmaceutical"],["S10623","SABEZOLE DSR CAPS 10`S",10,"Pharmaceutical"],["Z10637","ZOMEP-ES 20MG 30`S",30,"Pharmaceutical"],["E11873","ESOSE 20MG TABS 10`S",10,"Pharmaceutical"],["E10951","ESOPRIDE 20/150MG TABS 30`S",30,"Pharmaceutical"],["N10959","NEOPEPTINE DROPS 15ML",1,"Pharmaceutical"],["N11077","NEXIOLE 40MG TABS 30'S",14,"Pharmaceutical"],["E10952","ESOPRIDE 40/150MG TABS 30`S",1,"Pharmaceutical"],["Z10635","ZOMEP-ES 40MG 30`S",30,"Pharmaceutical"],["N10580","NILACID SYRUP 200ML",1,"Pharmaceutical"],["E10967","EPSOM SALT 50MG",1,"Pharmaceutical"],["A11880","ADOVAS SYRUP 100ML",1,"Pharmaceutical"],["G11885","GLENTEL AMH 40MG TABS 30`S",1,"Pharmaceutical"],["L11879","LANZOL DT JUNIOR 15MG TABS 10`S",10,"Pharmaceutical"],["F10969","FERTILLION - M TABS 30`S",30,"Pharmaceutical"],["A10462","AVAS 40MG TABS 30`S",1,"Pharmaceutical"],["D12048","DUCOLAX 5MG TABS 30`S",30,"Pharmaceutical"],["F12067","FUROSEMIDE TABS 40MG 100`S",100,"Pharmaceutical"],["O11996","ONDANSETRON SYRUP",1,"Pharmaceutical"],["G11040","GASTRO PLUS CAPS 10`S",10,"Pharmaceutical"],["G10929","GASTICA SUSPENSION 200ML",1,"Pharmaceutical"],["D10930","DUOLAC SYRUP 200ML",1,"Pharmaceutical"],["L10932","LORABIL PLUS TABS 30`S",30,"Pharmaceutical"],["E12105","ENO LEMON 48`S",48,"Pharmaceutical"],["P11077","PROTAS 20MG TABS (ESOMEPRAZOLE) 30`S",30,"Pharmaceutical"],["B12321","BETA GRIPE WATER 60ML",1,"Pharmaceutical"],["G12334","GIT TABS 10'S",10,"Pharmaceutical"],["L10955","LANZOPRAZOLE 30MG",30,"Pharmaceutical"],["I11519","ITOPRIDE HCL 15OMG CAPS 1O`S",10,"Pharmaceutical"],["H12137","H PYLORI KIT (7 KITS) HELICOBAN",7,"Pharmaceutical"],["A10986","AMITONE SYRUP 200ML",1,"Pharmaceutical"],["I11003","IMODIUM CAPS 6`S",6,"Pharmaceutical"],["O11010","OSMOLAX SOLUTION 200ML",1,"Pharmaceutical"],["N10650","NEOPEPTINE CAPS 10`S",10,"Pharmaceutical"],["V11004","VISCID GEL 200ML",1,"Pharmaceutical"],["C11005","CATAXYMAG N SUSP 200ML",1,"Pharmaceutical"],["C11548","COLIZA DROPS 30ML",1,"Pharmaceutical"],["E12140","ESCLAM KIT 7`S",7,"Pharmaceutical"],["R10531","RABELOC TABS 20MG 10`S",10,"Pharmaceutical"],["R11555","RISEK SATCHETS 40MG 10`S",10,"Pharmaceutical"],["A12155","ATORID 20` EZ TABS 30`S",30,"Pharmaceutical"],["A11177","ALUGEL PLUS SUSP 200ML",1,"Pharmaceutical"],["R11005","RAZID M TABS 20`S",20,"Pharmaceutical"],["G10503","GIT PLUS CAPS 10'S",10,"Pharmaceutical"],["F10926","FRICKS HERBAL LOZENGE-GINGER 72'S",72,"Pharmaceutical"],["R12367","RISEK 40MG CAPS 14`S",14,"Pharmaceutical"],["L12404","LIMZER CAPS 30'S",30,"Pharmaceutical"],["N11251","NEXIOLE 40MG INJ 1'S",1,"Pharmaceutical"],["A10987","A.P.C TABLETS BLISTER 100'S",100,"Pharmaceutical"],["E12257","EMITINO 2MG SUSP 30ML",1,"Pharmaceutical"],["A11222","ARIPTAS 10MG (ARIPIPRAZOLE)",30,"Pharmaceutical"],["R12197","RELCER GEL SUSP 100ML",1,"Pharmaceutical"],["F11086","FERROUS SULPHATE + FOLIC ACID TABS 100`S",100,"Pharmaceutical"],["P11032","PANTODENK 40MG TABS 28`S",28,"Pharmaceutical"],["M10662","MAGSIM ORAL SUSP 180ML",1,"Pharmaceutical"],["E10645","ESOFAG 20MG TABS 30`S",1,"Pharmaceutical"],["F10646","FLORANORM SATCHET 10`S",10,"Pharmaceutical"],["U12263","ULGICID SUSP 200ML PINEAPPLE",1,"Pharmaceutical"],["U11578","ULGICID SUSP 200ML CHERRY",1,"Pharmaceutical"],["U12210","ULGICID SUSP 200ML MINT",1,"Pharmaceutical"],["R12218","RABEFLUX DSR CAPS 100`S",100,"Pharmaceutical"],["P10534","PANTAKIND 40MG TABS 60`S",60,"Pharmaceutical"],["E10941","ENTEROBASILA 5ML 10'S",10,"Pharmaceutical"],["F10745","FEBO-G TAB 40MG 20`S",20,"Pharmaceutical"],["G12268","GAVISCON DOUBLE ACTION TABS 24`S",24,"Pharmaceutical"],["F11014","FLATAMEAL DS SUSP 200ML",1,"Pharmaceutical"],["Z11115","ZECUF LOZ HERBAL 20'S",20,"Pharmaceutical"],["P12361","PANTOCID 20MG TABS 50`S",50,"Pharmaceutical"],["V12379","VONO-Q 20MG TABS 10'S",10,"Pharmaceutical"],["N12360","NEXIUM 20MG 28'S",28,"Pharmaceutical"],["M10974","MOVICAL SATCHETS 10'S",10,"Pharmaceutical"],["C10662","CHARCOAL TABLETS 100`S",100,"Pharmaceutical"],["F11088","FEBO-G TABS 80MG 20`S",20,"Pharmaceutical"],["E12273","ESOFAG-D 40MG TABS 30`S",30,"Pharmaceutical"],["P10750","PROLOC-D TABS 30'S",30,"Pharmaceutical"],["U12271","URSOCHOL 300 30'S",30,"Pharmaceutical"],["E11690","ESOGLAX 20MG TABS 30'S",30,"Pharmaceutical"],["S11695","SOMPRAZ 20 TABS",30,"Pharmaceutical"],["S11696","SOMPRAZ 40 TABS",30,"Pharmaceutical"],["S11697","SOMPRAZ KIT TABS 42'S",1,"Pharmaceutical"],["A10925","APTAMIL 800G 1",1,"Pharmaceutical"],["C11189","CEREGARD PLUS TABS 10'S",1,"Pharmaceutical"],["E12458","ESOMEPRAZOLE 40MG (ESOSAF) 30'S",30,"Pharmaceutical"],["E10975","EMITINO 8MG TABS 10'S",10,"Pharmaceutical"],["T10985","TRUGEL ANTACID 100ML",1,"Pharmaceutical"],["N11005","NEXIOLE SATCHETS 28'S",28,"Pharmaceutical"],["U11319","UDIHEP FORTE 300MG TABS 50'S",50,"Pharmaceutical"],["E10980","ESOFAG KIT 7'S",7,"Pharmaceutical"],["P12547","PANTOPRAZOLE 40MG 30'S 9(PANTEL-40)",30,"Pharmaceutical"],["X11050","XENOZ TABS 10'S",10,"Pharmaceutical"],["E11688","ESOGLAX 40MG TABS 30'S",30,"Pharmaceutical"],["E11689","ESOGLAX 40MG INJ",1,"Pharmaceutical"],["L10927","L MONTUS TABS 20'S",20,"Pharmaceutical"],["V10991","VITSOL D3 ORAL DROPS",1,"Pharmaceutical"],["A11029","AMOXICILIN 250MG/5ML 100ML (MOXACIL DS)",1,"Pharmaceutical"],["L12631","L-SIGN KIT 7X6",7,"Pharmaceutical"],["C11751","CHROMIC CATGUT SUTURES 4.0",1,"Pharmaceutical"],["S11170","SOBISIS FORTE TABS 100'S",100,"Pharmaceutical"],["W10965","WELLMAN ORIGINAL TABS 30'S",30,"Pharmaceutical"],["S13190","SUNCTION CATHETER FR12",1,"Pharmaceutical"],["M11040","maternity pads",1,"Pharmaceutical"],["O11162","ONDEM MD 8MG 10'S",10,"Pharmaceutical"],["F11157","FLATAMEAL DS TABS 200'S",200,"Pharmaceutical"],["H10825","HB STRIPS HEMOCURE 301",50,"Pharmaceutical"],["N11461","NG TUBES 16",50,"Pharmaceutical"],["U11851","URINE DEEP STICK",100,"Pharmaceutical"],["M11096","MVA SET",50,"Pharmaceutical"],["T10826","THEATRE OPEN SHOES",1,"Pharmaceutical"],["S13189","SUCTION CATHETER FR12",1,"Pharmaceutical"],["M11269","MAGNOCID SYRUP 100ML",1,"Pharmaceutical"],["S10929","SUTURE VICRYL 1/0 ABSORBABLE",1,"Pharmaceutical"],["N11505","NG TUBES 18",50,"Pharmaceutical"],["G10958","GUEDEL AIRWAY PEDIATRIC ASORTED",50,"Pharmaceutical"],["N10972","NG TUBES 12",50,"Pharmaceutical"],["N10957","NG TUBES 14",50,"Pharmaceutical"],["P13107","PREGNACARE MAX TABS",28,"Pharmaceutical"],["V10930","VUMTREX TABS 25's",25,"Pharmaceutical"],["P13162","PREMAPORE 25*10CM",1,"Pharmaceutical"],["V11008","VONO-Q 10MG TABS 10'S",10,"Pharmaceutical"],["S11146","SKIN TRACTION PAED",1,"Pharmaceutical"],["O11149","ORTHOPEDIC PADDING 8",1,"Pharmaceutical"],["F10917","FREE WATER BOTTLE",1,"Pharmaceutical"],["F11624","FREE GIFT BOOKS",1,"Pharmaceutical"],["G10659","GASTRO 40MG TABS",30,"Pharmaceutical"],["G11615","GOCID ANTI ACID 100ML",1,"Pharmaceutical"],["G10777","GASTRO 20MG TABS",10,"Pharmaceutical"],["C12843","CELABET SYRUP 60ML",1,"Pharmaceutical"],["L10971","LORHISTINA 10MG TABS 30",30,"Pharmaceutical"],["F11104","FEXMONT 180MG TABS 20'S",20,"Pharmaceutical"],["A0001","ALERFREE 5mg 10`s",10,"Pharmaceutical"],["F0002","AMOXICLAV 1.2G INJ",1,"Pharmaceutical"],["C12887","CETRIZINE (ARCET) 10MG 100`s",100,"Pharmaceutical"],["S9999","SALBUTAMOL NEBULLIZING SOLUTION 10`S",20,"Pharmaceutical"],["S10501","SALINE NASAL DROPS 0.9% 10MLS",1,"Pharmaceutical"],["H9999","HYDROCORTISONE INJ 100MG",1,"Pharmaceutical"],["C11500","CETRIZINE TABS 1OO`s CACHET",100,"Pharmaceutical"],["C11399","CELESTASAFE TABS 30`S",30,"Pharmaceutical"],["V11019","VENTOLIN RESPIRATOR SOLUTION 10ML",1,"Pharmaceutical"],["I10570","ISODEX DRY SUSP 100ML",1,"Pharmaceutical"],["C12990","CETRIPLUS (CETRIZINE) SUSP 60ML",1,"Pharmaceutical"],["C10092","COLDCAP CAPS 12`",12,"Pharmaceutical"],["C10565","CELABET BLISTER",30,"Pharmaceutical"],["A10280","ALZINEX SYRUP 60ML",1,"Pharmaceutical"],["B11485","BUDECORT INH 100MCG",1,"Pharmaceutical"],["Z11758","ZYRTEC SOLUTION 75ML",1,"Pharmaceutical"],["H13247","HYOSCINE 60ML",1,"Pharmaceutical"],["C13294","CLARINASE TABS 14`S",14,"Pharmaceutical"],["M11358","MONTALLERG TABS 20`S",20,"Pharmaceutical"],["P10602","PIRINOX (PIRITON) SUSP 100ML",1,"Pharmaceutical"],["F10937","FLUCOLDEX (COLD & FLU )TABS 12`S",12,"Pharmaceutical"],["D11035","DACOLD CAPS",10,"Pharmaceutical"],["S11039","SALBUTAMOL 4MG TABS 100`S",100,"Pharmaceutical"],["D10926","DYNACORT 6MG TABS 30`S",30,"Pharmaceutical"],["Z11421","ZYRTEC 10MG TABS 30`S",30,"Pharmaceutical"],["D10916","DACOLD SUSP 100ML",1,"Pharmaceutical"],["F11766","FLUGONE P+ 120ML SUSP",1,"Pharmaceutical"],["R10649","RHINATHIOL INFANT SYRUP 125ML",1,"Pharmaceutical"],["C12203","CLARATYNE 10MG TABS 30`S",30,"Pharmaceutical"],["C12204","CLARATYNE 10MG TABS 10`S",10,"Pharmaceutical"],["F12132","FEXIDINE 120MG TABS 30`S",30,"Pharmaceutical"],["F12133","FEXIDINE 180MG TABS 30`S",30,"Pharmaceutical"],["S12215","SALBUT 4MG TABS 100`S",100,"Pharmaceutical"],["S12223","SOLVIN PLUS EXPECTORANT 60ML",1,"Pharmaceutical"],["P11430","PIRITON EXPECTORANT LINCTUS 100ML-GSK",1,"Pharmaceutical"],["P11962","PIRITON SYRUP 100ML GSK",1,"Pharmaceutical"],["M11998","MONTIGET SACHET 4MG 14`S",14,"Pharmaceutical"],["M11857","MONTIGET TABS 4MG 14`S",14,"Pharmaceutical"],["F11856","FLUCOLDEX E SUSP 100ML",1,"Pharmaceutical"],["M11071","MONTIGET TABS 10MG 14`S",1,"Pharmaceutical"],["M13463","MONTIGET TABS 5MG 14`S",14,"Pharmaceutical"],["B12296","BILAS-M TABS 30'S",30,"Pharmaceutical"],["D11067","DYNACORT SUSP 100ML",1,"Pharmaceutical"],["T10922","TRICOHIST EXPECTORANT 60ML",1,"Pharmaceutical"],["P13507","PREDSOL FORTE 60ML SYP",1,"Pharmaceutical"],["S11055","SALBUTAMOL SYRUP 60ML(RESPILIN)",1,"Pharmaceutical"],["S11961","SALBUTAMOL SYRUP 100ML",1,"Pharmaceutical"],["H11046","HISTARGAN SYRUP 100ML",1,"Pharmaceutical"],["L11037","LEVOLUKAST TABS 30`S",30,"Pharmaceutical"],["L11186","LEVOLUKAST KID TABS 30`S",30,"Pharmaceutical"],["M11183","MONTEBASTO 10MG TABS 10`S",10,"Pharmaceutical"],["D10968","DISMONT 5/10MG TABS 30`S",30,"Pharmaceutical"],["G11041","GLEMONT L TABS 7`S",7,"Pharmaceutical"],["D10928","DYNACORT 18MG TABS 30`S",30,"Pharmaceutical"],["G12008","GULAIR TABS 30`S",30,"Pharmaceutical"],["V12029","VENTOLIN EVOHALER",1,"Pharmaceutical"],["T10522","TRIHISTAMINE SYRUP 60ML",1,"Pharmaceutical"],["E10644","EROSTIN 10MG TABS 10`S",10,"Pharmaceutical"],["T12319","TRICOFF EXPECTORANT RED 100ML",1,"Pharmaceutical"],["S12030","STUGERON TABS 50'S",50,"Pharmaceutical"],["R10971","RHINATHIOL ADULT SYRUP 125ML",1,"Pharmaceutical"],["A12120","ASCORIL SYRUP 200ML",1,"Pharmaceutical"],["A12187","ATROVENT 250MCG/2ML NEBULIZING SOLUTION 20`S",20,"Pharmaceutical"],["S10998","SYMBICORT 160/4.5MCG TURBUHALER 120 DOSES",1,"Pharmaceutical"],["R11002","RHIZIN 5MG/5ML SYRUP 60ML",1,"Pharmaceutical"],["F10529","FORALIN 400MCG INHALER 120DOSES",1,"Pharmaceutical"],["C10474","CLARITINE 10MG TABS 10`s",10,"Pharmaceutical"],["F11159","FORALIN 200MCG INHALER 120DOSES",1,"Pharmaceutical"],["Z11003","ZYNCET SYRUP 60ML",1,"Pharmaceutical"],["P11000","PULMICORT 0.5M NEB.SOLUTION 20'S",20,"Pharmaceutical"],["S10723","SERETIDE EVOHALER 25/125MCG 120 DOSES",1,"Pharmaceutical"],["S11162","SERETIDE ACCUHALER 50MCG/500MCG 60 DOSES",1,"Pharmaceutical"],["A12218","AERIUS 5MG TABS 30`S",30,"Pharmaceutical"],["E12142","EBASTEL 10MG TABS 20`S",20,"Pharmaceutical"],["M10959","MONTEL TABS 30`S",30,"Pharmaceutical"],["M12353","MONTERU KID TABS 10'S",10,"Pharmaceutical"],["F11055","FEXET 180MG TABS 20'S",20,"Pharmaceutical"],["S11073","SINAREST VAPOCAPS 10'S",10,"Pharmaceutical"],["C11033","CLARITEK SUSPENSION 50ML",1,"Pharmaceutical"],["R11237","RYALTRIS NASAL SPRAY 120MD",1,"Pharmaceutical"],["X11121","XYLOLIN ADULT.NASAL SPRAY",1,"Pharmaceutical"],["M10945","MONTELEUKAST(MONTESAF) SYR 100ML",1,"Pharmaceutical"],["E12278","EUBICA HERBAL INFUSION SATCHETS 10`S",10,"Pharmaceutical"],["P10795","PREDNICURE SYRUP 50ML",1,"Pharmaceutical"],["M11064","METHYLPREDNISOLONE 40MG/ML 5ML",1,"Pharmaceutical"],["C12485","CETRIZET D 5MG TABS 100'S",100,"Pharmaceutical"],["C11134","COTIPRED 20MG TABS 20'S",20,"Pharmaceutical"],["B13199","BETACORT CREAM 20GM",1,"Pharmaceutical"],["O11040","ORBIDEX TEYE DROPS",1,"Pharmaceutical"],["C10918","CELESTAMINE TABS 30'S (ZOLEBET)",30,"Pharmaceutical"],["A10518","ATRACURIUM 10MG/ML (5ML) (ATRAGOOD) 5'S",5,"Pharmaceutical"],["Z11315","ZYRTEC 10MG TABS 20'S",20,"Pharmaceutical"],["P10918","PIRITON SUSP 60ML (ZEDITONE)",1,"Pharmaceutical"],["H11214","HOMACURE CAPS 10'S",10,"Pharmaceutical"],["M11700","MYTEKA 10MG",30,"Pharmaceutical"],["S11708","sample 500mg 20's",20,"Pharmaceutical"],["R11068","RUPATINE SYRUP 60ML",1,"Pharmaceutical"],["G11144","GENDEX EYE DROPS 10ML",1,"Pharmaceutical"],["N10986","NEOCILOR SYP 50ML",1,"Pharmaceutical"],["O10983","ODIMONT 10MG TABS",30,"Pharmaceutical"],["R12787","RHIZIN TABS 100;S",100,"Pharmaceutical"],["G10986","GULAIR L KID TABS 10'S",10,"Pharmaceutical"],["O10978","ONTEL 80MG TRIO TABS 30'S",30,"Pharmaceutical"],["M10947","MONTECOR PLUS 10'S TABS",30,"Pharmaceutical"],["G10957","GLUCONOVA TRAVIGO BLOOD GLUCOSE TEST STRIPS 50S",50,"Pharmaceutical"],["S11794","SHAJ-FLU CAPS 10'S",10,"Pharmaceutical"],["W10936","WELLKID CHEWABLE TABS 30'S",30,"Pharmaceutical"],["A10969","AUROCROME(CROMOLYN SODIUM ) EYE DROPS",1,"Pharmaceutical"],["D10925","DELASED PAED COUGH 100ML",1,"Pharmaceutical"],["D12949","DOXAFIN SYRUP 150ML",1,"Pharmaceutical"],["D12950","DOXAFIN 5MG TABS 20'S",20,"Pharmaceutical"],["T11204","TRICOHIST EXPECTOR 100ML",1,"Pharmaceutical"],["O11144","OXYGEN MASKS ADULT",1,"Pharmaceutical"],["O11568","OXYGEN MASKS PAEDS",1,"Pharmaceutical"],["N11141","NON BREATHER MASKS ADULT",1,"Pharmaceutical"],["N11142","NON BREATHER MASKS PAED",1,"Pharmaceutical"],["P11491","PREDNISOLONE 5MG TABS 100S(COSMOS)-WHITE",100,"Pharmaceutical"],["F11277","FUNGITER 125MG TABS -10S",10,"Pharmaceutical"],["S12996","SUBNEURO -DHA DROPS 30ML",1,"Pharmaceutical"],["E11289","ELYVATE OINTMENT",1,"Pharmaceutical"],["F11502","FENTANYL INJ 100MCG/2ML 10'S",10,"Pharmaceutical"],["E10995","ELYCLOB G",1,"Pharmaceutical"],["D11539","DIPROFOS INJECTION",1,"Pharmaceutical"],["D11005","DEXA-GENTA",1,"Pharmaceutical"],["E11677","EBASTINE 10MG (HISTY) 10'S",10,"Pharmaceutical"],["C10949","CARTIMOVE PLUSTABS",30,"Pharmaceutical"],["C10129","CARTIJOINT OMEGA 30'S",30,"Pharmaceutical"],["M13336","MONTERU ADULT TABS 10'S",30,"Pharmaceutical"],["B11218","BLOOD GIVING SETS 25`S",25,"Non-pharm"],["C10969","COTTON GAUZE ROLLS 1500KG",1,"Non-pharm"],["P11220","POVIDONE IODINE 500ml DISINFECTANT",1,"Non-pharm"],["S10970","5CC SYRINGES 100`S",100,"Non-pharm"],["S10995","10CC SYRINGES 100`S",100,"Non-pharm"],["B10968","BIOHAZARD BIN LINER ASSORTED 100'S",100,"Non-pharm"],["U11469","URINE BAGS 10'S",10,"Non-pharm"],["S11222","SURGICAL SPIRIT 90% 5L",1,"Non-pharm"],["M12860","METHYLATED SPIRIT 70% 5L",1,"Non-pharm"],["G0001","GUDAPET SUSP 200ML",1,"Non-pharm"],["P0002","PRONERVE TABS 10`S",10,"Non-pharm"],["I11244","INFUSION GIVING SETS 25s",25,"Non-pharm"],["G10970","GABAPENTIN 100MG",1,"Non-pharm"],["C12975","CREPE BANDAGE 2`` 1` S (MINIMUM 12)",1,"Non-pharm"],["C10919","CREPE BANDAGE 6`` 1` S (MINIMUM 12)",12,"Non-pharm"],["I10532","I.V CANNULA 18G (GREEN)",1,"Non-pharm"],["I11299","I.V CANNULA 20G (PINK)",1,"Non-pharm"],["I10005","I.V CANNULA 24G(YELLOW)",1,"Non-pharm"],["S11610","SENSODYNE REPAIR AND PROTECT 75ML",1,"Non-pharm"],["S11614","SENSODYNE EXTRA FRESH GEL 40ML",1,"Non-pharm"],["H11264","HIGHFLUX DIALYZER 1.8M2",1,"Non-pharm"],["C10921","COTTON WOOL 400GM",1,"Non-pharm"],["C10423","COTTON WOOL 100GM",1,"Non-pharm"],["S10943","SENSODYNE FRESHMINT 40ML",1,"Non-pharm"],["S11613","SENSODYNE MULTICARE 40ML",1,"Non-pharm"],["S13283","SENSODYNE EXTRA FRESH 75ML",1,"Non-pharm"],["S11348","SENSODYNE MULTICARE 75ML",1,"Non-pharm"],["F10916","FOLLEY CATHETER G16 2-WAY",1,"Non-pharm"],["G10421","GAUZE ROLL 750GM",1,"Non-pharm"],["C10422","COTTON WOOL 200GM",1,"Non-pharm"],["C10505","COTTON WOOL 50GM",1,"Non-pharm"],["T13046","TRUST CLASSIC 24`S",24,"Non-pharm"],["I11609","INFUSION GIVING SET 1'S",1,"Non-pharm"],["F10980","FACE MASK 3-PLY 50`S",50,"Non-pharm"],["I13065","INSULIN SYRINGES 0.5ML B.D 100`S",100,"Non-pharm"],["C13067","CORD CLAMPS 100`S",100,"Non-pharm"],["N10587","NEEDLES GAUGE 21`` 100`S",100,"Non-pharm"],["N11290","NEEDLES GAUGE 23`` 100`S",100,"Non-pharm"],["C11646","CORD CLAMPS 1'S",1,"Non-pharm"],["O11437","ON CALL PLUS STRIPS 50`S",1,"Non-pharm"],["M13117","MEDICAL ENVELOPES 1000`S",1,"Non-pharm"],["P11007","POWDER FREE EXAMINATION GLOVES 100`S",1,"Non-pharm"],["C13135","CITRIC ACID 21% 5LITRE",1,"Non-pharm"],["O13139","OXAGOL 5 LITRES",1,"Non-pharm"],["S13133","STRAPPING 2\"",1,"Non-pharm"],["S11694","STRAPPING 3\"",1,"Non-pharm"],["C10609","CREPE BANDAGE 4`` 1` S (MINIMUM 12)",1,"Non-pharm"],["S13134","STRAPPING 6\"",1,"Non-pharm"],["D11015","DEXTROSE 50% 100ml",1,"Non-pharm"],["N13203","NEBULIZER MASK(Adult)",1,"Non-pharm"],["N10514","NEBULIZER MASK(PAEDS)",1,"Non-pharm"],["N11743","NYLON SUTURES 3/0 RB",1,"Non-pharm"],["S11755","SURGICAL MASK 3PLY 50'S",1,"Non-pharm"],["N11320","NYLON SUTURES 2/0 RB",1,"Non-pharm"],["S11744","SUCTION CATHETER SIZE 4",1,"Non-pharm"],["U9999","URINE BAGS 2L",1,"Non-pharm"],["K11024","KLEEN ENEMA",1,"Non-pharm"],["I10525","I.V DRESSING 7*8.8CM",1,"Non-pharm"],["P11826","PODINE MOUTHWASH 100ML",1,"Non-pharm"],["P10621","PREGNACY TEST STRIPS 50`S",50,"Non-pharm"],["S13379","SCALP VEIN G21",1,"Non-pharm"],["C11037","CREPE BANDAGE 3`` 1` S (MINIMUM 12)",1,"Non-pharm"],["S13378","SCALP VEIN G23",1,"Non-pharm"],["F11937","FACE MASK SURGICAL KF94",25,"Non-pharm"],["I11942","INSULIN SYRINGES 1ML 100`S",100,"Non-pharm"],["29999","20CC SYRINGES 50`S",50,"Non-pharm"],["K12195","KISS STUDDED 3`S",24,"Non-pharm"],["K11046","KISS CLASSIC 3`s",24,"Non-pharm"],["K12197","KISS STRAWBERRY 3`S",24,"Non-pharm"],["N10729","NEBULIZER A MACHINE",1,"Non-pharm"],["E11079","EPIMAX ALL PURPOSE MOISTURER",1,"Non-pharm"],["S10942","STRAPPING 4\"`",1,"Non-pharm"],["K12196","KISS CHOCOLATE 3`S",24,"Non-pharm"],["S13409","SURGICAL STERILE GLOVES 7.5 PAIRS",50,"Non-pharm"],["P11959","PREGNANCY(ACCUFAST CASSETTE) KIT",1,"Non-pharm"],["X12290","XYLO-ACINO 0.1%",1,"Non-pharm"],["B10672","BP MACHINE",1,"Non-pharm"],["T10924","THERMO GUN ( INFRARED FOREHEAD THERMOMETER)",1,"Non-pharm"],["F12331","FOLLEYS CATHETER 2WAY FG12",1,"Non-pharm"],["M12013","MOMATE NASAL SPRAY",1,"Non-pharm"],["F13477","FLUSORT NASAL SPRAY",1,"Non-pharm"],["V10581","VAGIDUO PESSARIES 7`S",1,"Non-pharm"],["D13478","DREZ-V GEL 30GM",1,"Non-pharm"],["H10631","HYDROGEN PEROXIDE 200ML",1,"Non-pharm"],["P10640","POVIDONE IODINE 200ML",1,"Non-pharm"],["L10605","L-ASPARAGINASE 10,000 IU",1,"Non-pharm"],["S12077","SURGICAL SPIRIT 500ML",1,"Non-pharm"],["S10608","SURGICAL SPIRIT 1LTR",1,"Non-pharm"],["M11981","METHYLATED SPIRIT 500ML",1,"Non-pharm"],["M12076","METHYLATED SPIRIT 100ML",1,"Non-pharm"],["M11025","METHYLATED SPIRIT 50ML",1,"Non-pharm"],["M11982","METHYLATED SPIRIT 1LTR",1,"Non-pharm"],["S10635","SURGICAL SPIRIT 50ML",1,"Non-pharm"],["P10954","PRIMAPORE 20CM*10CM 20`S",20,"Non-pharm"],["F12332","FOLLEYS CATHETER 2WAY FG14",1,"Non-pharm"],["S11110","SYRINGE 60CC PLAIN WITH CATHETER LIP 25'S",1,"Non-pharm"],["F11591","FOLLEYS CATHETER 2WAY FG16",1,"Non-pharm"],["E11595","ECG MACHINE 12 CHANNEL",1,"Non-pharm"],["V10759","VEIN FINDER",1,"Non-pharm"],["B11229","BP CUFF CHILD/PAED",1,"Non-pharm"],["S10947","STANDARD WHEELCHAIR",1,"Non-pharm"],["B12125","BETADINE MOUTHWASH 250ML",1,"Non-pharm"],["B10970","BETADINE GARGLE MOUTHWASH 125ML",1,"Non-pharm"],["A10709","ALWAYS MAXI THICK LONG 7`S",7,"Non-pharm"],["I11538","INCENTIVE SPIROMETER",1,"Non-pharm"],["D11020","Dialysis Tubing (Blood Lines)",1,"Non-pharm"],["C10958","CITRIC ACID 50% 5LITRE",1,"Non-pharm"],["H11143","HAEMODIALYSIS CATHETER KIT 2 LUMEN",1,"Non-pharm"],["I10980","ICU URINE POT",1,"Non-pharm"],["S10996","SOLUTION A",1,"Non-pharm"],["B11077","BI-BAG DRY BICARBONATE",1,"Non-pharm"],["S10997","FIELD STAIN B",1,"Non-pharm"],["H11144","H.M.E BACTERIAL FILTER",1,"Non-pharm"],["P12092","PERFUSOR TUBING 150CM",1,"Non-pharm"],["L12180","LEMSIP MAX DAY &NIGHT CAPS 16`S",16,"Non-pharm"],["C12185","CONTEMPO CONDOM ROUGH RIDER 3`S",3,"Non-pharm"],["E10998","EPIMAX JUNIOR 400GM",1,"Non-pharm"],["D11024","DUREX LUBRICATING GEL",1,"Non-pharm"],["A11034","ALCOHOL SWABS 100`S",100,"Non-pharm"],["F11021","FOLLEY CATHETER G16 3-WAY",1,"Non-pharm"],["B10734","BETADINE ANTISEPTIC SOLUTION 500ML",1,"Non-pharm"],["E12232","EPIMOL E SOAP BAR 100G",1,"Non-pharm"],["D10932","DRIP STAND",1,"Non-pharm"],["W11059","WARD PATIENT SCREEN FOURFOLD",1,"Non-pharm"],["J11086","JIK BLEACH 5L",1,"Non-pharm"],["A11087","AUTOCLAVE MACHINE 35L",1,"Non-pharm"],["O11084","OMRON BP MACHINE M2",1,"Non-pharm"],["L10669","LITTMAN STETHOSCOPE",1,"Non-pharm"],["D11129","DELIVERY BED (MANUAL)",1,"Non-pharm"],["M10670","MEDICINE TROLLEY",1,"Non-pharm"],["P11245","PEDAL BINS 30L BLACK",1,"Non-pharm"],["M12388","DELIVERY SET",1,"Non-pharm"],["S10933","SUTURE STITCHING SET",1,"Non-pharm"],["P10769","PEDAL BINS 30L YELLOW",1,"Non-pharm"],["S10671","SERRAZEN PLUS TABS 10'S",10,"Non-pharm"],["Z12401","ZELATON 10 GEL 30G",1,"Non-pharm"],["P10941","PEDAL BINS 30L RED",1,"Non-pharm"],["A10967","ACCU-CHEK ACTIVE STRIPS 50'S",50,"Non-pharm"],["A11252","ACCU-CHEK INSTANT STRIPS 50'S",1,"Non-pharm"],["F10774","FETOSCOPES",1,"Non-pharm"],["B10938","BABY COTS",1,"Non-pharm"],["M12362","MINOR DELIVERY SET",1,"Non-pharm"],["C11142","CELLULAR BLANKET BLUE",1,"Non-pharm"],["N12415","NON ABSORBENT CURTAINS",1,"Non-pharm"],["I10776","INCUBATOR(INFANT)",1,"Non-pharm"],["A11013","AMBU BAGS(NEONATAL,SELF INFLANTING)",1,"Non-pharm"],["I12306","INSULIN SYRINGES 1ML B.D 100`S",100,"Non-pharm"],["I10953","ICE PACK- PCS (PLEASE RETURN FOR CR NOTE)",1,"Non-pharm"],["N10758","NYLON SUTURE 1/0 RB",1,"Non-pharm"],["H10969","HIV TEST KIT(XTRA-SAFE) 1'S",1,"Non-pharm"],["A11053","ANAMOL SUSP 100ML",1,"Non-pharm"],["L12213","LIPTOMIL PLUS 1",1,"Non-pharm"],["C11743","CHROMIC CUTGUT 2/0 RC",1,"Non-pharm"],["F11185","FEEDING TUBE FG8",1,"Non-pharm"],["C11056","CONTOUR [PLUS STRIP 50`S",50,"Non-pharm"],["B11045","BLOOD LANCET 100`S",100,"Non-pharm"],["T11046","TINCTURE OF IODINE 100ML",1,"Non-pharm"],["G11082","GOODMORNING TABS 100'S",100,"Non-pharm"],["D10929","DIGITAL THERMOMETER",1,"Non-pharm"],["F11001","FREE LABCOAT",1,"Non-pharm"],["T11062","TINCTURE OF IODINE 50ML",1,"Non-pharm"],["G11014","GREEN TOWEL",1,"Non-pharm"],["411265","4 BURNER COOKER",1,"Non-pharm"],["D11766","DESKTOP CALENDER",1,"Non-pharm"],["C10962","CHROMIC CATGUT SUTURES 3/0 RC",1,"Non-pharm"],["F11351","FEEDING TUBE G 10",1,"Non-pharm"],["E10775","EXAMINATION LAMPS",1,"Non-pharm"],["I10920","INFANT WEIGHING SCALE",1,"Non-pharm"],["A11262","AMBU BAGS(ADULT SELF-INFLATING)",1,"Non-pharm"],["D11092","DOMESTIC REFRIGERATOR 128L",1,"Non-pharm"],["O11093","OXYGEN CYLINDERS",1,"Non-pharm"],["O11101","OXYGEN SETS",1,"Non-pharm"],["S12416","SUNCTION MACHINE",1,"Non-pharm"],["E11619","EPISIOTOMY SETS",1,"Non-pharm"],["V11144","VACUUM EXTRACOR",1,"Non-pharm"],["P12394","PLACENTA MACERATOR",1,"Non-pharm"],["P11146","PATIENT LOCKER",1,"Non-pharm"],["S10946","SPECULUMS",1,"Non-pharm"],["P11620","PATIENT STRETCHER",1,"Non-pharm"],["S12395","STERILIZATION DRUM",1,"Non-pharm"],["T12396","THEARTE APRONS",1,"Non-pharm"],["P11095","PATIENT MONITORS",1,"Non-pharm"],["B11134","BLOOD BAGS 450ML 5'S",1,"Non-pharm"],["M10938","MATRESSES",1,"Non-pharm"],["B11062","BEDSHEETS",1,"Non-pharm"],["C12417","COLOUR CODED BINS",1,"Non-pharm"],["E11102","EMERGENCY TRAY",1,"Non-pharm"],["S11015","STANDBY GENERATOR",1,"Non-pharm"],["A12422","ASSORTED KITCHEN UTENSILS",1,"Non-pharm"],["M12423","MACKINTOSH ROLL 50 METRES",1,"Non-pharm"],["O11261","OBSTETRIC WARD BEDS",1,"Non-pharm"],["P11143","PHOTOTHERAPY UNIT",1,"Non-pharm"],["S10777","SOLAR POWER SYSTEM",1,"Non-pharm"],["I11264","IFRA RED THERMOMETER",1,"Non-pharm"],["A11096","ADULT WEIGHING SCALE",1,"Non-pharm"],["G9998","GAS CYLINDER 13KG",1,"Non-pharm"],["G12398","GAS CYLINDER 13KG",1,"Non-pharm"],["R10945","ROOM WARMER",1,"Non-pharm"],["A10672","AUTOCLAV STEAM STERILIZER 45L",1,"Non-pharm"],["G12418","GUM BOOTS",1,"Non-pharm"],["D12419","DRESSING TROLLEY",1,"Non-pharm"],["W11147","WALL CLOCK",1,"Non-pharm"],["P11148","PATIENTS SCREENS",1,"Non-pharm"],["F10674","FOETAL ULTRASONIC DOPPLER",1,"Non-pharm"],["D10951","DRUG TROLLEY",1,"Non-pharm"],["O12397","OFFICE CABINET",1,"Non-pharm"],["O10301","OFFICE CHAIR",1,"Non-pharm"],["W9998","WAITING BENCHE",1,"Non-pharm"],["W10980","WAITING BENCHE",1,"Non-pharm"],["H11149","HORMONAL IUD SET",1,"Non-pharm"],["F11286","FOLLEY CATHETER G14",1,"Non-pharm"],["T11207","THEARTE HEADCAPS 100'S",100,"Non-pharm"],["O10804","OXYGEN NASAL PRONG PAEDATRIC",1,"Non-pharm"],["S10682","SOLUSET INFUSION SET (MIN 10PCS)",1,"Non-pharm"],["O11203","OMRON BP MACHINE M1",1,"Non-pharm"],["F10692","FORMALIN SOLUTION 5LITRE",1,"Non-pharm"],["P10958","PDS SUTURE 3/0 12'S",1,"Non-pharm"],["F11795","FEEDING TUBE FR16",1,"Non-pharm"],["S11206","SUCTION TUBE FR6",1,"Non-pharm"],["S13218","SUCTION TUBE FR16",1,"Non-pharm"],["V11214","VYCRYL SUTURES 2RC",1,"Non-pharm"],["F10972","FEEDING TUBE FG14",1,"Non-pharm"],["H11028","HEMATOLOGY CONTROL TRI-PACK (3PART) MINDRAY",3,"Non-pharm"],["H12506","HEMATOLOGY THERMAL ROLLS",1,"Non-pharm"],["C11229","COOLER BOX 4.5 5LTRS",1,"Non-pharm"],["S10960","STERILIZATION POUCHES (90MM*260MM) 200'S",200,"Non-pharm"],["A12562","AUTOCLAV TAPE 3/4 50M",1,"Non-pharm"],["D11006","DENGUE TEST STRIPS 25'S",25,"Non-pharm"],["S12561","SPINAL NEEDLE GAUGE 22 3.5 INCH 50'S",50,"Non-pharm"],["A10916","ABDOMINAL GAUZE",1,"Non-pharm"],["S11714","STERILE GAUZE 100'S",100,"Non-pharm"],["O10587","OXYGEN NASAL PRONG ADULT",1,"Non-pharm"],["S10724","SURGICAL BLADE 24G 100'S",1,"Non-pharm"],["S12590","SURGICAL FACEMASK 50'S",50,"Non-pharm"],["M10978","MISSION PLUS MACHINE",1,"Non-pharm"],["P10988","POLYPOT",1,"Non-pharm"],["M11152","MACHINE PLUS STRIPS 50'S",50,"Non-pharm"],["B11734","BLOOD GIVING SETS 1'S (MINIMUM 25)",1,"Non-pharm"],["S11145","SPINAL NEEDLE GAUGE 25 3.5 INCH 50'S",50,"Non-pharm"],["H12619","HEPATITIS B(HBsAg) TEST STRIPS 50'S",50,"Non-pharm"],["E10972","ENDOTRACHEAL TUBE 5.5MM",1,"Non-pharm"],["A11000","ACID CONCENTRATE 5L",1,"Non-pharm"],["F11344","FOLLEY CATHETER G24 2-WAY",1,"Non-pharm"],["F12589","FOLLEY CATHETER G20 2-WAY",1,"Non-pharm"],["M11131","MALARIA TEST STRIPS AG 25'S",1,"Non-pharm"],["M11015","MISSION STRIPS 50'S",50,"Non-pharm"],["C10942","CONTRACTUBEX GEL 20G",1,"Non-pharm"],["B12643","BETADINE *ANTISEPTIC* 125ML",1,"Non-pharm"],["S12707","SAFETY BOX SHARPS CONTAINER 5LTRS",1,"Non-pharm"],["B11058","BLOOD COLLECTION TUBES (PLAIN TUBE- RED )100'S",100,"Non-pharm"],["S11024","SUCTION MACHINE SINGLE",1,"Non-pharm"],["U10916","URINE CONTAINER",1,"Non-pharm"],["B11142","BLOOD COLLECTION TUBES (EDTA-PURPLE) 100'S",1,"Non-pharm"],["P10959","PULSE OXIMETER- FINGERTIP",1,"Non-pharm"],["O10696","OPTILAIT BABY MILK 1 (0-6)",1,"Non-pharm"],["H11163","HPYLORI AG TEST KIT 25'S",1,"Non-pharm"],["S11769","STOOL ANALYSIS POLYPOT",50,"Non-pharm"],["B10991","BLOOD LINES (HEAEMODIALYSIS)",1,"Non-pharm"],["B10929","BLOOD LINES (HEAEMODIALYSIS) - ABLE",1,"Non-pharm"],["O11732","OIL IMMERSION 100ML",1,"Non-pharm"],["C11733","CENTRIFUGE",1,"Non-pharm"],["V10963","VOMIT BOWL",1,"Non-pharm"],["O10974","OXYGEN KEY 1'S",1,"Non-pharm"],["U10933","URINAL (UNIVERSAL) 1L",1,"Non-pharm"],["H10961","HIGH FLUX DIALYSERS 2.0M2",1,"Non-pharm"],["B10962","BEDPAN",1,"Non-pharm"],["A12749","AMINOSTERIL 8%",1,"Non-pharm"],["H10916","HPYLORI TEST KIT 25'S",25,"Non-pharm"],["W11050","WOUND DRESSING 10*20 PRIMAPORE",20,"Non-pharm"],["B10934","BONJELA TEETHING GEL 15G",1,"Non-pharm"],["S11068","surgical blade G15 100S",100,"Non-pharm"],["C11201","CHEQUE ENVELOPES",1,"Non-pharm"],["H11224","HIV TEST STRIPS 50'S",50,"Non-pharm"],["K10788","KNEE SUPPORT",1,"Non-pharm"],["A11418","ANKLE SUPPORT",1,"Non-pharm"],["T11132","TONGUE DEPRESSER",1,"Non-pharm"],["P10960","PRESCRIPTION PADS",1,"Non-pharm"],["G10936","GUEDEL AIRWAY ADULT ASORTED",50,"Non-pharm"],["L10924","LABCOAT",1,"Non-pharm"],["A10915","ADULT DIAPERS MEDIUM",1,"Non-pharm"],["I13028","I.V CANNULA 26G(PURPLE)",100,"Non-pharm"],["B10988","BREATHING FILTERS",1,"Non-pharm"],["G11147","GYPSONA ROLLS 6''",1,"Non-pharm"],["L11165","LINEN TROLLEY 2 SHELVES I BAG",1,"Non-pharm"],["M10951","MAJOR DELIVERY SET",1,"Non-pharm"],["C11580","CHINA ROLLS 6''",1,"Non-pharm"],["U11015","URIDOM-CONDOM CATHETER ASSORTED",1,"Non-pharm"],["D11051","DELIVERY BED(MANUAL) LOCAL",1,"Non-pharm"],["S10954","SUTURE SET",1,"Non-pharm"],["T11148","TWO BOTTLE SUCTION MACHINE",1,"Non-pharm"],["B11351","BULB SUCKER",1,"Non-pharm"],["G13115","GREEN TOWEL WITH HOLE",1,"Non-pharm"],["B11622","BEDSIDE CABINET(ABS)",1,"Non-pharm"],["B11149","BABY INCUBATOR",1,"Non-pharm"],["D11582","DIGITAL BABY SCALE",1,"Non-pharm"],["P11150","PROCEDURE TROLLEY",1,"Non-pharm"],["M11166","MUAC TAPE PAEDIATRIC",1,"Non-pharm"],["C11583","CGT MACHINE(FETAL MACHINE)",1,"Non-pharm"],["J13116","JUMPER FETAL DROPPLER(JPD 10084)",1,"Non-pharm"],["C11578","COMPLETE VACUUM EXTRACTOR DELIVERY SYSTEM",1,"Non-pharm"],["D10344","DOUBLE CRANK BED ABS",1,"Non-pharm"],["U11042","ULTRASOUND MACHINE MINDRAY DP10",1,"Non-pharm"],["F10935","FIRE EXTINGUISHER 6KG FOAM",1,"Non-pharm"],["B11151","BABY WARMER -INFANT WARMER (without phototherapy)",1,"Non-pharm"],["A13258","ADSON TISSUE FORCEPS(TOOTHED)",1,"Non-pharm"],["C11679","CHROMIC CATGUT SUTURES 3/0 RB",1,"Non-pharm"],["O11767","ORALEX MOUTH WASH 200ML",1,"Non-pharm"],["P10069","PROPOFOL 1% 20ML 5 S",5,"Pharmaceutical"],["T10962","TRAMADOL",10,"Pharmaceutical"],["D10517","DEXAMETHASONE 4MG TABS",100,"Pharmaceutical"],["D11240","DOXYRUBICIN INJ 50MG 1'S",1,"Pharmaceutical"],["C11241","CARBOPLATIN INJECTION 450MG/45",1,"Pharmaceutical"],["P11200","PARACETAMOL 1G IV 100ML",1,"Pharmaceutical"],["Z10522","ZOLEDRONIC ACID INJ 4MG 1'S",1,"Pharmaceutical"],["B10404","BUSCOPAN 20MG INJ 10`S",10,"Pharmaceutical"],["P12878","BENZATHINE 2.4MU INJ 1`S",1,"Pharmaceutical"],["C12880","CEPROLEN-D 5ML DROPS",1,"Pharmaceutical"],["C11203","CEFTADIZIME INJ 1GM",1,"Pharmaceutical"],["C11022","CEFRIOXANE INJ 1G",1,"Pharmaceutical"],["F12879","FLUCLOXACILLIN INJ 500MG",1,"Pharmaceutical"],["N11488","NITROFURANTOIN 100MG TABS 100`s (COSMOS)",100,"Pharmaceutical"],["R11492","RINGER`S LACTACTE SOLUTION",1,"Pharmaceutical"],["G11241","GENTAMICIN INJ 80/2ML",1,"Pharmaceutical"],["N10988","NORMAL SALINE 0.9% 500ML",1,"Pharmaceutical"],["D11243","DEXTROSE 5% 500ML",1,"Pharmaceutical"],["R12844","RECORMON BETA EPO 6 s",6,"Pharmaceutical"],["D0002","DEXAMETHASONE 4MG/ 1ML INJ(MIN 10) 10`S",10,"Pharmaceutical"],["D0003","DEXAMETHASONE 8M/2ML INJ(MIN 10) 10'S",10,"Pharmaceutical"],["O10550","OCREOTIDE INJECTION 30MG",1,"Pharmaceutical"],["D12906","DOCETAXEL INJ 120MG",1,"Pharmaceutical"],["W11245","WATER FOR INJECTION 1OMLS",50,"Pharmaceutical"],["G11268","GEMCITABINE INJ 1G 1'S",1,"Pharmaceutical"],["F11546","FILGRASTIM INJ 300MCG (NEUKINE) 1'S",1,"Pharmaceutical"],["S11324","NEBZMART 2.5 ML (SALBUTAMOL) SI",10,"Pharmaceutical"],["G10991","GEMCITABINE INJ 200MG",1,"Pharmaceutical"],["E11246","ESOP 40 (ESOMEPRAZOLE) INJ 40MG",1,"Pharmaceutical"],["D10993","DOCETAXEL INJ 80MG 1'S",1,"Pharmaceutical"],["O11413","OMEPRAZOLE INJ 40MG",1,"Pharmaceutical"],["X10947","XPEN-BENZYL PENICILLIN 1 MEGA",1,"Pharmaceutical"],["I11403","IFOSFOMIDE 1GM INJ I'S *MESNA*",1,"Pharmaceutical"],["D10455","DIAZEPAM INJ 5MG/2ML 10`s",1,"Pharmaceutical"],["O12936","OXALIPLATIN 100MG 1'S",1,"Pharmaceutical"],["C11543","CAPECITABINE TABS 500MG 30`S",30,"Pharmaceutical"],["A12948","ADRIAMYCIN 50MG INJ",1,"Pharmaceutical"],["C11305","CLANOXY 1.2MG INJ 1`S",1,"Pharmaceutical"],["O9999","ONDANSETRON INJ 4MG 5`s",5,"Pharmaceutical"],["T11319","TRAMADOL 50MG/ML INJ 10`S",10,"Pharmaceutical"],["N11401","NORMAL SALINE 500ML EUROCAP",30,"Pharmaceutical"],["B11410","CANNULA I.V YELLOW 100'S",100,"Pharmaceutical"],["L10947","LABETALOL HCL 100MG/20ML INJ 5`S",5,"Pharmaceutical"],["H13295","HUMAN ALBUMIN 20% 100ML",1,"Pharmaceutical"],["210412","2CC SYRINGES 100`S",100,"Pharmaceutical"],["D10923","DNS 500ML",1,"Pharmaceutical"],["C12994","CISPLATIN 50MG INJ 1`S",1,"Pharmaceutical"],["C10475","CARBOPLATIN INJECTION 150MG INJ 1`S",1,"Pharmaceutical"],["Z10923","ESOMEPRAZOLE INJ (ES-LOPROT)40MG",1,"Pharmaceutical"],["L10577","LIGNOCAINE INJ 30ML",1,"Pharmaceutical"],["B13031","BLEOMYCIN INJ 15 I.U *COLDCHAIN*",1,"Pharmaceutical"],["C13032","CETUXIMAB INJ 100MG/2ML (CETUXA)",1,"Pharmaceutical"],["C10531","CYCLOPHOSPHAMIDE INJ 1G",1,"Pharmaceutical"],["C11616","CYCLOPHOSPHAMIDE INJ 500MG",1,"Pharmaceutical"],["E11598","ETOPOSIDE INJ 100MG 1'S",1,"Pharmaceutical"],["F10977","FLUCONAZOLE INFUSION 100ML",100,"Pharmaceutical"],["P11282","PALONOSETRON INJ 0.75MG 1'S",1,"Pharmaceutical"],["E10979","ENTEROGERMINA 10s",10,"Pharmaceutical"],["M11629","METOCLOPROMIDE INJ 10MG/2ML 10\"S",10,"Pharmaceutical"],["I10936","IFOSFOMIDE 2GM INJ 1'S *MESNA*",1,"Pharmaceutical"],["P11671","POTASSIUM CHLORIDE INJ 15% 10ML 5`S",5,"Pharmaceutical"],["P13136","PEROXY PLUS LIGHTER (0XAGOL) 5 LITRES",1,"Pharmaceutical"],["V13137","VENOFER INJ AMP 1'S",1,"Pharmaceutical"],["A13405","ARTESUNATE 60MG INJ 1`S",1,"Pharmaceutical"],["C10639","CHLORPROMAZINE INJ 10`S",10,"Pharmaceutical"],["O11675","ONDASETRON TABS 8MG 10`s",1,"Pharmaceutical"],["V11687","VANCOMYCIN (VANOGOOD)500MG INJ",1,"Pharmaceutical"],["D11472","DOPAMINE INJ 200MG",1,"Pharmaceutical"],["H11473","HEPARIN INJ 5000 IU",1,"Pharmaceutical"],["M13132","MIXTARD 30/70 100 IU 10ML",1,"Pharmaceutical"],["Z13481","ZEDFOS INJ (BETAMETHASONE) 2ML",1,"Pharmaceutical"],["I10677","IRON SUCROSE INJ 5`S (FERROGOOD)",5,"Pharmaceutical"],["P13506","PACLITAXEL 300MG INJ 1'S",1,"Pharmaceutical"],["D12004","DALACIN C SSOL 600MG 4ML AMP 1`S",1,"Pharmaceutical"],["V11742","VITAMIN K 10MG/1ML 5`S",1,"Pharmaceutical"],["T10991","TETANUS VACCINE 0.5ML VIAL",1,"Pharmaceutical"],["R10999","ROCEPHIN INJ 1G",1,"Pharmaceutical"],["P11545","PABIJECT 1 & 2 INJ",6,"Pharmaceutical"],["A11799","ATRACURIUM 10MG/ML (5ML)",1,"Pharmaceutical"],["M11590","MESNA 200MG INJ 3/2ML AMP",3,"Pharmaceutical"],["S11597","SUXAMETHONIUM 100MG INJECTION",1,"Pharmaceutical"],["H10245","HEPARIN INJ 25000 IU",1,"Pharmaceutical"],["A11633","ATRACURIUM 50MG INJ 1's (GALAXY)",1,"Pharmaceutical"],["B13297","BUPIVACINE 5MG/ML 20ML (BUPIGOOD)",1,"Pharmaceutical"],["D10537","DIRACIP M 250MG TABS 30`S",30,"Pharmaceutical"],["V11907","VITAMIN K INJ 10MG/ML ADULT (PHYGOOD) 5`S",5,"Pharmaceutical"],["B10936","BEECLAV 1.2GM INJ",1,"Pharmaceutical"],["A10604","ADRENALINE HYDROCHLORIDE INJ 10`S",10,"Pharmaceutical"],["A13383","AMINOFIN INJ 250MG 10`S",10,"Pharmaceutical"],["A10499","ATROPINE INJ 10`S",10,"Pharmaceutical"],["M11657","MEROPENEM INECTION 1G 1S",1,"Pharmaceutical"],["P10936","PROMETHAZINE INJ 10'S",1,"Pharmaceutical"],["A11033","ARTESUN 120MG INJ 5`S ORIGINAL*",1,"Pharmaceutical"],["T10951","TEXAKIND HEMSAMIC INJ 500MG 4`s",4,"Pharmaceutical"],["A10450","ARTEMETER INJ. 80MG/1ML",6,"Pharmaceutical"],["F11923","FUROSEMIDE INJ 20MG/2ML 10'S",10,"Pharmaceutical"],["P13390","PROTAMINE SULPHATE",25,"Pharmaceutical"],["S10645","SUXAMETHONIUM INJECTION 5s",5,"Pharmaceutical"],["V11941","VINCRISTINE 1MG/ML",1,"Pharmaceutical"],["M11921","METHOTREXATE 1G INJ",1,"Pharmaceutical"],["F10925","FRUSEMIDE INJECTION 10`S",10,"Pharmaceutical"],["V10289","VINBLASTIN 10MG 1'S",1,"Pharmaceutical"],["S10924","STREPTOMYCIN INJ 1G",1,"Pharmaceutical"],["F11782","FENTANYL 50MCG/ML 2ML AMP 10`S",10,"Pharmaceutical"],["L13412","LABETALOL HCL 100MG/20ML INJ 1`S",1,"Pharmaceutical"],["S10959","STREPTOKINASE INJ I.P",1,"Pharmaceutical"],["S11031","SOLUMEDROL INJ 500MG 7.8ML",1,"Pharmaceutical"],["V11807","VITAMIN B COMPLEX INJ 10ML",1,"Pharmaceutical"],["T13450","TRIAMCINOLONE 40MG INJ (S-CORT)",1,"Pharmaceutical"],["S11572","SUXAMETHONIUM 100MG 2ML AMP 10`S",10,"Pharmaceutical"],["I12294","MORPHINE INJECTION 10MG/ML 10'S",10,"Pharmaceutical"],["K11071","KETAMINE INJ 50MG /2ML AMP 10'S",10,"Pharmaceutical"],["W11226","WATER FOR INJECTION 1OMLS 1'S",1,"Pharmaceutical"],["D11100","DICLOFENAC INJ 75MG 10'S *GN",10,"Pharmaceutical"],["B11888","BUPIVACAINE PLAIN INJ",1,"Pharmaceutical"],["B10925","BUPIVACAINE HEAVY INJ (MARCAINE) 5'S",1,"Pharmaceutical"],["F12052","FLUPHENAZINE (MODIZED) INJ 1;s",1,"Pharmaceutical"],["C10924","CYTARABINE 1G",1,"Pharmaceutical"],["M13510","MITAXANTRONE 30MG",1,"Pharmaceutical"],["D10681","DAUNORUBICIN 20MG",1,"Pharmaceutical"],["X10932","XPEN-BENZYL PENICILLIN 5MEGA",1,"Pharmaceutical"],["M11022","MITOXANTRONE 30MG",1,"Pharmaceutical"],["T11105","TERIPARATIDE 750MCG 3ML+ NEEDLES 30`S",1,"Pharmaceutical"],["P12000","PRIMOLUT D 250MG 1`S",1,"Pharmaceutical"],["L12001","LIPIGLAX 40MG TABS 28`S",28,"Pharmaceutical"],["N11570","NALOXONE HCL 10'S INJECTION",1,"Pharmaceutical"],["N12183","NEOSTIGMINE 2.5MG/1ML INJ 5'S",5,"Pharmaceutical"],["K12193","KETAMINE INJ",1,"Pharmaceutical"],["P10924","PIRITON INJ 1`S",1,"Pharmaceutical"],["N10476","NOVORAPID FLEXPEN 100IU INJ 5`S **COLD STORAGE*",1,"Pharmaceutical"],["F10943","FLUOROURACIL (5 FU) 500MG 1'S",1,"Pharmaceutical"],["C12037","CLEXANE 80MG INJ 2`S",2,"Pharmaceutical"],["I12318","ISOFLURANE 250ML",1,"Pharmaceutical"],["M10923","MANNITOL 20%",1,"Pharmaceutical"],["F12336","FILGRASTIM INJ 300MCG (EMPRAST 300)",1,"Pharmaceutical"],["M10545","METHOTREXATE INJ 500MG/20ML",1,"Pharmaceutical"],["Z10914","ZERMADOL 100MG/2ML INJ 10'S",10,"Pharmaceutical"],["R12354","RINGER'S LACTACTE GPB",1,"Pharmaceutical"],["P11067","PETHIDINE HCL INJ 100MG/2ML 10`S *PETHEROL*",10,"Pharmaceutical"],["A10953","AMPICLOX INJ",1,"Pharmaceutical"],["A12139","DACTINOMYCIN 0.5MG INJ 1'S",1,"Pharmaceutical"],["L10921","LOMOH 40MG INJ 1'S",1,"Pharmaceutical"],["M10664","MIDAZOLAM 5MG/ML INJECTION 5'S",5,"Pharmaceutical"],["T12275","TREVICTA INJECTION 350MG",1,"Pharmaceutical"],["P11060","PACLITAXEL 100MG",1,"Pharmaceutical"],["G10778","GENTAMICIN INJ 80/2ML 10'S GN",10,"Pharmaceutical"],["A10676","ATRACURIUM INJ 5's (ATRAZ)",5,"Pharmaceutical"],["L12230","LIGNOCAINE WIH ADRENALINE 30ML",1,"Pharmaceutical"],["P10551","POTASSIUM CHLORIDE INJ 15% 10ML 10'S",10,"Pharmaceutical"],["T12431","TRANEXAMIC INJ 500MG 5'S (MENOZIP)",5,"Pharmaceutical"],["K10961","KABIVEN PERIPHERAL 1206 (TPN)",1,"Pharmaceutical"],["P12453","PHENOBARBITAL 200MG/ML 5'S",5,"Pharmaceutical"],["K11123","KEPAM 500MG/5ML (LEVETIRACETAM) 10'S",10,"Pharmaceutical"],["N12246","NOREPINEPHRINE BITARTRATE INJECTION 1 MG/ML 4 ML AMP",10,"Pharmaceutical"],["V11202","VASOPRESSIN INJECTION 20 IU/5ML 5's",5,"Pharmaceutical"],["D10977","DOBUTAMINE INJECTION 250MG/5ML 5'S",5,"Pharmaceutical"],["K10978","KEPPRA INJECTION 500MG/5ML (LEVETIRACETAM) MINIMUM 10VIALS",1,"Pharmaceutical"],["P11041","PANCURONIUM INJECTION 4MG/2ML 10'S",10,"Pharmaceutical"],["G12338","GENTAMICIN INJ 80/2ML 10'S",10,"Pharmaceutical"],["E12247","EPINEPHRINE INJECTION 1mg/ml",10,"Pharmaceutical"],["F11583","FLUNITRAZEPAM 200MG 30'S",30,"Pharmaceutical"],["Q11085","QUININE INJ AMP (MINIMUM 10)",10,"Pharmaceutical"],["P13248","PULMOCLEAR 4ML 3% 10'S",10,"Pharmaceutical"],["P11096","PROPOFOL INJ 1'S (PROPOGOOD)",1,"Pharmaceutical"],["A11159","AMIKACIN INJ 1'S",1,"Pharmaceutical"],["F10680","FLUANXOL DEPOT INJECTION",1,"Pharmaceutical"],["L11039","LOPARIN 40MG INJ O.4ML",1,"Pharmaceutical"],["I10938","IRON SUCROSE INJ *GEN* 5`S (SYNOFER)",5,"Pharmaceutical"],["N12485","NORADRENALINE INJ 5'S",5,"Pharmaceutical"],["E10970","EPIRUBICIN 50MG INJ",1,"Pharmaceutical"],["N11068","NEBILET PLUS 5/12.5MG TABS 28`S",28,"Pharmaceutical"],["T10955","TIGECYCLINE 50MG INJ",1,"Pharmaceutical"],["A10563","ADENOSINE 6MG/2ML INJ 1'S",1,"Pharmaceutical"],["T10920","TETANUS VACCINE 10ML **MULTIDOSE**",1,"Pharmaceutical"],["A10705","ADENOSINE 6MG/2ML INJ 6'S",6,"Pharmaceutical"],["F10951","FENTANYL 100MCG/ML 2ML AMP 5'S (OPIFEN 100)",5,"Pharmaceutical"],["A9998","ATEZOLIZUMAB(TECENTRIQ) 1200MG/20ML INJ",1,"Pharmaceutical"],["D12553","DEXTROSE 10% 500ML",1,"Pharmaceutical"],["H12630","HYDRALAZINE INJ 5'S",5,"Pharmaceutical"],["D12567","DENTAL ANAESTHESIA",50,"Pharmaceutical"],["P12678","PERBIJECT 1&2",6,"Pharmaceutical"],["P11012","PHENYLEPHRINE INJECTION 50MCG/10ML 10'S",10,"Pharmaceutical"],["S11368","STRAPPING 1\"",1,"Pharmaceutical"],["A11010","ACTRAPID 100IU/ML 10MLVIAL",1,"Pharmaceutical"],["N10821","PRONEO (NEOSTIGMINE) 2.5MG/1ML INJ 10'S",10,"Pharmaceutical"],["A11057","ANTI-D INJ 1'S",1,"Pharmaceutical"],["A11017","ANTI RABIES INJ 1'S",1,"Pharmaceutical"],["C11157","COMBOFUSIV INJ 1'S",1,"Pharmaceutical"],["O10919","SANDOSTATIN(OCTREOTIDE) 100MCG INJ 5'S",5,"Pharmaceutical"],["C11077","CEFTRIAXONE 2G INJ",1,"Pharmaceutical"],["F11063","FOAMOX 1.2GM IJ",1,"Pharmaceutical"],["S10921","CALCIUM GLUCONATE 10% 100MG/ML 10ML",1,"Pharmaceutical"],["C11422","CEFTRIAXONE 1G INJ (CEFZED)",1,"Pharmaceutical"],["D12881","DEXMEDETOMIDINE INJECTION(DEXEM) 1'S",1,"Pharmaceutical"],["D12729","DERISE 40MCG 1'S",1,"Pharmaceutical"],["L11000","LEVOFLOXACIN I.V 750MG",1,"Pharmaceutical"],["D11109","DACARBAZINE 500MG INJ 1'S",1,"Pharmaceutical"],["A11015","APREPITANT TABS 125/80MG 3'S",3,"Pharmaceutical"],["T11034","TRASTUZUMAB 150MG INJ 1'S",1,"Pharmaceutical"],["A11036","ABIRATERONE 500MG 120'S",120,"Pharmaceutical"],["B12758","BEVACIZUMAB 400MG INJ 1'S",1,"Pharmaceutical"],["V11039","VINORELBINE 50MG *NEW* 1'S",1,"Pharmaceutical"],["M10973","MILRENONE 10MG/10ML",1,"Pharmaceutical"],["D12856","DOXYRUBICIN INJ 50MG 1'S (LIPSOMAL",1,"Pharmaceutical"],["T12857","TRASTUZUMAB 440MG INJ 1'S",1,"Pharmaceutical"],["O10934","OXYTOCIN (PANPHARMA) 10IU/ML INJ 10'S",10,"Pharmaceutical"],["C11119","*CALIDIN* CLINDAMYCIN 300MG/2ML INJECTION 5;S",5,"Pharmaceutical"],["I11045","VITAMIN K 2MG/0.2ML (PEDIATRICS) 5'S",5,"Pharmaceutical"],["212917","20CC SYRINGES 100'S",100,"Pharmaceutical"],["C10920","CILNEED 10MG TABS(CILNIDIPE) 30S",30,"Pharmaceutical"],["N12921","NEPHRO 7% (AMINOACID) 500ML",1,"Pharmaceutical"],["A10928","ARTESUN 120MG INJ (G-SUNATE)",1,"Pharmaceutical"],["G10982","GSUNATE 120 GENERIC",1,"Pharmaceutical"],["T12855","TRANEXAMIC INJ 500MG (TRANSAMIN) 1'S",5,"Pharmaceutical"],["I10945","IRON SUCROSE INJ 20MG (ZYFER) 5S 5ML",5,"Pharmaceutical"],["E10926","ENOXX 80MG/0.8ML 2'S",2,"Pharmaceutical"],["N10964","NOVOMIX 30 FLEXPEN 100 IU 3ML *5",5,"Pharmaceutical"],["E11398","ENOXX 60MG/0.8ML 2'S",2,"Pharmaceutical"],["M13004","METRONIDAZOLE INJ -100ML(METRIS)",1,"Pharmaceutical"],["S11157","SODIUM VALPROATE INJ (EPILIM INJECTION)",1,"Pharmaceutical"],["H13086","HYDROXYMETHYLCOBALAMIN INJECTION 1000MCG 5'S (VIT B12)",5,"Pharmaceutical"],["F13241","FLORA EYE DROPS",1,"Pharmaceutical"],["G11250","GASTRO(ESOMEPRAZOLE)IV",1,"Pharmaceutical"],["M11110","MEROPENEM INJ 1GM (REDPENEM)",1,"Pharmaceutical"],["H11112","HEAMECCEL INFUSION 500ML",1,"Pharmaceutical"],["O13334","ONDANSETRON INJ 8MG 10`s",10,"Pharmaceutical"],["T11765","TRANEXAMIC INJ 500MG 5'S (EXAMIC)",5,"Pharmaceutical"],["P10488","FIEVRENIL (PARACETAMOL) TABS 500mg 100's",100,"Pharmaceutical"],["D10994","DICLOFENAC INJ. 75MG/3ML 10`S",10,"Pharmaceutical"],["B11474","IBUPROFEN TABS 200MG 100` s",100,"Pharmaceutical"],["I11008","IBRUFEN SYRUP 100MG/5ML",1,"Pharmaceutical"],["L11485","LONOFLAM PLUS 10`s",10,"Pharmaceutical"],["L11009","LONOFLAM MR 10`s",100,"Pharmaceutical"],["E10710","ENZOFLAM TABS 565MG 30`s",30,"Pharmaceutical"],["B10453","BUSCOPAN 10MG TABS 100`s",100,"Pharmaceutical"],["L0001","LANTUS CARTRIDGE 5`S",5,"Pharmaceutical"],["M0001","MYOSPAZ 100`s",100,"Pharmaceutical"],["V0001","VOKAST TABLETS 30`s",30,"Pharmaceutical"],["V0002","VONOCID 10MG TABS 20`S",20,"Pharmaceutical"],["Z0001","ZEFCOLIN SUSP 100ML",1,"Pharmaceutical"],["Z0003","ZULU 10`S",10,"Pharmaceutical"],["D0008","DUPHASTON 10MG 20`S",20,"Pharmaceutical"],["E0001","EARKLIN EAR DROP 10ML",1,"Pharmaceutical"],["E0002","ERACEF 1GM INJ",1,"Pharmaceutical"],["D0004","DICLOFENAC 100MG 100`S",100,"Pharmaceutical"],["I11498","IBUPROFEN (PROFEN) 60ML SUSP",1,"Pharmaceutical"],["C11243","CONTUS 650 TABS 10'S",10,"Pharmaceutical"],["D12891","DIAZEPAM TABS 5MG 100`s (GENERIC)",1,"Pharmaceutical"],["G11497","GABAPENTIN 300MG 10`S",10,"Pharmaceutical"],["C11502","CONTUS PLUS PAED SUSP 100ml",1,"Pharmaceutical"],["P10971","PARACETAMOL TABS 500MG 100`S *ELYMOL*",100,"Pharmaceutical"],["E11282","ECOXX 90MG TABS 30`S",30,"Pharmaceutical"],["B10524","BABYMOL 100ML",1,"Pharmaceutical"],["E10973","ECOXX 60MG TABS 30`S",30,"Pharmaceutical"],["P10502","PHENOBARBITONE 30MG TABS 100`s",110,"Pharmaceutical"],["I10711","IBUPROFEN 400MG TABS 100`s",100,"Pharmaceutical"],["E10070","ECOXX 120MG 30`S",30,"Pharmaceutical"],["T11330","TUSPRESS 60ML SYRUP",1,"Pharmaceutical"],["A11805","ACETAL-MR TABS 100`S",100,"Pharmaceutical"],["O11609","OLWORM SUSP",1,"Pharmaceutical"],["C10087","CATAFLAM SUSP 1.8MG/ML 120ML",1,"Pharmaceutical"],["B11827","BROXOL SYRUP 200ML",1,"Pharmaceutical"],["M11828","MUCOSOLVAN SYRUP 15MG/5ML 100ML",1,"Pharmaceutical"],["F11571","FEVAPYN EXTRA SUSP 60ML",1,"Pharmaceutical"],["I11262","IBUGESIC SUSP 100ML",10,"Pharmaceutical"],["I12996","IBUCAP FORTE CAPS 10`S",10,"Pharmaceutical"],["I11263","IBUGESIC SUSP 60ML",1,"Pharmaceutical"],["B10503","BRUSTAN SYP 100ML",1,"Pharmaceutical"],["P10917","PANADOL EXTRA 100`S",100,"Pharmaceutical"],["I9999","IBUGESIC SUSP 100ML .",1,"Pharmaceutical"],["B13044","BETAMOL TABLETS 100`S",100,"Pharmaceutical"],["H10931","HYDROCORTISONE CREAM 15MG",1,"Pharmaceutical"],["S11395","SEPTRIN SUSP 100ML",1,"Pharmaceutical"],["C10944","CALPOL INFANT SUSP 60ML",1,"Pharmaceutical"],["B10935","BENYLIN ORIGINAL SYRUP 100ML",1,"Pharmaceutical"],["C11424","CETRIZINE (CETZAN) 10MG 100`s",100,"Pharmaceutical"],["M11302","MELCAM 7.5MG TABS 100`S",100,"Pharmaceutical"],["M11438","MAGNESIUM SULPHATE 50% 10ML AMP 10`S",10,"Pharmaceutical"],["T10241","METADOL-(TRAMADOL) INJECTION 100MG/2ML 10'S",10,"Pharmaceutical"],["M11425","MICROMOL TABS 500MG 100`S",100,"Pharmaceutical"],["P10511","PROMETHAZINE SYRUP( LARGAN) 100ML",1,"Pharmaceutical"],["S10598","SUREPYN TABLETS 20`S",20,"Pharmaceutical"],["M11656","MELOXICAM TABS 15MG 100`S",100,"Pharmaceutical"],["C11426","CETRIZINE SYRUP 60ML",1,"Pharmaceutical"],["P9999","PIRITON TABS 4MG 100`S",100,"Pharmaceutical"],["C10959","CATAFLAM 25MG TAB 20`S",20,"Pharmaceutical"],["M10606","MELOXICAM TABS 7.5MG 100`S",100,"Pharmaceutical"],["G10651","GOODMORNING LUNG TONIC 60ML",1,"Pharmaceutical"],["B11021","BENZHEXOL 5MG 100`S",100,"Pharmaceutical"],["C10927","CATAFLAM 50MG TABS 20`S",1,"Pharmaceutical"],["P11445","PIRITON (PHENALIN )SYRUP 60ML",1,"Pharmaceutical"],["M10953","MICROMOL SUSP 100ML",1,"Pharmaceutical"],["E11318","ECOLD CAPS 10`S",10,"Pharmaceutical"],["C13197","CATAFLAM DROPS 0.5MG/15ML",1,"Pharmaceutical"],["N11321","NYLON SUTURES 3/0 RC",1,"Pharmaceutical"],["M11541","MYONAC MR 100`S",100,"Pharmaceutical"],["D13219","DICLOMOL SR TABS 100MG 100`S",100,"Pharmaceutical"],["D11564","DUXCOSPAN PLUS TABS 20`S",20,"Pharmaceutical"],["H11565","HYCIN SYRP 60ML",1,"Pharmaceutical"],["H13270","HYOSCINE TABS 100`S",100,"Pharmaceutical"],["Z13222","ZECUF HERBAL SYRUP 100ML",1,"Pharmaceutical"],["S13263","SICLOFEN MR TABS 10`S",10,"Pharmaceutical"],["A11740","ASCOFF EXPECTORANT 100ML",1,"Pharmaceutical"],["A10200","ASCARD TABS 75MG 30`S",30,"Pharmaceutical"],["C11638","CETAMOL TABS 500MG 100`S",100,"Pharmaceutical"],["M10627","MONOFLAM ORAL SUSP 60ML",1,"Pharmaceutical"],["T12077","TOUFCOF DRY 100ML",1,"Pharmaceutical"],["T12078","TOUFCOF PAEDIATRIC 100ML",1,"Pharmaceutical"],["I12081","IBUMEX SYRUP 60ML",1,"Pharmaceutical"],["B11005","BETAPYN TABS 18`S",18,"Pharmaceutical"],["T13387","TOUCH AND GO SOLUTION 7ML",1,"Pharmaceutical"],["C10608","COLDCAP SYRUP 100ML",1,"Pharmaceutical"],["M11049","MARA MOJA TABS 100`S",100,"Pharmaceutical"],["C10956","COFZIT SYRUP 100ML",1,"Pharmaceutical"],["M11932","MAXITROL EYE DROPS 5ML",1,"Pharmaceutical"],["T11754","TRAMADOL CAPS 50MG 30`S",30,"Pharmaceutical"],["T9996","TRAMADOL CAPS 100MG 30`S",30,"Pharmaceutical"],["P10650","PANADOL ADVANCE 100`S",100,"Pharmaceutical"],["I11050","INFACOL DROPS 55ML",1,"Pharmaceutical"],["R10648","RHINATHIOL PROMETHAZINE 125ML",1,"Pharmaceutical"],["D11761","DOLOACT MR TABS 100`S",100,"Pharmaceutical"],["M12206","MOBIC 15MG TABS 10`S",30,"Pharmaceutical"],["C10491","COLDCAP CAPS 96`S",96,"Pharmaceutical"],["A11002","ACEPAR CAPS 10`S",10,"Pharmaceutical"],["A11030","ACEPAR MR TABS 10`S",10,"Pharmaceutical"],["K10637","KALUMA KING PLUS LOZENGES 100`S",100,"Pharmaceutical"],["K12146","KALUMA INHALER 12`S",12,"Pharmaceutical"],["K10927","KALUMA BALM 9ML 12`S",12,"Pharmaceutical"],["M12129","MOBIC 7.5MG TABS 30`S",30,"Pharmaceutical"],["Z11080","ZECUF HERBAL COUGH LOZ (LEMON) 20`S",20,"Pharmaceutical"],["Z12130","ZECUF HERBAL COUGH LOZ (STRAWBERRY) 20`S",20,"Pharmaceutical"],["Z10475","ZECUF HERBAL COUGH LOZ (PINEAPPLE) 20`S",20,"Pharmaceutical"],["E12225","EFFERALGAN 500MG TABS 16`S",16,"Pharmaceutical"],["P11805","PANADOL BABY&INFANT SUSP 60ML",1,"Pharmaceutical"],["N11778","NOVORIN NASAL DROPS 15ML",1,"Pharmaceutical"],["P11961","PANADOL BABY&INFANT SUSP 100ML",1,"Pharmaceutical"],["U12080","UNIBROL 125MG/5ML SYRUP 60ML",1,"Pharmaceutical"],["T12153","TRICOFF EXPECTORANT 60ML",1,"Pharmaceutical"],["B12119","BOINJELA ADULT GEL 15GM",1,"Pharmaceutical"],["S11963","SALIMIA LINIMENT 60ML",1,"Pharmaceutical"],["L11832","LACOFF RED SYRUP 100ML",1,"Pharmaceutical"],["P10572","PANADOL ELIXIR 5+ RASPBERRY 100ML",1,"Pharmaceutical"],["M11840","MARA MOJA TABS 20`S",20,"Pharmaceutical"],["E11862","ETOFLAM 60MG 10`S",10,"Pharmaceutical"],["M10634","MONTAPLUS TABS 10`S",10,"Pharmaceutical"],["E10925","ETOFLAM MR 10`S",10,"Pharmaceutical"],["T10919","TERPYNTA 100 ER TABS 10'S",10,"Pharmaceutical"],["B11230","BUSCOPAN PLUS TABS 40'S",40,"Pharmaceutical"],["A12337","AZICURE 500MG TABS 3'S",3,"Pharmaceutical"],["P11073","PHLORO-G 80MG 10'S",10,"Pharmaceutical"],["M12343","MUVERA 15MG TABS 100'S",100,"Pharmaceutical"],["C10460","CADISTIN PLUS SYRUP 100ML",1,"Pharmaceutical"],["E11014","ETORIX TABS 120MG 20`S",20,"Pharmaceutical"],["C10964","CYCLOPAM SUSP 30ML",1,"Pharmaceutical"],["P11082","PONSTAN FORTE TABS 500MG 50`S",50,"Pharmaceutical"],["T10517","TRANEXAMIC TABS 500MG 20'S (MENOZIP)",20,"Pharmaceutical"],["A12069","AMITRIPTYLINE 25MG TABS 100`S (GEN)",100,"Pharmaceutical"],["D10437","DEEPHEAT RUB 35G",1,"Pharmaceutical"],["C11047","CARYDEX COUGH EXPECTORANT 100ML",1,"Pharmaceutical"],["B12240","BRUSTAN TABS 10`S",10,"Pharmaceutical"],["D12248","DELASED CHESTY COUGH 100ML",1,"Pharmaceutical"],["D12186","DELASED CHESTY ND 100ML",1,"Pharmaceutical"],["D12187","DELASED DRY COUGH SYRUP 100ML",1,"Pharmaceutical"],["D10967","DELASED DRY NON DROWRY 100ML",1,"Pharmaceutical"],["G10661","GLYCERINE SUPPOSITORIES 1G INFANT 12`S",12,"Pharmaceutical"],["S12189","SOLIFEN TABS 5MG 10`S",10,"Pharmaceutical"],["G10960","GLENCEE DZ EFFERVESCENT 20`S",20,"Pharmaceutical"],["D10447","DACOF DRY COUGH SYRUP 100ML",1,"Pharmaceutical"],["D12028","DACOF EXPECTORANT 100ML",1,"Pharmaceutical"],["C10977","COSCOF EXPECTORANT 100ML",1,"Pharmaceutical"],["T12032","TUSPEL PLUS SYRUP 60ML",1,"Pharmaceutical"],["P11015","POWERFLEX SATCHETS 7'S",7,"Pharmaceutical"],["T11076","THIOCARB PAEDIATRIC 100ML",1,"Pharmaceutical"],["P12320","PIRITON INJ 10'S",10,"Pharmaceutical"],["C10922","CELEBREX 200MG CAPS 10'S",10,"Pharmaceutical"],["D11078","DICLO-DENK 100MG SUPP 10'S",10,"Pharmaceutical"],["D12112","DACOF PAED 100ML",1,"Pharmaceutical"],["T10701","TUSPRESS 100ML SYRUP",1,"Pharmaceutical"],["T10944","TUSPEL PLAIN 60ML",1,"Pharmaceutical"],["D11120","DAKTARIN ORAL GEL",1,"Pharmaceutical"],["D11002","DACOF MUCOLYTIC 100ML",1,"Pharmaceutical"],["T12113","TUSPEL PLAIN 100ML",1,"Pharmaceutical"],["L11003","LOBAK TABS 100`S",100,"Pharmaceutical"],["T12048","TOTHEMA ORAL SOLUTION 10ML 20'S",1,"Pharmaceutical"],["O11011","OLFEN 100MG SR DEPOCAPS TABS 10`S",10,"Pharmaceutical"],["O12141","OLFEN TABS 75MG SR DEPOCAPS 30`S",30,"Pharmaceutical"],["T11140","TOUFCOF- OD SYRUP 100ML",1,"Pharmaceutical"],["T12146","TOUFCOF CHESTY EXPECTORANT",1,"Pharmaceutical"],["C12163","CELEX-B (CELECOXIB) 200MG 10`s",10,"Pharmaceutical"],["C10994","CETAMOL SYRUP 6OML",1,"Pharmaceutical"],["C12164","CELOZ (CELECOXIB) 100MG 10`s",10,"Pharmaceutical"],["P12183","PAROL SYRUP 100ML",1,"Pharmaceutical"],["N12182","NEUROFEN SUSP ORANGE 100ML",1,"Pharmaceutical"],["C11042","CADIPHEN EXP 100ML",1,"Pharmaceutical"],["L12178","LEMSIP MAX COLD&FLU LEMON SACHETS 10`S",10,"Pharmaceutical"],["A11161","ACTION TABLETS 100`S",100,"Pharmaceutical"],["A12123","ASCORIL D 100ML SYRUP",1,"Pharmaceutical"],["E11048","EFFERALGAN 1G TABS 8`S",8,"Pharmaceutical"],["K12219","KALUMA STRONG TABS 100`S",100,"Pharmaceutical"],["C12151","CALCIUM C 1000 SANDOZ TABS 10`S",10,"Pharmaceutical"],["P10480","POWERGESICMR TABS 100`S",100,"Pharmaceutical"],["C11553","CATAFLAM 50MG TABS 100`S",100,"Pharmaceutical"],["P11026","PARACETAMOL 500MG (PARAFAST) EFF 16`S",16,"Pharmaceutical"],["A11043","AIRTAL 100MG TABS 10`S",10,"Pharmaceutical"],["T11039","TUSPEL PLUS SYRUP 100ML",1,"Pharmaceutical"],["P10654","PARACETAMOL 1000MG (PARAFAST ET) EFF 8`S",8,"Pharmaceutical"],["19999","1000D TABS 30`S",30,"Pharmaceutical"],["S12361","SODIUM CHLORIDE 3% 100ML - HYPERTONIC",1,"Pharmaceutical"],["D11004","DICLOFENAC 50MG TABS 100`S",100,"Pharmaceutical"],["M10682","MAALOX LEMON SACHETS 20'S",20,"Pharmaceutical"],["T10770","TORIXAGEN TABS 20'S (ETORICOXIB 120MG)",20,"Pharmaceutical"],["D11247","DUSPATALIN 135MG TABS 50'S",50,"Pharmaceutical"],["N11138","NAPRIN 500MG TAB 30'S",30,"Pharmaceutical"],["M11074","MEFENAMIC 500MG 100'S",100,"Pharmaceutical"],["T11052","TRAMACETAL TABS 10'S",10,"Pharmaceutical"],["U10915","UNIGAN TABS 500/10MG 100'S",100,"Pharmaceutical"],["D11079","DOMADOL CAPS 50MG 10'S",10,"Pharmaceutical"],["A10250","AZICURE 200ML ORAL SUSP 15ML",1,"Pharmaceutical"],["P10916","POLYGYNAX PESSARIES 6'S",6,"Pharmaceutical"],["T10963","TORY 6OMG TABS 30`S (ETORICOXIB)",30,"Pharmaceutical"],["B10098","BETALOC ZOK 50MG TABS 14'S",14,"Pharmaceutical"],["K10754","KOFGON (RED) SYRUP 60ML",1,"Pharmaceutical"],["E10487","ECOFREE 120MG TABS 10`S",10,"Pharmaceutical"],["A12254","ANAMOL SUSP 60ML",1,"Pharmaceutical"],["Z11191","ZULU SP TABS 20`S",20,"Pharmaceutical"],["T10975","TRAMED 500MG/250MG TABS 30`S",30,"Pharmaceutical"],["E12256","ECOFREE 90MG TABS 10`S",10,"Pharmaceutical"],["K12429","KARVOL DECONGESTANT CAPS 10'S",10,"Pharmaceutical"],["N11152","NAPROXEN 500MG TABS 28'S",28,"Pharmaceutical"],["O12267","ON CALL PLUS MACHINE (GLUCOMETER)",1,"Pharmaceutical"],["L12228","LOBAK TABS 10`S",1,"Pharmaceutical"],["S12236","SPASMOMEN TABS 40MG 30`S",30,"Pharmaceutical"],["Z10924","ZECUF COUGH LOZ (ORANGE) 20`S",20,"Pharmaceutical"],["V12330","VOLTFAST 50MG TABS 9'S",9,"Pharmaceutical"],["K11053","KOFGON SYRUP 100ML (RED)",1,"Pharmaceutical"],["X12377","XIBRA PLUS TABS 10'S (ETORICOXIB)",10,"Pharmaceutical"],["T10680","TORIXA MR TABS 20'S",20,"Pharmaceutical"],["K11119","KONTAB TABS 50'S",50,"Pharmaceutical"],["C11085","C0FTA TABS 100'S",100,"Pharmaceutical"],["D12365","DYNAPAR QPS 30ML SPRAY",1,"Pharmaceutical"],["F11120","FLEXEN GEL 50G",1,"Pharmaceutical"],["B10313","BETAMOL SUSPENSION 100ML",1,"Pharmaceutical"],["S11119","SABEZOLE IT CAPSULES 10'S",10,"Pharmaceutical"],["A12450","ACLOSARA SP TABS 10's",10,"Pharmaceutical"],["A11058","ADOL SUPP 250MG 10`S",10,"Pharmaceutical"],["G12274","GOFEN 400MG CAPS 60`S",60,"Pharmaceutical"],["M11066","MORPHINE 10MG TABLETS 100'S",100,"Pharmaceutical"],["M12282","MORPHINE SYRUP 100ML",1,"Pharmaceutical"],["A12231","ADOL SUPP 125MG 10`S",10,"Pharmaceutical"],["K12364","KETESSE 25MG TABS 20'S",20,"Pharmaceutical"],["Y10962","YESCORT 30MG TABS 30'S",30,"Pharmaceutical"],["M12288","MEFTAL FORTE TABS 20'S",20,"Pharmaceutical"],["A11075","APDYL-H COUGH SYRUP 100ML",1,"Pharmaceutical"],["L11208","LETZGO MR TABS 30'S",30,"Pharmaceutical"],["F11067","FENTANYL TRANSDERMAL PATCHES",1,"Pharmaceutical"],["N10468","NERVIJEN CAPS 30'S",30,"Pharmaceutical"],["F12370","FOPYN TABS 20'S",20,"Pharmaceutical"],["D10786","DIGOXIN 125MG TABS 100'S",100,"Pharmaceutical"],["H10524","HCQS 200MG TABS TABS 30'S",30,"Pharmaceutical"],["B11067","BEECOX PLUS CAPS 10'S",10,"Pharmaceutical"],["P11638","PANADOL EXTRA GENERIC (SAFDOL EXTRA) 100'S",100,"Pharmaceutical"],["A10965","ACECLOFENAC 100MG TABS 30'S",30,"Pharmaceutical"],["A11025","ACETYLCYSTEIN(ACETIFIZZ) 600MG EFFERV TABS 10'S",10,"Pharmaceutical"],["I10928","IBUCAP CAPS 10`S",10,"Pharmaceutical"],["K10916","KETESSE INJ 50MG/2ML 5'S",5,"Pharmaceutical"],["P11205","PRENOR 75/10MG TABS 30'S",30,"Pharmaceutical"],["E12495","ETORIX 60MG TABS 40'S",40,"Pharmaceutical"],["P10937","PARANOVA 1G TABS 8'S",8,"Pharmaceutical"],["L10914","LEXOTANIL 1.5MG TABS 30'S",30,"Pharmaceutical"],["V11220","VASTAREL MR 35MG TABS 30'S",30,"Pharmaceutical"],["M12500","MECLIZ-FORTE TABS 10'S",10,"Pharmaceutical"],["P10977","PACE MR TABS 10'S",10,"Pharmaceutical"],["S12510","SATROGYL TABS 300MG 30'S",30,"Pharmaceutical"],["M11649","MUVERA 7.5MG TABS 100'S",100,"Pharmaceutical"],["R11156","ROLAC 30MG INJ 6'S",6,"Pharmaceutical"],["P11308","PERKINIL 5MG TABS 100'S",100,"Pharmaceutical"],["R11166","RELAXON CAPS 30'S",30,"Pharmaceutical"],["I10520","IBUGESIC TABS 10'S",10,"Pharmaceutical"],["A11031","ACTINAC PLUS 600MG TABS 30'S",30,"Pharmaceutical"],["N12546","NITROGLYCERIN INJ 25'S",25,"Pharmaceutical"],["J9999","JOINTFIX 20'S",20,"Pharmaceutical"],["F10503","FEVAPYN SUSP 60ML",1,"Pharmaceutical"],["B11033","BENYLIN WITH CODEIN 100ML",1,"Pharmaceutical"],["G10920","GABANERVE TABS 10'S",10,"Pharmaceutical"],["M10914","MESTINON 60MG TABS 20'S",20,"Pharmaceutical"],["F12600","FEVAPYN SUSP 100ML",1,"Pharmaceutical"],["P11064","PARALEX MR 10'S",10,"Pharmaceutical"],["N10927","NUCOXIA 90MG",30,"Pharmaceutical"],["T10542","TRAP(TRAMADOL+ PARACETAMOL) 10'S",10,"Pharmaceutical"],["C11425","CASODEX 150MG TABS 28'S",28,"Pharmaceutical"],["P10930","PEARDINE MOUTHWASH 200ML",1,"Pharmaceutical"],["T11004","THIOZONE TABS 10'S",10,"Pharmaceutical"],["B12731","BACLOFEN TABS 10MG 84'S",84,"Pharmaceutical"],["S10956","SYNOLIN SALINE NASAL SPRAY 20ML",1,"Pharmaceutical"],["S11212","SUMATRIPTAN 100MG (SUMAFIX) TABS 20'S",20,"Pharmaceutical"],["R10117","RESAME 200MG TABS 10'S",10,"Pharmaceutical"],["S11387","SAF-HOT GEL 50GM",1,"Pharmaceutical"],["F11107","FREE GIFT WATER",1,"Pharmaceutical"],["K11128","KETOROLAC(KETOGOOD) INJECTION 6'S",6,"Pharmaceutical"],["N10924","NUCOXIA 60MG",30,"Pharmaceutical"],["N11805","NUCOXIA 120MG",30,"Pharmaceutical"],["K10930","KETOROLAC EYE",1,"Pharmaceutical"],["D10992","dentamol 20s",20,"Pharmaceutical"],["N13188","NERVILIN NT 75/10mg tabs 30's",30,"Pharmaceutical"],["C11032","CELOZ (CELECOXIB) 200MG 10`S",10,"Pharmaceutical"],["B11462","BUSCOPAN PLUS (DUXCOSPAN) TABS 20'S",20,"Pharmaceutical"],["P10946","PREGABALIN(PGAB) CAPSULES 30'S",30,"Pharmaceutical"],["O13145","OXIFAST MR 8MG 30'S",30,"Pharmaceutical"],["C10993","CARVAS 1.25MG TABS 30 s",30,"Pharmaceutical"],["C11221","CARVAS 6.25MG TABS 30 s",30,"Pharmaceutical"],["C12874","CELECOXIB 200MG 50`s",50,"Pharmaceutical"],["R0003","RELCER GEL SUSP 180ML",1,"Pharmaceutical"],["D11315","DOCETAXEL 20MG INJ",1,"Pharmaceutical"],["A11810","ALDACTONE 25MG TABS 100`S",100,"Pharmaceutical"],["C11008","CARVICARD 3.125MG 28`STABS",28,"Pharmaceutical"],["Z9999","ZEDGRA 50MG TABS 4`S",4,"Pharmaceutical"],["A12985","AMPICLOX NEONATAL DROPS 10ML (GEN)",1,"Pharmaceutical"],["D11349","DISCARD 50MG TABS 30`S",30,"Pharmaceutical"],["V11444","VOMISTOP TABS 20`S",20,"Pharmaceutical"],["T11461","TRIPLIXIAM 10/10MG TABS 30`S",30,"Pharmaceutical"],["C11306","CIPRALEX 10MG TABS 28`S",28,"Pharmaceutical"],["A11483","ASOMEX 2.5MG TABS 30`S",30,"Pharmaceutical"],["D11940","DEPREX 10MG TABS 100`S",100,"Pharmaceutical"],["T13127","TRIPLIXIAM 5/5MG TABS 30`S",30,"Pharmaceutical"],["A11484","ASOMEX 5MG NTABS 30`S",30,"Pharmaceutical"],["N11531","NELGRA TABS 50MG 4`S",4,"Pharmaceutical"],["F10607","FEMIPLAN PILLS 3CYCLE 28`S",1,"Pharmaceutical"],["A10638","ANGIZAAR H TABS 30`S",30,"Pharmaceutical"],["B11018","BONSENTAN TABS 62.5MG 10`S (PULMOFIRST)",10,"Pharmaceutical"],["B11097","BOSENTAN 125MG TABS 10`S (PULMOFIRST)",10,"Pharmaceutical"],["P11472","PREGABALIN TABS 150MG 10`S",10,"Pharmaceutical"],["M10916","MZ-CAL PLUS TABS 30`S",30,"Pharmaceutical"],["E10491","ETANERCEPT 50MG INJ",1,"Pharmaceutical"],["A10517","ABIRATERONE 250MG",120,"Pharmaceutical"],["N10493","NIFEDIPINE TABS 20MG",100,"Pharmaceutical"],["C13209","CARDITAN H TABS 28`S",28,"Pharmaceutical"],["T11641","TELMICOS H 30`S",30,"Pharmaceutical"],["N13312","NEURORUBINE FORTE TABS 20`S",20,"Pharmaceutical"],["V10998","VARINIL 10MG TABS 28`S",28,"Pharmaceutical"],["A10582","AMLODIPINE TABS (AMLODAWA) 10MGMG 30`S",30,"Pharmaceutical"],["N13313","NEURO FORTE TABS 20`S",20,"Pharmaceutical"],["D11850","DICARD 50MG TABS 30`S",30,"Pharmaceutical"],["E11655","EUTHYROX 25MCG TABS 30`S",30,"Pharmaceutical"],["E10090","EUTHYROX 50MCCG TABS 30`S",30,"Pharmaceutical"],["A10938","AMLODIPINE (AMLODY) 5MG TABS 30`S",30,"Pharmaceutical"],["A10918","AMLODIPINE (AMLODY) 10MG TABS 30`S",30,"Pharmaceutical"],["D12082","DAPAFLO 5MG TABS 30`S",30,"Pharmaceutical"],["H10914","HYDROCHLOROTHIAZIDE 50MG 100`S",100,"Pharmaceutical"],["A11835","AMLODIPINE 10MG (NOVARTI) TABS 100`S",100,"Pharmaceutical"],["A10966","AMLODIPINE (AMLODAWA) 5MG TABS 30`S",30,"Pharmaceutical"],["B10924","BETAFEN PLUS SUSP 100ML",1,"Pharmaceutical"],["V10485","VERMOX SUSPENSION 30ML",1,"Pharmaceutical"],["M10713","MAALOX LEMON STICK 460MG/SUSP*20`S",20,"Pharmaceutical"],["M10009","MAALOX PLUS SUSP 250ML",1,"Pharmaceutical"],["A11525","AMPICLOX NEONATAL DROPS 8ML -GSK",1,"Pharmaceutical"],["C12084","CLAVULIN TABS 625 14S",14,"Pharmaceutical"],["S10714","SERETIDE EVOHALER 25/250 MDIS",1,"Pharmaceutical"],["N10486","NETAZOX 500MG TABS",6,"Pharmaceutical"],["A11073","ALLUCID SUSP 100ML",1,"Pharmaceutical"],["G12172","GABRORAL 250MG TABS 12`S",12,"Pharmaceutical"],["N13437","NEBILET 5MG TABS 28`S",28,"Pharmaceutical"],["E11066","EPNONE 25MG TABS 30`S",30,"Pharmaceutical"],["A11986","AMLODIPINE (AMAX) 10MGTABS 30`S",30,"Pharmaceutical"],["T11868","TADIFA 5MG TABS 30`S",30,"Pharmaceutical"],["P10957","PREGABALIN 75MG 30`S",30,"Pharmaceutical"],["T10967","TORY 120MG TABS 30`S (ETORICOXIB)",30,"Pharmaceutical"],["D10936","DIANE 35 TABS 21'S",21,"Pharmaceutical"],["C12299","CLEXANE 40MG INJECTION 2'S",2,"Pharmaceutical"],["E12306","ETORIX 90MG TABS 30'S",30,"Pharmaceutical"],["S10923","SINOMARIN NOSE CARE CHILDREN SPRAY 100ML",1,"Pharmaceutical"],["A11020","ALZOLAM 0.5MG TABS 100'S",1,"Pharmaceutical"],["K10947","KEPPRA 250MG TABS 50`S",60,"Pharmaceutical"],["K13464","KEPPRA 500MG TABS 50`S",60,"Pharmaceutical"],["N12015","NEUROCARE PLUS CAPS 30`S",30,"Pharmaceutical"],["N11078","NEUROCARE CAPS 30`S",30,"Pharmaceutical"],["P11884","PRONERVE FORTE TABS 10`S",10,"Pharmaceutical"],["C10510","CABALIN 75MG CAPS 30`S",30,"Pharmaceutical"],["C10291","CABALIN 25MG CAPS 30`S",30,"Pharmaceutical"],["A10626","AVAS 20MG TABS 30`S",30,"Pharmaceutical"],["P12019","PREGABALIN 75MG 10`S",10,"Pharmaceutical"],["A11886","AMLOZAAR H TABS30`S",30,"Pharmaceutical"],["C10933","CYTOTEC 200MCG TABS 28`S",28,"Pharmaceutical"],["R11939","RISDONE 2MG TABS 50`S",50,"Pharmaceutical"],["D12049","DEPREX 5MG TABS 100`S",100,"Pharmaceutical"],["A11941","AMITRIPTYLINE 25MG TABS 100`S",100,"Pharmaceutical"],["Q11942","QUITIPIN 100MG TABS 30`S",30,"Pharmaceutical"],["P11469","PRODEP 20MG CAPS 60`S",60,"Pharmaceutical"],["V10599","VAZORTAN H TABS 30`S",30,"Pharmaceutical"],["C10678","CARVAS 12.5MG TABS 30`S",30,"Pharmaceutical"],["P10975","PREDNISONE TABS 5MG BP 100`S(WHITE)",100,"Pharmaceutical"],["K12087","KOFLYN EXPECTORANT RASBERRY 100ML",1,"Pharmaceutical"],["E10935","ENCARDIL 10MG TABS 100`S",100,"Pharmaceutical"],["E11998","ENCARDIL 5MG TABS 100`S",100,"Pharmaceutical"],["Q10915","QUITIPIN 200MG TABS 30`S",30,"Pharmaceutical"],["L10956","LIPIGLAX 20MG TABS 28`S",28,"Pharmaceutical"],["E12159","EPLIFE 25MG TABS 30`S",25,"Pharmaceutical"],["P12249","PRONERVE NT TABS 10`S",10,"Pharmaceutical"],["A12184","AZTOR EZ 10MG",30,"Pharmaceutical"],["L11050","LYDIA CONTRACEPTIVE INJECTION 25`S",25,"Pharmaceutical"],["C10970","COLCHICINE 500MCG TABS 100`S",100,"Pharmaceutical"],["T12015","TELMI TABS 40MG 28`S",28,"Pharmaceutical"],["A12098","AMLOZEST 10MG TABS 30`S",30,"Pharmaceutical"],["C10937","CARDITAN 50MG TABS 28`S",28,"Pharmaceutical"],["M12025","MIRTAZAPINE 30MG",30,"Pharmaceutical"],["V10939","VALTAS 750MG TABS 30`S",30,"Pharmaceutical"],["B12031","BRALIX TABS 100`S",100,"Pharmaceutical"],["B12148","BRUFEN SUSPENSION 100ML",1,"Pharmaceutical"],["C10983","COSCOF DM LINCTUS 100ML",1,"Pharmaceutical"],["C12083","CLAVULIN BD SYRUP 457 70ML",1,"Pharmaceutical"],["N11035","NETAZOX 100MG/5ML SUSP 30ML",1,"Pharmaceutical"],["G10650","GLUCOMET 500MG TABS 28S",28,"Pharmaceutical"],["G10984","GLUCOMET 500MG TABS 56S",56,"Pharmaceutical"],["G12085","GLUCOMET 850MG TABS 56S",56,"Pharmaceutical"],["C11072","COSCOF C LINCTUS 60ML",1,"Pharmaceutical"],["C10987","CETAMOL SYRUP 100ML",1,"Pharmaceutical"],["G11013","GLUCOMET 850MG TABS 28S",28,"Pharmaceutical"],["E12150","EMETON SYRUP 60ML",1,"Pharmaceutical"],["E12151","EMETON 10MG TABLET 100S",100,"Pharmaceutical"],["Z10936","ZOLPIDEM 10MG",10,"Pharmaceutical"],["P10982","PROPRANOLOL TABS 40MG 100`S",100,"Pharmaceutical"],["N10950","NATRILIX TABS S.R 1.5MG 30`S",30,"Pharmaceutical"],["A10985","ANGIZAAR 50MG TABS 30`S",30,"Pharmaceutical"],["D11511","DAPAPRIDE 10MG 30`S",30,"Pharmaceutical"],["M12329","MIRABA 50MG TABS 10'S",10,"Pharmaceutical"],["C11598","CACHNERVE CAPS 30'S",30,"Pharmaceutical"],["C11117","CO-AMOXYCLAV 457 70ML",1,"Pharmaceutical"],["T12364","THIORELAX 30'S",30,"Pharmaceutical"],["S11123","SIMVASTATIN 40MG TABS 28`S",28,"Pharmaceutical"],["L12039","LABETALOL HCL TABS 20`S",20,"Pharmaceutical"],["D12117","DAFLON TABS 500MG 20`S",20,"Pharmaceutical"],["E11005","ELYVATE CREAM",1,"Pharmaceutical"],["A12066","AMLONG 10MG TABS 30`S",30,"Pharmaceutical"],["A12067","AMTEL 80/5MG TABS 30`S",30,"Pharmaceutical"],["C10466","CONCERTA TABS 27MG 30`S",30,"Pharmaceutical"],["C10980","CONCERTA TABS 36MG 30`S",30,"Pharmaceutical"],["L12072","LAMICTAL 25MG TABS 30`S",30,"Pharmaceutical"],["A11138","AMLONG 5MG TABS 30`S",30,"Pharmaceutical"],["T10940","TRAMACET 37.5 + 325 TABS 20`S",20,"Pharmaceutical"],["C12071","CONCERTA TABS 18MG 30`S",30,"Pharmaceutical"],["A10941","ALLOGOUT 1OOMG(ALOPURINOL) TABS 30`S",30,"Pharmaceutical"],["A10923","ALLOGOUT 3OOMG(ALOPURINOL) TABS 30`S",30,"Pharmaceutical"],["S11526","SERETIDE DISKUS 50MCG/250MCG 60D",60,"Pharmaceutical"],["B11038","BUDECORT 200MCG INHALER",1,"Pharmaceutical"],["C10979","COLDAMOL P SYRUP 100ML",1,"Pharmaceutical"],["C10715","COLDAMOL CAPSULE 10S",10,"Pharmaceutical"],["A12087","ALCOSED SYRUP 60ML",1,"Pharmaceutical"],["R10468","RHINOVIN ADULT DROPS 10ML",1,"Pharmaceutical"],["O12111","OZEMPIC 1MG INJ ***COLD STORAGE**",1,"Pharmaceutical"],["A10633","AERIUS 10MG TABS",30,"Pharmaceutical"],["X9999","XYZAL SOLN 0.5MG/ML 75ML",1,"Pharmaceutical"],["E11163","EBASTEL SYRUP 120ML",1,"Pharmaceutical"],["O11156","OZEMPIC 0.25/05mg",1,"Pharmaceutical"],["D12181","DEEP FREEZE GEL 35G",1,"Pharmaceutical"],["D11026","DR TOUX 100ML",1,"Pharmaceutical"],["F11024","FASTUM GEL 30G",1,"Pharmaceutical"],["D10997","DOBESIL H CREAM 30G",1,"Pharmaceutical"],["D12184","DUREX EXTRA SAFE",3,"Pharmaceutical"],["C11009","CLARITINE SYRUP",1,"Pharmaceutical"],["F10726","FLIXOTIDE 250MCG INHALER",1,"Pharmaceutical"],["D12177","DICLOMOL GEL 20GM",1,"Pharmaceutical"],["D10995","DEEP FREEZE COLD SPRAY",1,"Pharmaceutical"],["F10724","FLIXOTIDE 50MCG INHALER",1,"Pharmaceutical"],["F10725","FLIXOTIDE 125MCG INHALER",1,"Pharmaceutical"],["R11044","RILIF PLUS TABS",20,"Pharmaceutical"],["X10996","XYZAL 5MG TABS 30`S",30,"Pharmaceutical"],["A10997","AERIUS SYRUP 150ML",1,"Pharmaceutical"],["A11027","AERIUS SYRUP 60ML",1,"Pharmaceutical"],["Y11022","YESCORT 18MG TABS 30",30,"Pharmaceutical"],["F11042","FORXIGA 10MG TABS 28`S",28,"Pharmaceutical"],["D11179","DOMPERIDONE SUSPENSION 60ML",1,"Pharmaceutical"],["N12157","NATRIXAM 1.5/10MG 30`S",30,"Pharmaceutical"],["F10766","FLUCONAZOLE ORAL SUSPESION 50MG 35ML",1,"Pharmaceutical"],["B12373","BEREOCA PERFORMANCE ORANGE 20'S",20,"Pharmaceutical"],["D11065","DEMELAN SUNSCREEN LOTION 60ML",1,"Pharmaceutical"],["F11078","FORTIDE INHALER 200+6MCG MDI",1,"Pharmaceutical"],["S11086","SILOFAST 4MG CAPSULES 30'S",30,"Pharmaceutical"],["S11087","SUBSYDE CR CAPS 10'S",10,"Pharmaceutical"],["G12307","GLUCOMET 1000 XR TABS 30'S",30,"Pharmaceutical"],["S12249","SARACAL m TABS 30'S",30,"Pharmaceutical"],["V11051","VISSANE 2MG TABS 28'S",28,"Pharmaceutical"],["N11066","NEUROGAB 75MG TABS 30'S",30,"Pharmaceutical"],["R12272","REKFA GOLD CAPSULES 30'S",30,"Pharmaceutical"],["E12277","EPILIM SYRUP 300ML",1,"Pharmaceutical"],["E10538","E-COLD PLUS SYRUP 100ML",1,"Pharmaceutical"],["S12309","SURE KIT 7'S",1,"Pharmaceutical"],["O12295","ONTEL 80/5 AM TABS 30'S",30,"Pharmaceutical"],["M10937","MEDIVEN OINTMENT 15G",1,"Pharmaceutical"],["O12304","OPTILYF CAPSULES 60'S",60,"Pharmaceutical"],["P12330","PYLOTRIP KIT 7'S",7,"Pharmaceutical"],["T10756","TRIOKIT 4'S",4,"Pharmaceutical"],["F12259","FYBOGEL LEMON 3.5G SATCHET 30`S",30,"Pharmaceutical"],["U10743","UNIVIR 400MG TABLETS 10S",10,"Pharmaceutical"],["C12255","CINACALCET 30MG TABS 28`S",28,"Pharmaceutical"],["P12261","PERFECTIL CAPS 30S",30,"Pharmaceutical"],["A11035","ATREST 0.25MG TABS 30`S",30,"Pharmaceutical"],["N12217","NORVASC 5MG TABS 30`S",30,"Pharmaceutical"],["A12266","ATORVASTATIN 20MG (TORVAST) 30'S",30,"Pharmaceutical"],["P11059","PAN 40MG TABS 30S",30,"Pharmaceutical"],["C10747","CARBAMAZEPINE 200MG 100`S",100,"Pharmaceutical"],["C12358","CLOPIXOL DEPOT 200MG/1ML INJECTION 1 AMP",1,"Pharmaceutical"],["K12374","KLEEN ENEMA 135ML",1,"Pharmaceutical"],["C12344","CO-AMOXICLAV 228MG SYRUP 100ML",1,"Pharmaceutical"],["M12346","MELATONIN 3MG TABS 90'S",90,"Pharmaceutical"],["L12345","LONART SYRUP 60ML",1,"Pharmaceutical"],["M10924","MEBUX 40MG TABS 30'S",30,"Pharmaceutical"],["N10663","NEBIDAY AM 30`S",30,"Pharmaceutical"],["E11068","EPIMOL B PLUS CRM 400GM",1,"Pharmaceutical"],["F12248","FUCICORT CREAM 15GM",1,"Pharmaceutical"],["L10503","LOSARTAS *HTZ* TABS 30'S",30,"Pharmaceutical"],["T11043","TALGENTIS TABS 20MG 4'S",4,"Pharmaceutical"],["T12250","TALGENTIS TABS 5MG 30'S",30,"Pharmaceutical"],["P12244","PEDIASURE VANILLA 400GM",1,"Pharmaceutical"],["O11080","ONTEL 80/10 AM TABS 30'S",30,"Pharmaceutical"],["B12302","BEECOX MR TABS 10'S",10,"Pharmaceutical"],["E11216","ECOFREE PLUS TABS 10'S",10,"Pharmaceutical"],["O12303","OJEN OZ TABS 10'S",10,"Pharmaceutical"],["S10796","SERTRALINE 50MG (ZOSERT TABS 30'S",30,"Pharmaceutical"],["C11115","CARTIMOVE-D 10'S",10,"Pharmaceutical"],["C10806","CLEAR T GEL 20GM",1,"Pharmaceutical"],["R12491","RANEXA (RALONAZINE) 375MG TABS 60S",60,"Pharmaceutical"],["T12492","TOFEN TABLETS 210S",210,"Pharmaceutical"],["N10701","NEUROTROL 200MG TABS 100'S",100,"Pharmaceutical"],["F10989","FLUOXETINE 20MG CAPS 30'S",30,"Pharmaceutical"],["D10495","DUZELLA 60MG CAPS 30'S",30,"Pharmaceutical"],["E10916","ENCORATE CHRONO 300MG TABS 30'S",30,"Pharmaceutical"],["F10704","FINERENONE 10MG TABS 10'S",10,"Pharmaceutical"],["R12534","RIFAXA 550MG TABLETS",10,"Pharmaceutical"],["K12559","KEPPRA 750MG TABLETS *60'S*",60,"Pharmaceutical"],["R11000","ROVISTA TABS 20MG 30'S",30,"Pharmaceutical"],["E11673","EPILIM CHRONO 500MG 100'S",100,"Pharmaceutical"],["N12533","NEXITO (ESCITALOPRAM) 20MG TABS 30'S",30,"Pharmaceutical"],["R10685","RIFAXA 200MG TABLETS",10,"Pharmaceutical"],["C11151","CLOB-BG CREAM 15GM",1,"Pharmaceutical"],["H10725","HYDROCHLOROTHIAZIDE 25MG 100`S (COSMOS)",100,"Pharmaceutical"],["C11043","CARBIMAZOLE 5MG TABS 100`S",100,"Pharmaceutical"],["T11059","TERBINAFORCE 250MG TABS 30'S",30,"Pharmaceutical"],["R10991","RISOFOS TABLETS 35MG 4'S",4,"Pharmaceutical"],["S11143","STILNOX 10MG TABS 14'S",14,"Pharmaceutical"],["D11363","DONECEPT 5MG TABS 30'S",30,"Pharmaceutical"],["C11050","DIAZEPAM 5MG TABLETS 100'S (COSMOS)",100,"Pharmaceutical"],["S11754","SAFEPRAM (ESCITALOPRAM) 20MG",14,"Pharmaceutical"],["S11753","SAFEPRAM (ESCITALOPRAM) 10MG",14,"Pharmaceutical"],["S11756","SAFEPRAM (ESCITALOPRAM) 5MG",14,"Pharmaceutical"],["S11757","SYNFLEX-M 85/500MG",2,"Pharmaceutical"],["C11166","CERELIFE TABS 30'S",30,"Pharmaceutical"],["K10946","KAMAGRA 50MG 4'S",4,"Pharmaceutical"],["G10969","GABICA 75MG CAPS 35'S",35,"Pharmaceutical"],["C12812","CUDO FORTE CAPS 30'S",30,"Pharmaceutical"],["C12842","CASPOFUNGIN 50MG INJ",1,"Pharmaceutical"],["F11100","FEVERAL INJ 5 x 2ml",5,"Pharmaceutical"],["I12870","IMODIUM 2MG 5*12 CAPS 60S",60,"Pharmaceutical"],["M10934","MOM'S MAGIC (GRIPE WATER) 100ML",1,"Pharmaceutical"],["S10962","SUNCTION CATHETER FR10",1,"Pharmaceutical"],["P11132","PERMANENT CATHETER 1'S",1,"Pharmaceutical"],["C12800","CEREGARD I.V 60MG 1'S",1,"Pharmaceutical"],["S12914","SILYBON 140MG TABS 30'S",30,"Pharmaceutical"],["C12837","CARMUSTINE 10MG INJ 1'S",1,"Pharmaceutical"],["F11339","FEBUSTAL-40 (FEBUS) 40MG 30'S",30,"Pharmaceutical"],["C10982","COLOPREP BOWEL PREP 2'S",2,"Pharmaceutical"],["D11235","DESMOPRESSIN 0.4MG INJ 10'S",10,"Pharmaceutical"],["E11125","ENDOTRACHEAL TUBE 4.5MM CUFFED",1,"Pharmaceutical"],["E11577","ENDOTRACHEAL TUBE 5.0",1,"Pharmaceutical"],["R13093","RISPERIDONE 1MG 20'S",20,"Pharmaceutical"],["A11047","AMITRIPTYLINE 25MG TABS 28`S",28,"Pharmaceutical"],["F10940","FUNGITER (TERBINAFINE) 125MG TABS -10S",10,"Pharmaceutical"],["V13050","VICRYL RB 1/0",1,"Pharmaceutical"],["L13164","LEVE-Q 500MG 30'S",28,"Pharmaceutical"],["N10992","NEUTRAFLUX 30ML",1,"Pharmaceutical"],["P10709","PARACETAMOL SYRUP 60ML (BETAMOL)",1,"Pharmaceutical"],["P11484","TRUMOL (PARACETAMOL) SYRUP 100ML",1,"Pharmaceutical"],["C0002","CIPLADON 1000MG 8`s",8,"Pharmaceutical"],["C0003","CIPLADON 500MG 16`s",16,"Pharmaceutical"],["T9999","TREVIAMET 50/500MG 35`S",35,"Pharmaceutical"],["I11314","IBUPROFEN SUSP 100ML",1,"Pharmaceutical"],["B11676","BENACOFF LINCTUS 100ML",1,"Pharmaceutical"],["F10195","FEVAPYN EXTRA SUSP 100ml",1,"Pharmaceutical"],["O10924","OLSOLONE BLUE BLISTER PACK 100`S",100,"Pharmaceutical"],["B11801","BENACOFF LINCTUS 60ML",1,"Pharmaceutical"],["C13461","CADISTIN EXPECTORANT 100ML",1,"Pharmaceutical"],["D10440","DAFLON 500MG TABS 30`S",30,"Pharmaceutical"],["P10976","PANADOL COLD & FLU CAPS 24`S",24,"Pharmaceutical"],["K10936","KOFLYN EXPECTORANT PINEAPPLE 100ML",1,"Pharmaceutical"],["K10991","KOFLYN EXPECTORANT MIXED FRUIT 100ML",1,"Pharmaceutical"],["L11997","LYSODOL TABS 30`S",30,"Pharmaceutical"],["L10636","LYSODOL MR TABS 30`S",30,"Pharmaceutical"],["B10917","BETAFEN PLUS SUSP 60ML",1,"Pharmaceutical"],["D10931","DULCOLAX 5MG TABS 30`S",30,"Pharmaceutical"],["E10997","EBAST (EROSIN) 20MG TABS 10`S",10,"Pharmaceutical"],["T10959","TRIHISTAMINE SYRUP 100ML",1,"Pharmaceutical"],["F10452","FRANOL TABS GEN 100`S (THEOPHED)",100,"Pharmaceutical"],["R10695","RILIF MR TABS 20`S",20,"Pharmaceutical"],["H10941","HEDEX TABLETS 100`S",100,"Pharmaceutical"],["Z10921","ZYRTAL MR TABS 20`S",20,"Pharmaceutical"],["H12041","HEEL CREAM 30GM",1,"Pharmaceutical"],["P10529","POWERGESIC PLUS GEL 30G",1,"Pharmaceutical"],["U11127","UPACOFF DRY COUGH SYRUP 100ML",1,"Pharmaceutical"],["U10477","UPACOFF PAED SYRUP 100ML",1,"Pharmaceutical"],["X10918","XYKAA EXTEND 1000MG TABS 30'S",30,"Pharmaceutical"],["L11220","LEXOTANIL 3MG TABS 30'S",30,"Pharmaceutical"],["T11639","TINIDAZOLE TABS 4`S *COZOL*",4,"Pharmaceutical"],["E10930","ETOROCOXIB 90MG 30'S",30,"Pharmaceutical"],["B10972","BROXOL SYRUP 100ML",1,"Pharmaceutical"],["E10688","ETORICOXIB 90MG 30'S",30,"Pharmaceutical"],["T10917","TAGRETOL CR 400MG TABS 30'S",30,"Pharmaceutical"],["P12509","PROMETHAZINE SUSP 60ML (LARGAN)",1,"Pharmaceutical"],["M11006","MEFENAMIC 250MG 100'S",100,"Pharmaceutical"],["L12696","LOOBID TABS",10,"Pharmaceutical"],["W11143","WELTEK FULLJOINT CAPS 30'S",30,"Pharmaceutical"],["G10975","GLYSIT 10MG TABS 28'S",28,"Pharmaceutical"],["D11113","DYNACORT 30MG TABS 30`S",30,"Pharmaceutical"],["B10959","BOSETAN 62.5 TABS 10'S",10,"Pharmaceutical"],["M10971","MINIRIN 0.2MG 30'S",30,"Pharmaceutical"],["C11812","COFTA SYRUP 100ML",1,"Pharmaceutical"],["F12835","FIBROMED CAPSULES 60'S",60,"Pharmaceutical"],["E12822","F-TAB (Ephedrine 12mg, Theophyline 120mg) 100's",100,"Pharmaceutical"],["S11081","SECNIDAZOLE ORAL SUSP 15ML",1,"Pharmaceutical"],["E9996","EPINEPHRINE TABS (F-TABS) 100'S",100,"Pharmaceutical"],["P11145","PHENYTOIN 250MG/ML 10'S",10,"Pharmaceutical"],["P11351","PHENOXYMETHYLPENICILLIN (SPENIV) 100'S",100,"Pharmaceutical"],["I11332","ISOPTIN SR 240MG",1,"Pharmaceutical"],["P12964","PRITTI GEL",1,"Pharmaceutical"],["G11089","GRITAM TABS 14S",14,"Pharmaceutical"],["A11408","ANTEPSIN 1G TABS 60's",60,"Pharmaceutical"],["K10966","KETOSEN DS TABS 30'S",30,"Pharmaceutical"],["C13030","CHESTCOF SYRUP 100ML",1,"Pharmaceutical"],["C13031","COLD FLU CAPS 12'S",12,"Pharmaceutical"],["H10967","HOMADEX CAPS 100'S",100,"Pharmaceutical"],["C10990","CHESTCOF TABS 100'S",100,"Pharmaceutical"],["V13026","VASTAMIN SYRUP 200ML",1,"Pharmaceutical"],["D13131","DICONAZOLE 200MG 10's",10,"Pharmaceutical"],["F11207","FLUDEX-SYRUP 100ML",1,"Pharmaceutical"],["F13261","FLUDEX-C TABS 0'S",10,"Pharmaceutical"],["L10944","LABETALOL(LABENEX) HCL 100MG/20ML INJ 1`S",1,"Pharmaceutical"],["T11680","TEGRETOL 100MG/5ML SY",1,"Pharmaceutical"],["P11011","PARACETAMOL SUPPOSITORIES 250",10,"Pharmaceutical"],["P11010","GACET SUPPOSITORIES 125MG 10`s",10,"Pharmaceutical"],["C0001","CELABET TABS 30`s",30,"Pharmaceutical"],["N0001","NEXPRO 40MG INJ",1,"Pharmaceutical"],["R0001","RANFERON SUSP 200ML",1,"Pharmaceutical"],["R0002","RDT STRIPS 25`s",25,"Pharmaceutical"],["M11340","METRONIDAZOLE 200MG TABS 100`S",100,"Pharmaceutical"],["P11567","PALNOSETRON 0.25MG 1`S",1,"Pharmaceutical"],["H12997","HEMOFORCE FAMILY SUSP 200ML",1,"Pharmaceutical"],["Z11601","ZENTEL TABS 400MG 1`S",1,"Pharmaceutical"],["G11669","GACET SUPPOSITORIES 250MG 10`s",10,"Pharmaceutical"],["B13304","BETA GRIPE WATER 100ML",1,"Pharmaceutical"],["O11653","O.R.S SACHETS 50'S",1,"Pharmaceutical"],["C10628","CITAL SYRUP 100ML",1,"Pharmaceutical"],["N13391","NITROGLYCERIN SPRAY",1,"Pharmaceutical"],["F10936","FERROLIC LF TABS 100'S",100,"Pharmaceutical"],["N12152","NATOA SUSPENSION 30ML",1,"Pharmaceutical"],["A10974","AMIFER SYRUP 200ML",1,"Pharmaceutical"],["A10920","AMINOGUARD SYRUP 200ML",1,"Pharmaceutical"],["I10949","IRINOTECAN 100MG",1,"Pharmaceutical"],["M12462","M2 TONE SYRUP 200ML",1,"Pharmaceutical"],["M10955","M2 TONE TABS 20'S",20,"Pharmaceutical"],["T11002","TRANEXAMIC INJ 500MG 5'S",5,"Pharmaceutical"],["T10921","TRANEXAMIC TABS 500MG 20'S (TRANTUM)",20,"Pharmaceutical"],["F10560","FOLIC ACID 5MG TABS 28'S",28,"Pharmaceutical"],["T11702","TRANEXAMIC TABS 500MG 20'S (TRANSAMIN)",20,"Pharmaceutical"],["F10999","FEXET 120MG TABS 20'S",20,"Pharmaceutical"],["A11142","AMINOGARD 5G SATCHETS 10'S",10,"Pharmaceutical"],["V12857","VASTAMINE SYRUP 100ML",1,"Pharmaceutical"],["V11059","VITAMIN K 10MG INJ (ADULT) 5'S",5,"Pharmaceutical"],["V12868","VITAMIN K 2MG/0.2ML INJ (PEDIATRIC) 5'S",5,"Pharmaceutical"],["M10932","MAGNESIUM GLYCINATE TABS",120,"Pharmaceutical"],["H11349","HEMOFORCE PREGA SUSP 200ML",1,"Pharmaceutical"],["C11257","CEFUROXIME 500MG TABS 10`S",10,"Pharmaceutical"],["C0004","CIPROKEN EYE DROP 5ML",1,"Pharmaceutical"],["C0006","CYTOCLAV 228.5mg Dry Syrup 70ml",1,"Pharmaceutical"],["Z0002","ZINCA SUSP 60ML",1,"Pharmaceutical"],["C10425","CEFUROXIME 250MG TABS 10`S",10,"Pharmaceutical"],["D9999","DICLOFENAC GEL 20GM",1,"Pharmaceutical"],["Z11258","ZENTEL SUSP 20ML",1,"Pharmaceutical"],["A11011","ASCORBIC ACID 100MG 100S",100,"Pharmaceutical"],["L11038","*ECOLAC*- LACTULOSE SUSP 100ML",1,"Pharmaceutical"],["A10937","ACYCLOVIR 250MG INJ",1,"Pharmaceutical"],["I12005","IVERMECTIN 6MG TABS 10`S",10,"Pharmaceutical"],["K11549","KLACID PEAD 125mg/5ml",1,"Pharmaceutical"],["K10728","KLACID XL 500mg 5`s",5,"Pharmaceutical"],["B11009","BENYLIN PAEDIATRIC 100ml",1,"Pharmaceutical"],["C11480","CHLORAMPHENICAL 250MG CAPS",100,"Pharmaceutical"],["P11963","POVIDONE IODINE 50ML",1,"Pharmaceutical"],["A10919","AZITHROMYCIN 250MG 6`s",6,"Pharmaceutical"],["A12084","ACINET 156 DRY SYRUP",1,"Pharmaceutical"],["A11060","ACINET TABS 625MG 10`S",10,"Pharmaceutical"],["V10613","VESIWIN 30`S",30,"Pharmaceutical"],["A11573","AMPICILLIN INJ 1`S",1,"Pharmaceutical"],["F11188","FOSMOL 3000MG SACHETS 1`S",1,"Pharmaceutical"],["A12244","AMIZOLE GEL 20G",1,"Pharmaceutical"],["C10978","CLINDAMYCIN INJECTION",10,"Pharmaceutical"],["P12312","PANDERM OINTMENT 15G",1,"Pharmaceutical"],["T10948","TELOVA SYRUP 60ML",1,"Pharmaceutical"],["I12333","IVERMECTOL 6MG TABS 1'S",1,"Pharmaceutical"],["A10945","AMOXIL CAPS 500MG 100`s (GSK)",100,"Pharmaceutical"],["A10961","ACINET 1G 10`S",10,"Pharmaceutical"],["D10471","DAKTARIN ORAL GEL 40G",1,"Pharmaceutical"],["K10490","KLACID 500mg 14`S",14,"Pharmaceutical"],["K10999","KLACID PEAD 250mg/5ml",1,"Pharmaceutical"],["D12169","DILOMET-M TABS 30`s",30,"Pharmaceutical"],["D12172","DILOMET-M SYR 100ML",1,"Pharmaceutical"],["I10536","INVOLYM 408MG 10'S",10,"Pharmaceutical"],["A11049","AMOXIL DS SYRUP 100ML",1,"Pharmaceutical"],["S13363","SANDOSTATIN(OCTREOTIDE) 50MCG 1ml amp INJ 5'S",5,"Pharmaceutical"],["F13152","FLUPHEGOOD (FLUPHENAZINE) 25mg/ml 5's",5,"Pharmaceutical"],["M11621","MAGNACID SYRUP 100ML",1,"Pharmaceutical"],["Z13373","ZOLAS -ALBENDAZOLE TABS 1'S",1,"Pharmaceutical"],["B13374","BUSCOPAN -10MG -TABS *50`s*",50,"Pharmaceutical"],["K11043","KEPPRA- 750MG- TABLETS -*10's*",10,"Pharmaceutical"],["O10337","OROFER SUSP 150ML",1,"Pharmaceutical"],["P11919","PROBIOSEN 30'S",30,"Pharmaceutical"],["P10961","PREDNISONE TABS 5MG 100` *ZAIN*(WHITE)",100,"Pharmaceutical"],["M11720","MAGNESIUM BISGLYCINATE 200MG TABS",120,"Pharmaceutical"],["C11007","*CETRIZET* 10MG TABS 100'S",100,"Pharmaceutical"],["A10780","ATROGOOD (ATROPINE) Injection 10`S",10,"Pharmaceutical"],["S11609","SOLUGOOD(METHYLPREDNISOLONE 500mg) inj 1's",1,"Pharmaceutical"],["L11168","LIBRIPHARM (CLIDINIUM BROMIDE&CHLORDIAZEPOXIDE) TABS 100'S",100,"Pharmaceutical"],["S11703","SALMONELLA -*AB*- STRIPS 40'S",1,"Pharmaceutical"],["C13180","CHLORPROMAZINE 100MG TABS 100`S *generic*",100,"Pharmaceutical"],["I10924","IBUPROFEN TABS 200MG 100` s *ibuflam*",100,"Pharmaceutical"],["A11741","AMITRIPTYLINE 25MG TABS 100`S *ZATRYP*",100,"Pharmaceutical"],["K10996","KEPPRA- 500MG -TABS * 10's*",10,"Pharmaceutical"],["O11034","ON CALL PLUS STRIPS -*CODE FREE*-50`S",50,"Pharmaceutical"],["D11066","D HIGH 60000IU SATCHETS 10'S",10,"Pharmaceutical"],["L11283","LABETOGOOD (LABETALOL) 20ML INJ 1`S",1,"Pharmaceutical"],["C11044","CLARITHROMYCIN 5OOMG 10's *CLARITOP*",10,"Pharmaceutical"],["F10942","FACE MASKs 3 PLY 50'S *BLACK",50,"Pharmaceutical"],["G11042","GYNOCARE (AZITH/FLUCO/SECN) TABS 1'S",1,"Pharmaceutical"],["T11033","TRIOGOOD 40* 30's(Aspirin , Clopidogrel , Atorvastatin 40mg )",30,"Pharmaceutical"],["D10981","DUOGOOD tabs 30'S (Aspirin 75mg & clopidogrel 75mg)",30,"Pharmaceutical"],["A11059","ATORGOOD *10* (Atorvastatin calcium ) tabs 30's",30,"Pharmaceutical"],["T11212","TRIOGOOD 20* 30's(Aspirin , Clopidogrel , Atorvastatin 20mg )",30,"Pharmaceutical"],["A10917","ATORGOOD 20 (Atorvastatin calcium ) tabs 30's",30,"Pharmaceutical"],["M11194","MERONEM 1G INJ",1,"Pharmaceutical"],["S11427","*SPAMOX* (Amoxicillin 60ml) ORAL SUSP 60ML",1,"Pharmaceutical"],["S11181","SPOTCLAV (Co-Amoxiclav) ORAL SUSP *228.5* 100ML",1,"Pharmaceutical"],["A12277","AUGMENTIN ES 642.9MG/5ML 100ML",1,"Pharmaceutical"],["D10927","DIAMISOLE TABS 30'S",30,"Pharmaceutical"],["F12243","FOSMOL 3000MG SACHETS 2`S",2,"Pharmaceutical"],["H10917","HEPAREL ( HEPATITIS IMMUNOGLOBULIN 100IU) 1'S",1,"Pharmaceutical"],["C11209","CO-AMOXICLAV 625mg 10'S (BACTIZED)",10,"Pharmaceutical"],["E11007","EMPAGLIFLOZIN (EMPAGOOD) TABS *10MG* 30'S",30,"Pharmaceutical"],["B11694","BEECLAV 625MG 10'S",10,"Pharmaceutical"],["G11704","GETRYL (GLIMEPIRIDE) *4MG* TABS 20'S",20,"Pharmaceutical"],["V11706","VALUS (ACECLOFENAC) 100MG TABS 10",10,"Pharmaceutical"],["D10960","DEXTRACIN EYE DROP 5ML",1,"Pharmaceutical"],["B11693","BEECLAV 457 SYRUP",1,"Pharmaceutical"],["P12435","PIPERACILLIN- TAZOBACTUM 4.5G INJ",1,"Pharmaceutical"],["C10930","CO-AMOXICLAV 1G 10'S (BACTIZED)",10,"Pharmaceutical"],["R12486","RHINAPHYTO SUSP 100ML",1,"Pharmaceutical"],["B10805","BRINTELLIX 10MG 28'S",28,"Pharmaceutical"],["T10966","T-FINE *TERBINAFINE* 250MG TABS 7's",7,"Pharmaceutical"],["G11656","GLICLAZIDE 80MG (DIAGLUC) 28'S",28,"Pharmaceutical"],["D10996","DIGOXIN 125MG TABS *30's*",30,"Pharmaceutical"],["R11067","REFLECTORS",1,"Pharmaceutical"],["C11936","CARVEDILOL 6.25MG TABS 30'S *FILDILOL*",30,"Pharmaceutical"],["E13214","ENHANCIN 1G 10'S",10,"Pharmaceutical"],["C13220","CANNULA i.v 22G(BLUE) 50's",50,"Pharmaceutical"],["B11253","BACQUIRE INJ 500MG 1'S",1,"Pharmaceutical"],["C11809","CLAVBID 228.5MG SUSP 70ML",1,"Pharmaceutical"],["A11194","AMOXICILLIN DISPERSIBLE DT 250MG 100'S",100,"Pharmaceutical"],["D10919","DALACIN-C 300MG CAPS 10'S",10,"Pharmaceutical"],["L11346","LASIX 40MG TABS 24`S",24,"Pharmaceutical"],["V11347","VASTEREL MR TABS 35MG 20'S",20,"Pharmaceutical"],["A10947","AIRTAL 100MG TABS 20`S",20,"Pharmaceutical"],["A10039","ALDOMET 250MG TABS *100'S*",100,"Pharmaceutical"],["C11121","CLARITINE 10MG TABS 20'S",20,"Pharmaceutical"],["C13551","CELEBREX 200MG CAPS 15'S",15,"Pharmaceutical"],["R11100","RABETO (RABEPRAZOLE) 20MG TABS 10'S",10,"Pharmaceutical"],["P11291","PREGABALIN TABS 150MG 30`S",30,"Pharmaceutical"],["P11662","PETHEROL (PETHIDINE) INJ 50MG/1ML 10`S",10,"Pharmaceutical"],["B11476","BETASERC 8MG TABS 30'S",30,"Pharmaceutical"],["R13553","*RENOVA* PARACETAMOL 125MG SUPPOSITORY 10'S",10,"Pharmaceutical"],["T11101","TACROZ (Tacrolimus) OINT 0.003% 10G",1,"Pharmaceutical"],["M13569","MIDAZOLAM 5MG/ML INJECTION 10'S",10,"Pharmaceutical"],["R11210","RIVOTRIL 2MG TABS 30'S",30,"Pharmaceutical"],["S11127","SLOW SODIUM 600MG ( TARDUS S) *30'S*",30,"Pharmaceutical"],["M13245","MISTDRESS",1,"Pharmaceutical"],["A11683","ALDACTONE 25MG TABS *50'S*",50,"Pharmaceutical"],["C10961","CEFTRIAXONE 1G INJ (FORAX)",1,"Pharmaceutical"],["E12517","ENTROMINA BACILUS 1'S",10,"Pharmaceutical"],["F10970","FLUX DS 250MG/5ML SUSP",1,"Pharmaceutical"],["B12519","BEUFLOX D EYE/EAR DROP",1,"Pharmaceutical"],["L11173","LORIX 60ML 10%",1,"Pharmaceutical"],["C11172","CEFUROXIME SUSP 125MG/5ML 50ML(ZIFORA)",1,"Pharmaceutical"],["U11005","URISTAR SYRUP 100ML",1,"Pharmaceutical"],["F10928","FLUCODENK 50MG",2,"Pharmaceutical"],["M10921","MICAFUNGIN 100MG INJ",1,"Pharmaceutical"],["T11691","TERBINAFINE SPRAY 1% (TERMINUS) 30ML",1,"Pharmaceutical"],["C11701","COSCOF C LINCTUS 100ML",1,"Pharmaceutical"],["M11710","MULTI-WELL SYRUP 220ML",1,"Pharmaceutical"],["F11711","FERTISAB - M TABS 30'S",30,"Pharmaceutical"],["N11713","NUTRISAB SYRUP 200ML",1,"Pharmaceutical"],["S11715","SABFOLIC DHA SOFTGELS CAPS 30'S",30,"Pharmaceutical"],["S11717","SAMPLE VAT",1,"Pharmaceutical"],["F11718","FLUCONAZOLE- CAPS -150MG 10's",10,"Pharmaceutical"],["O11720","ONDEM (ONDANSETRON) MD 4MG 10'S",10,"Pharmaceutical"],["A11716","AMINOSTERILE 8% N-HEPA 500ML",1,"Pharmaceutical"],["O11723","ONDEM (ONDANSETRON) 2ML ORAL SOLUTION 30ML",1,"Pharmaceutical"],["A11724","ADRENALINE BITARTRATE 1MG/ML INJ 10`S",10,"Pharmaceutical"],["E11727","EMPA M TABS 12.5/500MG 14's",14,"Pharmaceutical"],["S11735","SITAMIN 50/500MG TABS 30'S",30,"Pharmaceutical"],["O11736","OMEGA 3 FISH OIL 30'S",30,"Pharmaceutical"],["D12665","DAFRACLAV 228MG SYR 70ML",1,"Pharmaceutical"],["V12741","VAGINORM PESSARIES",1,"Pharmaceutical"],["D10980","DAPAGLIFLOZIN 10MG 30'S (DAPAGOOD)",30,"Pharmaceutical"],["P12780","PODOSAL PAINT 10ML",1,"Pharmaceutical"],["S11027","STOOL CONTAINER",1,"Pharmaceutical"],["P11129","PARABUZZ XTRA 8'S",8,"Pharmaceutical"],["S10982","SPAMOX CAPSULES 250MG 10X10",100,"Pharmaceutical"],["A11037","ADOL DROPS 15ML",1,"Pharmaceutical"],["D11137","DERMOL EMOLLIENT CREAM 50GM",1,"Pharmaceutical"],["N11721","NULOC (Esomeprazole 40mg) tabs 30's",30,"Pharmaceutical"],["E11722","Esomeprazole 20mg *NULOC* tabs 30's",30,"Pharmaceutical"],["L11728","LIQUID PARAFIN *50ML*",1,"Pharmaceutical"],["M11734","MEDISALANT (Salbutamol Inhaler 100mcg)",1,"Pharmaceutical"],["M11737","MAGNESIUM GLYCINATE CAPS *180\"S*",180,"Pharmaceutical"],["C11729","COLISTIN INJECTION",1,"Pharmaceutical"],["M11738","MELATONIN 3MG TABS *60'S",60,"Pharmaceutical"],["M11739","MELATONIN 3MG TABS *60'S*",90,"Pharmaceutical"],["S11742","SPINAL NEEDLE GAUGE 23* INCH 50'S",1,"Pharmaceutical"],["O11743","OSSIFIX TABS 30'S",30,"Pharmaceutical"],["D11744","*DIGESTIN* PANCREATIN 300MG CAPS 30'S",30,"Pharmaceutical"],["A11745","*ALZENA* (ALBENDAZOLE) SUSP 10ML",1,"Pharmaceutical"],["P11746","PULMOCEF 500MG 10S",10,"Pharmaceutical"],["P11747","PULMOCEF 250MG 10S",10,"Pharmaceutical"],["B11748","*BACTOCLAV* AMOXICLAV 625mg *20'S*",20,"Pharmaceutical"],["C11750","CANAZOL V PESSARIES 100MG 6'S",6,"Pharmaceutical"],["E11749","EROSTIN SUSP 60ML",1,"Pharmaceutical"],["R11758","ROSWIN 5 (ROSUVASTATIN 5MG) TABS 10's",10,"Pharmaceutical"],["D11763","DOWTOR 5/80(AMLODIPINE + VALSARTAN) TABS 14'S",14,"Pharmaceutical"],["C10967","CUDO FORTE CAPS 10'S",10,"Pharmaceutical"],["T10953","TRAMADOL 50MG CAPS 100'S",100,"Pharmaceutical"],["A10939","ARIPTAS 15MG (ARIPIPRAZOLE) 30'S",30,"Pharmaceutical"],["A10954","ALLOPURINOL 100MG 28'S",30,"Pharmaceutical"],["C11128","CIDEX SOLUTION 5L",1,"Pharmaceutical"],["I13170","IMMOBIOTIC (ofloxacin & ornidazole) 10's",10,"Pharmaceutical"],["H13177","HAND SANITIZER 500ML",1,"Pharmaceutical"],["B10932","BIN LINER RED 30LTRS",1,"Pharmaceutical"],["H10935","HAND SANITIZER 50L",1,"Pharmaceutical"],["B10955","BIN LINER BLACK 50LTRS",1,"Pharmaceutical"],["B13176","BIN LINER YELLOW 50LTRS",1,"Pharmaceutical"],["N11132","NEBILET PLUS 5/25mg 28`S",28,"Pharmaceutical"],["P10639","PDT DIAGNOSTAR 50'S",50,"Pharmaceutical"],["L11265","LAXULAC(LACTULOSE) 100ML",1,"Pharmaceutical"],["B13060","BISOPROLOL FUMARATE 5MG TABS 28'S",28,"Pharmaceutical"],["T11030","TERBINAFINE 250MG TABS 30'S (TERBIKIM)",30,"Pharmaceutical"],["S12868","SOMAZINA ORAL SOLUTION 10ML SATCHES 6'S",6,"Pharmaceutical"],["D10714","DIPROFOS INJECTION 2s",2,"Pharmaceutical"],["O11236","ONDASETRON TABS 8MG 20'S",20,"Pharmaceutical"],["R10607","RIZACT 10MG TABS 4'S",4,"Pharmaceutical"],["C11199","CALDOBERG",30,"Pharmaceutical"],["P11237","PROCAINE PENICILLIN 2.4MEGA (PPF)",1,"Pharmaceutical"],["R11759","ROSWIN 10 (ROSUVASTATIN 10MG) TABS 10's",10,"Pharmaceutical"],["C11762","CAL ONE D 830 (OSSEIN 830MG + VITAMIN D3) 30'S",30,"Pharmaceutical"],["M11768","MIXTARD *FLEXPEN* 100IU/ML 3ML 5'S",5,"Pharmaceutical"],["C11771","*CEFURIGHT*(CEFUROXIME) SUSP 125MG/5ML 50ML",1,"Pharmaceutical"],["F11774","FERRONA XT(Ferrous ascorbate+folic acid) susp 200ML",1,"Pharmaceutical"],["P11421","POVIDONE 5 LITRS",1,"Pharmaceutical"],["X10990","XYLOCAINE PUMP SPRAY 50ML",1,"Pharmaceutical"],["P9998","PARABUZZ XTRA 8'S",8,"Pharmaceutical"],["A11143","ARICEPT 5MG TABS 28'S",28,"Pharmaceutical"],["C12903","CHLORHEXIDINE (CHLORGEL) 7.1% 35ml",1,"Pharmaceutical"],["C11213","CLOPIXOL - ACUPHASE 100MG/2ML INJECTION 1 AMP",1,"Pharmaceutical"],["M12827","MEBO HERBAL OINTMENT 30GMS",1,"Pharmaceutical"],["T10927","TIOVA INHALER 9MCG",1,"Pharmaceutical"],["S11079","SEMA-Q 0.5MG 1'S",1,"Pharmaceutical"],["C10549","CLOXACILLIN 250MG 100'S",100,"Pharmaceutical"],["A11151","AMOKLAVIN 1.2G 1'S",1,"Pharmaceutical"],["P11448","PEN V 250MG TABS 100'S",100,"Pharmaceutical"],["S12943","SPAMCLOX ORAL SUSP 250MG 60ML",1,"Pharmaceutical"],["L10942","LAWASH INTIMATE WASH 1'S",1,"Pharmaceutical"],["T11462","TODAY'S INTIMATE WASH 1'S",1,"Pharmaceutical"],["D10918","DYNAPAR INJ 5'S",5,"Pharmaceutical"],["C11358","CIPROFLOXACIN EYE/EAR DROP 5ML (BEUFLOX)",1,"Pharmaceutical"],["S11153","SVX INTIMATE WASH 1'S",1,"Pharmaceutical"],["C11029","CAFFEINE CITRATE 10MG/ML INJ 10'S",10,"Pharmaceutical"],["N10781","NIQUITIN CLEAR PATCH 21MG/24HR 7'S",7,"Pharmaceutical"],["C10947","CAFFEINE CITRATE 10MG/ML ORAL SOLUTION 5ML",1,"Pharmaceutical"],["M11053","MITOMYCIN 40MG inj",1,"Pharmaceutical"],["X10949","XENGLU MET 12.5/500MG TABS 14'S",14,"Pharmaceutical"],["D11090","DAPEFY SM 1000MG TABS 28's",28,"Pharmaceutical"],["P10940","PICOLAX SATCHETS 16GM 2'S",2,"Pharmaceutical"],["M10967","MICAFUNGIN 50MG INJ - MICAFUNG PLUS",1,"Pharmaceutical"],["F11038","FLEXISTAR TABS 30'S",30,"Pharmaceutical"],["G11036","GYNOCARE KIT",3,"Pharmaceutical"],["D11097","DAPAGOOD SM 100MG 30'S",30,"Pharmaceutical"],["M10804","MEROPENEM INECTION 1G 1S (MERROBE)",1,"Pharmaceutical"],["E10974","ENCORATE - CHRONO 500MG - TABS 30'S",30,"Pharmaceutical"],["A11055","AMOXICILLIN (CAREMOX)CAPS 500MG 100`S",100,"Pharmaceutical"],["O13193","OPTIPRED EYE DROP",1,"Pharmaceutical"],["F11241","FEBUSTAL-80 (FEBUS) 40MG 30'S",30,"Pharmaceutical"],["S11564","SURDEX 60ML",1,"Pharmaceutical"],["P13095","(PPF)ROCAINE PENICILLIN 4 MEGA",1,"Pharmaceutical"],["L10649","LIVOTA( levoflaxacin )750MG TABS 10's",10,"Pharmaceutical"],["C11186","CIPROFLOXACIN 250MG 100`S GEN",100,"Pharmaceutical"],["C11249","CEPHALEXIN TABS 100`S 250MG",100,"Pharmaceutical"],["V13105","VASOPRIL 10MG 28'S",28,"Pharmaceutical"],["C11613","CURAMOL SUSP 100ML",1,"Pharmaceutical"],["C13106","CURAMOL SUSP 60ML",1,"Pharmaceutical"],["D13107","DAWA CPM SYRUP 60ML",1,"Pharmaceutical"],["T11159","TRAMADOL CAPS 100MG 100'S (TENADOL)",100,"Pharmaceutical"],["S10945","SPOTCLAV TABS 625MG 10'S",10,"Pharmaceutical"],["S11271","SPOTCLAV TABS 375MG 10'S",10,"Pharmaceutical"],["G11569","GENTIAN VIOLET 100ML",1,"Pharmaceutical"],["C11347","CETRIZINE GEN TABS 100'S",100,"Pharmaceutical"],["B13253","BENZHEXOL 5MG 100`S GERENIC",100,"Pharmaceutical"],["F10950","FERROUS SULPHATE 200MG 100'S",100,"Pharmaceutical"],["V13240","VASOPRIL 5MG 100'S",100,"Pharmaceutical"],["D13108","DAWA CPM SYRUP 100ML",1,"Pharmaceutical"],["S11346","SABULIN SYRUP 60ML",1,"Pharmaceutical"],["S10975","SABULIN SYRUP 100ML",1,"Pharmaceutical"],["P10955","PIRITON (ZEDITONE) TABS 100'S",100,"Pharmaceutical"],["A11251","ACYCLOVIR 500MG INJ",1,"Pharmaceutical"],["O11620","ORS SATCHETS 50'S",50,"Pharmaceutical"],["F11077","FENTEX ( PHENYTOIN ) 250MG/ML 1ML 10'S",10,"Pharmaceutical"],["B10833","BECLOFAN TABS 84'S",84,"Pharmaceutical"],["L11111","LACTITOSS 100ML",1,"Pharmaceutical"],["M11159","MEBO SCAR OINTMENT 30GM",1,"Pharmaceutical"],["A11246","ARIMIDEX 1G 28'S",28,"Pharmaceutical"],["V11250","VORICONAZOLE 200MG I.P",1,"Pharmaceutical"],["A11479","AGYCIN TABS 250MG 6'S",6,"Pharmaceutical"],["A11249","AMPHOTERICIN B LIPOSOMAL INJ",1,"Pharmaceutical"],["T10627","TOPARA (PARACETAMOL) I.V 1000MG/100ML",1,"Pharmaceutical"],["A10992","AMINOSIDINE SYRUP 60ML (GABS)",1,"Pharmaceutical"],["C11860","CALMOZ TABS 30's",30,"Pharmaceutical"],["M10998","MAGNESIUM GLYCINATE 22% CAPS 60\"S",60,"Pharmaceutical"],["K10839","KALIMAPLAST TOTO",1,"Pharmaceutical"],["K11476","KALUMAPLAST",1,"Pharmaceutical"],["P11097","PIPERACILLIN- TAZOBACTUM 4.5G INJ (GENERIC)",1,"Pharmaceutical"],["S11164","SKILAX DROPS 30ML",1,"Pharmaceutical"],["E10999","ENTAMAXIN SUSPENSION 60ML",1,"Pharmaceutical"],["S11006","SILVERLIFE TOPICAL SPRAY 100ML",1,"Pharmaceutical"],["P10532","PARADOL(PARACETAMOL)TABS 500MG 100'S",100,"Pharmaceutical"],["V13124","VUMTREX SYRUP 30ML",1,"Pharmaceutical"],["A11115","ALPRIM TABS 100'S",100,"Pharmaceutical"],["F13108","FLAMCHEK MR 10'S",10,"Pharmaceutical"],["V10942","VUMTREX TABS 100'S",100,"Pharmaceutical"],["C11116","CANDISTAT CREAM",1,"Pharmaceutical"],["V11527","VITAMIN D3 INJ (ADULT) 5'S",5,"Pharmaceutical"],["V10966","VITAMIN D3 INJ (PAED) 5'S",5,"Pharmaceutical"],["I11535","INVEGA SUSTENNA INJ 100MG 1'S",1,"Pharmaceutical"],["V11224","VERKET(KETAMINE INJ) 50MG/ML 10ML AMP 5'S",5,"Pharmaceutical"],["H10892","HALOPERIDOL(STEROP) 5MG 1ML AMP 100'S",100,"Pharmaceutical"],["D10971","DEXTROSE 5% 500ML (EUROCAP)",1,"Pharmaceutical"],["E11179","ESOMEPRAZOLE 20MG (ESOLE 20) 30'S",30,"Pharmaceutical"],["D13138","DILUENT C",1,"Pharmaceutical"],["L10896","LYSE 2 FOR 5 PART",1,"Pharmaceutical"],["Y10897","YUCRAN-D SACHETS 5MG 6'S",6,"Pharmaceutical"],["G10943","GENTIAN VIOLET 50ML",1,"Pharmaceutical"],["L11621","LOSARGOOD 50 (LOSARTAN 50MG) 30'S",30,"Pharmaceutical"],["L11049","LOSARGOOD 50-H TABS 30'S",30,"Pharmaceutical"],["A11348","ATENGOOD 50 (ATENOLOL 50MG) TABS 30'S",30,"Pharmaceutical"],["A11577","ATENGOOD 100 (ATENOLOL 100MG) TABS 30'S",30,"Pharmaceutical"],["G10914","GAUZE ROLL 1500GM BESTCARE (HQ)",1,"Pharmaceutical"],["O11155","ORS SATCHETS 100`S",100,"Pharmaceutical"],["R11350","RABEFLUX DSR CAPS 10'S",10,"Pharmaceutical"],["L11191","L MONTUS KID TABS 10'S",10,"Pharmaceutical"],["L11580","L MONTUS TABS 10'S",10,"Pharmaceutical"],["I11157","IBUPROFEN (ZORAFEN) SUSP 60ML",1,"Pharmaceutical"],["F11589","FLAMORYL-S TABS 10'S",10,"Pharmaceutical"],["L11643","LORATIDINE 60ML SYRUP",1,"Pharmaceutical"],["G10959","GLUCOMET - 850MG -TABS 30'S",30,"Pharmaceutical"],["P13119","PROTAMINE SULPHATE 1'S",1,"Pharmaceutical"],["D13297","DICLOFENAC DIRTHYLAMMONIUM (DINAC GEL) 20GM",1,"Pharmaceutical"],["A11599","ACTIVATED CHARCOL 100S",1,"Pharmaceutical"],["T11031","TRU-TRUPAN (PANTOPRAZOLE) 40IV INJECTION 1'S",1,"Pharmaceutical"],["E10953","EPILIM CHRONO 200MG 100'S",100,"Pharmaceutical"],["A11588","ANGILOCK PLUS 50/12.5 30'S",30,"Pharmaceutical"],["E11320","EROSTIN ( 20MG )TABS 10`S",10,"Pharmaceutical"],["D11361","DICLON EYE DROPS 5ML",1,"Pharmaceutical"],["P10990","PROTAS(ESOMEPRAZOLE) INJECTION 40MG",1,"Pharmaceutical"],["S11009","STERISEPT(GLUTARALDEHYDE 2%)",1,"Pharmaceutical"],["D10991","DIAMICRON MR 60MG TABS 30s",30,"Pharmaceutical"],["E11328","ESOSE (esomeprazole)40MG TABS *30`S*",30,"Pharmaceutical"],["T13291","TUMIVONO TABS 20MG 14'S",14,"Pharmaceutical"],["S11020","STERON (NORETHISTERONE 5MG) 100'S",100,"Pharmaceutical"],["F10941","FORMONIDE 400 INHALER 1'S",1,"Pharmaceutical"],["L11164","LINAGLIPTIN (LINITA) 5MG TABS 30''S",30,"Pharmaceutical"],["L10951","LORATIDINE 10MG (LORVIC) TABS 30'S",30,"Pharmaceutical"],["D11667","DERMAZINE(SILVER SULFADIAZINE) CREAM 250G",1,"Pharmaceutical"],["A10977","ACYCLOVIR TABS 400MG 10`S",10,"Pharmaceutical"],["F11675","free cups",1,"Pharmaceutical"],["P11021","PROSTAFLO-F TABS",30,"Pharmaceutical"],["B13141","BIOFLOR 250MG 10'S",10,"Pharmaceutical"],["E10127","ESSVIT TABS 10'S",10,"Pharmaceutical"],["I10978","IBUPROFEN (TRIOFEN) SUSP 60ML",1,"Pharmaceutical"],["C11604","CEPROLEN eye/ear DROPS 5ml",1,"Pharmaceutical"],["T10998","TRANEXAMIC INJ 500MG 4'S (TEXAKIND)",4,"Pharmaceutical"],["C11025","CEFADROXIL 125MG/5ML SYRUP (C-DROX) 100ML",1,"Pharmaceutical"],["L11769","LEVOFREE (LEVOCETRIZINE) ND TABS 10's",10,"Pharmaceutical"],["D11770","DIPROSON CREAM 15G",1,"Pharmaceutical"],["C11773","CARVEDILOL 6.25MG TABS 28'S *CARDOZ*",28,"Pharmaceutical"],["A11775","ADALAT LA 30MG TABS 30'S",30,"Pharmaceutical"],["M11776","MYOFLAX GEL 20G (VOLINI) GN",1,"Pharmaceutical"],["T11777","TALVISTA (TADALAFIL) 20MG 4'S",4,"Pharmaceutical"],["M11784","MULTIBIONTA -M CAPS 30'S",30,"Pharmaceutical"],["A11779","ASPARIL EXPECTORANT 60ML",1,"Pharmaceutical"],["F11780","FLAGIN-D (METRO+DILOXANIDE) SUSP 100ML",1,"Pharmaceutical"],["F11783","FLAGIN-*D2* (METRO+DILOXANIDE+DICYCLOMINE) SUSP 100ML",1,"Pharmaceutical"],["B11785","BLOOD PRESSURE MONITOR",1,"Pharmaceutical"],["N10938","NEXIUM 40MG TABS 28`S",1,"Pharmaceutical"],["P11247","PROMETHAZINE 25MG 100`S",100,"Pharmaceutical"],["O10551","ONDASETRON TABS 4MG 10`s",10,"Pharmaceutical"],["C0007","CYTOCLAV 228.5mg DT",10,"Pharmaceutical"],["C0008","CYTOCLAV 457 Dry srup",1,"Pharmaceutical"],["C0009","CYTOCLAV 457 DT",10,"Pharmaceutical"],["C0010","CYTOMOX 250 DT",10,"Pharmaceutical"],["D0001","DAZEL KIT",3,"Pharmaceutical"],["D0007","DOLOXIA PLUS 10`s",10,"Pharmaceutical"],["E0004","ETOFLAM 90MG 10`S",10,"Pharmaceutical"],["P11329","PROTAS 40 TABS (ESOMEPRAZOLE) 30`S",30,"Pharmaceutical"],["A10278","AMLODIPINE TABS (AMLODAWA)5MG 30`S",30,"Pharmaceutical"],["B11409","BENACOFF PAEDTRIATIC 100ML",1,"Pharmaceutical"],["D12998","DEXTROSE IN NORMAL SALINE 500ML",1,"Pharmaceutical"],["B11606","BECLOMIN OINTMENT 15GM",1,"Pharmaceutical"],["F10533","FRUSEMIDE TAB`S 100`S",100,"Pharmaceutical"],["N10437","NORMAL SALINE EUROCAP 500ML",1,"Pharmaceutical"],["D13141","DIALYSERS H FLUX H21 CHENGDU",1,"Pharmaceutical"],["211480","SYRINGES 2CC WITH NEEDLES 100`S",100,"Pharmaceutical"],["C11692","CREPE BANDAGE 6`` 1` S (MINIMUM 12)",1,"Pharmaceutical"],["S11474","ASTHALIN INHALER 200D",1,"Pharmaceutical"],["D13142","HIGH FLUX DIALYSERS 1.9M2",1,"Pharmaceutical"],["W9999","WOUND DRESSING 10*25 ALBAN",1,"Pharmaceutical"],["P10964","POLYGLACTIN SUTURES 2/0 RB",1,"Pharmaceutical"],["111697","SYRINGES 10CC WITH NEEDLES 100`S",100,"Pharmaceutical"],["P10422","POLYGLACTIN SUTURES 2/0 RC",1,"Pharmaceutical"],["I12089","IROVEL H 30S",30,"Pharmaceutical"],["E10961","ENO ANTACID TABS 100`S",100,"Pharmaceutical"],["L11288","LAMISIL 1% CREAM 10G",1,"Pharmaceutical"],["E11034","ESOMOD 20MG 30S",30,"Pharmaceutical"],["O12837","OMNIPAQUE 350MG/ML 100ML *10S",10,"Pharmaceutical"],["L12826","LEVEMIR FLEXPEN 100U/ML 3ML 5's",5,"Pharmaceutical"],["B9999","BECOACTIN SYRUP 200ML",1,"Pharmaceutical"],["B0001","BONNISAN SUSPENSION 120ML",1,"Pharmaceutical"],["A10725","APPLIFT C SUSP 100ML",1,"Pharmaceutical"],["S11363","SEVEN SEAS CLO LIQUID 100ML",1,"Pharmaceutical"],["A10972","ASTYMIN LIQUID 200ML",1,"Pharmaceutical"],["M11471","MALEGRA ORAL JELLY 7 POUCH",1,"Pharmaceutical"],["C11533","CYPON SUSP 100ML",1,"Pharmaceutical"],["A11766","APETAMIN SYRUP 200ML",1,"Pharmaceutical"],["N11547","NUTRIVITA SYRUP 200ML",1,"Pharmaceutical"],["L10696","LACTULOSE 200ML",1,"Pharmaceutical"],["V11006","VITANORM SYRUP 100ML",1,"Pharmaceutical"],["V12188","VITANORM SYRUP 200ML",1,"Pharmaceutical"],["G11024","GYPON SYRUP 100ML",1,"Pharmaceutical"],["P11791","PANADOL EXTRA OPTIZORB 100'S",100,"Pharmaceutical"],["V11766","VITALIPIDS N ADULT (AMINOACIDS) 10'S",10,"Pharmaceutical"],["F11283","FEVIT-B SYRUP",1,"Pharmaceutical"],["S10991","SUPERPOWER CAPS 30'S",30,"Pharmaceutical"],["B0002","BYOFER 200ML",1,"Pharmaceutical"],["L0003","LORATIN FAST 100`S",100,"Pharmaceutical"],["Z0004","ZULU MR 20`S",20,"Pharmaceutical"],["E13090","ERYTHROMYCIN 100ML SUSP",1,"Pharmaceutical"],["P10240","POSTINOR 2 TABLETS ORIGINAL",2,"Pharmaceutical"],["C10590","CALPOL INFANT SUSP 100ML",1,"Pharmaceutical"],["E11640","EPHEDRINE NASAL DROPS PAED 10ML",1,"Pharmaceutical"],["L10276","LONART TABS 24`S",24,"Pharmaceutical"],["C13088","CEFUROXIME INJECTION 750MG",1,"Pharmaceutical"],["S11408","SCOTTS EMULSION REGULAR 100ML",1,"Pharmaceutical"],["A10605","ASTAT 20MG TABLETS 30`S",30,"Pharmaceutical"],["E11283","ENTAMAXIN SUSPENSION 100ML",1,"Pharmaceutical"],["I10923","IFAS TABLETS 30`S",30,"Pharmaceutical"],["E10920","ENTAMAXIN CAPS 30`S",30,"Pharmaceutical"],["G10930","GLUCOMET 850MG",56,"Pharmaceutical"],["V9999","VIDOL 6.25 TABS 28`S",28,"Pharmaceutical"],["L11628","LOSARTAS 50MG",50,"Pharmaceutical"],["E10436","EPHEDRINE 30MG/ML AMP INJ 10`S",10,"Pharmaceutical"],["M13061","MELCAM 15MG TABS 50'S",50,"Pharmaceutical"],["T10981","TAMEPYN TABLETS 20`S",20,"Pharmaceutical"],["F11392","FOLIC ACID 5MG TABS 100`S(ZAIN)",100,"Pharmaceutical"],["V11627","VIDOL 12.5MG TABS 28`S",28,"Pharmaceutical"],["D13059","DOMPERIDONE TABS 100`S",100,"Pharmaceutical"],["M9999","MELCAM 7.5MG TABS 100'S",100,"Pharmaceutical"],["G10586","GRISEOFULVIN 125MG TABS 100`S",100,"Pharmaceutical"],["B13066","I.V CANNULA 22G(BLUE) 100'S",100,"Pharmaceutical"],["A11398","ASPA SWEETS 150`S",150,"Pharmaceutical"],["Z10938","ZINC SULPHATE TABS 100'S",100,"Pharmaceutical"],["Z11295","ZINC SULPHATE 100ML(DUOZINC)",1,"Pharmaceutical"],["A10486","AZITHROMYCIN SUSP 15ML",1,"Pharmaceutical"],["S11420","SITAGLIPTIN 50MG 28`S",28,"Pharmaceutical"],["A11421","AVASTATIN TABLETS 10MG",30,"Pharmaceutical"],["T11476","TRES ORIX FORTE 100ML SYRUP",1,"Pharmaceutical"],["M11709","MICLOCIN CREAM 15GM",1,"Pharmaceutical"],["D10686","DIGOXIN 250MG TABS 100'S",100,"Pharmaceutical"],["S11185","SURGICAL STERILE GLOVES 7 PAIRS",1,"Pharmaceutical"],["S12467","SURGICAL STERILE GLOVES 8 PAIRS",1,"Pharmaceutical"],["V11126","VITAHEALTH COD LIVER OIL 100ML",1,"Pharmaceutical"],["F11731","FIELD SOLUTION B",1,"Pharmaceutical"],["C11030","CHLORODIN GEL 20GM(CHLORHEXEDINE 7.1%)",1,"Pharmaceutical"],["U11354","URINALYSIS STRIPS",1,"Pharmaceutical"],["M11730","MICROSCOPE MACHINE",1,"Pharmaceutical"],["V11752","VICRYL 2 RB",1,"Pharmaceutical"],["S12904","SALMONELLA AG STRIPS 25'S",25,"Pharmaceutical"],["W12962","widal reagent",1,"Pharmaceutical"],["B11401","brucela reagent",1,"Pharmaceutical"],["M11402","microscope slides(froasted)",1,"Pharmaceutical"],["M12906","microscope slides(plain)",1,"Pharmaceutical"],["A10784","ABO REAGENT",1,"Pharmaceutical"],["P10991","polygractin 3/0",1,"Pharmaceutical"],["R10555","RF REAGENT",1,"Pharmaceutical"],["H11237","HIV TEST STRIPS",100,"Pharmaceutical"],["S10925","SYPHILIS (VDRL) STRIPS 50'S",50,"Pharmaceutical"],["F11494","FAECAL OCCULT BLOOD 25S",25,"Pharmaceutical"],["R10938","ROTA ADENO VIRUS",1,"Pharmaceutical"],["Y11150","YELLOW TIP",1,"Pharmaceutical"],["R11233","BLOOD COLLECTION( RED )CLOT ACTIVATOR 100'S",1,"Pharmaceutical"],["G11070","BLOOD COLLECTION (GREEN) LITHIUM HEPARIN TUBES 100'S",1,"Pharmaceutical"],["S11608","FIELD STAIN A",1,"Pharmaceutical"],["P10915","PIPPETTE DROPPER",100,"Pharmaceutical"],["R11121","RED TOPS (WITH CLOT ACTIVATOR)",1,"Pharmaceutical"],["Y11141","BLOOD COLLECTION (YELLOW )GEL/CLOT ACTIVATOR 100'S",1,"Pharmaceutical"],["P11576","PAED URINE COLLECTORS",1,"Pharmaceutical"],["G11577","GYPSONA ROLLS",1,"Pharmaceutical"],["N11579","NITRITE GLOVES",1,"Pharmaceutical"],["S11144","SKIN TRACTION ADULT",1,"Pharmaceutical"],["A11255","ASOT REAGENT",1,"Pharmaceutical"],["F0001","FLONA NASAL SPRAY",1,"Pharmaceutical"],["A10498","AMLOZEST 5MG TABS 30`S",30,"Pharmaceutical"],["C13282","CARDACE 5MG TABS 28`S",28,"Pharmaceutical"],["T11347","TELMI 80 AM TABS 28`S",28,"Pharmaceutical"],["T10528","TELMI 40AM 28`S",28,"Pharmaceutical"],["T10578","TREVIAMET 50/1000MG TABS 35S",35,"Pharmaceutical"],["T11611","TELMI 80H TABS 28`S",28,"Pharmaceutical"],["T11813","TELMI 40H TABS 28`S",28,"Pharmaceutical"],["G11046","GLUCOPHAGE 500MG TABS 90`S",90,"Pharmaceutical"],["D13122","DIAMICRON MR 60MG TABS 30`S",30,"Pharmaceutical"],["C11683","COVERAM 10/10 TABS 30`S",30,"Pharmaceutical"],["C11454","CONCOR 5MG TABS 30`S",30,"Pharmaceutical"],["A10957","AMARYL TABS 2 MG 30`S",30,"Pharmaceutical"],["G11462","GALVUS MET 50/850MG TABS 60'S",60,"Pharmaceutical"],["C11455","COVERAM 5/5MG TABS 30`S",30,"Pharmaceutical"],["A11684","AMARYL TABS 4 MG 30`S",30,"Pharmaceutical"],["D11463","DIAMICRON MR 60MG TABS 60`S",60,"Pharmaceutical"],["M13168","METFORMIN 500MG TABS 100`S",100,"Pharmaceutical"],["G10989","GALVUS MET 50/1000MG TABS 60`S",60,"Pharmaceutical"],["Y11558","YESCORT 6MG TABS 30`S",30,"Pharmaceutical"],["N13402","NOGLUC 5MG TABS 112`S",112,"Pharmaceutical"],["G11950","GLUCOPHAGE 850MG TABS 60`S",60,"Pharmaceutical"],["A11794","AVASTATIN 20MG TABS 28`S",28,"Pharmaceutical"],["M11029","MICARDIS 40mg 28`s",28,"Pharmaceutical"],["J12202","JARDIANCE 25mg 30`s",30,"Pharmaceutical"],["M11020","METFORMIN DENK 500MG TABS 100`S",100,"Pharmaceutical"],["M11175","METFORMIN DENK 500MG TABS 30`S",30,"Pharmaceutical"],["G11981","GLUCOPHAGE 500MG TABS 50`S",50,"Pharmaceutical"],["L11043","LIPITOR 80MG 30`S TABS",30,"Pharmaceutical"],["E11823","EMPIGET 10MG TABS 14`S",14,"Pharmaceutical"],["G10950","GLUCOMET N TABS 28`S",28,"Pharmaceutical"],["G11023","GALVUS MET 50/500MG TABS 30`S",30,"Pharmaceutical"],["G11006","GLUCOPHAGE XR 500MG TABS 30`S",30,"Pharmaceutical"],["E12178","EXFORGE HCT 5MG/160MG TABS 28`S",28,"Pharmaceutical"],["L11068","LINAGLIPTIN (LINITA) 5MG TABS 30'S",30,"Pharmaceutical"],["C12328","COEMPAKEN 5/1000 28'S",28,"Pharmaceutical"],["T10954","TRAJENTA 5MG TABS 30`S",30,"Pharmaceutical"],["J12201","JARDIANCE 10mg 30`s",30,"Pharmaceutical"],["M12224","METFORMIN DENK 850 TABS 120`S",120,"Pharmaceutical"],["D10655","DIAMICRON 30MG TABS 30`S",30,"Pharmaceutical"],["H10552","HUMALOG KWIKPEN 3ML",1,"Pharmaceutical"],["N12393","NOGLUC TABS 28'S",28,"Pharmaceutical"],["D10914","DIABETONE TABS 30'S",30,"Pharmaceutical"],["S10918","SITAMIN 50/1000MG TABS 30'S",30,"Pharmaceutical"],["N12198","NOVAMIX PENFIL 100IU/ML 3ML 5`S",5,"Pharmaceutical"],["G12207","GALVUS MET 50/1000MG TABS 30`S",30,"Pharmaceutical"],["G10465","GLUCOWELL MET 50/850MG TABS 28`S",28,"Pharmaceutical"],["E12223","EMPIGET 25MG TABS 14`S",14,"Pharmaceutical"],["D10964","DIURIDE 10MG TABS",20,"Pharmaceutical"],["A12359","AVEZA 20MG TABS 30'S",30,"Pharmaceutical"],["E10977","EMPAKEN 10",14,"Pharmaceutical"],["G10966","GLIMEPIRIDE - GETRYL *2MG* TABS 20'S",20,"Pharmaceutical"],["M11105","METFORMIN DENK 1000MG TABS 30`S",30,"Pharmaceutical"],["C11131","COEMPAKEN 5/500MG TABS 28'S",28,"Pharmaceutical"],["Q10950","QSITA M TABS 50/1000MG 10'S",10,"Pharmaceutical"],["G11665","GYNOLUT-N 30'S",30,"Pharmaceutical"],["O11022","OZICLIDE MR 60MG TABS 30'S",30,"Pharmaceutical"],["E12633","EMPA-Q 25MG TABS 20'S",20,"Pharmaceutical"],["L10693","LIPIGET 20MG TABS 10'S",10,"Pharmaceutical"],["M12736","MEDZOL - METRONIDAZOLE I.V 100ML",1,"Pharmaceutical"],["D11133","DAPAGLIFLOZIN 5MG 30'S (DAPAGOOD)",30,"Pharmaceutical"],["G11385","GALVUS MET 50/850MG TABS 30'S'S",30,"Pharmaceutical"],["R10538","ROZAVEL 20MG TABS 30`S",30,"Pharmaceutical"],["Q12816","QSITA M TABS 50/500MG 10'S",10,"Pharmaceutical"],["G11372","GLYMPA 10/5 TABS 30'S",30,"Pharmaceutical"],["X11206","XENGLU MET 12.5/1000MG TABS 14'S",14,"Pharmaceutical"],["A10975","AMOCLAVIN 1G 10'S",10,"Pharmaceutical"],["F11118","FORMONIDE 200 INHALER 1'S",1,"Pharmaceutical"],["F10334","FLUCLOXACILIN 250MG 100'S",100,"Pharmaceutical"],["G11355","GALVUS (VILDAGLIPTIN) 50MG 28'S",28,"Pharmaceutical"],["S11231","SUKARMIN(METFORMIN)500 100S",100,"Pharmaceutical"],["N11126","NIDOZOX 500MG TABS 6'S",6,"Pharmaceutical"],["A0002","ARTEQUICK TABS",4,"Pharmaceutical"],["A0003","ARTESUN 120MG inj 5`s",5,"Pharmaceutical"],["C0005","CO-ARINATE ADULT 3`S",3,"Pharmaceutical"],["L10273","LONART DS TABS 6'S",6,"Pharmaceutical"],["S11574","SHAL`ARTEM TABS 24`S",24,"Pharmaceutical"],["M12250","MALAFIN TABS 30`S",30,"Pharmaceutical"],["A11056","ARTEMETHER (COFANART) SUSP 60ML",1,"Pharmaceutical"],["A11962","ARTEMETHER -LUMEFANTRINE (GEN)",24,"Pharmaceutical"],["F10658","FANLAR 3`S*25",3,"Pharmaceutical"],["M12167","MALANIL 125MG PAED 12`S",12,"Pharmaceutical"],["M11154","MALANIL 62.5MG PAED 12`S",12,"Pharmaceutical"],["M11155","MALANIL 250MG TABS 12`S",12,"Pharmaceutical"],["M10996","MEPHAQUIN MEFLOQUINE 250MG TABLETS",6,"Pharmaceutical"],["M10674","MALARATE TABS 24'S",24,"Pharmaceutical"],["E11012","EBASTINE 20MG (HISTY) 10'S",10,"Pharmaceutical"],["A11067","advenza 30s",30,"Pharmaceutical"],["E11063","*E-ZOLE* ESOMEPRAZOLE 40MG 30'S",30,"Pharmaceutical"],["C10304","CO-ARINATE JUNIOR 100MG TABS 3`S",3,"Pharmaceutical"],["D10657","DAFRACLAV 457MG SYR 70ML",1,"Pharmaceutical"],["M12372","MEURI 150/30MCG TABS 28'S",28,"Pharmaceutical"],["M13433","METRONIDAZOLE I.V 100ML *TROZ*",1,"Pharmaceutical"],["E11008","ENHANCIN 625MG 10'S",10,"Pharmaceutical"],["N11705","NEXPOL (Ibuprofen + paracetamol) susp 100ml",1,"Pharmaceutical"],["M11250","MALAREM 20/120 TABS 24'S",24,"Pharmaceutical"],["F10998","FREE SIGNAGES",1,"Pharmaceutical"],["A11061","*ARGOLIN* CARBEGOLIN 0.5MG 4'S",4,"Pharmaceutical"],["T11679","*TRENAXA* TRANEXAMIC TABS 500MG 30'S",30,"Pharmaceutical"],["X11684","XPEN-BENZYL PENICILLIN 2.4MEGA",1,"Pharmaceutical"],["N9998","NEBZMART 2.5ML( SALBUTAMOL) S",10,"Pharmaceutical"],["N10984","NEBZMART 2.5ML( SALBUTAMOL) SI",10,"Pharmaceutical"],["H10946","HYDROXYCHLOROQUINE 200MG 30'S (RECONIL)",30,"Pharmaceutical"],["F11712","FERTISAB - *F* TABS 30'S",30,"Pharmaceutical"],["U11719","UNITEM (Artemether & Lumefantrine) TABS 24`S AL",24,"Pharmaceutical"],["J11725","JOINTFLEX PROJOINT 30'S",30,"Pharmaceutical"],["P10743","P-ALAXIN SYRUP",1,"Pharmaceutical"],["L11279","LOPEZ *LOPERAMIDE*CAPS 6`S",6,"Pharmaceutical"],["L11726","LUM-ARTEM 15/90MG/5ML DPS 60ML",1,"Pharmaceutical"],["M11740","MELATONIN 5MG TABS *60'S*",60,"Pharmaceutical"],["S11741","SPINAL NEEDLE GAUGE 21 INCH 50'S",1,"Pharmaceutical"],["B11188","BIN LINER BLACK 30LTRS",1,"Pharmaceutical"],["V9998","VITAMIN B COMPLEX TABS 100'S",100,"Pharmaceutical"],["V11232","VITAMIN B COMPLEX TABS 100'S",100,"Pharmaceutical"],["D10976","DESMOPRESSIN 0.2MG TABS 30'S",30,"Pharmaceutical"],["T11053","TUMIFLO(PRUCALOPRIDE)2MG TABS 30'S",30,"Pharmaceutical"],["E10931","EZETIMIBE TABLETS 10MG",28,"Pharmaceutical"],["E10971","EMPAGLIFLOZIN (EMPAGOOD) TABS 25MG 30'S",30,"Pharmaceutical"],["R11760","ROSWIN 20 (ROSUVASTATIN 20MG) TABS 10's",10,"Pharmaceutical"],["R10923","RIFAKEM 550MG (RIFAXIMIN) TABLETS 10'S",10,"Pharmaceutical"],["B10921","BIOGAIA PROCTECTIS DROPS IMMUNE BOOST D3 5ML",1,"Pharmaceutical"],["C10939","CO-ARTESIANE SYRUP 120ML",1,"Pharmaceutical"],["O11063","OLIGOCARE FORTE 20'S",20,"Pharmaceutical"],["D11185","DEXPURE 10MG TABS 30'S",30,"Pharmaceutical"],["C10981","CARBOSEN (SODIUM BICARBONATE) 1000MG TABS 100'S",100,"Pharmaceutical"],["A11104","ARTEMETHER -LUMEFANTRINE 12'S",12,"Pharmaceutical"],["A11193","ATRACURIUM 10MG/ML (ATRAKEN)",5,"Pharmaceutical"],["H10933","HALOPERIDOL(STEROP) 5MG 1ML AMP 1'S",1,"Pharmaceutical"],["F11610","FANSIDAR SYRUP",1,"Pharmaceutical"],["D11245","DICLOFENAC 100MG TABS 100'S (NELAC)",100,"Pharmaceutical"],["C11603","COMBISAF (AZITH/FLUCO/SECN) TABS 4'S",4,"Pharmaceutical"],["D11313","DAPROFEN SYRUP 100ML",1,"Pharmaceutical"],["F10965","FRESHA MOUTHWASH",1,"Pharmaceutical"],["L11345","LAEFIN TABS 2'S",2,"Pharmaceutical"],["T11003","TELMISARTAN 40MG 30'S (TELGOOD)",30,"Pharmaceutical"],["C13245","COTRICEL (CO-TRIMOXAZOLE ) susp 100ML",1,"Pharmaceutical"],["A11499","ALZOLAM 0.25MG TABS 100'S",100,"Pharmaceutical"],["L11238","LONART TABLETS 12s",12,"Pharmaceutical"],["R10981","RIVAMOX 250MG SUSP 100ML",1,"Pharmaceutical"],["G12999","GLYOLET (GLYCOPYRROLATE) INJ 0.2MG/ML 1ML 10'S",10,"Pharmaceutical"],["A13000","AGYCIN SUSPENSION",1,"Pharmaceutical"],["O11135","OVACARE FORTE",1,"Pharmaceutical"],["D11293","DICONAZOLE 200MG 100'S",100,"Pharmaceutical"],["M11252","MONODOSE 3G SACHETS 1'S",1,"Pharmaceutical"],["A11260","ARTEMETHER INJECTION 40MG",1,"Pharmaceutical"],["F10929","FUCLEAR (TERBINAFINE)TABS 250MG 30'S",30,"Pharmaceutical"],["S10944","SPOTCLAV TABS 1000MG 10'S",10,"Pharmaceutical"],["E11645","ENERVIT SYRUP 60MLS",1,"Pharmaceutical"],["O13290","OROFER SUSP 100ML",1,"Pharmaceutical"],["I11598","IMAVIR 5G EYE OINTMENT",1,"Pharmaceutical"],["E11898","EPNONE 50MG (EPLERENONE )TABS 30`S",30,"Pharmaceutical"],["D11165","DERMAZINE(SILVER SULFADIAZINE) CREAM 15G",1,"Pharmaceutical"],["E11369","ENERVIT SYRUP 100MLS",1,"Pharmaceutical"],["P13317","PROPOFOL INJ 1% 20ML (SEDATOL) 1'S",1,"Pharmaceutical"],["D11602","DERMAZINE(SILVER SULFADIAZINE) CREAM 50G",1,"Pharmaceutical"],["H11687","HIGH FLUX DIALYSERS 2.1 M2",1,"Pharmaceutical"],["A11778","ASPARIL EXPECTORANT 100ML",1,"Pharmaceutical"],["E0003","ETOFLAM 120MG 10`S",10,"Pharmaceutical"],["D0006","DOLOXIA 90MG TABS 10`s",10,"Pharmaceutical"],["C11250","COMBIVENT NEBULIZING SOLUTION 20`S",20,"Pharmaceutical"],["M10915","MONTELUKAST 10MG TABS 30`S (MONTEY)",10,"Pharmaceutical"],["L11631","LETROZOLE 2.5MG TABS 30`S",30,"Pharmaceutical"],["A10588","ALUGEL SUSP 100ML",1,"Pharmaceutical"],["N11004","NOSFREE SALINE NASAL DROPS",1,"Pharmaceutical"],["E9999","ELASTOPLAST 100`S",100,"Pharmaceutical"],["E10424","ENARIL 5MG",100,"Pharmaceutical"],["C11423","CARDISPRIN 75MGTABS 28`S",28,"Pharmaceutical"],["A11365","ACNESOL CREAM 25GM",1,"Pharmaceutical"],["T10926","TOBRADEX DROPS 5ML",1,"Pharmaceutical"],["T10259","TRUST STUDDED 24`S",24,"Pharmaceutical"],["T11373","TRICOHIST 60ML",60,"Pharmaceutical"],["T13049","TRICOHIST EXPECTORANT 100ML",100,"Pharmaceutical"],["G11289","GRISEOFULVIN 250MG TABS 100`S",100,"Pharmaceutical"],["A13042","ASCOFF EXPECTORANT 60ML",1,"Pharmaceutical"],["G11288","GRISEOFULVIN 500MG TABS 100`S",100,"Pharmaceutical"],["N13071","NEXIUM 20MG TABS 14`S",14,"Pharmaceutical"],["H11648","HYDROCHLOROTHIAZIDE 25MG 100`S *GN*",100,"Pharmaceutical"],["E10190","EMPIGET M 5/500MG 14`S",14,"Pharmaceutical"],["L11422","LABETALOL 100MG TABLETS 56`S",56,"Pharmaceutical"],["A13264","ATENOL 50MG TABS 28`S",28,"Pharmaceutical"],["W11017","WAXOFF 10ML",1,"Pharmaceutical"],["O10542","OTRIVIN 0.05% PAEDRIATIC DROPS",1,"Pharmaceutical"],["U10467","UNIBROL 250MG TABS 24`S",24,"Pharmaceutical"],["E13436","ELOCOM CREAM 15GM",1,"Pharmaceutical"],["O11839","OTRIVIN 0.10% 15ML ADULT",1,"Pharmaceutical"],["L12174","LUMIGAN 0.01% EYE DROP 30ML",1,"Pharmaceutical"],["A10722","AZOPT EYE DROPS 5ML",1,"Pharmaceutical"],["E11830","ENSURE NUTRI.VANILLA PWD 100GM",1,"Pharmaceutical"],["P13465","PRIMOLUT N TABS 5MG 30`S",30,"Pharmaceutical"],["V11443","VARINIL 5MG TABS 28`S",28,"Pharmaceutical"],["T11869","TADIFA 20MG TABS 4`S",4,"Pharmaceutical"],["A12017","AMLOZAAR TABS 30`S",30,"Pharmaceutical"],["X11043","XEFLERON EYE DROPS",1,"Pharmaceutical"],["I11568","INSTASOOTH DROPS",1,"Pharmaceutical"],["Y11034","YASMIN TABS 30MC 21`S",21,"Pharmaceutical"],["I12079","IBUMEX SYRUP 100ML",1,"Pharmaceutical"],["M10939","MAXITROL EYE OINTMENT",1,"Pharmaceutical"],["O10917","OTOREX DROPS",1,"Pharmaceutical"],["T10974","TRAVATAN EYE DROPS 2.5ML",1,"Pharmaceutical"],["T10978","TEARS NATURALE II",1,"Pharmaceutical"],["C10991","CIPROGLAX EYE DROPS 5ML",1,"Pharmaceutical"],["C10649","CIPROGLAX-D EYE DROPS 5ML",1,"Pharmaceutical"],["Y11537","YANKAUER SUCTION",50,"Pharmaceutical"],["A10988","AVAMYS NASAL SPRAY 27.5mcg",1,"Pharmaceutical"],["O10995","OPTIVE EYE DROPS 10ML",1,"Pharmaceutical"],["R12110","REFRESH TEARS",1,"Pharmaceutical"],["E11004","EXOCIN EYE DROPS 5ML",1,"Pharmaceutical"],["P11005","PRED-FORTE EYE DROPS 5ML",1,"Pharmaceutical"],["F12117","FML-NEO EYE DROPS 5ML",1,"Pharmaceutical"],["A10989","AZARGA EYE DROPS 5ML",1,"Pharmaceutical"],["H10528","HYLOCOMOD EYE DROPS 10ML",1,"Pharmaceutical"],["P12112","PATANOL 0.1% w/v EYE DROP",1,"Pharmaceutical"],["V10648","VIGAMOX 5MG/5ML EYE DROP",1,"Pharmaceutical"],["R10720","RELESTAT EYE DROP",1,"Pharmaceutical"],["A12169","ACULAR 0.5% w/v",1,"Pharmaceutical"],["N12121","NASOSAL DROPS 10ML",1,"Pharmaceutical"],["F11033","FORALIN 100MCG INHALER 120DOSES",1,"Pharmaceutical"],["N11084","NEVANAC EYE DROPS 5ML",1,"Pharmaceutical"],["S10949","SKILAX DROPS 15ML",1,"Pharmaceutical"],["O10493","OPTIVE PLUS EYE DROPS 10ML",1,"Pharmaceutical"],["S12351","SOFTDROPS EYE DROPS 10ML",1,"Pharmaceutical"],["S11047","SINOMARIN NOSE CARE ADULT 125ML",1,"Pharmaceutical"],["T11206","TML EYE DROPS 5ML",1,"Pharmaceutical"],["N10470","NASONEX NASAL SPRAY",1,"Pharmaceutical"],["A10952","ATROPINE EYE DROPS 1% 5ML",1,"Pharmaceutical"],["M10462","MEDI-KEEL THROAT LOZENGES 16`S",16,"Pharmaceutical"],["B11576","BRIMOCHEK-T EYE DROPS 5ML",1,"Pharmaceutical"],["M10918","MOMATE AZ NASAL SPRAY",1,"Pharmaceutical"],["N12216","NATAMEX EYE DROPS 5ML",1,"Pharmaceutical"],["Z10967","ZINK DT (zinc sulphate dispersible) 100's",100,"Pharmaceutical"],["F11644","FRICKS HERBAL LOZENGE-ORANGE 72'S",72,"Pharmaceutical"],["A11580","ALERCHEK 0.1% EYE DROPS 5ML",1,"Pharmaceutical"],["A10514","ABIDEC DROPS 25ML",1,"Pharmaceutical"],["L12427","LOTEX OPTHALMIC SUSP 5ML",1,"Pharmaceutical"],["S10950","SYSTANE LUBRICATING EYE DROPS",1,"Pharmaceutical"],["X12449","XYLOLIN PAED.NASAL SPRAY",1,"Pharmaceutical"],["S10984","SURGICAL STERILE GLOVES 6.5 PAIRS",50,"Pharmaceutical"],["S10985","SURGICAL STERILE GLOVES 6.5 PAIRS",50,"Pharmaceutical"],["A11064","ALLERGO COMOD DROPS",1,"Pharmaceutical"],["O11190","OLOPAT EYE DROP 0.1%",1,"Pharmaceutical"],["L10926","LUBTEAR 10ML",1,"Pharmaceutical"],["C10928","CIPRO-CENT EYE OINTMENT",1,"Pharmaceutical"],["D10540","DOUBLE TUBE STETHOSCOPE",1,"Pharmaceutical"],["D10541","DOUBLE TUBE STETHOSCOPE",1,"Pharmaceutical"],["T10808","TIOVA INHALER 200D",1,"Pharmaceutical"],["A11105","AZMASOL HFA INHALER",1,"Pharmaceutical"],["G10919","GABIX 100MG TABS 10'S",10,"Pharmaceutical"],["S11159","SODIUM CHROMOGLYCATE EYE DROP",1,"Pharmaceutical"],["K11163","KOMFORT XTRA EYE DROPS 10ML",1,"Pharmaceutical"],["Z11703","ZYCET NASAL SPRAY( FLONA GEN) 120D",1,"Pharmaceutical"],["U10945","URYSOREN 10MG TABS 30'S",30,"Pharmaceutical"],["E9998","EPOSOFT CAPS 30'S",30,"Pharmaceutical"],["S11088","SUSYTANE LUBRICATING EYE DROP",1,"Pharmaceutical"],["M11207","MONTEL DT 30'S",30,"Pharmaceutical"],["S10935","AMPICLOX (SPAMCLOX) CAPS 500MG 100'S",100,"Pharmaceutical"],["C10966","COFTA TABLETS 100'S",100,"Pharmaceutical"],["E11287","EPOSOFT CAPS 30'S",30,"Pharmaceutical"],["L12910","L1VOLIN FORTE INHALER",1,"Pharmaceutical"],["L11310","LIVOLIN FORTE INHALER",1,"Pharmaceutical"],["R10708","RELAX LEMON SACHET 5G 10'S",10,"Pharmaceutical"],["A0004","ASCORIL SUSPENSION 100ml",1,"Pharmaceutical"],["T0001","TAMSOLIN 0.4MG 10`s",10,"Pharmaceutical"],["T10726","TRUMOL (PARACETAMOL) SUSP 60L",1,"Pharmaceutical"],["N9999","NYSTATIN SUSPENSION 30ML",1,"Pharmaceutical"],["F11342","FLUGONE CAPS 10`S",10,"Pharmaceutical"],["F12986","FLUGONE DM 120ML SUSP",1,"Pharmaceutical"],["F10411","FLUGONE DM 60ML SUSP",1,"Pharmaceutical"],["T11259","TINIDAZOLE TABS 4`S",4,"Pharmaceutical"],["I11345","ISOCET-P SUSP 100ML",1,"Pharmaceutical"],["C12989","CETRIPLAIN (CETRIZINE) SUSP 60ML",1,"Pharmaceutical"],["B11531","BROZELIN SYRUP 100ML",1,"Pharmaceutical"],["T10524","TRIDEX EXP 100ML",1,"Pharmaceutical"],["I11344","ISODEX EXPECTORANT SUSP 100ML",1,"Pharmaceutical"],["C11351","CETRIPLUS (CETRIZINE) SUSP 30ML",1,"Pharmaceutical"],["P12992","PIRINOX (PIRITON) SUSP 60ML",1,"Pharmaceutical"],["T10573","THIOCARB PROM 100ML",1,"Pharmaceutical"],["T12993","THIOCARB PAEDIATRIC 60ML",1,"Pharmaceutical"],["F10567","FLUGONE P+ 60ML SUSP",1,"Pharmaceutical"],["U10568","ULGICID SUSP 200ML",1,"Pharmaceutical"],["P10475","PROMEZINE (PROMETHASINE) SUSP 60ML",1,"Pharmaceutical"],["F12991","FLAGIN (METRONIDAZOLE) SUSP 60ML",1,"Pharmaceutical"],["T10572","THIOCARB PROM 60ML",1,"Pharmaceutical"],["T13043","TRICOFF EXPECTORANT GREEN 100ML",1,"Pharmaceutical"],["K11007","KOFGON (GREEN) SYRUP 100ML",1,"Pharmaceutical"],["K11397","KOFGON SYRUP 60ML (GREEN)",1,"Pharmaceutical"],["L11657","LACOFF GREEN SYRUP 100ML",1,"Pharmaceutical"],["B10450","BONNY KID SYRUP 120ML",1,"Pharmaceutical"],["T11602","TRIDEX EXP 60ML",1,"Pharmaceutical"],["C10267","CONTUS PAED LINCTUS SUSP 100ml",1,"Pharmaceutical"],["A10935","ALERFREE (LEVOCETRIZINE) SUSP 60ML",1,"Pharmaceutical"],["C10916","COFZIT SYRUP 60ML",1,"Pharmaceutical"],["B11001","BENAHASIT SYRUP 60ML",1,"Pharmaceutical"],["S12212","SAFERON SYRUP 150ML",1,"Pharmaceutical"],["S10282","SEKROL ADULT SYRUP 150ML",1,"Pharmaceutical"],["S11169","SEKROL PAEDIATRIC SYRUP 100ML",1,"Pharmaceutical"],["H12211","HERBIGOR HTC SYRUP 100ML",1,"Pharmaceutical"],["A12214","ATRIZIN SYRUP 60ML",1,"Pharmaceutical"],["M11500","MZ-CAL PLUS SUSP 200ML",1,"Pharmaceutical"],["B10993","BENYLIN DRY COUGH",1,"Pharmaceutical"],["B10918","BENYLIN WET COUGH SYRUP 100ML",1,"Pharmaceutical"],["S12047","SALBUTAMOL 1NHALER 100MCG (TAVENT)",1,"Pharmaceutical"],["P12129","PREDSOL SYRUP 50ML",1,"Pharmaceutical"],["A10973","AMBROX SYRUP 100ML",1,"Pharmaceutical"],["I10646","IBUMEX GEL 25G",1,"Pharmaceutical"],["U12147","UPACOF EXPECTORANT 100ML",1,"Pharmaceutical"],["Z11546","ZEDEX SYRUP 1OOMLL",1,"Pharmaceutical"],["B12122","BENASED DRY COUGH LINCTUS 100ML",1,"Pharmaceutical"],["B10634","BRO-ZEDEX SYRUP 100ML",1,"Pharmaceutical"],["B11007","BENASED CHESTY COUG EXPECTORANT 100ML",1,"Pharmaceutical"],["B12126","BENYLIN 4 FLU 100ML",1,"Pharmaceutical"],["B12128","BENAHASIT SYRUP 100ML",1,"Pharmaceutical"],["S12141","SOLVIN PLUS EXPECTORANT 120ML",1,"Pharmaceutical"],["A10484","ALLUCID PLUS (MINT) 100ML",1,"Pharmaceutical"],["F11178","FLUGONE EXPECTORANT 120ML",1,"Pharmaceutical"],["F12156","FLUGONE EXPECTORANT 60ML",1,"Pharmaceutical"],["C12287","CETRIHIST EXPECTORANT 100ML",1,"Pharmaceutical"],["C12288","CETRIHIST EXPECTORANT 60ML",1,"Pharmaceutical"],["O12421","OFFICE TABLE",1,"Pharmaceutical"],["M10970","METHYLPREDNISOLONE 80MG(ZEDROL) INJECTION",1,"Pharmaceutical"],["D11032","DESLORATIDINE 50ML SYRUP",1,"Pharmaceutical"],["H10982","H.PYLORI AB 50S",50,"Pharmaceutical"],["S12850","SPAMCLOX ORAL SUSP 250MG 100ML",1,"Pharmaceutical"],["S10917","SEMA-Q 50MG",1,"Pharmaceutical"],["T11005","TRIPACOF SYRUP 60ML",1,"Pharmaceutical"],["O10938","OMIS 20MG 100`S",100,"Pharmaceutical"],["T11816","TOUFCOF PAEDIATRIC 60ML",1,"Pharmaceutical"],["F11212","FLUCLOXACILIN ORAL SUSPENSION 100ML",1,"Pharmaceutical"],["S0001","SARAFEE CAPS 30`S",30,"Pharmaceutical"],["Z10569","ZUPRICIN OINT 15GM",1,"Pharmaceutical"],["C11634","CLOPILET TABS 75MG 30`S",30,"Pharmaceutical"],["B12983","BLINK (PARACETAMOL) I.V 100ML",1,"Pharmaceutical"],["C11575","CLOZOLE-B CREAM 15GM",1,"Pharmaceutical"],["H11650","HYDROXYUREA TABS 500MG 100`S",100,"Pharmaceutical"],["C11681","CRESTOR 10MG TABS 28`S",28,"Pharmaceutical"],["C11013","CRESTOR 20MG TABS 28`S",28,"Pharmaceutical"],["S13138","SURFACTO NEUTRAL 11",1,"Pharmaceutical"],["F10934","FOLLEYS CATHETER 2WAY FG18",1,"Pharmaceutical"],["B10454","BRILINTA 90MG TABS 56`S",56,"Pharmaceutical"],["O10700","OZITAS 10MG",30,"Pharmaceutical"],["B12355","BORTEZOMIB 2MG INJ",1,"Pharmaceutical"],["L10986","LEUCOVORIN 50MG INJ 1'S",1,"Pharmaceutical"],["L11150","LENALIDOMIDE 10MG 10`S",10,"Pharmaceutical"],["C10971","COVERSYL 5MG 30'S",30,"Pharmaceutical"],["G11196","GLUCAL (CALCIUM GLUCONATE)10% 1G/ML 10ML INJ 10*S",10,"Pharmaceutical"],["A11628","ALTEPLASE 50MG INJ",1,"Pharmaceutical"],["R10296","RITUXIMAB 100MG/10ML INJ",1,"Pharmaceutical"],["R10998","RITUXIMAB 500MG INJ I'S COLD CHAIN",1,"Pharmaceutical"],["S11121","SYLENT TX TABS 10'S",10,"Pharmaceutical"],["R12366","ROHYTRAZ 30'S",30,"Pharmaceutical"],["K11105","KABIVEN CENTRAL 1970ML",1,"Pharmaceutical"],["M11061","MYCOPHENOLATE MOFETIL 360MG",60,"Pharmaceutical"],["M10789","MYCOPHENOLATE MOFETIL 500MG",60,"Pharmaceutical"],["L10917","LENVATINIB 4MG CAPS",30,"Pharmaceutical"],["T11182","TEMOZOLAMIDE 20MG 5'S",5,"Pharmaceutical"],["D12439","DUZELLA 30MG CAPS",30,"Pharmaceutical"],["P10951","PHENYTOIN 50MG/ML 5'S (PHENGOOD)",5,"Pharmaceutical"],["T10532","TEMOZOLAMIDE 100MG 5'S",5,"Pharmaceutical"],["I11065","IMATINIB 400MG 10`S",10,"Pharmaceutical"],["E11609","EVEROLIMUS 10MG TABS",10,"Pharmaceutical"],["C12367","CYCLOSPORINE 100MG 50'S",50,"Pharmaceutical"],["D12368","DEFERASIROX 400MG 30'S",30,"Pharmaceutical"],["D12369","DEFERASIROX 100MG 30'S",30,"Pharmaceutical"],["G10918","GLUCOSE TUBE",1,"Pharmaceutical"],["S11133","SODIUM BICARBONATE INJ 10'S",1,"Pharmaceutical"],["A10950","ABIRATERONE 500MG",60,"Pharmaceutical"],["P12469","PARIN 40MG( ENOXAPARIN) 2'S",2,"Pharmaceutical"],["F11110","FOSAPREPITANT 150MG INJ",1,"Pharmaceutical"],["D10982","DENOSUMAB 60MG INJ",1,"Pharmaceutical"],["R11061","RIOCIGUAT 0.5MG 100'S",100,"Pharmaceutical"],["B11057","BICALUTAMIDE 50MG 10'S",100,"Pharmaceutical"],["L10551","LEUCOVORIN 300MG INJ",1,"Pharmaceutical"],["M10999","METHOTREXATE TABS 2.5MG 100's",100,"Pharmaceutical"],["N10965","NEURORUBINE INJECTION 3ML AMP 5S",5,"Pharmaceutical"],["P10920","PERMETREXED 500MG INJ",1,"Pharmaceutical"],["F10703","FULVESTRANT 250MG INJ 1'S",1,"Pharmaceutical"],["H10942","HCV TEST STRIP",50,"Pharmaceutical"],["D10963","DAPSONE 100MG TABS 100'S",100,"Pharmaceutical"],["R10315","RISEDRONATE 35MG (RISIFOS)",3,"Pharmaceutical"],["E11035","ERYTHROPOIETIN 4000 IU *EPOLYREC* 6'S",1,"Pharmaceutical"],["C10950","CARDIPIN 80/2.5mg Tabs 30's",30,"Pharmaceutical"],["C10951","CARDIPIN 80/2.5mg Tabs 30's",30,"Pharmaceutical"],["P11130","PRIMAPORE 25CM * 10",1,"Pharmaceutical"],["B11189","BIN LINER YELLOW 30LTRS",1,"Pharmaceutical"],["E11111","ELTROMBOPAG 50MG 28'S",28,"Pharmaceutical"],["M10933","MITOMYCIN 10MG",1,"Pharmaceutical"],["M10989","MELPHALAN 2MG TBAS 30'S",20,"Pharmaceutical"],["F11137","FLUDARABINE 50MG",1,"Pharmaceutical"],["T11138","TOPOTECAN 2.5MG INJ",1,"Pharmaceutical"],["B11108","BROMAZEPAM 3MG TABS 30'S (ROBAPAM)",30,"Pharmaceutical"],["K11135","KCHEK (CALCIUM POLYSTYRENE POWDER) SATCHETS 15G 10S",10,"Pharmaceutical"],["F11210","FLECAINIDE ACETATE 100MG TABS 60'S",60,"Pharmaceutical"],["C11073","CYTARABINE 100MG INJ",1,"Pharmaceutical"],["I11413","ISOSOBIDE MONONITRATE 20MG TABS 56'S",56,"Pharmaceutical"],["N11412","NITROGLYCERIN INJ 2.5MG/ML 1'S",1,"Pharmaceutical"],["H10791","HIV (ACCUFAST) SELF TEST KIT 1'S",1,"Pharmaceutical"],["L10939","LETROZOLE 2.5MG TABS 100'S",100,"Pharmaceutical"],["L12964","LOZOL(Omeprazole) CAPS 20MG 100`S",100,"Pharmaceutical"],["V10927","VITAMIN D INJ - DEVIT-3 1ML 1'S",1,"Pharmaceutical"],["V10969","VICRYL 1 RC",1,"Pharmaceutical"],["H11581","HUMAN IMMUNOGLOBULIN 5% IVIG",1,"Pharmaceutical"],["H11590","HIGHFLUX DIALYZER H19",1,"Pharmaceutical"],["D0005","DOLOXIA 120MG TABS 10`s",10,"Pharmaceutical"],["C9999","CLOTRIMAZOLE VAGINAL 100MG PES 6`S (DAZOLE)",1,"Pharmaceutical"],["P10481","PREG SMILE TABS 30`s",30,"Pharmaceutical"],["L12979","LEUCOVORIN CAPS 15MG TABS",30,"Pharmaceutical"],["P10927","PREGNACARE ORIGINAL TABS 30`S",30,"Pharmaceutical"],["P10575","PREGNACARE PLUS TABS 56`S",56,"Pharmaceutical"],["O10996","OSTEOCARE TABS 30`S",30,"Pharmaceutical"],["M11005","METHOTREXATE TABS 10MG",100,"Pharmaceutical"],["S10509","SEPTRIN 480MG TABS 100`S",100,"Pharmaceutical"],["E10504","ERLOTINIB TABS 100MG",30,"Pharmaceutical"],["C10594","CAPECITABINE TABS 500MG 10`S",10,"Pharmaceutical"],["M10595","METHOTREXATE TABLETS 10MG",1,"Pharmaceutical"],["L13114","LENALIDOMIDE 25MG 30`S",1,"Pharmaceutical"],["C10675","CITRO SODA 120GM",1,"Pharmaceutical"],["M10440","MICROGYNON 30MG TABS 21`S",30,"Pharmaceutical"],["O11741","OXYTOCIN 10IU/ML INJ- AMP(FRIDGE ITEM) 10'S",1,"Pharmaceutical"],["C11757","CANDID V-1 VAG PESSARY",1,"Pharmaceutical"],["M11324","MICROENEMA 20ML",1,"Pharmaceutical"],["C11760","CANDID V-3 VAG PESSARY",1,"Pharmaceutical"],["C11761","CANDID V-6 VAG PESSARY",1,"Pharmaceutical"],["L11549","LEVANTINIB 4MG CAPS30`S",30,"Pharmaceutical"],["T11550","TELMI 40MG TABS 28`S",1,"Pharmaceutical"],["M10500","METHOTREXATE INJ 50MG",1,"Pharmaceutical"],["L10975","LYSO BALM 9GM",1,"Pharmaceutical"],["M13451","MICROGYNON FE SCT 28`S",28,"Pharmaceutical"],["C11847","CANDID V GEL",1,"Pharmaceutical"],["S13462","SAFE-72 TABS 2`S",2,"Pharmaceutical"],["T10495","TAMSUMAC 0.4MG CAPS 10'S",10,"Pharmaceutical"],["P12014","PROMIMBA-M TABS 30`S",30,"Pharmaceutical"],["P10509","PROMIMBA-F TABS 30`S",30,"Pharmaceutical"],["B10275","BROMOCRIPTINE 2.5MG TABS 30'S",20,"Pharmaceutical"],["C12016","CLOMID 50MG TABS 10`S",10,"Pharmaceutical"],["F11882","FERTILLION - F PLUS CAPS 30`S",30,"Pharmaceutical"],["E11467","EUTHYROX 100MCCG TABS 30`S",30,"Pharmaceutical"],["S10436","SPIRONOLACTONE 25MG TABS 100`S",100,"Pharmaceutical"],["V10690","VEGA 50MG TABS 4`S",4,"Pharmaceutical"],["P12179","PREGNACARE BREASTFEDING 84`S",84,"Pharmaceutical"],["G12188","GLYCERINE SUPPOSITORIES 2G CHILD 12`S",12,"Pharmaceutical"],["Z11044","ZEDGRA 100MG TABS 4`S",4,"Pharmaceutical"],["P11031","PALUDRINE 100MG TABS 98`S",98,"Pharmaceutical"],["P12194","PREMARIN VAGINAL CREAM",1,"Pharmaceutical"],["F10927","FERTIZOL TABS 10`S",10,"Pharmaceutical"],["V12097","VAGIDUO PLUS CAPS 7`S",7,"Pharmaceutical"],["Q10446","QUITIPIN 50MG TABS 30`S",30,"Pharmaceutical"],["Q11118","QUITIPIN 300MG TABS 30`S",30,"Pharmaceutical"],["N12111","NEXITO (ESCITALOPRAM) 10MG",30,"Pharmaceutical"],["V10938","VALTAS 500MG TABS 30`S",30,"Pharmaceutical"],["O10940","OZITAS 5MG",30,"Pharmaceutical"],["T10094","TEGRETOL 400mg CR 30'S",20,"Pharmaceutical"],["T11508","TEGRETOL 200mg 50'S",30,"Pharmaceutical"],["F12145","FERTILLION - F CAPS 30`S",30,"Pharmaceutical"],["L10297","LYDIA POST PILL 2`S",2,"Pharmaceutical"],["M10621","MIRTAZAPINE 15MG",30,"Pharmaceutical"],["S10472","SUNITINIB 50MG 28'S",28,"Pharmaceutical"],["S12302","SAWA POWER CAPS 2'S",2,"Pharmaceutical"],["A12316","APALUTAMIDE TABS 60MG",120,"Pharmaceutical"],["C12362","CHOICE 72 TABS 2'S",2,"Pharmaceutical"],["Z11510","ZOLADEX LA 10.8mg",1,"Pharmaceutical"],["A10970","ANASTRAZOLE TABS 1MG 10`S",10,"Pharmaceutical"],["O10952","OVACARE MYO TABLETS 20`S",20,"Pharmaceutical"],["S12126","STERON 100`S",100,"Pharmaceutical"],["L10976","LIVOLIN FORTE CAPS 30`S",1,"Pharmaceutical"],["S10973","SCOTTS EMULSION ORANGE 200ML",1,"Pharmaceutical"],["C12074","CARTICOLLAGEN CAPS 30`S",30,"Pharmaceutical"],["C10974","CARTIL FORTE TABS 30`S",30,"Pharmaceutical"],["C12149","CLOTRIMAZOLE PESS *200MG* 3`S",3,"Pharmaceutical"],["B11050","BIOFOLIC DHA CAPS 100`S",100,"Pharmaceutical"],["N12230","NYTOL ORIGINALS 25MG 20`S",20,"Pharmaceutical"],["J10653","JOINTACE COLLAGEN 30`S",30,"Pharmaceutical"],["K10656","KAMAGRA ORAL JELLY 100MG 7`S",7,"Pharmaceutical"],["P12158","PROPYLTHIOURACIL 50MG TABS 56`S",56,"Pharmaceutical"],["N12154","NYTOL ORIGINALS 50MG 20`S",20,"Pharmaceutical"],["J11025","JOINTACE ORIGINAL TABS 30`S",30,"Pharmaceutical"],["M11079","MELATONIN 10MG TABS 90'S",60,"Pharmaceutical"],["B10966","BORTEZOMIB 2MG INJ SC",1,"Pharmaceutical"],["L11131","LETROZOLE 2.5MG TABS 25'S (SUNPHARMA)",25,"Pharmaceutical"],["A10478","*AVERTISO* (MISOPROSTOL) 200MCG TABS 4'S",4,"Pharmaceutical"],["V10954","VISANNE 2MG TABS 28'S",28,"Pharmaceutical"],["D12280","DUODART CAPS 0.5MG/0.4MG 30;S",30,"Pharmaceutical"],["P12278","POLYGYNAX PESSARIES 12'S",12,"Pharmaceutical"],["G11047","GLYCERINE SUPPOSITORIES 4G 12`S (A)",12,"Pharmaceutical"],["F12191","FEMIPLAN PILLS 1 CYCLE 28`S",28,"Pharmaceutical"],["C11574","CARTIL SUPER FORTE TABS 30`S",1,"Pharmaceutical"],["P10974","PROGYNOVA TABS 2MG 20`S",20,"Pharmaceutical"],["F11056","FEROGLOBIN B12 CAPS 30`S",30,"Pharmaceutical"],["M11055","MAMALAIT GRANULES 250",1,"Pharmaceutical"],["S13365","SINEMET 25MG/250MG",100,"Pharmaceutical"],["W12227","WARFARIN 5MG TABS 28`S",28,"Pharmaceutical"],["F10744","FINOSIN TABS 30`S",30,"Pharmaceutical"],["B10013","BROMODEL 2.5MG TABS 30'S",30,"Pharmaceutical"],["C10014","CARTICARE FORTE TABS 30'S",30,"Pharmaceutical"],["G11112","GEMCAL CAPS 30'S",30,"Pharmaceutical"],["O12430","OVAMAX CAPS 120'S",120,"Pharmaceutical"],["R10525","REGULATE (NORETHISTERONE) TABS 30'S",30,"Pharmaceutical"],["S10683","SUSTEN 400MG TABS 14'S",14,"Pharmaceutical"],["R11277","REULATE TABS 30'S",30,"Pharmaceutical"],["R12280","REVITAL CAPS 30`S",30,"Pharmaceutical"],["P10923","PREGNAVOX TABS 30'S",30,"Pharmaceutical"],["R10934","REPLACE-H TABLETS 30'S",30,"Pharmaceutical"],["L10933","LITHOSUN SR 400MG",30,"Pharmaceutical"],["P10919","PRONTA 1- LEVONORGESTREL 1.5MG TABS 1'S",1,"Pharmaceutical"],["M11137","MEDABON KIT",1,"Pharmaceutical"],["M12375","MTM 100M TABS 4'S",4,"Pharmaceutical"],["C12403","COLLAJOINT SATCHETS 10'S",10,"Pharmaceutical"],["P10987","PREGNACARE NEW MUM RECOVERY TABS 50'S",50,"Pharmaceutical"],["E12473","ERYTHROPOIETIN 4000 IU (RELIPOIETIN)",1,"Pharmaceutical"],["T12487","TX-MF TABS 30'S",30,"Pharmaceutical"],["O12495","OVABLESS TABS 10'S",10,"Pharmaceutical"],["M10104","MANIX CAPS 20'S",20,"Pharmaceutical"],["C12481","CARBEGOLIN 0.5MG 4'S (CABGOLIN)",4,"Pharmaceutical"],["M11052","MTM 50MG TABS 4'S",4,"Pharmaceutical"],["M11225","MYOATOM SOFT GEL CAPS 10'S",10,"Pharmaceutical"],["P10952","PROMIMBA GUMMIES 30'S",30,"Pharmaceutical"],["D10684","DANAZOL CAPS 1P 200MG CAPS 100'S",100,"Pharmaceutical"],["P11311","PALBOCICLIB 125MG 21'S",21,"Pharmaceutical"],["U10956","UTEROCARE TABS 30'S",30,"Pharmaceutical"],["F10991","FOSFOPRO 3GM SATCHET 1'S",1,"Pharmaceutical"],["R10978","ROWACHOL CAPS 50'S",50,"Pharmaceutical"],["S10521","SILDENAFIL 100MG TABS 4`S (ZAGA)",4,"Pharmaceutical"],["M11075","MISOPROSTOL 200MCG TABS 30'S (CYTOMIS)",30,"Pharmaceutical"],["M10724","MISOPROSTOL 200MCG TABS 4'S *AVERTISO*",20,"Pharmaceutical"],["S12575","SEMA-Q 0.25MG",1,"Pharmaceutical"],["A10931","ACTIFLORA WOMAN",30,"Pharmaceutical"],["C10988","CARTIL OMEGA CAPS 30'S",30,"Pharmaceutical"],["H10591","HEPAMERZ 5MG GRANULES 10'S",10,"Pharmaceutical"],["A10593","ACTIVE GIRL CAPS 30'S",30,"Pharmaceutical"],["P10740","PULMICORT 0.25M NEB.SOLUTION 20'S",20,"Pharmaceutical"],["P10594","PROOLAX ANTACID SUSP 200ML",1,"Pharmaceutical"],["V11079","VERAPAMIL 240MG 30'S",30,"Pharmaceutical"],["N12697","NUTRIMOM CONCEPTION SATCHET 10'S",10,"Pharmaceutical"],["D11415","DERIHALER INHALER 200MCG",1,"Pharmaceutical"],["F10919","FORM0NIDE 400 INHALER",1,"Pharmaceutical"],["R12788","ROACCUTANE 20MG 30'S",30,"Pharmaceutical"],["V11138","VALSARGOOD 50mg 30's",30,"Pharmaceutical"],["S12814","SUSTEN 200MG CAPS 30'S",30,"Pharmaceutical"],["B11083","BONGARD 70MG TABS 4'S",4,"Pharmaceutical"],["K11100","KAMAGRA 100MG 4'S",4,"Pharmaceutical"],["R11193","ROACCUTANE 10MG 30'S",30,"Pharmaceutical"],["F11423","FORM0NIDE 200 INHALER",1,"Pharmaceutical"],["D11029","DIALYCLEAN HD",1,"Pharmaceutical"],["R11318","REKINDLE TABS 30S LADIES",30,"Pharmaceutical"],["D11450","DONEPEZIL 5MG TABS 28\"S",28,"Pharmaceutical"],["D11446","DONEPEZIL 10MG TABS 28\"S",28,"Pharmaceutical"],["R11310","RISPERIDONE 2MG 60'S (RELON)",60,"Pharmaceutical"],["D11573","DISPOSABLE APRONS",1,"Pharmaceutical"],["T13347","TRANOL 1MG 30'S",30,"Pharmaceutical"],["E0005","ETOFLAM GEL 50GM",1,"Pharmaceutical"],["S11318","SARA D3 DROPS 15ML",1,"Pharmaceutical"],["B12949","BECOACTIN TABS 30`S",10,"Pharmaceutical"],["R11007","RANFERON CAPS 30`S",30,"Pharmaceutical"],["Z13281","ZEDCAL TABS 30`S",30,"Pharmaceutical"],["E11364","ENAT 400 CAPS 30`S",30,"Pharmaceutical"],["S10579","SEVEN SEAS CAPSULES 60",1,"Pharmaceutical"],["M11393","MULTIVITAMIN SUSP 100ML (MULTIDEX)",1,"Pharmaceutical"],["T10929","TRES ORIX FORTE 250ML SYRUP",1,"Pharmaceutical"],["S11539","SEVEN SEAS MULTIVITAMIN SYRUP 100ML",1,"Pharmaceutical"],["T10267","TRIMETABOL SYRUP 150ML",1,"Pharmaceutical"],["E11338","EROS D3",4,"Pharmaceutical"],["E11339","EROS D3",4,"Pharmaceutical"],["O11854","OSTEOCARE PLUS TABS 84`S",56,"Pharmaceutical"],["O11036","ORS SATCHETS 1`S",1,"Pharmaceutical"],["P11851","PROPYLTHIOURACIL 50MG TABS 100`S",100,"Pharmaceutical"],["M11502","MULTIVITAMIN SUSP 60ML",1,"Pharmaceutical"],["G11139","GINESOMEGA CAPS 30`S",30,"Pharmaceutical"],["C13393","CYPON SUSP 200ML",1,"Pharmaceutical"],["A13421","APPEVITE FORTE SYRUP 200ML",1,"Pharmaceutical"],["D10962","DIGEVA F SATCHETS 25`S",1,"Pharmaceutical"],["S12213","SAFERON PLUS CHEWABLE TABS 30`S",30,"Pharmaceutical"],["N11165","NUTRIVITA SYRUP 100ML",1,"Pharmaceutical"],["S12226","SUPER COLLAGEN PLUS VIT. C TABS 180`S",180,"Pharmaceutical"],["C10479","CALCIDENK EFFERVESCENCE TABS 20`S",20,"Pharmaceutical"],["G11079","GINSOMIN CAPS 30`S",30,"Pharmaceutical"],["V11184","VITAMIN D3 60000IU CAPS 4`S",4,"Pharmaceutical"],["V12181","VITACAP CAPS 60`S",60,"Pharmaceutical"],["G10498","GLENCEE TABS 1000MG 20`S",1,"Pharmaceutical"],["B11054","BIOGAIA 4.5MG TABS 10`S (CHEWABLE)",10,"Pharmaceutical"],["C10946","CYPRO B PLUS TABS 30`S",30,"Pharmaceutical"],["V10915","VITAMIN D (COLECAL D) DROPS 15ML 600IU",1,"Pharmaceutical"],["S10648","SCOTTS EMULSION REGULAR 200ML",1,"Pharmaceutical"],["Z11164","Z-VIT SYRUP 200ML",1,"Pharmaceutical"],["Z11001","ZEDCAL SUSP 200ML",1,"Pharmaceutical"],["C11545","CALCIMAX SYRUP 150ML",1,"Pharmaceutical"],["A11003","ADVENZA CAPS 30`S",30,"Pharmaceutical"],["C11176","CEVION VITAMIN C 1000MG TABS- ORANGE 10`S",10,"Pharmaceutical"],["K10678","KIDDYVOX SYRUP",1,"Pharmaceutical"],["C12363","CENTRUM ADVANCE TABS 30'S",30,"Pharmaceutical"],["N12398","NUTRA EYE 30'S",30,"Pharmaceutical"],["N12376","NAT B CAPS 30'S",30,"Pharmaceutical"],["O11066","OSTEOMIN TABS 30'S",30,"Pharmaceutical"],["B11223","BONIUM TABS 30'S",30,"Pharmaceutical"],["G12318","GINSOMIN MULTI. VIT CAPS 30'S",30,"Pharmaceutical"],["L12214","LIPTOMIL PLUS 2",1,"Pharmaceutical"],["L10661","LIPTOMIL PLUS HA",1,"Pharmaceutical"],["L11606","L-ARGENINE 500MG CAPS 100S",100,"Pharmaceutical"],["D12226","DUOFILM SOLUTION 15ML",1,"Pharmaceutical"],["N11064","NUCLEO CMP FORTE CAPS 30`S",30,"Pharmaceutical"],["R12356","RENOGOLD TABS 30'S",30,"Pharmaceutical"],["N10931","NUTRIMOM COMPLETE CAPS 30'S",30,"Pharmaceutical"],["F10681","FRESUBIN PROTEIN ENERGY DRINK",1,"Pharmaceutical"],["W11625","WFS PLUS CAPS 180'S",180,"Pharmaceutical"],["C11086","CENTRUM ADVANCE TABS 50+ 30'S",30,"Pharmaceutical"],["A11154","ABIDEC SUSP 150ML",1,"Pharmaceutical"],["W9996","WELLBABY MULTIVITAMIN LIQUID 150ML",1,"Pharmaceutical"],["W12418","WELLBABY VITAMIN D DROPS 30ML",1,"Pharmaceutical"],["C11273","COLLAGEN PEPTIDES (NP) POWDER 294GM",1,"Pharmaceutical"],["S11046","SARA D3 60000IU 4'S",4,"Pharmaceutical"],["O12422","OSTEOCARE GLUCOSAMINE TABS 60`S",60,"Pharmaceutical"],["K10679","KABIVEN PERIPHERAL 1904ML (TPN)",1,"Pharmaceutical"],["C10788","CARTIMOVE 30'S",30,"Pharmaceutical"],["U12466","URIKIND SACHETS 6'S",6,"Pharmaceutical"],["A12465","APPEVITE SYRUP 100ML",1,"Pharmaceutical"],["C11012","CYPROMAX SYRUP 200ML",1,"Pharmaceutical"],["F11022","FLORALIFE SATCHET 10`S",10,"Pharmaceutical"],["F11026","FRESUBIN ENERGY DRINK",1,"Pharmaceutical"],["P10949","PAT C EFFERVESCENT TABS 20'S",20,"Pharmaceutical"],["S12727","SUPRACAL TABS 30'S",30,"Pharmaceutical"],["V10944","VIPLUS INFANT FORMULA 2",1,"Pharmaceutical"],["M11088","MEDITROL CAPS 0.25MG 30'S",30,"Pharmaceutical"],["V11005","VIPLUS INFANT FORMULA 1",1,"Pharmaceutical"],["V11007","VIPLUS INFANT FORMULA 3",1,"Pharmaceutical"],["K11084","KIDDZ MAXXOMEGA SYRUP 200ML",1,"Pharmaceutical"],["V10986","VOX D3 DROPS 30ML",1,"Pharmaceutical"],["A11152","APYTRY SYRUP 100ML",1,"Pharmaceutical"],["A11001","APYTRY SYRUP 200ML",1,"Pharmaceutical"],["K10937","KABIVEN CENTRAL 986ML",1,"Pharmaceutical"],["P11309","POLYGLACTIN SUTURES 1/0 RC",1,"Pharmaceutical"],["D11136","DYNAMOGEN SUSPENSION",1,"Pharmaceutical"],["Z11685","Z-VIT TABS 30'S",30,"Pharmaceutical"],["O10939","OMEGA 3",30,"Pharmaceutical"],["S0002","SARAFEE SUSP 200ML",1,"Pharmaceutical"],["H11251","HYDROCORTISONE OINTMENT 15G",1,"Pharmaceutical"],["M10917","mupiban (MUPIROCIN ) CREAM",1,"Pharmaceutical"],["B12890","BETAMETHASONE OITMENT",1,"Pharmaceutical"],["C12889","(CLOTRIMAZOLE) 15GM CREAM",1,"Pharmaceutical"],["F10553","FUNBACT-A CREAM 15GM",1,"Pharmaceutical"],["B11570","BESTDIN MOUTHWASH 100ML",1,"Pharmaceutical"],["N11604","NYSTATIN SUSPENSION 12ML",1,"Pharmaceutical"],["A13271","ACYCLOVIR CREAM 10G",1,"Pharmaceutical"],["B11605","BETASALIC OINTMENT 20MG",1,"Pharmaceutical"],["B10928","BULKOT B CREAM",1,"Pharmaceutical"],["B9998","BULKOT MIXI CREAM",1,"Pharmaceutical"],["B11607","BULKOT MOUTH PAINT",1,"Pharmaceutical"],["D10942","DEFLAM RUB 20G",1,"Pharmaceutical"],["O10621","OLCORT (HYDROCORTISONE CREAM 15G)",1,"Pharmaceutical"],["R11812","REMIDIN MOUTHWASH 100ML",1,"Pharmaceutical"],["S10497","SENSODYNE FRESHMINT 75ML",1,"Pharmaceutical"],["C12995","CLOZOLE CREAM 20GM",1,"Pharmaceutical"],["A12423","ANTHELIOS LOTION ECO 400 SPF50+ 250ML",1,"Pharmaceutical"],["S11051","S-DERM CREAM 20GM",1,"Pharmaceutical"],["C10932","CHLORHEXIDINE GEL 7.1% 20GM",1,"Pharmaceutical"],["V11686","VOLTAREN EMULGEL",1,"Pharmaceutical"],["M11947","MEDIVEN-S OINTMENT 15G",1,"Pharmaceutical"],["C10917","CYCLOPAM P TABLETS 100`S",100,"Pharmaceutical"],["P11788","PREGNACARE CONCEPTION TABS 30`S",30,"Pharmaceutical"],["T13145","TETMOSOL SOAP 100GM",1,"Pharmaceutical"],["S12090","SERTAKIND CREAM 20G",1,"Pharmaceutical"],["T10923","TETRACYCLINE 1% EYE OINTMENT TUBE",1,"Pharmaceutical"],["D13201","DREZ OINTMENT 10GM",1,"Pharmaceutical"],["D13202","DREZ OINTMENT 30GM",1,"Pharmaceutical"],["K11538","KLY LUBRICATING JELLY 42G",1,"Pharmaceutical"],["C11600","CLOTRINE B CREAM",1,"Pharmaceutical"],["B10431","BETACORT OINTMENT 20G",1,"Pharmaceutical"],["B10436","BULKOT CREAM 20GM",1,"Pharmaceutical"],["M11809","MUPIBAN OINTMENT 15G",1,"Pharmaceutical"],["W11741","WHITEFIELD OINT 20GM",1,"Pharmaceutical"],["O10916","OPELE LOTION 50ML",1,"Pharmaceutical"],["E10981","EMITOSS SOLUTION 30ML",1,"Pharmaceutical"],["L12076","LYSO BALM 5GM",1,"Pharmaceutical"],["D11040","DEEP HEAT SPRAY 150ML",1,"Pharmaceutical"],["S10646","SULPHUR OINTMENT 20G",1,"Pharmaceutical"],["A11747","ANUSTAT OINTMENT 15GM",1,"Pharmaceutical"],["Z11933","ZUPRICIN B OINT 15GM",1,"Pharmaceutical"],["O9996","ONAZIN EYE DROPS 10ML",1,"Pharmaceutical"],["M11764","MEDIVEN CREAM 15G",1,"Pharmaceutical"],["O11763","ONAZIN EYE DROPS 10ML",1,"Pharmaceutical"],["K11013","KLENZIT C GEL 15G",1,"Pharmaceutical"],["E11081","EPIMAX PLUS MOIST 400MG",1,"Pharmaceutical"],["M11170","MYCOTA POWDER 70G",1,"Pharmaceutical"],["C12127","CANDID B CREAM 15G",1,"Pharmaceutical"],["C12199","CANDID B LOTION 20ML",1,"Pharmaceutical"],["N10990","NILBACT CREAM 30G",1,"Pharmaceutical"],["C11167","CANDID (CLOTRIMAZOLE) LOTION 20ML",1,"Pharmaceutical"],["E12210","ENAT CREAM 50G",1,"Pharmaceutical"],["K10652","KETO PLUS SAMPOO 120ML",1,"Pharmaceutical"],["H10957","HITORAL SHAMPOO 100ML",1,"Pharmaceutical"],["M11016","MYCOTA CREAM 25G",1,"Pharmaceutical"],["S12216","STUD SPRAY 12MLS",1,"Pharmaceutical"],["K11173","KALUMA WHITE BALM 9ML 12`S",12,"Pharmaceutical"],["S12147","SONAPEN STRONG BALM 12",12,"Pharmaceutical"],["L10982","LYSO BALM 2GM",1,"Pharmaceutical"],["Q9999","QUADRAJEL GEL 15GM",1,"Pharmaceutical"],["B11542","BEPANTHEN OINTMENT 30GM",1,"Pharmaceutical"],["O11039","OILATUM SOAP BAR 100GM",1,"Pharmaceutical"],["F11000","FASTUM GEL 20GM",1,"Pharmaceutical"],["A12144","AXE OIL (CHAPA SHOKA) 1'S",1,"Pharmaceutical"],["M11172","MENTHO PLUS BALM 9G",1,"Pharmaceutical"],["M12228","MOMATE CREAM 15G",1,"Pharmaceutical"],["C10532","CORN CAPS 5`S",5,"Pharmaceutical"],["I10494","INTAMNE CREAM 25GM",1,"Pharmaceutical"],["F11858","FUCIDERM CREAM 10G",1,"Pharmaceutical"],["F10508","FUTSIL SOLUTION",1,"Pharmaceutical"],["S10283","SCABION LOTION 60ML",1,"Pharmaceutical"],["F11048","FUNGISTAT CREAM",1,"Pharmaceutical"],["O11224","OATVEEN ECZEMA MOISTURIZING CREAM 150ML",1,"Pharmaceutical"],["O12289","OATVEEN ECZEMA MOISTURIZING CREAM 400ML",1,"Pharmaceutical"],["U11101","UNISTEN CREAM 20G",1,"Pharmaceutical"],["P11999","PRESARTAN H 50 TABS 28`S",28,"Pharmaceutical"],["G13466","GRABACIN POWDER 10G",1,"Pharmaceutical"],["C11074","CANDID POWDER 30G",1,"Pharmaceutical"],["D10978","DIPROSALIC OINTMENT 30G",1,"Pharmaceutical"],["T11881","TETRACYCLINE SKIN OINTMENT 15G",1,"Pharmaceutical"],["C10923","CAUSTIC PENCIL 95% BLUE",1,"Pharmaceutical"],["V13471","VOLINI GEL 30G",1,"Pharmaceutical"],["E13476","ELICA OINTMENT 30G",1,"Pharmaceutical"],["N11015","NORASH CREAM 20G",1,"Pharmaceutical"],["B11447","BENZYL BENZOATE LOTION 100ML",1,"Pharmaceutical"],["M12027","MUPIBAN B OINTMENT",1,"Pharmaceutical"],["S11905","SILVEX CREAM 250MG JAR",1,"Pharmaceutical"],["A11969","ANUSOL OINTMENT 25GM",1,"Pharmaceutical"],["P11101","POVIDONE IODINE 100ML",1,"Pharmaceutical"],["K10920","KETOCONAZOLE CREAM",1,"Pharmaceutical"],["A11971","ANUSOL SUPPOSITORIES 12`S",12,"Pharmaceutical"],["C10448","CALAMINE LOTION",1,"Pharmaceutical"],["S11494","SURGICAL SPIRIT 100ML",1,"Pharmaceutical"],["P10248","PROZIN CREAM 15G",1,"Pharmaceutical"],["Z10965","ZINC OXIDE OINTMENT 100GM",1,"Pharmaceutical"],["C10996","CERA VE MOISTURIZING CREAM 340G",1,"Pharmaceutical"],["C10495","CANDID TV SHAMPOO 60ML",1,"Pharmaceutical"],["B11571","BIOGAIA PROTECTIS BABY DROPS 5ML",1,"Pharmaceutical"],["E10922","EPIMOL B AP CREAM 400GM",1,"Pharmaceutical"],["T12014","TERBIBACT MIXI CREAM 15GM",1,"Pharmaceutical"],["M10694","MEBO HERBAL OINTMENT 15G",15,"Pharmaceutical"],["E10946","EPIDERM CREAM 15G",1,"Pharmaceutical"],["P10947","PERNEX AC 5% GEL 20GM",1,"Pharmaceutical"],["E10927","EXEVATE-MF OINTMENT 20G",1,"Pharmaceutical"],["F10641","FLAZINE CREAM 15G",1,"Pharmaceutical"],["S10952","SUDOCREAM 60GM",1,"Pharmaceutical"],["P12033","PHARMASAL OINTMENT 25G",1,"Pharmaceutical"],["P10523","PHARMASAL SPRAY 150ML",1,"Pharmaceutical"],["B12035","BONJELA GEL, 15GM ADULT",1,"Pharmaceutical"],["F10938","FUCIDIN CREAM 15GMS",1,"Pharmaceutical"],["B10939","BIO OIL 125ML",1,"Pharmaceutical"],["L11231","LUCODERM CREAM 30G",1,"Pharmaceutical"],["P10922","PANDERM CREAM 15G",1,"Pharmaceutical"],["E10928","ELOCOM OINT 15GM",1,"Pharmaceutical"],["R10917","REXIDINE MOUTH WASH 100ML",1,"Pharmaceutical"],["E11126","ELYCORT CREAM",1,"Pharmaceutical"],["E10704","ELYCORT OINTMENT 15GM",1,"Pharmaceutical"],["O12053","OVACARE TABS 30`S",30,"Pharmaceutical"],["D10986","DEEPHEAT RUB 67G",1,"Pharmaceutical"],["C10943","CANDID MOUTHPAINT 15ML",1,"Pharmaceutical"],["D11007","DREZ POWDER 10GM",1,"Pharmaceutical"],["E11041","EPIMAX CREAM 400GM",1,"Pharmaceutical"],["E10948","EPI-MAX GLYCERINE SOAP BAR 150GM",1,"Pharmaceutical"],["N11008","NAUMA PAIN BALM 20GM",1,"Pharmaceutical"],["D11011","DENTOGEL GEL 10G",1,"Pharmaceutical"],["V12189","VASELINE LIP THERAPY 20G",1,"Pharmaceutical"],["B10489","BENYLIN 4 FLU 200ML",1,"Pharmaceutical"],["C10999","CANDID B CREAM 30G",1,"Pharmaceutical"],["F12198","FASTUM GEL 50GM",1,"Pharmaceutical"],["C10651","CANDID BCREAM 20G",1,"Pharmaceutical"],["E12227","EMULSIFYING OINTMENT 500MG",1,"Pharmaceutical"],["M10958","MINOXIDIL 5% SOLUTION 60ML",1,"Pharmaceutical"],["C11082","CORSODYL MOUTHWASH MINT 100ML",1,"Pharmaceutical"],["K11004","KLENZIT GEL 15G",1,"Pharmaceutical"],["C11040","CANDID B LOTION 15ML",1,"Pharmaceutical"],["T12380","TRAVOCORT CREAM 10G",1,"Pharmaceutical"],["O10932","ONCOSIL CREAM",1,"Pharmaceutical"],["M12348","MICONAZOLE ORAL GEL 40g",1,"Pharmaceutical"],["U10934","UNIVIR CREAM 10GM",1,"Pharmaceutical"],["D12313","DIPROGENTA OINTMENT 15G",1,"Pharmaceutical"],["L11585","LETZGO GEL 30G",1,"Pharmaceutical"],["B10984","BETASON CREAM 15G",1,"Pharmaceutical"],["O11012","OLFEN GEL 20G",1,"Pharmaceutical"],["B10749","BETASON OINTMENT 15G",1,"Pharmaceutical"],["M10504","MOMATE F CREAM 10G",1,"Pharmaceutical"],["G11017","GLUCERNA TRIPLE CARE VANILLA 400GM",1,"Pharmaceutical"],["D10955","DAMELAN SUNSCREEN LOTION 60ML",1,"Pharmaceutical"],["C11095","CICAPLAST BAUME B5+ 100ML",1,"Pharmaceutical"],["O10972","OATVEEN AP MOISTURISING CREAM 400ML",1,"Pharmaceutical"],["L10012","LOFNAC GEL 30G",1,"Pharmaceutical"],["G11010","GRABACIN 3 OINTMENT 20G",1,"Pharmaceutical"],["C11190","CHLORHEXIDINE (HEXICHLOR)MOUHWASH 250ML",1,"Pharmaceutical"],["C12195","CAUSTIC PENCIL 40%- RED",1,"Pharmaceutical"],["D12251","DERMICIN 2% CREAM",1,"Pharmaceutical"],["M10965","MOMATE OINTMENT",1,"Pharmaceutical"],["S11010","STERODERM (MOMETASONE FUROATE) CREAM 15GM",1,"Pharmaceutical"],["S10992","STERODERM (MOMETASONE FUROATE) OINT 15GM",1,"Pharmaceutical"],["D11060","DIPROGENTA CREAM 15G",1,"Pharmaceutical"],["C11087","CLOBEDERM CREAM 10G",1,"Pharmaceutical"],["P11036","PODOSAL OINTMENT 10G",1,"Pharmaceutical"],["O11235","OATVEEN ULTRA CREAM 150ML",1,"Pharmaceutical"],["P10677","PROCYCLIDINE 5MG TABS 100'S",100,"Pharmaceutical"],["E11019","ELICASAL OINTMENT 30G",1,"Pharmaceutical"],["B11162","BIO OIL 25ML",1,"Pharmaceutical"],["A10681","ANTHELIOS OIL CONTROL FLUID 400 SPF50+ 50ML",1,"Pharmaceutical"],["A10971","ANTHELIOS SHAKA FLUID FACE 400 SPF50+ 50ML (SUNSCREEN)",1,"Pharmaceutical"],["L12420","LIQUID PARAFIN 100ML",1,"Pharmaceutical"],["E10965","EPIMOL B PLUS CRM 450GM",1,"Pharmaceutical"],["A12447","ACNESTAR CREAM",1,"Pharmaceutical"],["D11631","DURA TEARS EYE OINTMENT",1,"Pharmaceutical"],["G9996","GAUZE ROLL 1.5KG",1,"Pharmaceutical"],["L10923","LICEOMA LOTION 60ML",1,"Pharmaceutical"],["Z12464","ZUPRISAF OINT (MUPIROCIN) 10G",1,"Pharmaceutical"],["O11581","OATVEEN AP MOISTURISING CREAM 150ML",1,"Pharmaceutical"],["O12279","OATVEEN OINTMENT 300ML",1,"Pharmaceutical"],["D11056","DILTIGESIC GEL 2% 30G",1,"Pharmaceutical"],["S10505","SUDOCREAM 125GM",1,"Pharmaceutical"],["T11249","TACROLIMUS OINT O.1% (REMUS) 10G",1,"Pharmaceutical"],["C11155","CLOBEDERM OINTMENT 15G",1,"Pharmaceutical"],["B11060","BIO OIL 60ML",1,"Pharmaceutical"],["S11698","SKDERM CREAM 15G",1,"Pharmaceutical"],["D11699","DERMAMIX B CREAM",1,"Pharmaceutical"],["D12286","DYVON OINTMENT 0.005% 20GM",1,"Pharmaceutical"],["T12287","TACROVATE FORTE OINTMENT",1,"Pharmaceutical"],["M11072","MELACARE CREAM 15G",1,"Pharmaceutical"],["T12262","TESS BUCCAL PASTE 5GM",1,"Pharmaceutical"],["O11210","OLFEN GEL 50G",1,"Pharmaceutical"],["V10557","VITAMIN D INJ 1ML 1'S",1,"Pharmaceutical"],["A11102","ANTHELIOS SHAKA SPRAY SPF50+ 200ML",1,"Pharmaceutical"],["A10949","ANTHELIOS ULTRA FACE UV MUNE SPF50+ 50ML",1,"Pharmaceutical"],["B11104","BURN CREAM 20G",1,"Pharmaceutical"],["O10949","OPSITE SPRAY 100ML",1,"Pharmaceutical"],["A10803","ANDOLEX C ORAL RINSE 200ML",1,"Pharmaceutical"],["B12478","BECLOMIN LOTION 30ML",1,"Pharmaceutical"],["F10981","FASTUM GEL DISPENSER 100GM",1,"Pharmaceutical"],["D11201","DERMOVATE CREAM 20G",1,"Pharmaceutical"],["M10105","MAXRICH CREAM 150G",1,"Pharmaceutical"],["Z10975","ZASCAB 100ML (SACBION GEN)",1,"Pharmaceutical"],["A10106","ANDOLEX-C ANTIBACTERIAL (AB) MOUTHWASH 100ML",1,"Pharmaceutical"],["K11155","KLINCORD SOLUTION 10ML",1,"Pharmaceutical"],["D11306","DERMOFIX CREAM 20G",1,"Pharmaceutical"],["M12552","MALAREM DRY SYRUP 60ML",1,"Pharmaceutical"],["P11016","PERMETHRIN 5% CREAM 30G (SCARIN)",1,"Pharmaceutical"],["B10820","BONJELA JUNIOR GEL 15G",1,"Pharmaceutical"],["K10922","KETOCONAZOLE SOAP",1,"Pharmaceutical"],["H10938","HAZELLIC SOAP 75G",1,"Pharmaceutical"],["X11033","XYLOCAINE JELLY",1,"Pharmaceutical"],["M11164","MICONAZOLE CREAM",1,"Pharmaceutical"],["D12671","DIPROSONE CREAM 30G",1,"Pharmaceutical"],["C11352","CASTOR OIL 50ML",1,"Pharmaceutical"],["B12698","BENTOGEN CREAM 15GM",1,"Pharmaceutical"],["C11383","CLOZOLE-TRIO CREAM 15G",1,"Pharmaceutical"],["Z10983","ZYTEE RB GEL 10ML",1,"Pharmaceutical"],["S10931","SURGICAL SPIRIT 70% 5L",1,"Pharmaceutical"],["O12869","OSTEOCARE CHEWABLE 30'S",30,"Pharmaceutical"],["O11772","OPTILUBE LUBRICANT JELLY 42G",1,"Pharmaceutical"],["L10987","LORIX PLUS 60ML LOTION",1,"Pharmaceutical"],["G11080","GLUCERNA TRIPPLE CARE VANILLA POWDER 400GM",1,"Pharmaceutical"],["A11153","ALDOMET 250MG TABS 30'S",30,"Pharmaceutical"],["I10972","I.V CANNULA 20G (PINK) 100'S",100,"Pharmaceutical"],["M11357","MOXIFLOXACIN XG EYE/EAR DROP 5ML",1,"Pharmaceutical"],["C12895","CLOTRIMAZOLE (CANDISTAT PESS) 200MG 3\"S",3,"Pharmaceutical"],["M12994","MEBO HERBAL OINT 15G",1,"Pharmaceutical"],["M11342","MINFEN HEAT GEL 30G",1,"Pharmaceutical"],["B11343","BIOSCAB LOTION 100ML",1,"Pharmaceutical"],["P11574","PARAFIN GAUZE",1,"Pharmaceutical"],["D11575","DISPOSABLE SPECULUM ASSORTED",1,"Pharmaceutical"],["E10929","EYE PAD DRESSING",1,"Pharmaceutical"],["C11148","CHINA ROLLS",1,"Pharmaceutical"],["P10945","PROLENE MESH 6 *11",1,"Pharmaceutical"],["V11222","VICRYL 3/0",1,"Pharmaceutical"],["A11578","AUTOCLAVE TAPE",1,"Pharmaceutical"],["O10987","ORTHOPEDIC PADDING 6",1,"Pharmaceutical"],["B10967","BLOOD COLLECTION (BLUE) SODIUM CITRATE TUBE 100'S",1,"Pharmaceutical"],["D11273","DAZOLE-B CREAM 20GM",1,"Pharmaceutical"],["C11786","CLOB B CREAM 15G",1,"Pharmaceutical"],["P10608","P2 (ECEE 2 TABS 2`S) 0.75MG",1,"Pharmaceutical"],["T11591","TRANSPORT CHARGE",1,"Pharmaceutical"],["D10945","DIALYSIS CATEHTHER",1,"Pharmaceutical"],["C10449","CHLORPROMAZINE 25mg Tab",100,"Pharmaceutical"],["C10935","CHLORPROMAZINE 100MG TABS 100`S *cosmos*",100,"Pharmaceutical"],["P12088","PEG FILGRASTIM",1,"Pharmaceutical"],["C12374","CARTIFLEX FORTE TABS 30'S",30,"Pharmaceutical"],["E10949","EXAMINATION COUCHES",1,"Pharmaceutical"],["R10939","RESUSCITAIRE-BABY",1,"Pharmaceutical"],["C12470","CIPRO-DENK 750MG 10'S",1,"Pharmaceutical"],["I10979","IDEOS CHEWABLE TABS 30'S",30,"Pharmaceutical"],["B11132","BLUE TIP",1,"Pharmaceutical"],["D11400","DAPIGA 10 TABS 30'S",30,"Pharmaceutical"],["C11102","CLAXY 1.2 GM INJ",1,"Pharmaceutical"],["C12882","CEFOTAXIME INJECTION 1G (SURGITEC) 1'S",1,"Pharmaceutical"],["H11534","HAEMACCEL INFUSION 500ML",1,"Pharmaceutical"],["N11050","NIDOZOX SYRUP 100MG/5ML 60ML",1,"Pharmaceutical"],["V11635","VOUCHERS",1,"Pharmaceutical"],["F10974","FREE GIFT MUG",1,"Pharmaceutical"],["F11041","FREE CUSTOMIZED NOTE BOOK",1,"Pharmaceutical"],["C12135","CO-MICARDIS 40+12.5 28`s",28,"Pharmaceutical"],["C10731","CO-MICARDIS 80+12.5 28`s",28,"Pharmaceutical"],["T12208","TWYNSTA 80/10MG TABS 28`S",28,"Pharmaceutical"],["N12143","NILOL 20MG/50MG TABS 30`S",30,"Pharmaceutical"],["M11014","MICARDIS 80mg 28`s",28,"Pharmaceutical"],["T12207","TWYNSTA 40/5MG TABS 28`S",28,"Pharmaceutical"],["T11017","TWYNSTA 40/10MG TABS 28`S",28,"Pharmaceutical"],["T10477","TWYNSTA 80/5MG TABS 28`S",28,"Pharmaceutical"],["Z11019","ZYNCET 10MG TABS 50`S",50,"Pharmaceutical"],["N12170","NORVASC 10MG TABS 30`S",30,"Pharmaceutical"],["N10953","NORVASC 5mg",30,"Pharmaceutical"],["G11192","GALVUS(VILDAGLIPTIN) TABS 50MG 28`S",28,"Pharmaceutical"],["A10958","ATORVASTATIN 40MG 30`S",30,"Pharmaceutical"],["C11106","CARCA 6.25MG TABS 30'S",30,"Pharmaceutical"],["N10674","NEBI H TABS 28'S",28,"Pharmaceutical"],["L10638","LASIX 40MG TABS 20`S",20,"Pharmaceutical"],["N12161","NEBILONG 2.5MG TABS 30`S",30,"Pharmaceutical"],["G10993","GLENTEL CT 40MG TABS 30`S",30,"Pharmaceutical"],["O9998","ONTEL 40MG TABS 30`S",30,"Pharmaceutical"],["O12176","ONTEL 40H TABS 30`S",30,"Pharmaceutical"],["N11039","NEBILONG 5MG TABS 30`S",30,"Pharmaceutical"],["N11038","NEBILONG 10MG TABS 30`S",30,"Pharmaceutical"],["A11569","ATACAN PLUS TABS 16/12.5MG 28`S",28,"Pharmaceutical"],["L11566","LIPITOR 20MG TABS 30`S",30,"Pharmaceutical"],["L11026","LIPITOR 40MG TABS 30`S",30,"Pharmaceutical"],["A12182","ATACAND 8mg TABS 28`S",28,"Pharmaceutical"],["B12243","BI-PRETERAX 10/2.5MG 30`s",30,"Pharmaceutical"],["B11004","BI-PRETERAX 5/1.25mg",30,"Pharmaceutical"],["Z10496","ZIAK 5 MG/6.25MG 30`S",30,"Pharmaceutical"],["B11008","BETASERC 8MG",100,"Pharmaceutical"],["A11028","ATACAND PLUS 16/12.5MG TABS 28`S",28,"Pharmaceutical"],["A10660","AZTOR 20MG TABS 50`S",50,"Pharmaceutical"],["T12180","TERBISIL 250MG TABS 14`S",14,"Pharmaceutical"],["A11042","AZTOR 10MG TABS 50`S",50,"Pharmaceutical"],["A11187","ATACAND 16 TABS 28`S",28,"Pharmaceutical"],["A12245","AZTOR 40MG TABS 10`S",10,"Pharmaceutical"],["L11051","LYRICA 75MG TABS 28`S",28,"Pharmaceutical"],["C11228","CARCA 25MG TAB'S 30'S",30,"Pharmaceutical"],["T11074","TELTAS 40MG TABS 30'S",30,"Pharmaceutical"],["P11094","PREGABALIN 75MG (COSMOS) 30`S",30,"Pharmaceutical"],["C12327","CILNITEL 5/40 CT TABS 30'S",30,"Pharmaceutical"],["D11552","DIURIDE 20MG TABS 20`S",20,"Pharmaceutical"],["T11049","TORAS DENK TORSEMIDE TABS 10MG 30`S",30,"Pharmaceutical"],["L10533","LOSARTAS 50MG TABS 28`S",28,"Pharmaceutical"],["N11036","NATRIXAM 1.5/5MG TABS 30`S",30,"Pharmaceutical"],["R12231","ROZAVEL 10MG TABS 30`S",30,"Pharmaceutical"],["T11051","TORSEWIN 10MG TABS 30`S",30,"Pharmaceutical"],["X12162","XARELTO 20MG 14`S",14,"Pharmaceutical"],["X11558","XARELTO 15MG TABS 14`S",1,"Pharmaceutical"],["R10960","ROZAVEL 5MG TABS 30`S",30,"Pharmaceutical"],["T10482","TORSEWIN 20MG TABS 30`S",30,"Pharmaceutical"],["M11087","MIRABA 25 TABS 10'S",10,"Pharmaceutical"],["Z11022","ZESTORETIC 20MG TABS 28'S",28,"Pharmaceutical"],["U10297","UPERIO TABS 50MG 28'S",28,"Pharmaceutical"],["G10927","GLIPITA M 50/1000 TABS 30'S",30,"Pharmaceutical"],["H10934","HYDRALAZINE 25MG TABS 100'S",100,"Pharmaceutical"],["B10930","BIPRETEREX 5MG/1.25MG TABS 30'S",30,"Pharmaceutical"],["E11090","ECOSPRIN 75MG TABS 28'S",28,"Pharmaceutical"],["A10968","AMTEL 80/10MG TABS 30`S",30,"Pharmaceutical"],["C11048","CRESTOR 10MG TABS 28`S ORG*",28,"Pharmaceutical"],["C11049","CRESTOR 20MG TABS 28`S ORG*",28,"Pharmaceutical"],["B12259","BETALOC ZOK 25MG TABS 14'S",14,"Pharmaceutical"],["Z12290","ZYLTAN H TABS 30'S",30,"Pharmaceutical"],["O12260","ONTEL 80MG TABS 30'S (TELMISARTAN)",30,"Pharmaceutical"],["L10540","LINVESTA-EMP TABS 5/25MG 28'S",28,"Pharmaceutical"],["L10541","LINVESTA-EMP TABS 5/10MG 28'S",28,"Pharmaceutical"],["C11193","CILVAS 10MG TABS 28`S",28,"Pharmaceutical"],["A12258","ATENOL 100MG TABS 28`S",28,"Pharmaceutical"],["C12202","CILVAS 10MG TABS 30`S",30,"Pharmaceutical"],["C10643","CALCIGARD RETARD 20MG TABS 100`S",100,"Pharmaceutical"],["O10741","ONTEL 40MG AM TABS 30`S",30,"Pharmaceutical"],["D11058","DIAMOX 250MG TABS 100`S",100,"Pharmaceutical"],["N11621","NAPRIN 500MG TABS 30'S",30,"Pharmaceutical"],["T10990","TELGOOD (TELMISARTAN) 40AM 30'S",30,"Pharmaceutical"],["N11334","NEBIGOOD 5 30'S",30,"Pharmaceutical"],["T11057","TELGOOD (TELMISARTAN) 80AM 30'S",30,"Pharmaceutical"],["R11186","RETEN H",30,"Pharmaceutical"],["L10500","LIPIGLAX 10MG TABS 28`S",28,"Pharmaceutical"],["L11007","LIPIGLAX 80MG TABS 10`S",10,"Pharmaceutical"],["R12224","REPACE-H TABS 30`S",30,"Pharmaceutical"],["A12239","ASOMEX D5 TABS",1,"Pharmaceutical"],["C12332","CILNITEL 10/80 CT TABS 30'S",30,"Pharmaceutical"],["C10502","COMBIVAS 20MG TABS 30`S",30,"Pharmaceutical"],["W11074","WELLWOMAN PLUS OMEGA 56'S",56,"Pharmaceutical"],["R12360","ROVISTA TABS 10MG 30'S",30,"Pharmaceutical"],["C10763","CEREGARD TABS 10'S",10,"Pharmaceutical"],["N10949","NORPLAT S TABS 75MG 10'S",10,"Pharmaceutical"],["N10764","NEBIGOOD AM TABS 30'S",30,"Pharmaceutical"],["N11020","NIMODIPINE 30MG TABS 100'S (NIMOTOP)",100,"Pharmaceutical"],["T11166","TELTAS 80H TABS 30'S",30,"Pharmaceutical"],["P11276","PITAVA 4MG",30,"Pharmaceutical"],["C10787","COVERAM 5/5MG TABS 30`S ENG",30,"Pharmaceutical"],["A10522","ATORID 20 TABS 30`S",30,"Pharmaceutical"],["E10677","EZETEMIBE 10MG",30,"Pharmaceutical"],["L11115","LIPITOR 40MG TABS 30`S ENG*",30,"Pharmaceutical"],["L12428","LINEZOLID 600MG TABS 10'S",10,"Pharmaceutical"],["P10311","PLAVIX 75MG TABS 30'S",30,"Pharmaceutical"],["A12454","AMLOSUN 5MG TABS 30'S",30,"Pharmaceutical"],["G11173","GABIX 300MG TABS 10'S",10,"Pharmaceutical"],["T10101","TELMISARTAN 40MG 30'S (TELMED)",30,"Pharmaceutical"],["T10513","TELMISARTAN 40H 30'S (TELMED H)",30,"Pharmaceutical"],["A11066","AMLOSUN 10MG TABS 30'S",30,"Pharmaceutical"],["A12455","AMLOVAS 5MG TABS 30'S",30,"Pharmaceutical"],["A10790","AMLOVAS 10MG TABS 30'S",1,"Pharmaceutical"],["O12438","OLMESAR 40MG TABS 28'S",28,"Pharmaceutical"],["A10791","AMLOVAS 10MG TABS 30S",30,"Pharmaceutical"],["A11062","ACETAZOLAMIDE 250MG TABS 112'S",112,"Pharmaceutical"],["C12240","COMBIVAS 10MG TABS 30`S",30,"Pharmaceutical"],["R10979","RITALIN 10MG TABLETS 30'S (METPHEN)",30,"Pharmaceutical"],["C11130","CILNITEL 10/40 CT TABS 30'S",30,"Pharmaceutical"],["I11248","IMDUR 60MG TABS 30'S",30,"Pharmaceutical"],["N12365","NEBILONG H TABS 30`S",30,"Pharmaceutical"],["U11149","UPERIO TABS 100MG",28,"Pharmaceutical"],["A11687","ATOVA 20MG TABS 30'S",30,"Pharmaceutical"],["A10502","AMLODENK 5MG TABS 50`S",50,"Pharmaceutical"],["A11205","ATORID 10 TABS 30`S",30,"Pharmaceutical"],["N11076","NEBILONG AM TABS 30'S",30,"Pharmaceutical"],["T12261","TENORETIC 100MG TABS 28'S",28,"Pharmaceutical"],["O11062","OMRON BP MACHINE M3",1,"Pharmaceutical"],["T10982","TIARE 90MG (TICAGRELOR)TABS 30'S",30,"Pharmaceutical"],["C10669","CARVEDILOL 3.125MG TABS 30'S",30,"Pharmaceutical"],["P10506","PIOGLUC 30MG TABS 30'S",30,"Pharmaceutical"],["A11612","ADVANT 8MG TABS 14'S",14,"Pharmaceutical"],["D10677","DICARD 100MG TABS 30`S",30,"Pharmaceutical"],["T10303","TELMISARTAN H 80/12.5 (SAFETELMI) 30'S",30,"Pharmaceutical"],["A11114","ASOMEX LT TABS 30'S",30,"Pharmaceutical"],["C10692","CIALIS 20MG TABS 4'S",4,"Pharmaceutical"],["G10956","GLENTEL CT 80MG TABS 30`S",30,"Pharmaceutical"],["C11200","CILNITEL 5/80 CT TABS 30'S",30,"Pharmaceutical"],["C12468","CIALIS 5MG TABS 28'S",28,"Pharmaceutical"],["A10485","AMARYL 2MG TABS 30`S",30,"Pharmaceutical"],["C12494","CONCOR 10 TABS 30`S",30,"Pharmaceutical"],["E12491","EXFORGE 10/160MGTABS 28`S",28,"Pharmaceutical"],["O11139","ONTEL 80AM TABS 30'S",30,"Pharmaceutical"],["Z11352","ZIAK 10MG/6.25MG 30`S",30,"Pharmaceutical"],["M11129","METOPROLOL INJECTION",1,"Pharmaceutical"],["P11686","PROSAN HZ TABS 30'S",30,"Pharmaceutical"],["E10543","EXFORGE HCT 10/160MG/12.5MG TABS 28`S",28,"Pharmaceutical"],["A10940","ASOMEX 5MG TABS 30`S",30,"Pharmaceutical"],["W10491","WINZAART CT TABS 30'S",30,"Pharmaceutical"],["C10968","CALMIRELAX TABS 30'S",30,"Pharmaceutical"],["A11247","AZTOR 40MG TABS 30'S",30,"Pharmaceutical"],["N10971","NEBIVOLOL 5MG 30'S",30,"Pharmaceutical"],["T12548","TELMISARTAN 80MG 30'S (TELGOOD)",30,"Pharmaceutical"],["T11008","TOPAMAX 50MG 60'S",60,"Pharmaceutical"],["T11279","TOPAMAX 25MG TABS 60'S",60,"Pharmaceutical"],["A11289","APIXABAN 5MG",30,"Pharmaceutical"],["P10996","PREDNISONE TABS 5MG 100`s (BLUE)",100,"Pharmaceutical"],["L10952","LIPITAS 20MG",30,"Pharmaceutical"],["A10976","ATENOL 50MG TABS 100'S (LONET)",100,"Pharmaceutical"],["A10936","APIXABAN 2.5MG",30,"Pharmaceutical"],["A10739","AMLODIPINE (AMLODIP) 5MG TABS 30`S",30,"Pharmaceutical"],["I12669","IROVEL 300MG TABS",30,"Pharmaceutical"],["C11065","CILNITEL 10/80 TABS 30'S",30,"Pharmaceutical"],["N11085","NORADRENALINE INJ 1's",1,"Pharmaceutical"],["C11035","CARCA 3.125MG TABS 30'S",30,"Pharmaceutical"],["L10983","LYRICA 25MG TABS 28`S",28,"Pharmaceutical"],["C10948","CLONIDINE 0.1MG TABS 100'S",100,"Pharmaceutical"],["A12883","ATORVA 20MG",30,"Pharmaceutical"],["A10979","ATORVA 40MG",30,"Pharmaceutical"],["A10951","AMLODENK 10MG TABS 50`S",50,"Pharmaceutical"],["Z10762","ZYROVA 5MG 30'S",30,"Pharmaceutical"],["Z11144","ZYROVA 10MG 30'S",30,"Pharmaceutical"],["Z11277","ZYROVA 20MG 30'S",30,"Pharmaceutical"],["L10930","LOSACAR H 30'S",30,"Pharmaceutical"],["A10942","AMTEL 40/5MG TABS 30`S",30,"Pharmaceutical"],["A11169","ALDOMET 500MG TABS 30'S",1,"Pharmaceutical"],["C11168","CILNEED 5MG TABS 30'S",30,"Pharmaceutical"],["A11189","AMIODARONE INJECTION 5'S",5,"Pharmaceutical"],["A11088","AZIL 4OMG TABS 30'S",30,"Pharmaceutical"],["O11197","OLMESAR AM 5MG TABS 28'S",28,"Pharmaceutical"],["A11050","ATREST 0.5MG TABS 30`S",1,"Pharmaceutical"],["G12734","GLYMPA 25/5 TABS 30'S",30,"Pharmaceutical"],["A12728","ARBITEL AM TABS 30'S",30,"Pharmaceutical"],["V10943","VACUTRO 49MG/51MG TABS 28'S",28,"Pharmaceutical"],["C10952","CILNEED 20MG TABS 30'S",30,"Pharmaceutical"],["A11223","AMLOTEL Q 40/5MG 30'S",30,"Pharmaceutical"],["A11303","AMLOTEL Q 80/10MG 30'S",30,"Pharmaceutical"],["I11559","IMIPRAMINE 25MG 28S",28,"Pharmaceutical"],["Q10759","QUESTRAN(COLESTYRAMIN)4MG SACHETS 1'S",1,"Pharmaceutical"],["A12953","ATORID 40 TABS 30`S",30,"Pharmaceutical"],["S11021","STREPSILS LEMON & HONEY 24*6 TABS",144,"Pharmaceutical"],["S11412","SINEMET PLUS 25MG/100MG",30,"Pharmaceutical"],["V10970","VITAMIN D3 ESSENTIAL 180'S",180,"Pharmaceutical"],["E11584","ENALAPRIL 5MG TABS 100'S",100,"Pharmaceutical"],["E11585","ENALAPRIL 10MG TABS 100'S",100,"Pharmaceutical"],["M11132","MICROMOL SUSP 60ML",1,"Pharmaceutical"],["D10987","DOBUTAMINE INJECTION 250MG 2'S",2,"Pharmaceutical"],["V12933","VALSARGOOD 200MG 30's",30,"Pharmaceutical"],["L10336","LOMOH 80MG INJ 1'S",1,"Pharmaceutical"],["B10986","BISOPROLOL 5MG TABS 28'S",30,"Pharmaceutical"],["S11113","SODIUM BICARBONATE 8.4% 10ML INJ 10'S",10,"Pharmaceutical"],["S12843","SLOW SODIUM 600MG 100'S",100,"Pharmaceutical"],["V12932","VALSARGOOD 100mg 30's",300,"Pharmaceutical"],["A11338","ATORID 80MG TABS 30`S",30,"Pharmaceutical"],["S11447","SODIUM BICARBONATE 600MGTABS 100'S",100,"Pharmaceutical"],["P10550","PROPRANOLOL TABS 40MG 28`S",28,"Pharmaceutical"],["W10990","WARFARIN 3MG TABS 28`S",28,"Pharmaceutical"],["W11106","WARFARIN 1MG TABS 28`S",28,"Pharmaceutical"],["M12951","METOZ 5MG TABS 30'S",30,"Pharmaceutical"],["B11012","BISOPROLOL 2.5MG TABS 28'S",30,"Pharmaceutical"],["I11080","I.V CANNULA 18G (GREEN) 100'S",100,"Pharmaceutical"],["A11198","ATORVASTATIN 40MG 28'S",28,"Pharmaceutical"],["C11215","CARDINOL 50MG 28'S",28,"Pharmaceutical"],["A11022","AZTOR 20MG 10'S",10,"Pharmaceutical"],["L11686","LIPITIN A-20 (ATORVASTATIN) 20MG 30'S",30,"Pharmaceutical"],["N11079","NERVOPLEX TAB'S 10'S",10,"Pharmaceutical"],["P10690","PENS INK",1,"Pharmaceutical"],["S10961","SYSTANE ULTRA EYE DROPS 10ML",1,"Pharmaceutical"],["P13354","PEARDINE MOUTHWASH 100ML",1,"Pharmaceutical"],["H10981","HIGH FLOW OXYGEN NASAL CANNULA",1,"Pharmaceutical"],["L11027","ADHENSIVE STERILE DRAPE 20CM*10CM",1,"Pharmaceutical"],["S10612","SECNIDAZOLE DS (SEZOLE DS)",2,"Pharmaceutical"],["P11406","PRICE ADJUSTMENT",1,"Pharmaceutical"],["L11596","LORATIDINE 100ML SYRUP",1,"Pharmaceutical"]];
      try{if(localStorage.getItem(FLAG))return}catch(e){return}
      var at={};items.forEach(function(i,n){at[i.code]=n});
      LIST.forEach(function(r){
        var code=r[0],n=at[code];
        if(n!==undefined){items[n].desc=r[1];items[n].unit=r[2];items[n].sub=r[3]}
        else{items.push({code:code,bar:'',desc:r[1],unit:r[2],ing:'-',sub:r[3],tax:'VAT 0 %',inc:0,pl:0,phy:1,ctl:0,blk:0,eco:0});at[code]=items.length-1}
      });
      save();
      try{localStorage.setItem(FLAG,'1')}catch(e){}
    })();
    function save(){try{localStorage.setItem(KEY,JSON.stringify(items))}catch(e){}document.dispatchEvent(new Event('nc-items-changed'))}
    /* Receipts and the price formula write the item list too: take it up, so the next save does not overwrite their costs. */
    document.addEventListener('nc-items-changed',function(){try{var v=JSON.parse(localStorage.getItem(KEY));if(Array.isArray(v))items=v}catch(e){}render()});
    function genCode(name){
      var m=String(name).toUpperCase().match(/[A-Z]/);if(!m)return '';
      var L=m[0],mx=10000;
      items.forEach(function(i){if(i.code.charAt(0)===L&&/^[0-9]+$/.test(i.code.slice(1))&&+i.code.slice(1)>mx)mx=+i.code.slice(1)});
      return L+(mx+1);
    }
    var sel={},page=0,delArm=0,delT=null,mT=null,editing=null;
    var esc=function(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    var selKeys=function(){return Object.keys(sel).filter(function(k){return sel[k]})};
    function note(t){$('iMsg').textContent=t;clearTimeout(mT);mT=setTimeout(function(){$('iMsg').textContent=''},4000)}
    function resetDel(){delArm=0;$('iDel').textContent='Delete'}
    function subs(){return ['Pharmaceutical','Non-pharm']}
    function view(){
      var q=$('iq').value.trim().toLowerCase(),sg=$('iSub').value;
      return items.filter(function(i){return (!sg||i.sub===sg)&&(!q||(i.code+' '+i.desc+' '+i.sub).toLowerCase().indexOf(q)>-1)}).sort(function(a,b){return a.desc.localeCompare(b.desc)});
    }
    function render(){
      var cur=$('iSub').value,s=subs();
      $('iSub').innerHTML="<option value=''>All subgroups</option>"+s.map(function(x){return `<option>${esc(x)}</option>`}).join('');
      $('iSub').value=s.indexOf(cur)>-1?cur:'';
      var list=view(),n=+$('iRows').value,pages=Math.max(1,Math.ceil(list.length/n));
      if(page>=pages)page=pages-1;
      var from=page*n,rows=list.slice(from,from+n);
      var all=rows.length>0&&rows.every(function(i){return sel[i.code]});
      $('iCount').innerHTML=`<b>${rows.length}</b> items displayed out of <b>${items.length}</b> items`;
      $('it').innerHTML=`<thead><tr><th><input type='checkbox' id='iAllCb' aria-label='Select all on page' ${all?'checked':''}></th><th>Code</th><th>Name</th><th>Unit</th><th>SubGroup</th><th>Tax</th><th>Price</th><th>Cost</th>${FL.map(function(f){return `<th>${f[1]}</th>`}).join('')}</tr></thead><tbody>`+(rows.length?rows.map(function(i){return `<tr class='${sel[i.code]?'sel':''}' data-code='${esc(i.code)}'><td><input type='checkbox' data-sel='${esc(i.code)}' ${sel[i.code]?'checked':''} aria-label='Select ${esc(i.code)}'></td><td><button class='lk' data-edit='${esc(i.code)}'>${esc(i.code)}</button></td><td class='d'>${esc(i.desc)}</td><td class='r'>${esc(i.unit)}</td><td>${esc(i.sub)}</td><td>${esc(i.tax)}</td><td class='r'>${Number(i.price||0).toLocaleString('en-US')}</td><td class='r'>${Number((+(i.cost||0))*(Number(i.unit)>0?Number(i.unit):1)).toLocaleString('en-US')}</td>`+FL.map(function(f){return `<td><input type='checkbox' disabled ${i[f[0]]?'checked':''} aria-label='${f[1]}'></td>`}).join('')+'</tr>'}).join(''):`<tr><td class='empty' colspan='12'>No items match your search.</td></tr>`)+'</tbody>';
      $('iRange').textContent=list.length?`${from+1}-${from+rows.length} of ${list.length}`:'0-0 of 0';
      $('iPrev').disabled=page===0;$('iNext').disabled=page>=pages-1;
    }
    function openForm(code,fromSM){
      var it=code?items.filter(function(i){return i.code===code})[0]:null;
      editing=it?it.code:null;
      $('iFt').textContent=it?'Edit item':'New item';
      $('fCode').value=it?it.code:'';$('fDesc').value=it?it.desc:'';
      $('fUnit').value=it?it.unit:'';$('fSub').value=it?it.sub:'Pharmaceutical';
      $('fTax').value=it?it.tax:'VAT 0 %';$('fTrade').value=it&&it.trade!=null?it.trade:'';$('fWsale').value=it&&it.wsale!=null?it.wsale:'';$('fMin').value=it&&it.minP!=null?it.minP:'';$('fMax').value=it&&it.maxP!=null?it.maxP:'';$('fPrice').value=it&&it.price!=null?it.price:'';$('fCost').value=it&&it.cost!=null?Math.round(window.ncLastPack(it)*10000)/10000:'';$('fAvg').value=it&&it.avgCost!=null?Math.round(window.ncAvgPack(it)*10000)/10000:'';$('fAvg').dataset.orig=$('fAvg').value;$('fAvg').dataset.unitAvg=it&&it.avgCost!=null?it.avgCost:0;
      FF.forEach(function(f){$('mFlags').querySelector('[data-f='+f[0]+']').checked=it?!!it[f[0]]:f[0]==='phy'});
      $('fErr').textContent='';applyLock(!!fromSM);$('iModal').hidden=false;$('fDesc').focus();
    }
    $('mFlags').innerHTML=FF.map(function(f){return `<label><input type='checkbox' data-f='${f[0]}'> ${f[1]}</label>`}).join('');
    $('it').onchange=function(e){
      var t=e.target;
      if(t.id==='iAllCb'){var n=+$('iRows').value;view().slice(page*n,page*n+n).forEach(function(i){sel[i.code]=t.checked?1:0})}
      else if(t.dataset.sel!==undefined){sel[t.dataset.sel]=t.checked?1:0}
      render();
    };
    $('it').onclick=function(e){
      var b=e.target.closest('[data-edit]');if(b){openForm(b.dataset.edit);return}
      if(e.target.closest('input,button'))return;
      var tr=e.target.closest('tbody tr[data-code]');if(!tr)return;
      var k=tr.dataset.code,only=sel[k]&&selKeys().length===1;sel={};if(!only)sel[k]=1;render();
    };
    $('iq').oninput=function(){page=0;render()};
    $('iqx').onclick=function(){$('iq').value='';page=0;render();$('iq').focus()};
    $('iSub').onchange=function(){page=0;render()};
    $('iRows').onchange=function(){page=0;render()};
    $('iPrev').onclick=function(){page--;render()};
    $('iNext').onclick=function(){page++;render()};
    $('iFilter').onclick=function(){$('iFilt').hidden=!$('iFilt').hidden};
    $('iNew').onclick=function(){openForm(null)};
    $('iEdit').onclick=function(){var k=selKeys();if(k.length!==1){note('Select one item to edit.');return}openForm(k[0])};
    $('iAct').onclick=function(e){e.stopPropagation();$('iMenu').hidden=!$('iMenu').hidden};
    function setBlk(v){var k=selKeys();if(!k.length){note('Select the items first.');return}items.forEach(function(i){if(sel[i.code])i.blk=v});save();render();note(k.length+' item(s) '+(v?'blocked':'unblocked')+'.')}
    $('iBlk').onclick=function(){setBlk(1)};
    $('iUnb').onclick=function(){setBlk(0)};
    document.addEventListener('click',function(){$('iMenu').hidden=true});
    $('iDel').onclick=function(){
      var k=selKeys();
      if(!k.length){note('Select the items to delete first.');return}
      ncConfirmDelete('Are you sure you want to delete '+k.length+' item(s)? This action cannot be undone.',function(){
      items=items.filter(function(i){return !sel[i.code]});sel={};save();resetDel();render();note(k.length+' item(s) deleted.');});
    };
    $('fCancel').onclick=function(){$('iModal').hidden=true};
    function applyLock(on){
      $('fDesc').readOnly=on;$('fUnit').readOnly=on;$('fSub').disabled=on;
      ['phy','ctl'].forEach(function(f){$('mFlags').querySelector('[data-f='+f+']').disabled=on});
      $('fPrice').closest('label').hidden=on;$('fTrade').closest('label').hidden=on;
    }
    window.invEditItem=function(code){openForm(code,true)};
    window.invSetFlag=function(code,flag,on){var it=items.filter(function(i){return i.code===code})[0];if(it){it[flag]=on?1:0;save()}};
    document.addEventListener('keydown',function(e){if(e.key==='Escape'){$('iModal').hidden=true;$('iMenu').hidden=true}});
    $('fDesc').oninput=function(){if(!editing)$('fCode').value=genCode($('fDesc').value)};
    /* The form shows the average per pack. It is stored per unit: the stored value is kept unless the figure was changed. */
    function avgFromForm(unit){var f=$('fAvg');if(f.value===f.dataset.orig)return Number(f.dataset.unitAvg)||0;return (+f.value||0)/(unit>0?unit:1)}
    $('iForm').onsubmit=function(e){
      e.preventDefault();
      var desc=$('fDesc').value.trim(),unit=+$('fUnit').value,err='',code=editing||genCode(desc);
      if(!desc)err='Enter a name.';
      else if(!code)err='The name needs at least one letter so a code can be generated.';
      else if(!(unit>0))err='Unit must be a number greater than 0.';
      else if(items.some(function(i){return i.code.toLowerCase()===code.toLowerCase()&&i.code!==editing}))err='That code already exists.';
      if(err){$('fErr').textContent=err;return}
      var o={code:code,desc:desc,unit:unit,sub:$('fSub').value,tax:$('fTax').value,price:+$('fPrice').value||0,cost:(+$('fCost').value||0)/(unit>0?unit:1),avgCost:avgFromForm(unit),trade:+$('fTrade').value||0,wsale:+$('fWsale').value||0,minP:+$('fMin').value||0,maxP:+$('fMax').value||0};
      FF.forEach(function(f){o[f[0]]=$('mFlags').querySelector('[data-f='+f[0]+']').checked?1:0});
      o.blk=editing?((items.filter(function(i){return i.code===editing})[0]||{}).blk||0):0;
      if(editing){var ix=items.findIndex(function(i){return i.code===editing});items[ix]=o;if(editing!==code)delete sel[editing]}
      else items.push(o);
      save();$('iModal').hidden=true;render();note(editing?'Item updated.':'Item added with code '+code+'.');
    };
    // Persist the seeded inventory on first launch so the Quotations module,
    // which reads nc_inventory_items from localStorage, can see the same items.
    save();
    render();
  })();
  (function priceFormula(){
    var KEY='nc_price_formula',IKEY='nc_inventory_items';
    var $p=function(id){return document.getElementById(id)};
    var esc=function(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    var money=function(n){return (+n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    function items(){try{return JSON.parse(localStorage.getItem(IKEY))||[]}catch(e){return []}}
    function note(t,bad){$p('pfNote').textContent=t;$p('pfNote').style.color=bad?'#b3261e':''}
    function rule(){var f=window.ncPriceFormula();$p('pfRule').textContent='Cost basis: '+(f.basis==='last'?'last cost':'average cost')+'. Minimum = cost x '+f.minX+', wholesale = cost x '+f.wsX+', maximum = cost x '+f.maxX+'.'}
    function fill(){var f=window.ncPriceFormula();$p('pfBasis').value=f.basis;$p('pfMin').value=f.minX;$p('pfWs').value=f.wsX;$p('pfMax').value=f.maxX;rule()}
    function render(){
      var f=window.ncPriceFormula(),q=($p('pfSearch').value||'').trim().toLowerCase();
      var rows=items().filter(function(i){return i&&(i.code||i.id)&&!i.blk&&(+i.cost>0||+i.avgCost>0)&&(!q||(String(i.code)+' '+String(i.desc||'')).toLowerCase().indexOf(q)>=0)}).sort(function(a,b){return String(a.code).localeCompare(String(b.code))});
      $p('pfBody').innerHTML=rows.map(function(i){var base=(f.basis==='last'?(+i.cost||0):(+i.avgCost||+i.cost||0))*window.ncPackSize(i);return '<tr><td>'+esc(i.code)+'</td><td>'+esc(i.desc||'')+'</td><td class="r">'+money(window.ncLastPack(i))+'</td><td class="r">'+money(window.ncAvgPack(i))+'</td><td class="r">'+money(base)+'</td><td class="r">'+money(i.minP)+'</td><td class="r">'+money(i.wsale)+'</td><td class="r">'+money(i.maxP)+'</td></tr>'}).join('')||"<tr><td colspan='8'>No items to show.</td></tr>";
      $p('pfCount').textContent=rows.length+(rows.length===1?' item':' items')+' with a cost';
    }
    $p('pfSearch').oninput=render;
    $p('pfForm').onsubmit=function(e){
      e.preventDefault();
      var b=$p('pfBasis').value,m=+$p('pfMin').value,w=+$p('pfWs').value,x=+$p('pfMax').value;
      if(!(m>0&&w>0&&x>0)){note('Enter a factor above zero for minimum, wholesale and maximum.',true);return}
      try{localStorage.setItem(KEY,JSON.stringify({basis:b==='last'?'last':'avg',minX:m,wsX:w,maxX:x}))}catch(err){note('Could not save the formula. Check the browser storage.',true);return}
      var all=items(),priced=0;
      all.forEach(function(it){if(window.ncApplyCosts(it))priced++});
      try{localStorage.setItem(IKEY,JSON.stringify(all))}catch(err){note('Could not save the prices. Check the browser storage.',true);return}
      document.dispatchEvent(new Event('nc-items-changed'));
      fill();render();
      note('Formula saved. '+priced+(priced===1?' item':' items')+' priced.');
    };
    window.pfOpen=function(){fill();render();note('')};
    document.addEventListener('nc-items-changed',function(){if(!$p('v-price-formula').hidden)render()});
  })();
  (function dash(){
    var MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var CL=['#1f8a4c','#2f5fb3','#f0b429','#7b4bb7','#9aa4b2'];
    var RG=[],CT=[],SP=[];
    function ld(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
    var esc=function(t){return String(t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    /* Cost of one unit on a sale or credit: the cost posted with its stock movement, or the item's current cost for older records. */
    function unitCost(l,it){return (l.ucost!=null&&l.ucost!=='')?+l.ucost:(it&&it.cost?+it.cost*window.ncPcsPer(l.code,l.pw):0)}
    /* Build flat sales lines: every quotation line joined to its item (sub-group, cost) and customer (group) */
    function lines(){
      var items={},custs={};
      ld('nc_inventory_items').forEach(function(i){items[i.code]=i});
      ld('nc_customers').forEach(function(c){custs[c.id]=c});
      var out=[];
      /* Dashboard counts POSTED cash invoices and POSTED sales invoices only. Quotations and unposted drafts are ignored. */
      ld('nc_cash_invoices').concat(ld('nc_sales_invoices')).filter(function(c){return c.batched}).map(function(c){return {no:c.no,date:c.date,items:c.items,amount:c.amount,customerId:c.acct,customerName:c.acctName,doneBy:c.doneBy,salesRep:c.salesRep,time:c.time}}).forEach(function(q){
        var c=custs[q.customerId],grp=c?c.cn:'Walk-in / Unregistered',loc=c?(c.location||'Unassigned'):'Walk-in / Unregistered',who=(q.salesRep||'').trim()||'Unassigned',nm=c?c.name:(q.customerName||'Unknown');
        var d=String(q.date||'').split('-');if(d.length!==3)return;
        var dt=new Date(+d[0],+d[1]-1,+d[2]);var h=/^\d{1,2}:\d{2}/.test(q.time||'')?+String(q.time).split(':')[0]:null;
        var base={q:q.no,dt:dt,cid:q.customerId||nm,cname:nm,grp:grp,loc:loc,who:who,h:h};
        if(Array.isArray(q.items)&&q.items.length){
          q.items.forEach(function(l,ix){
            var it=items[l.code],gross=l.price*l.qty,net=gross-gross*(l.disc||0)/100;
            var uc=unitCost(l,it),cost=uc*l.qty;
            out.push({q:base.q,dt:dt,cid:base.cid,cname:nm,grp:grp,loc:loc,who:who,h:base.h,cat:it?it.sub:'Unlinked item',s:net,p:net-cost,first:ix===0,nc:uc>0?0:1});
          });
        }else out.push({q:base.q,dt:dt,cid:base.cid,cname:nm,grp:grp,loc:loc,who:who,h:base.h,cat:'No item detail',s:(+q.amount||0),p:0,first:true});
      });
      /* A credit note counts for the sales rep of the invoice each line was taken from. */
      var repOfNo={};ld('nc_cash_invoices').concat(ld('nc_sales_invoices')).forEach(function(c){repOfNo[String(c.no)]=(c.salesRep||'').trim()});
      /* Posted credit notes come off sales as negative lines: the amount credited, and the cost that goes back into stock. */
      ld('nc_credit_notes').filter(function(c){return c.bch}).forEach(function(c){
        var cu=custs[c.acct],grp=cu?cu.cn:'Walk-in / Unregistered',loc=cu?(cu.location||'Unassigned'):'Walk-in / Unregistered',nm=cu?cu.name:(c.party||'Unknown');
        var d=String(c.date||'').split('-');if(d.length!==3)return;
        var dt=new Date(+d[0],+d[1]-1,+d[2]);var h=/^\d{1,2}:\d{2}/.test(c.time||'')?+String(c.time).split(':')[0]:null;
        (c.items||[]).forEach(function(l){
          var it=items[l.code],gross=l.price*l.qty,net=gross-gross*(l.disc||0)/100,cost=unitCost(l,it)*l.qty;
          out.push({q:c.no,dt:dt,cid:c.acct||nm,cname:nm,grp:grp,loc:loc,who:(repOfNo[String(l.src||'')]||'Unassigned'),h:h,cat:it?it.sub:'Unlinked item',s:-net,p:-(net-cost),first:false,cn:1});
        });
      });
      return out;
    }
    window.ncSalesLines=lines;
    function uniq(L,k){var m={};L.forEach(function(x){m[x[k]]=1});return Object.keys(m).sort()}
    function agg(L,a,b,f){
      var o={s:0,p:0,n:0},seen={};
      L.forEach(function(x){
        if(x.dt<a||x.dt>b)return;
        if(f.r&&x.grp!==f.r||f.c&&x.cat!==f.c||f.p&&x.who!==f.p||f.loc&&x.loc!==f.loc)return;
        o.s+=x.s;o.p+=x.p;if(!x.cn&&!seen[x.q]){seen[x.q]=1;o.n++}
      });
      return o;
    }
    function prevRange(a,b,q){
      var L=Math.round((b-a)/864e5)+1,ad=function(d,n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)},y=a.getFullYear(),m=a.getMonth(),t=new Date(),td=new Date(t.getFullYear(),t.getMonth(),t.getDate());
      var wk={a:ad(a,-7),b:ad(b,-7),label:'vs previous week'};
      var mo={a:new Date(y,m-1,1),b:new Date(y,m-1,Math.min(b.getDate(),new Date(y,m,0).getDate())),label:'vs last month'};
      var yr={a:new Date(y-1,0,1),b:new Date(y-1,b.getMonth(),Math.min(b.getDate(),new Date(y-1,b.getMonth()+1,0).getDate())),label:'vs last year'};
      if(L===1)return {a:ad(a,-1),b:ad(a,-1),label:+a===+td?'vs yesterday':'vs previous day'};
      if(q==='week'||q==='lastw'||q==='7')return wk;
      if(q==='month'||q==='lastm')return mo;
      if(q==='year')return yr;
      if(L===7||(a.getDay()===1&&L<7))return wk;
      if(a.getDate()===1&&b.getMonth()===m&&b.getFullYear()===y)return mo;
      if(m===0&&a.getDate()===1&&b.getFullYear()===y)return yr;
      var pb=ad(a,-1);return {a:ad(pb,-(L-1)),b:pb,label:'vs previous period'};
    }
    function nice(v){var e=Math.pow(10,Math.floor(Math.log10(v||1))),n=v/e,st=[1,1.2,1.5,2,2.5,3,4,5,6,8,10];for(var i=0;i<st.length;i++)if(st[i]>=n)return st[i]*e;return 10*e}
    function sh(v){return v>=1e6?(+(v/1e6).toFixed(2))+'M':v>=1e3?(+(v/1e3).toFixed(1))+'K':Math.round(v)+''}
    function opts(id,names,all){var cur=$(id).value;$(id).innerHTML="<option value=''>"+all+"</option>"+names.map(function(n){return "<option value='"+esc(n)+"'>"+esc(n)+"</option>"}).join('');$(id).value=names.indexOf(cur)>-1?cur:''}
    function pd(v){var t=(v||'').split('/');if(t.length!==3)return null;var d=+t[0],m=+t[1],y=+t[2],o=new Date(y,m-1,d);return (y>=2000&&y<=2200&&o.getFullYear()===y&&o.getMonth()===m-1&&o.getDate()===d)?o:null}
    function dmy(d){return ('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear()}
    function iso(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
    function fd(d){return d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}
    function defRange(){var t=dmy(new Date());$('fa').value=t;$('fb').value=t;$('fq').value='today'}
    /* Count-up for KPI figures: each value runs from 0 to its amount (respects reduced-motion) */
    var kpiRun=0,barRun=0;
    function animateKpis(K){
      var id=++kpiRun,els=document.querySelectorAll('#kp b[data-kpi]');
      var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(reduce){els.forEach(function(el){var k=K[+el.dataset.kpi];el.textContent=k[3](k[2])});return}
      var start=null,DUR=900;
      function step(now){
        if(id!==kpiRun)return;
        if(start===null)start=now;
        var p=Math.min(1,(now-start)/DUR),e=1-Math.pow(1-p,3);
        els.forEach(function(el){var k=K[+el.dataset.kpi];el.textContent=k[3](p<1?k[2]*e:k[2])});
        if(p<1)requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }
    function render(){
      var L=lines();
      RG=uniq(L,'grp');CT=uniq(L,'cat');SP=uniq(L,'who');
      opts('fr',RG,'All customer groups');opts('fc',CT,'All item groups');opts('fp',SP,'All salespeople');
      var a=pd($('fa').value),b=pd($('fb').value),F={r:$('fr').value,c:$('fc').value,p:$('fp').value};
      if(!a||!b||a>b){$('fdErr').textContent=(!a||!b)?'Enter valid dates as dd/mm/yyyy (year 2000 to 2200).':'Start date must be on or before the end date.';return}
      $('fdErr').textContent='';
      var pr=prevRange(a,b,$('fq').value),cur=agg(L,a,b,F),prev=agg(L,pr.a,pr.b,F);
      var mg=function(o){return o.s?o.p/o.s*100:0};
      /* KPI change: direction (green up, red down, muted flat) and the change as a percentage of the previous period. */
      var chg=function(x,y,pts){var d=x-y;return {cls:d>0?'up':d<0?'down':'flat',pc:pts?d:(y?d/Math.abs(y)*100:null),pts:!!pts}};
      var fmtUsd=function(v){return 'KSh '+Math.round(v).toLocaleString('en-US')},fmtInt=function(v){return Math.round(v).toLocaleString('en-US')},fmtPct=function(v){return v.toFixed(2)+'%'};
      var K=[['KSh','Total Sales',Math.round(cur.s),fmtUsd,chg(cur.s,prev.s)],['\u25a5','Total Profit',Math.round(cur.p),fmtUsd,chg(cur.p,prev.p)],['%','Profit Margin',mg(cur),fmtPct,chg(mg(cur),mg(prev),1)],['\ud83d\uded2','Total Orders',cur.n,fmtInt,chg(cur.n,prev.n)]];
      $('dper').textContent='\ud83d\udcc5 '+fd(a)+' - '+fd(b);
      /* Top customers from real quotations */
      var cm={};
      L.forEach(function(x){if(x.dt<a||x.dt>b||(F.r&&x.grp!==F.r)||(F.c&&x.cat!==F.c)||(F.p&&x.who!==F.p))return;var e=cm[x.cid]=cm[x.cid]||{nm:x.cname,s:0};e.s+=x.s});
      var tc=Object.keys(cm).map(function(k){return cm[k]}).sort(function(u,v){return v.s-u.s}).slice(0,5),tmx=tc.length?tc[0].s||1:1;
      $('tcu').innerHTML=tc.length?"<ol class='tc'>"+tc.map(function(t,i){return "<li><div class='tr'><span class='rk'>"+(i+1)+"</span><b>"+esc(t.nm)+"</b></div><div class='tb'><i style='width:"+(t.s/tmx*100)+"%'></i></div><small>"+usd(Math.round(t.s))+' \u00b7 '+(cur.s?(t.s/cur.s*100).toFixed(1):'0.0')+"%</small></li>"}).join('')+"</ol>":"<p class='hint'>No customer sales in this period.</p>";
      /* Time buckets */
      var span=Math.round((b-a)/864e5)+1,groups=[],unit;
      var hourly=span===1;
      var keep=function(x){return !(F.r&&x.grp!==F.r||F.c&&x.cat!==F.c||F.p&&x.who!==F.p||F.loc&&x.loc!==F.loc)};
      if(hourly){unit='hour';for(var hh=0;hh<24;hh++)groups.push({l:('0'+hh).slice(-2)+':00',h:hh});
        if(L.some(function(x){return x.h===null&&x.dt>=a&&x.dt<=b&&keep(x)}))groups.push({l:'No time',h:null})}
      else if(span<=62){unit='day';for(var t=new Date(a);t<=b;t.setDate(t.getDate()+1))groups.push({l:t.getDate()+' '+MN[t.getMonth()],a:new Date(t),b:new Date(t)})}
      else{
        var multi=a.getFullYear()!==b.getFullYear(),y=a.getFullYear(),m=a.getMonth();
        while(y<b.getFullYear()||(y===b.getFullYear()&&m<=b.getMonth())){groups.push({l:MN[m]+(multi?' '+String(y).slice(2):''),a:new Date(y,m,1),b:new Date(y,m+1,0)});if(++m>11){m=0;y++}}
        unit='month';
        if(groups.length>24){var gy={};groups.forEach(function(g){var k=g.a.getFullYear();var e=gy[k]=gy[k]||{l:String(k),a:g.a,b:g.b};e.b=g.b});groups=Object.keys(gy).map(function(k){return gy[k]});unit='year'}
      }
      $('lcU').textContent='by '+unit;
      var R=hourly?groups.map(function(g){var o={s:0,p:0,n:0},seen={};L.forEach(function(x){if(x.h===g.h&&x.dt>=a&&x.dt<=b&&keep(x)){o.s+=x.s;o.p+=x.p;if(!x.cn&&!seen[x.q]){seen[x.q]=1;o.n++}}});return o}):groups.map(function(g){return agg(L,g.a,g.b,F)});
      var untimedS=0;if(hourly)L.forEach(function(x){if(x.h===null&&x.dt>=a&&x.dt<=b&&keep(x))untimedS+=x.s});
      var S=R.map(function(o){return o.s}),P=R.map(function(o){return o.p});
      /* KPI trend lines: running totals over the buckets of this range, so each line climbs from 0 to the period figure */
      var cS=0,cP=0,cN=0,cum=R.map(function(o){cS+=o.s;cP+=o.p;cN+=o.n;return {s:cS,p:cP,n:cN,m:cS?cP/cS*100:null}});
      var mser=cum.map(function(o){return o.m}),fm=mser.find(function(v){return v!==null});mser=mser.map(function(v){return v===null?(fm===undefined?0:fm):v});
      var TS=[cum.map(function(o){return o.s}),cum.map(function(o){return o.p}),mser,cum.map(function(o){return o.n})];
      /* Smooth monotone curve (Fritsch-Carlson) through the bucket points: it bends with the data and never overshoots */
      var spark=function(vals,cls){
        var W=72,H=30,p=3,n=vals.length,hi=Math.max.apply(null,vals.concat([0]));
        var Y=function(v){return hi?p+(H-2*p)*(1-v/hi):H-p},X=function(i){return n>1?p+(W-2*p)*i/(n-1):W/2};
        var P2=vals.map(function(v,i){return [X(i),Y(v)]}),dd=[],mm=[],k,path,h,al,be,s2,tau;
        for(k=0;k<n-1;k++)dd.push((P2[k+1][1]-P2[k][1])/((P2[k+1][0]-P2[k][0])||1));
        if(n===2)mm=[dd[0],dd[0]];
        else if(n>2){mm[0]=dd[0];mm[n-1]=dd[n-2];for(k=1;k<n-1;k++)mm[k]=dd[k-1]*dd[k]<=0?0:(dd[k-1]+dd[k])/2;}
        for(k=0;k<n-1;k++){if(!dd[k]){mm[k]=0;mm[k+1]=0}else{al=mm[k]/dd[k];be=mm[k+1]/dd[k];s2=al*al+be*be;if(s2>9){tau=3/Math.sqrt(s2);mm[k]=tau*al*dd[k];mm[k+1]=tau*be*dd[k]}}}
        path=n?'M'+P2[0][0].toFixed(2)+','+P2[0][1].toFixed(2):'';
        for(k=0;k<n-1;k++){h=P2[k+1][0]-P2[k][0];path+=' C'+(P2[k][0]+h/3).toFixed(2)+','+(P2[k][1]+mm[k]*h/3).toFixed(2)+' '+(P2[k+1][0]-h/3).toFixed(2)+','+(P2[k+1][1]-mm[k+1]*h/3).toFixed(2)+' '+P2[k+1][0].toFixed(2)+','+P2[k+1][1].toFixed(2)}
        var last=n?P2[n-1]:[W-p,H-p];
        return "<svg class='spk "+cls+"' viewBox='0 0 "+W+" "+H+"' width='"+W+"' height='"+H+"' aria-hidden='true'><line class='gl' x1='0' x2='"+W+"' y1='"+Y(0)+"' y2='"+Y(0)+"'/><path d='"+path+"' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/><circle cx='"+last[0]+"' cy='"+last[1]+"' r='2.5' fill='currentColor'/></svg>";
      };
      var kpiHtml=function(k,i){var c=k[4],pct=c.pc===null?'—':((c.pc>0?'+':'')+c.pc.toFixed(1)+'%');return "<div class='spkrow'>"+spark(TS[i],c.cls)+"<span class='spkp "+c.cls+"' title='"+esc(pr.label)+"'>"+pct+"</span></div>"};
      $('kp').innerHTML=K.map(function(k,i){return "<div class='box kpi'><i>"+k[0]+"</i><div><small>"+k[1]+"</small><b data-kpi='"+i+"'>"+k[3](0)+"</b>"+kpiHtml(k,i)+"</div></div>"}).join('');
      animateKpis(K);
      /* Sales vs profit bar graph: grouped bars per period, or per hour for a one-day range.
         Bars grow quickly from the 0 baseline up to their values. */
      var n=groups.length,A=nice(Math.max.apply(null,S.concat(P).concat([1]))),step=Math.ceil(n/12);
      var W=600,H=230,pl=52,pr2=10,pt=12,pb=26,iw=W-pl-pr2,ih=H-pt-pb,base=pt+ih,slot=iw/n,bw=Math.min(18,slot*.36);
      var axis='';
      for(var k=0;k<=4;k++){var yy=pt+ih*k/4;axis+="<line class='gl' x1='"+pl+"' x2='"+(W-pr2)+"' y1='"+yy+"' y2='"+yy+"'/><text class='ax' x='"+(pl-6)+"' y='"+(yy+3)+"' text-anchor='end'>"+sh(A*(4-k)/4)+"</text>"}
      groups.forEach(function(gr,i){var lx=pl+slot*(i+.5);if(i%step===0||gr.h===null)axis+="<text class='ax' x='"+lx+"' y='"+(H-8)+"' text-anchor='"+(lx>W-40?'end':'middle')+"'>"+gr.l+"</text>"});
      var frame=function(e){
        var g='';
        groups.forEach(function(gr,i){
          var cx=pl+slot*(i+.5),hs=ih*Math.max(0,S[i])/A*e,hp=ih*Math.max(0,P[i])/A*e;
          g+="<rect class='chs' x='"+(cx-bw-1)+"' y='"+(base-hs)+"' width='"+bw+"' height='"+hs+"' rx='2'><title>"+gr.l+" - Sales: "+usd(Math.round(S[i]))+"</title></rect><rect class='chp' x='"+(cx+1)+"' y='"+(base-hp)+"' width='"+bw+"' height='"+hp+"' rx='2'><title>"+gr.l+" - Profit: "+usd(Math.round(P[i]))+"</title></rect>";
        });
        return "<svg viewBox='0 0 "+W+" "+H+"' width='100%' role='img' aria-label='Sales versus profit bar graph'>"+axis+g+"</svg>";
      };
      var host=$('lc'),id=++barRun;
      var legend="<div class='lg'><span><i class='k-s'></i>Sales (KSh)</span><span><i class='k-p'></i>Profit (KSh)</span></div>";
      var note=!S.concat(P).some(function(v){return v>0})?"<p class='hint' style='text-align:center'>No sales in this period.</p>":(hourly&&untimedS>0?"<p class='hint' style='text-align:center'>"+usd(Math.round(untimedS))+" of sales was saved before times were recorded, so it is shown in the No time bar.</p>":'');
      host.innerHTML="<div class='lcp'>"+frame(0)+"</div>"+legend+note;
      var plot=host.querySelector('.lcp');
      if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches){plot.innerHTML=frame(1)}
      else{
        var t0=null,DUR=450;
        var grow=function(now){
          if(id!==barRun)return;
          if(t0===null)t0=now;
          var p=Math.min(1,(now-t0)/DUR),e=1-Math.pow(1-p,3);
          plot.innerHTML=frame(e);
          if(p<1)requestAnimationFrame(grow);
        };
        requestAnimationFrame(grow);
      }
      /* Salesperson donut (top 4 + Others) */
      var byP=SP.map(function(nm){return {nm:nm,v:agg(L,a,b,{r:F.r,c:F.c,p:nm}).s}}).filter(function(o){return o.v>0}).sort(function(u,v){return v.v-u.v});
      if(byP.length>5){var rest=byP.slice(4).reduce(function(u,o){return u+o.v},0);byP=byP.slice(0,4).concat([{nm:'Others',v:rest}])}
      var tot=byP.reduce(function(u,o){return u+o.v},0),C=2*Math.PI*58,acc=0,seg='';
      byP.forEach(function(o,i){var len=tot?o.v/tot*C:0;seg+="<circle r='58' cx='80' cy='80' fill='none' stroke='"+CL[i]+"' stroke-width='24' stroke-dasharray='"+len+" "+(C-len)+"' stroke-dashoffset='"+(-acc)+"' transform='rotate(-90 80 80)'><title>"+esc(o.nm)+": "+usd(Math.round(o.v))+"</title></circle>";acc+=len});
      $('dn').innerHTML=byP.length?"<div class='dn'><svg viewBox='0 0 160 160' width='170' role='img' aria-label='Sales by salesperson'>"+seg+"<text class='ax' x='80' y='76' text-anchor='middle'>Total Sales</text><text x='80' y='94' text-anchor='middle' style='font-weight:700;font-size:8.5px;fill:var(--ink)'>"+usd(Math.round(tot))+"</text></svg><ul class='lg2'>"+byP.map(function(o,i){return "<li><i style='background:"+CL[i]+"'></i>"+esc(o.nm)+' '+(tot?(o.v/tot*100).toFixed(1):'0.0')+"%</li>"}).join('')+"</ul></div>":"<p class='hint'>No sales in this period.</p>";
      /* Item sub-group bars */
      var cv=CT.map(function(nm){return agg(L,a,b,{r:F.r,c:nm,p:F.p}).s}),cmx=Math.max.apply(null,cv.concat([1]));
      $('bc').innerHTML=CT.length?CT.map(function(nm,i){return "<div class='hb'><span>"+esc(nm)+"</span><div><i style='width:"+(cv[i]/cmx*100)+"%'></i></div><b>"+usd(Math.round(cv[i]))+"</b></div>"}).join(''):"<p class='hint'>No item sales yet.</p>";
      /* Customer-location table */
      var LOC=uniq(L,'loc').filter(function(n){return n!=='Walk-in / Unregistered'}),rv=LOC.map(function(nm){return agg(L,a,b,{r:'',c:F.c,p:F.p,loc:nm})}),rs=0,rp=0;
      rv.forEach(function(o){rs+=o.s;rp+=o.p});
      var mx=Math.max.apply(null,rv.map(function(o){return o.s}).concat([1])),mp=Math.max.apply(null,rv.map(function(o){return o.p}).concat([1]));
      var bar=function(v,mm){return "<span class='mb'><i style='width:"+(Math.max(0,v)/mm*100)+"%'></i></span>"};
      $('rt').innerHTML='<thead><tr><th>Customer location</th><th>Total Sales</th><th>Total Profit</th></tr></thead><tbody>'+(LOC.length?LOC.map(function(nm,i){var o=rv[i];return "<tr><td>"+esc(nm)+"</td><td>"+usd(Math.round(o.s))+bar(o.s,mx)+"</td><td>"+usd(Math.round(o.p))+bar(o.p,mp)+"</td></tr>"}).join(''):"<tr><td colspan='3' class='empty'>No sales yet</td></tr>")+"</tbody><tfoot><tr><td>Grand Total</td><td>"+usd(Math.round(rs))+"</td><td>"+usd(Math.round(rp))+"</td></tr></tfoot>";
    }
    ['fa','fb','fr','fc','fp'].forEach(function(id){$(id).onchange=render});
    ['fa','fb'].forEach(function(id){
      var nat=$(id+'n');
      $(id).oninput=function(){$('fq').value='';var d=this.value.replace(/\D/g,'').slice(0,8);this.value=d.slice(0,2)+(d.length>2?'/'+d.slice(2,4):'')+(d.length>4?'/'+d.slice(4):'');if(d.length===8)render()};
      nat.onchange=function(){var t=nat.value.split('-');if(t.length===3){$(id).value=t[2]+'/'+t[1]+'/'+t[0];$('fq').value='';render()}};
      nat.addEventListener('pointerdown',function(){var o=pd($(id).value);if(o)nat.value=iso(o)});
      $(id).parentNode.querySelector('.cal').onclick=function(){var o=pd($(id).value);if(o)nat.value=iso(o);try{nat.showPicker()}catch(e){nat.focus()}};
    });
    $('fq').onchange=function(){
      var v=this.value,t=new Date(),a=new Date(t.getFullYear(),t.getMonth(),t.getDate()),b=new Date(a);
      if(v==='yesterday'){a.setDate(a.getDate()-1);b=new Date(a)}
      else if(v==='7'){a.setDate(a.getDate()-6)}
      else if(v==='week'){a.setDate(a.getDate()-(t.getDay()+6)%7)}
      else if(v==='lastw'){a=new Date(t.getFullYear(),t.getMonth(),t.getDate()-(t.getDay()+6)%7-7);b=new Date(a.getFullYear(),a.getMonth(),a.getDate()+6)}
      else if(v==='30'){a.setDate(a.getDate()-29)}
      else if(v==='month'){a=new Date(t.getFullYear(),t.getMonth(),1)}
      else if(v==='lastm'){a=new Date(t.getFullYear(),t.getMonth()-1,1);b=new Date(t.getFullYear(),t.getMonth(),0)}
      else if(v==='year'){a=new Date(t.getFullYear(),0,1)}
      else if(v!=='today')return;
      $('fa').value=dmy(a);$('fb').value=dmy(b);render();
    };
    $('freset').onclick=function(){defRange();['fr','fc','fp'].forEach(function(id){$(id).value=''});render()};
    /* Re-read live data whenever the dashboard is opened */
    /* Report switcher: Sales Report shows the dashboard; Purchase and Analysis show their own panels */
    function setRep(r){
      document.querySelectorAll('.rtab').forEach(function(b){var on=b.dataset.rep===r;b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
      $('rpSales').hidden=r!=='sales';$('rpPurchase').hidden=r!=='purchase';$('rpAnalysis').hidden=r!=='analysis';
      if(r==='sales')render();else if(r==='purchase'&&window.purchaseReportRender)window.purchaseReportRender();else if(r==='analysis'&&window.analysisRender)window.analysisRender();
    }
    document.querySelectorAll('.rtab').forEach(function(b){b.onclick=function(){setRep(b.dataset.rep)}});
    /* Drop every visible block of the dashboard in from the top right (quick stagger) */
    function dropReports(){
      var els=[].slice.call(document.querySelectorAll('#v-dash .dh, #v-dash .box, #v-dash .kpi')).filter(function(el){return el.offsetParent!==null});
      els.forEach(function(el,i){el.classList.remove('drop-in');el.style.animationDelay='';void el.offsetWidth;el.style.animationDelay=Math.min(i*22,200)+'ms';el.classList.add('drop-in')});
    }
    window.dashOpen=function(){defRange();setRep('sales');render();dropReports()};
    defRange();render();
  })();



  /* ---------- Credit Notes (Sales) and Goods Returned (Supplier Purchase). Each follows the same steps: pick a posted document, choose the lines and batches, then post. Posting writes the stock journals and the customer or supplier balance. ---------- */
  window.rtModule=(function(){
    var CFG={
      cn:{key:'nc_credit_notes',mount:'v-cn',prefix:'CN',one:'Credit Note',title:'Credit Notes',party:'Customer',src:'Sales Documents',io:'IN',desc:'CREDIT NOTE',stk:'Stocks In'},
      gr:{key:'nc_goods_returned',mount:'v-gr',prefix:'GR',one:'Goods Returned',title:'Goods Returned',party:'Supplier',src:'Supplier Invoices',io:'OUT',desc:'GOODS RETURNED',stk:'Stocks Out'}
    };
    var E=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    function arr(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
    function num(x){return +x||0}
    function round4(x){return Math.round(num(x)*10000)/10000}
    function money(x){return num(x).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    function bkey(b,e){return (b||'')+'|'+(e||'')}
    /* the same line arithmetic as the invoices: discount on the base, VAT on the net */
    function totalsOf(l){var base=num(l.price)*num(l.qty),disc=base*num(l.disc)/100,vat=(base-disc)*num(l.vat)/100;return {base:base,disc:disc,vat:vat,total:base-disc+vat}}
    function today(){return window.ncLedger.today()}
    function user(){var u=document.getElementById('uname');return (u&&u.textContent.trim())||''}

    /* Sales invoices keep one piece per batch. Pieces of one item are grouped, so the picker lists every batch of an item once. */
    function groupPieces(items){
      var by={},order=[];
      (items||[]).forEach(function(p){
        if(!by[p.code]){by[p.code]={code:p.code,name:p.name||p.code,pkz:Number(p.unit)||1,batches:[]};order.push(p.code)}
        var line=by[p.code],k=bkey(p.batch,p.expiry),hit=line.batches.filter(function(b){return bkey(b.batch,b.expiry)===k})[0];
        if(hit)hit.qty+=num(p.qty);
        else line.batches.push({batch:p.batch||'',expiry:p.expiry||'',qty:num(p.qty),price:num(p.price),disc:num(p.disc),vat:num(p.vat)});
      });
      return order.map(function(c){return by[c]});
    }
    /* Every posted document that can be returned, with its lines. Cash and sales invoices for credit notes; supplier invoices for goods returned. */
    function sourcesOf(kind){
      var out=[];
      if(kind==='cn'){
        [['nc_sales_invoices','SALES INV'],['nc_cash_invoices','CASH INV']].forEach(function(p){
          arr(p[0]).forEach(function(r){if(r.batched)out.push({no:String(r.no),date:String(r.date||''),acct:String(r.acct||''),party:r.acctName||'',amount:num(r.amount),kind:p[1],lines:groupPieces(r.items)})});
        });
        return out;
      }
      arr('nc_supplier_invoices_v2').forEach(function(r){
        if(!r.bch)return;
        out.push({no:String(r.no),date:String(r.date||''),acct:String(r.acct||''),party:r.name||'',amount:num(r.amount),kind:'PURCHASE',
          lines:(r.lines||[]).map(function(l){
            var p=Number(l.pkz)>0?Number(l.pkz):1;
            return {code:l.code,name:l.name||l.code,pkz:p,batches:(Array.isArray(l.batches)?l.batches:[]).map(function(b){return {batch:b.batch||'',expiry:b.expiry||'',qty:num(b.qty),price:num(l.price)/p,disc:num(l.disc),vat:num(l.vat)}})};
          })});
      });
      return out;
    }
    function findSrc(kind,no){var s=sourcesOf(kind);for(var i=0;i<s.length;i++){if(s[i].no===String(no))return s[i]}return null}
    function findBatch(line,b,e){return line?(line.batches.filter(function(x){return bkey(x.batch,x.expiry)===bkey(b,e)})[0]||null):null}

    /* Units already returned on posted documents of this kind, from one batch of one source line. */
    function returnedUnits(kind,srcNo,code,b,e){
      var n=0;
      arr(CFG[kind].key).forEach(function(d){
        if(!d.bch)return;
        (d.items||[]).forEach(function(l){if(l.src===srcNo&&l.code===code&&bkey(l.batch,l.expiry)===bkey(b,e))n+=num(l.qty)});
      });
      return n;
    }
    /* Units on hand for one batch, from the stock ledger */
    function onHand(code,b,e){var hit=window.ncLedger.batches(code).filter(function(x){return bkey(x.batch,x.expiry)===bkey(b,e)})[0];return hit?num(hit.qty):0}
    /* Units of one source batch still open for return: the batch quantity less what posted returns took. Goods going back to a supplier must also be on the shelf. */
    function openUnits(kind,src,line,bt){
      var left=num(bt.qty)-returnedUnits(kind,src.no,line.code,bt.batch,bt.expiry);
      if(kind==='gr')left=Math.min(left,onHand(line.code,bt.batch,bt.expiry));
      return Math.max(0,round4(left));
    }
    /* What one line may still take: its open units less what the other lines of the same draft already take from that batch. */
    function roomFor(kind,src,line,bt,skip){
      var used=0,k=bkey(bt.batch,bt.expiry);
      ((S.cur&&S.cur.items)||[]).forEach(function(l,i){if(i!==skip&&l.src===src.no&&l.code===line.code&&bkey(l.batch,l.expiry)===k)used+=num(l.qty)});
      return Math.max(0,round4(openUnits(kind,src,line,bt)-used));
    }
    /* Journals for a posted document: one per batch line, dated today, referenced to the document number. */
    function stockEntries(kind,no,items){
      var c=CFG[kind];
      return items.map(function(l){
        var cost=window.ncUnitCost(l.code),q=num(l.qty)*window.ncPcsPer(l.code,l.pw);l.ucost=cost*window.ncPcsPer(l.code,l.pw);
        return {date:today(),code:l.code,name:l.name,desc:c.desc,ref:no,io:c.io,qty:q,ucost:cost,total:+(q*cost).toFixed(2),user:user(),pw:l.pw||'W',price:num(l.price),batch:l.batch,expiry:l.expiry};
      });
    }
    /* Document numbers: CN0001, GR0001 ... */
    function nextNo(kind){
      var top=0;
      arr(CFG[kind].key).forEach(function(d){var n=parseInt(String(d.no).replace(/\D/g,''),10);if(n>top)top=n});
      return CFG[kind].prefix+String(top+1).padStart(4,'0');
    }
    function saveDoc(kind,doc){
      var list=arr(CFG[kind].key).filter(function(d){return d.no!==doc.no});
      list.push(doc);
      try{localStorage.setItem(CFG[kind].key,JSON.stringify(list));return true}catch(e){return false}
    }
    function removeDoc(kind,no){
      var list=arr(CFG[kind].key).filter(function(d){return d.no!==no});
      try{localStorage.setItem(CFG[kind].key,JSON.stringify(list));return true}catch(e){return false}
    }
    function srcNosOf(doc){var seen=[];(doc.items||[]).forEach(function(l){if(seen.indexOf(l.src)<0)seen.push(l.src)});return seen.join(', ')}
    /* A posted document's total, from its own lines */
    function docTotal(doc){return (doc.items||[]).reduce(function(s,l){return s+totalsOf(l).total},0)}
    var S={kind:'cn',view:'list',q:'',cur:null,edit:null,err:'',ok:'',pk:null,stk:null,sel:{},filt:false,from:'',to:'',line:0,lq:'',vb:false,iq:''};
    /* ---- markup ---- */
    var TYPES={'SALES INV':'Sales','CASH INV':'Cash','PURCHASE':'Supplier'};
    function btn(cls,a,label,extra){return "<button type='button' class='"+cls+"' data-a='"+a+"'"+(extra||'')+">"+label+"</button>"}
    function sel(opts,val,f,i){return "<select data-f='"+f+"' data-i='"+i+"'>"+opts.map(function(o){return "<option"+(o===val?' selected':'')+">"+o+"</option>"}).join('')+"</select>"}
    function expShow(v){return window.ncLedger.showExpiry(v)}

    /* Dates in the list read dd/mm/yyyy */
    function ddmmyyyy(iso){var p=String(iso||'').split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:String(iso||'')}
    /* The list shows documents between From and To (both default to today) that match the search */
    function listDocs(c){
      var q=S.q.toLowerCase();
      return arr(c.key).filter(function(d){
        if(S.from&&String(d.date)<S.from)return false;
        if(S.to&&String(d.date)>S.to)return false;
        return !q||(d.no+' '+(d.party||'')+' '+(d.acct||'')+' '+srcNosOf(d)).toLowerCase().indexOf(q)>=0;
      }).sort(function(x,y){return (String(y.date)+y.no).localeCompare(String(x.date)+x.no)});
    }
    function listRows(c){
      var docs=listDocs(c);
      if(!docs.length)return "<tr><td class='empty' colspan='11'>No records to display</td></tr>";
      return docs.map(function(d){
        var no=E(d.no);
        return "<tr data-no='"+no+"'><td class='rt-cb'><input type='checkbox' data-f='sel' data-no='"+no+"' aria-label='Select "+no+"'"+(S.sel[d.no]?' checked':'')+"></td>"+
          "<td><button type='button' class='rt-link' data-a='open' data-no='"+no+"'>"+no+"</button></td>"+
          "<td>"+E(ddmmyyyy(d.date))+"</td><td class='r'>"+money(d.amount)+"</td><td>KSh</td><td>"+E(d.acct)+"</td><td>"+E(d.party)+"</td><td>"+E(srcNosOf(d))+"</td><td>"+(d.bch?'Yes':'No')+"</td><td>"+E(d.doneBy)+"</td><td>"+E(d.branch||'MAIN')+"</td></tr>";
      }).join('');
    }
    function listView(c){
      var docs=listDocs(c),allOn=docs.length>0&&docs.every(function(d){return S.sel[d.no]});
      var head="<div class='ih'><h2 class='pt'>"+c.title+"</h2><div class='ia'>"+
        btn('ia-f','lFilter','&#9660; Filters')+btn('ia-g','lNew','New')+btn('ia-b','lEdit','Edit')+btn('ia-r','lDelete','Delete')+btn('ia-g','lPost','Post')+"</div></div>";
      var crumb="<div class='rt-crumb'>Home / <u>"+c.title+"</u> / "+c.title+"</div>";
      var filt=S.filt?"<div class='ifil'><label>From <input type='date' data-f='lFrom' value='"+E(S.from)+"'></label> <label>To <input type='date' data-f='lTo' value='"+E(S.to)+"'></label></div>":'';
      var msg="<div class='rt-err' data-f='err'>"+E(S.err)+"</div>"+(S.ok?"<div class='rt-okmsg'>"+E(S.ok)+"</div>":'');
      return head+crumb+"<section class='box pad'>"+filt+
        "<div class='bar'><div></div><div class='search'><input type='search' data-f='q' placeholder='Search' aria-label='Search' value='"+E(S.q)+"'></div></div>"+msg+
        "<div class='tw'><table class='rt-t rt-list'><thead><tr><th class='rt-cb'><input type='checkbox' data-f='selAll' aria-label='Select all'"+(allOn?' checked':'')+"></th><th>DocNumber</th><th>DocDate</th><th class='r'>Doc Amount</th><th>Curr</th><th>Acct</th><th>AcctName</th><th>AcctRef</th><th>Batched</th><th>DoneBy</th><th>Branch</th></tr></thead><tbody data-f='rows'>"+listRows(c)+"</tbody></table></div></section>";
    }
    function openDoc(no){
      var found=arr(CFG[S.kind].key).filter(function(x){return x.no===no})[0];
      if(!found)return;
      S.view='form';S.cur=JSON.parse(JSON.stringify(found));S.edit=null;S.pk=null;S.stk=null;
    }
    function selectedNos(){return Object.keys(S.sel).filter(function(k){return S.sel[k]&&arr(CFG[S.kind].key).some(function(d){return d.no===k})})}
    /* The list buttons act on the ticked documents */
    function listAct(a){
      var c=CFG[S.kind],sel=selectedNos(),word=c.one.toLowerCase();
      if(a==='lFilter'){S.filt=!S.filt;return}
      if(a==='lNew'){S.view='form';S.cur=blankDoc();S.edit=null;S.pk=null;S.stk=null;return}
      if(a==='lEdit'){
        if(sel.length!==1){S.err='Tick one '+word+' to edit.';return}
        openDoc(sel[0]);return;
      }
      if(a==='lDelete'){
        if(!sel.length){S.err='Tick the '+word+' to delete.';return}
        var docs=arr(c.key).filter(function(d){return sel.indexOf(d.no)>=0});
        if(docs.some(function(d){return d.bch===1})){S.err='Posted documents cannot be deleted. Tick drafts only.';return}
        var plural=sel.length>1?'s':'';
        window.ncConfirmDelete('Delete '+sel.length+' draft'+plural+' ('+sel.join(', ')+')? This cannot be undone.',function(){
          sel.forEach(function(no){removeDoc(S.kind,no)});
          S.sel={};S.err='';S.ok=sel.length+' draft'+plural+' deleted.';render();
        },'Delete Transaction');
        return;
      }
      if(a==='lPost'){
        if(sel.length!==1){S.err='Tick one draft to post.';return}
        openDoc(sel[0]);
        if(S.cur.bch===1){S.err='This '+word+' is already posted.';S.view='list';S.cur=null;return}
        postDoc(function(){S.view='list';S.cur=null;S.sel={}});
      }
    }
    /* ---- the credit note form, laid out like the reference screen ---- */
    /* What the customer owes after the posted sales, cash sales, receipts and credit notes (the same figures the statement shows) */
    function custBalance(acct){
      if(window.ncActualBalance)return round2(window.ncActualBalance(true,acct));
      var cust=arr('nc_customers').filter(function(x){return x.id===acct})[0],bal=cust?num(cust.bal):0;
      arr('nc_sales_invoices').forEach(function(r){if(r.batched&&r.acct===acct)bal+=num(r.amount)});
      arr('nc_cash_invoices').forEach(function(r){if(r.batched&&r.acct===acct){bal+=num(r.amount);bal-=Math.min(num(r.tendered),num(r.amount))}});
      (window.ncCustomerReceipts?window.ncCustomerReceipts():arr('nc_customer_receipts')).forEach(function(r){if(r.bch&&r.acct===acct)bal-=num(r.amount)});
      arr(CFG.cn.key).forEach(function(r){if(r.bch&&r.acct===acct)bal-=num(r.amount)});
      return round2(bal);
    }
    /* The price the customer was last charged for this item */
    function lastPriceOf(acct,code){
      var best=null;
      arr('nc_sales_invoices').concat(arr('nc_cash_invoices')).forEach(function(r){
        if(!r.batched||r.acct!==acct)return;
        (r.items||[]).forEach(function(l){if(l.code===code){var k=String(r.date||'')+' '+String(r.no||'');if(!best||k>best.k)best={k:k,price:num(l.price)}}});
      });
      return best?best.price:0;
    }
    /* The invoice a credit note was taken from: its reference and sales rep show on the form */
    function srcInvoice(d){
      var first=(d.items||[])[0],no=first?String(first.src||''):'';
      return no?(arr('nc_sales_invoices').concat(arr('nc_cash_invoices')).filter(function(r){return String(r.no)===no})[0]||null):null;
    }
    /* Units in one pack of an item, for the Qty column */
    function packOf(code){var it=arr('nc_inventory_items').filter(function(x){return x&&x.code===code})[0];return it&&Number(it.unit)>0?Number(it.unit):1}
    function lineRows(c,items,li){
      var q=S.lq.toLowerCase(),ro=S.cur.bch===1,out=[];
      items.forEach(function(l,i){
        if(q&&(String(l.code)+' '+String(l.name||'')).toLowerCase().indexOf(q)<0)return;
        var t=totalsOf(l),ed=!!(S.edit&&S.edit.i===i&&!ro);
        var acts=ro?'':(ed?btn('rt-ok','saveEdit','&#10003;',' data-i="'+i+'"')+' '+btn('rt-no','cancelEdit','&#10007;')
          :btn('rt-link','edit','&#9998;',' data-i="'+i+'"')+' '+btn('rt-link rt-warn','remove','&times;',' data-i="'+i+'"'));
        out.push("<tr class='"+(i===li?'rt-sel':'')+"'><td class='rt-cb'></td>"+
          "<td data-a='selLine' data-i='"+i+"'>"+E(l.code)+"</td><td data-a='selLine' data-i='"+i+"'>"+E(l.name)+"</td>"+
          "<td class='r'>"+(ed?"<input type='number' min='0' step='any' data-f='eqty' value='"+E(S.edit.qty)+"'>":units(l.qty))+"</td>"+
          "<td class='r'>"+money(l.price)+"</td>"+
          "<td class='r'>"+Math.floor(num(l.qty)/packOf(l.code))+"</td>"+
          "<td>"+(ed?sel(['W','P'],S.edit.pw,'epw',i):E(l.pw||'W'))+"</td>"+
          "<td class='r'>"+money(t.base)+"</td><td class='r'>"+num(l.disc)+"</td><td class='r'>"+num(l.vat)+"</td><td class='r'>"+money(t.total)+"</td>"+
          "<td></td><td></td><td class='rt-acts'>"+acts+"</td></tr>");
      });
      return out.join('')||"<tr><td class='empty' colspan='14'>No lines yet. Use "+E(c.src)+" to pick lines.</td></tr>";
    }
    function formView(c){
      var d=S.cur,ro=d.bch===1,items=d.items||[],saved=arr(c.key).some(function(x){return x.no===d.no});
      var cust=arr('nc_customers').filter(function(x){return x.id===d.acct})[0]||{},si=srcInvoice(d)||{};
      var li=Math.min(Math.max(0,S.line||0),Math.max(0,items.length-1));
      var line=items[li]||null,lt=line?totalsOf(line):null;
      var sum={disc:0,excl:0,vat:0,total:0};
      items.forEach(function(l){var t=totalsOf(l);sum.disc+=t.disc;sum.excl+=t.base-t.disc;sum.vat+=t.vat;sum.total+=t.total});
      var srcs=[];items.forEach(function(l){if(l.src&&srcs.indexOf(l.src)<0)srcs.push(l.src)});
      var dis=ro?' disabled':'';
      var head="<div class='ih'><h2 class='pt'>"+c.one+" No: "+E(d.no||'Assigned on save')+" | MAIN</h2><div class='ia'>"+
        btn('ia-f','pick','New '+c.one+' From &#9662;',dis)+btn('ia-r','delete','Delete',(ro||!saved)?' disabled':'')+btn('ia-b','save','Save',dis)+btn('ia-g','post','Post',dis)+btn('ia-f','print','Print',ro?'':' disabled')+btn('ia-f','back','Close')+"</div></div>";
      var crumb="<div class='rt-crumb'>Home / <u>"+c.title+"</u> / "+(saved?c.title:'New '+c.title)+"</div>";
      var f=function(label,inner){return "<div class='rt-f'><span class='rt-fl'>"+label+"</span>"+inner+"</div>"};
      var ro_in=function(v){return "<input readonly value='"+E(v)+"'>"};
      var dh="<div class='rt-dhead'><b>"+c.title+" Details</b><span class='rt-meta'>User: <u>"+E(d.doneBy||user())+"</u></span><span class='rt-meta'>Status: <b class='"+(ro?'rt-st-ok':'rt-st-open')+"'>"+(ro?'Posted':'Open')+"</b></span></div>";
      var col1=f('Date',"<input type='date' data-f='date' value='"+E(d.date)+"'"+dis+">")+
        f('Customer',"<div class='rt-pair'>"+ro_in(d.acct||'')+ro_in(d.party||cust.name||'')+"</div>")+
        f('Schemes',"<input disabled placeholder='search...'>")+f('Member',"<input disabled placeholder='search...'>");
      var invInner="<div class='rt-pair'>"+ro_in(srcs.join(', '))+(ro?'':"<button type='button' class='rt-dots' data-a='pick' aria-label='Choose document'>&hellip;</button>")+"</div>";
      var col2=f("<button type='button' class='rt-lbl' data-a='pick'>Invoice No</button>",invInner)+
        f('Reference',ro_in(si.acctRef||''))+f('Sales Rep',ro_in(si.salesRep||''))+f('Pricing Mode',ro_in(''));
      var col3=f('Credit Type',"<input disabled>")+f('CU Invoice No',"<input data-f='cuNo' value='"+E(d.cuNo||'')+"'"+dis+">")+
        f('Client Pin',ro_in(cust.pin||''))+f('Reason',"<textarea data-f='reason'"+dis+">"+E(d.reason||'')+"</textarea>");
      var box="<section class='box pad rt-det'>"+dh+"<div class='rt-grid3'><div>"+col1+"</div><div>"+col2+"</div><div>"+col3+"</div></div></section>";
      var idrow="<div class='rt-idhead'><b>Item Details</b><span class='rt-plus' aria-hidden='true'>&#8853;</span><span class='rt-spacer'></span><span class='rt-meta'>Credit limit: "+(cust.limit!=null&&cust.limit!==''?money(cust.limit):'not set')+"</span><span class='rt-meta'>Balance: <b>"+money(custBalance(d.acct))+"</b></span></div>";
      var entry="<table class='rt-entry'><thead><tr><th>Code</th><th>Name</th><th>Pkz</th><th>Qty</th><th>Bns</th><th>P/W</th><th>Price</th><th>Exc</th><th>Total</th><th>Disc%</th><th>VAT</th><th>Nett</th><th></th></tr></thead><tbody><tr>"+
        "<td><input readonly></td><td><input data-f='iq' placeholder='Search Item ...' autocomplete='off' value='"+E(S.iq)+"'"+(ro?' readonly':'')+"></td><td><input readonly></td><td><input readonly></td><td><input readonly value='0'></td><td><input readonly></td><td><input readonly></td><td><input readonly></td><td><input readonly></td><td><input readonly></td><td><input readonly></td><td><input readonly></td>"+
        "<td>"+(ro?'':btn('rt-ok','addItem','Add'))+"</td></tr></tbody></table>";
      var lh="<div class='rt-linehead'><span><b>Line:</b></span><span>Items: "+items.length+"</span><span class='rt-spacer'></span><div class='search'><input data-f='lq' placeholder='Search' aria-label='Search lines' value='"+E(S.lq)+"'></div></div>";
      var table="<div class='tw'><table class='rt-t rt-lines'><thead><tr><th class='rt-cb'></th><th>ItemCode</th><th>Name</th><th class='r'>Units</th><th class='r'>Price</th><th class='r'>Qty</th><th>P/W</th><th class='r'>Total</th><th class='r'>Disc%</th><th class='r'>VAT</th><th class='r'>NettCost</th><th>Refill</th><th>Dept</th><th>Actions</th></tr></thead><tbody data-f='lines'>"+lineRows(c,items,li)+"</tbody></table></div>";
      var foot="<div class='rt-tfoot'>"+(items.length?'1-'+items.length+' of '+items.length:'0 rows')+"</div>";
      var sr=function(label,v){return "<div class='rt-sr'><span>"+label+"</span><b>"+v+"</b></div>"};
      var side="<aside class='box pad rt-side'><div class='rt-sh'>"+c.one+" Summary</div>"+
        sr('Nett',money(sum.total))+sr('Currency','Kshs')+"<div class='rt-sr'><span>ExchRate</span><input readonly value='1'></div>"+
        sr('Tax Amount',money(sum.vat))+sr('Exclusive',money(sum.excl))+sr('Discount',money(sum.disc))+sr('Total',money(sum.total))+
        (line?sr('Last price',money(lastPriceOf(d.acct,line.code))):'')+
        "<div class='rt-sh'>Line Item Summary :- Line No "+(line?(li+1):'')+"</div>"+
        (line?sr('Qty',units(line.qty))+sr('Price',money(line.price))+sr('Disc',money(lt.disc))+sr('Price Excl',money(lt.base-lt.disc))+sr('VAT',money(lt.vat))+sr('Tax',money(lt.vat))+sr('Nett',money(lt.total))+"<button type='button' class='rt-lbl' data-a='viewBatch'>View Batch</button>":'')+
        "</aside>";
      var msg="<div class='rt-err' data-f='err'>"+E(S.err)+"</div>"+(S.ok?"<div class='rt-okmsg'>"+E(S.ok)+"</div>":'');
      return head+crumb+"<div class='rt-body'><div class='rt-main'>"+box+"<section class='box pad'>"+idrow+entry+"<div data-f='iqList'>"+iqRows()+"</div>"+lh+table+foot+msg+"</section></div>"+side+"</div>";
    }
    /* View Batch: every batch piece of the selected line's item */
    function batchView(c){
      var line=S.cur&&S.cur.items?S.cur.items[S.line||0]:null;
      if(!line)return '';
      var rows=S.cur.items.filter(function(l){return l.code===line.code}).map(function(l){return "<tr><td>"+E(l.src)+"</td><td>"+E(l.batch||'-')+"</td><td>"+E(expShow(l.expiry))+"</td><td class='r'>"+units(l.qty)+"</td></tr>"}).join('');
      return "<div class='rt-ov rt-top' data-ov='vb'><div class='rt-dlg rt-sm' role='dialog' aria-label='View Batch'><div class='rt-dh'><b>View Batch</b><span class='rt-dsub'>"+E(line.code)+' '+E(line.name)+"</span><button class='rt-x' data-a='closeBatch' aria-label='Close'>&times;</button></div>"+
        "<div class='rt-h'><table class='rt-t'><thead><tr><th>Source</th><th>Batch Number</th><th>Expiry Date</th><th class='r'>Qty</th></tr></thead><tbody>"+rows+"</tbody></table></div><div class='rt-foot'><button type='button' data-a='closeBatch'>Close</button></div></div></div>";
    }
    function pickDocRows(c,docs){
      if(!docs.length)return "<tr><td class='empty' colspan='5'>No documents in this period.</td></tr>";
      return docs.map(function(s){
        return "<tr class='rt-click"+(S.pk.src===s.no?' rt-on':'')+"' data-a='pickDoc' data-no='"+E(s.no)+"'><td>"+E(s.no)+"</td><td>"+E(s.date)+"</td><td>"+(TYPES[s.kind]||s.kind)+"</td><td>"+E(s.party||s.acct)+"</td><td class='r'>"+money(s.amount)+"</td></tr>";
      }).join('');
    }
    function pickerView(c){
      var pk=S.pk,q=pk.q.toLowerCase();
      var docs=sourcesOf(S.kind).filter(function(s){
        if(s.date<pk.from||s.date>pk.to)return false;
        if(S.cur.acct&&s.acct!==S.cur.acct)return false;
        if(pk.item&&!s.lines.some(function(l){return l.code===pk.item}))return false;
        return !q||(s.no+' '+s.party+' '+s.acct).toLowerCase().indexOf(q)>=0;
      }).sort(function(a,b){return (String(b.date)+b.no).localeCompare(String(a.date)+a.no)});
      var src=pk.src?sourcesOf(S.kind).filter(function(s){return s.no===pk.src})[0]:null;
      var lines=src?src.lines.map(function(l,i){
        if(pk.item&&l.code!==pk.item)return '';
        var on=l.batches.reduce(function(s,b){return s+num(b.qty)},0),open=l.batches.reduce(function(s,b){return s+roomFor(S.kind,src,l,b,-1)},0);
        return "<tr><td>"+E(l.code)+"</td><td>"+E(l.name)+"</td><td class='r'>"+l.batches.length+"</td><td class='r'>"+units(on)+"</td><td class='r'>"+units(open)+"</td>"+
          "<td class='r'><input type='number' min='0' step='any' data-f='pQty' data-i='"+i+"' value='"+E(pk.qty[i]||'')+"'"+(open<=0?' disabled':'')+"></td>"+
          "<td>"+sel(['W','P'],pk.pw[i]||'W','pPw',i)+"</td><td>"+(open>0?btn('rt-ok','pickLine','Select',' data-i="'+i+'"'):"<span class='rt-muted'>Nothing open</span>")+(pk.done[i]?" <span class='rt-tick'>&#10003; added</span>":'')+"</td></tr>";
      }).join('')||"<tr><td class='empty' colspan='8'>No lines on this document"+(pk.item?' for '+E(pk.item):'')+".</td></tr>":"<tr><td class='empty' colspan='8'>Choose a document on the left.</td></tr>";
      return "<div class='rt-ov' data-ov='pick'><div class='rt-dlg rt-wide' role='dialog' aria-label='"+c.src+"'>"+
        "<div class='rt-dh'><b>"+c.src+"</b><button class='rt-x' data-a='pickClose' aria-label='Close'>&times;</button></div>"+
        "<div class='rt-bar'>"+(pk.item?"<span class='rt-chip'>Item <b>"+E(pk.item)+"</b> "+E(itemLabelOf(pk.item))+" <button type='button' class='rt-lbl' data-a='pickAllItems'>All items</button></span>":'')+"<label>From <input type='date' data-f='pFrom' value='"+pk.from+"'></label><label>To <input type='date' data-f='pTo' value='"+pk.to+"'></label>"+
        "<label class='rt-grow'>Search <input type='search' data-f='pQ' value='"+E(pk.q)+"' placeholder='Document or "+E(c.party.toLowerCase())+"'></label></div>"+
        "<div class='rt-split'><div class='rt-col'><div class='rt-tw rt-h'><table class='rt-t'><thead><tr><th>No</th><th>Date</th><th>Type</th><th>"+c.party+"</th><th class='r'>Amount</th></tr></thead><tbody data-f='pDocs'>"+pickDocRows(c,docs)+"</tbody></table></div></div>"+
        "<div class='rt-col'><div class='rt-sub'>"+(src?'Lines of '+E(src.no):'Lines')+"</div><div class='rt-tw rt-h'><table class='rt-t'><thead><tr><th>Code</th><th>Description</th><th class='r'>Batches</th><th class='r'>On doc</th><th class='r'>Open</th><th class='r'>Qty</th><th>PW</th><th></th></tr></thead><tbody data-f='pLines'>"+lines+"</tbody></table></div></div></div>"+
        "<div class='rt-err' data-f='pErr'>"+E(pk.err)+"</div><div class='rt-foot'><button type='button' data-a='pickClose'>Close</button></div></div></div>";
    }

    /* Stocks In / Stocks Out: one row per batch of the chosen line, with the quantity to take from it */
    function stockView(c){
      var k=S.stk,src=k.src,line=k.line,sumA=k.alloc.reduce(function(s,v){return s+num(v)},0);
      var rows=line.batches.map(function(b,j){
        var av=roomFor(S.kind,src,line,b,-1);
        return "<tr><td>"+E(b.batch||'-')+"</td><td>"+E(expShow(b.expiry))+"</td><td class='r'>"+units(av)+"</td>"+
          "<td class='r'><input type='number' min='0' step='any' data-f='stkQty' data-j='"+j+"' value='"+E(k.alloc[j]||'')+"'"+(av<=0?' disabled':'')+"></td></tr>";
      }).join('');
      return "<div class='rt-ov rt-top' data-ov='stk'><div class='rt-dlg rt-sm' role='dialog' aria-label='"+c.stk+"'>"+
        "<div class='rt-dh'><b>"+c.stk+"</b><span class='rt-dsub'>"+E(line.code)+' '+E(line.name)+"</span><button class='rt-x' data-a='stkClose' aria-label='Close'>&times;</button></div>"+
        "<div class='rt-kv'><span>Qty (units)</span><b>"+units(k.qty)+"</b><span>Allocated</span><b data-f='stkSum'>"+units(sumA)+"</b><span>PW</span><b>"+E(k.pw)+"</b></div>"+
        "<div class='rt-tw rt-h'><table class='rt-t'><thead><tr><th>Batch Number</th><th>Expiry Date</th><th class='r'>Available</th><th class='r'>RetQty</th></tr></thead><tbody>"+rows+"</tbody></table></div>"+
        "<div class='rt-err' data-f='stkErr'>"+E(k.err)+"</div>"+
        "<div class='rt-foot'><button type='button' class='rt-ok' data-a='stkSelect'>Select</button><button type='button' data-a='stkClose'>Close</button></div></div></div>";
    }

    function render(){
      var c=CFG[S.kind],root=document.getElementById(c.mount);
      if(!root)return;
      if(S.view!=='form')S.vb=false;
      var body=S.view==='form'&&S.cur?formView(c):listView(c);
      if(S.view==='form'&&S.cur&&S.pk)body+=pickerView(c);
      if(S.view==='form'&&S.cur&&S.stk)body+=stockView(c);
      if(S.view==='form'&&S.cur&&S.vb)body+=batchView(c);
      root.innerHTML=body;
    }
    /* ---- state changes ---- */
    /* ---- item search: products, not customers ---- */
    function itemsList(){return arr('nc_inventory_items').filter(function(x){return x&&x.code&&!x.blk})}
    function itemNameOf(x){return String(x.name||x.description||x.desc||x.code)}
    function itemLabelOf(code){var it=itemsList().filter(function(x){return String(x.code)===String(code)})[0];return it?itemNameOf(it):''}
    function iqMatches(){
      var q=String(S.iq||'').trim().toLowerCase();
      if(!q)return [];
      return itemsList().filter(function(x){return (String(x.code)+' '+itemNameOf(x)).toLowerCase().indexOf(q)>=0}).slice(0,12);
    }
    function iqRows(){
      if(!S.cur||S.cur.bch===1||!String(S.iq||'').trim())return '';
      var m=iqMatches();
      if(!m.length)return "<div class='rt-muted'>No product matches.</div>";
      return "<div class='rt-sug'>"+m.map(function(x){return "<button type='button' data-a='pickItem' data-no='"+E(x.code)+"'><b>"+E(x.code)+"</b> "+E(itemNameOf(x))+"</button>"}).join('')+"</div>";
    }
    /* Opens the Sales Documents or Supplier Invoices picker, optionally only for one product */
    function openPicker(item){S.pk={from:firstOfMonth(),to:today(),q:'',src:null,item:item||'',qty:{},pw:{},done:{},err:''};S.iq=''}
    function addItem(){
      var t=String(S.iq||'').trim();
      if(!t){openPicker('');return}
      var m=iqMatches();
      if(m.length===1){openPicker(String(m[0].code));return}
      S.err=m.length?'Choose one product from the list.':'No product matches "'+t+'".';
    }
    function firstOfMonth(){return today().slice(0,8)+'01'}
    function blankDoc(){return {no:'',date:today(),acct:'',party:'',reason:'',items:[],bch:0,amount:0,branch:'MAIN',doneBy:user()}}
    /* Documents of the chosen type that fall in the picker's period and belong to the document's customer or supplier */
    function pickDocs(){
      var pk=S.pk,q=pk.q.toLowerCase();
      return sourcesOf(S.kind).filter(function(s){
        if(s.date<pk.from||s.date>pk.to)return false;
        if(S.cur&&S.cur.acct&&s.acct!==S.cur.acct)return false;
        if(pk.item&&!s.lines.some(function(l){return l.code===pk.item}))return false;
        return !q||(s.no+' '+s.party+' '+s.acct).toLowerCase().indexOf(q)>=0;
      }).sort(function(a,b){return (String(b.date)+b.no).localeCompare(String(a.date)+a.no)});
    }
    /* Checks every line against its source batch and what is still open. Returns the first problem, or ''. */
    function checkLines(){
      var d=S.cur,kind=S.kind,c=CFG[kind],bad='';
      for(var i=0;i<d.items.length;i++){
        var l=d.items[i],src=findSrc(kind,l.src),line=findLine(src,l.code),bt=findBatch(line,l.batch,l.expiry);
        if(!src||!line||!bt)return 'Line '+(i+1)+' ('+l.code+') no longer matches its '+c.src.toLowerCase().replace(/s$/,'')+'.';
        if(num(l.qty)<=0)return 'Line '+(i+1)+' has no quantity.';
        var room=roomFor(kind,src,line,bt,i);
        if(num(l.qty)>room)return 'Line '+(i+1)+' ('+l.code+'): only '+units(room)+' is open for this batch.';
      }
      return bad;
    }
    function saveDraft(){
      var c=CFG[S.kind],d=S.cur;
      if(d.bch===1)return false;
      if(!d.items.length){S.err='Add at least one line before saving.';return false}
      if(!d.no)d.no=nextNo(S.kind);
      d.amount=round2(docTotal(d));
      if(!saveDoc(S.kind,d)){S.err='Could not save. Nothing was changed.';return false}
      S.ok=c.one+' '+d.no+' saved as a draft.';
      return true;
    }
    function postDoc(then){
      var c=CFG[S.kind],d=S.cur;
      if(d.bch===1)return;
      if(!d.items.length){S.err='Add at least one line before posting.';return}
      var early=checkLines();
      if(early){S.err=early;return}
      window.ncVerify(function(){
        var cur=S.cur;
        if(!cur||cur.bch===1)return;
        var late=checkLines();
        if(late){S.err=late;render();return}
        if(!cur.no)cur.no=nextNo(S.kind);
        if(!window.ncLedger.append(stockEntries(S.kind,cur.no,cur.items))){S.err='Could not save the stock movements. Nothing was posted.';render();return}
        cur.bch=1;cur.amount=round2(docTotal(cur));cur.time=window.ncNowHM?window.ncNowHM():'';
        if(!saveDoc(S.kind,cur)){S.err='Stock was posted but the document could not be saved. Check the browser storage.';render();return}
        S.ok=c.one+' '+cur.no+' posted.';S.edit=null;S.pk=null;S.stk=null;S.err='';
        if(then)then();
        render();
        window.ncPostPrint(S.kind,cur,null);
      },'post '+c.one.toLowerCase()+' '+(d.no||'new'));
    }
    function deleteDraft(){
      var d=S.cur;
      if(!d||d.bch===1)return;
      window.ncConfirmDelete('Delete draft '+d.no+'? This cannot be undone.',function(){
        removeDoc(S.kind,d.no);
        S.view='list';S.cur=null;S.edit=null;S.pk=null;S.stk=null;S.err='';S.ok='';
        render();
      },'Delete Transaction');
    }
    /* Opens the batch dialog for one line of the chosen document, with the quantity taken oldest batch first */
    function pickLine(i){
      var pk=S.pk,src=findSrc(S.kind,pk.src),line=src?src.lines[i]:null;
      if(!line)return;
      var qty=num(pk.qty[i]);
      if(qty<=0){pk.err='Enter the quantity to return for '+line.code+'.';return}
      if(S.cur.acct&&src.acct!==S.cur.acct){pk.err='This document belongs to another '+CFG[S.kind].party.toLowerCase()+'.';return}
      var left=qty;
      var alloc=line.batches.map(function(b){var take=Math.max(0,Math.min(roomFor(S.kind,src,line,b,-1),left));left-=take;return take>0?units(take):''});
      if(left>0){pk.err='Only '+units(qty-left)+' of '+line.code+' is open for return.';return}
      pk.err='';
      S.stk={src:src,line:line,li:i,qty:qty,pw:pk.pw[i]||'W',alloc:alloc,err:''};
    }
    /* Adds the batches the dialog allocated to the document as lines */
    function stkSelect(){
      var k=S.stk,src=k.src,line=k.line,cur=S.cur,rows=[],total=0;
      if(cur.acct&&src.acct!==cur.acct){k.err='Choose documents of the same '+CFG[S.kind].party.toLowerCase()+' only.';return}
      for(var j=0;j<line.batches.length;j++){
        var q=num(k.alloc[j]),bt=line.batches[j];
        if(q<0){k.err='Quantities cannot be negative.';return}
        if(q===0)continue;
        var room=roomFor(S.kind,src,line,bt,-1);
        if(q>room){k.err='Batch '+(bt.batch||'-')+' has only '+units(room)+' open.';return}
        rows.push({src:src.no,code:line.code,name:line.name,batch:bt.batch,expiry:bt.expiry,qty:round4(q),price:num(bt.price),disc:num(bt.disc),vat:num(bt.vat),pw:k.pw});
        total+=q;
      }
      if(!rows.length){k.err='Enter the quantity for at least one batch.';return}
      if(Math.abs(total-k.qty)>0.00001){k.err='Allocated '+units(total)+' but the line quantity is '+units(k.qty)+'.';return}
      if(!cur.acct){cur.acct=src.acct;cur.party=src.party}
      cur.items=cur.items.concat(rows);
      S.pk.done[k.li]=true;S.pk.qty[k.li]='';
      S.stk=null;
      S.ok='Added '+units(total)+' of '+line.code+' from '+src.no+'.';
    }
    function saveEdit(i){
      var e=S.edit,l=S.cur.items[i];
      if(!e||!l)return;
      var src=findSrc(S.kind,l.src),line=findLine(src,l.code),bt=findBatch(line,l.batch,l.expiry);
      if(!src||!line||!bt){S.err='The source batch could not be found.';return}
      var q=num(e.qty),room=roomFor(S.kind,src,line,bt,i);
      if(q<=0){S.err='Enter a quantity above zero.';return}
      if(q>room){S.err='Only '+units(room)+' is open for this batch.';return}
      l.qty=round4(q);l.pw=e.pw||'W';
      S.edit=null;S.ok='Line '+(i+1)+' updated.';
    }

    /* ---- events ---- */
    function act(a,el){
      var i=el.getAttribute('data-i'),no=el.getAttribute('data-no');
      i=i===null?-1:+i;
      S.err='';S.ok='';
      if(/^l[A-Z]/.test(a)){listAct(a);render();return}
      if(a==='new'){S.view='form';S.cur=blankDoc();S.edit=null;S.pk=null;S.stk=null}
      else if(a==='open'){
        var found=arr(CFG[S.kind].key).filter(function(x){return x.no===no})[0];
        if(!found)return;
        S.view='form';S.cur=JSON.parse(JSON.stringify(found));S.edit=null;S.pk=null;S.stk=null;
      }
      else if(a==='selLine'){S.line=i}
      else if(a==='viewBatch'){S.vb=true}
      else if(a==='closeBatch'){S.vb=false}
      else if(a==='print'){if(S.cur&&S.cur.bch===1&&window.ncPreviewNote)window.ncPreviewNote(S.cur,S.kind)}
      else if(a==='back'){S.view='list';S.cur=null;S.edit=null;S.pk=null;S.stk=null;S.iq=''}
      else if(a==='save')saveDraft();
      else if(a==='post')postDoc();
      else if(a==='delete')deleteDraft();
      else if(a==='pick'){if(S.cur.bch!==1)openPicker('')}
      else if(a==='pickItem'){if(S.cur.bch!==1)openPicker(no)}
      else if(a==='addItem'){if(S.cur.bch!==1)addItem()}
      else if(a==='pickAllItems'&&S.pk)S.pk.item=''
      else if(a==='pickClose')S.pk=null;
      else if(a==='pickDoc'&&S.pk){S.pk.src=no;S.pk.qty={};S.pk.pw={};S.pk.done={};S.pk.err=''}
      else if(a==='pickLine'&&S.pk)pickLine(i);
      else if(a==='stkClose')S.stk=null;
      else if(a==='stkSelect'&&S.stk)stkSelect();
      else if(a==='edit'){var l=S.cur.items[i];if(l&&S.cur.bch!==1)S.edit={i:i,qty:l.qty,pw:l.pw||'W'}}
      else if(a==='cancelEdit')S.edit=null;
      else if(a==='saveEdit')saveEdit(i);
      else if(a==='remove'){if(S.cur.bch!==1){S.cur.items.splice(i,1);S.edit=null}}
      render();
    }
    /* Typing updates the state and repaints only the table that changes, so the field keeps its focus */
    function onInput(e){
      var t=e.target,f=t.getAttribute&&t.getAttribute('data-f');
      if(!f)return;
      var root=document.getElementById(CFG[S.kind].mount);
      if(f==='q'){S.q=t.value;var tb=root.querySelector("[data-f='rows']");if(tb)tb.innerHTML=listRows(CFG[S.kind])}
      else if(f==='reason'&&S.cur&&S.cur.bch!==1)S.cur.reason=t.value;
      else if(f==='pQ'&&S.pk){S.pk.q=t.value;var pt=root.querySelector("[data-f='pDocs']");if(pt)pt.innerHTML=pickDocRows(CFG[S.kind],pickDocs())}
      else if(f==='pQty'&&S.pk)S.pk.qty[+t.getAttribute('data-i')]=t.value;
      else if(f==='stkQty'&&S.stk){
        S.stk.alloc[+t.getAttribute('data-j')]=t.value;
        var sum=0;S.stk.alloc.forEach(function(v){sum+=num(v)});
        var se=root.querySelector("[data-f='stkSum']");if(se)se.textContent=units(sum);
      }
      else if(f==='eqty'&&S.edit)S.edit.qty=t.value;
      else if(f==='cuNo'&&S.cur&&S.cur.bch!==1)S.cur.cuNo=t.value;
      else if(f==='iq'&&S.cur&&S.cur.bch!==1){S.iq=t.value;var il=root.querySelector("[data-f='iqList']");if(il)il.innerHTML=iqRows()}
      else if(f==='lq'&&S.cur){S.lq=t.value;var lb=root.querySelector("[data-f='lines']");var items=S.cur.items||[];if(lb)lb.innerHTML=lineRows(CFG[S.kind],items,Math.min(Math.max(0,S.line||0),Math.max(0,items.length-1)))}
    }
    function onChange(e){
      var t=e.target,f=t.getAttribute&&t.getAttribute('data-f');
      if(!f)return;
      if(f==='date'&&S.cur&&S.cur.bch!==1){if(t.value)S.cur.date=t.value}
      else if(f==='pFrom'&&S.pk){S.pk.from=t.value;render()}
      else if(f==='pTo'&&S.pk){S.pk.to=t.value;render()}
      else if(f==='pPw'&&S.pk)S.pk.pw[+t.getAttribute('data-i')]=t.value;
      else if(f==='epw'&&S.edit)S.edit.pw=t.value;
      else if(f==='lFrom'){S.from=t.value;render()}
      else if(f==='lTo'){S.to=t.value;render()}
      else if(f==='sel'){var tick=t.getAttribute('data-no');if(t.checked)S.sel[tick]=true;else delete S.sel[tick]}
      else if(f==='selAll'){listDocs(CFG[S.kind]).forEach(function(d){if(t.checked)S.sel[d.no]=true;else delete S.sel[d.no]});render()}
    }
    function onClick(e){
      var el=e.target.closest?e.target.closest('[data-a]'):null;
      if(el)act(el.getAttribute('data-a'),el);
    }
    function open(kind){S.kind=kind;S.view='list';S.cur=null;S.edit=null;S.pk=null;S.stk=null;S.q='';S.err='';S.ok='';var t0=today();S.from=t0;S.to=t0;S.sel={};S.filt=false;S.lq='';S.line=0;render()}
    /* ---- helpers used above ---- */
    function units(x){return String(round4(x))}
    function round2(x){return Math.round(num(x)*100)/100}
    function findLine(src,code){return src?(src.lines.filter(function(l){return l.code===code})[0]||null):null}

    /* ---- styles, added once ---- */
    function css(){
      if(document.getElementById('rt-css'))return;
      var s=document.createElement('style');
      s.id='rt-css';
      s.textContent=[
        '.rt-ov{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:950;display:flex;align-items:flex-start;justify-content:center;padding:70px 16px 16px;overflow:auto}',
        '.rt-top{z-index:960}',
        '.rt-dlg{background:#fff;color:#222;border-radius:6px;box-shadow:0 12px 30px rgba(0,0,0,.25);width:100%;max-width:520px;font-size:11.05px;display:flex;flex-direction:column;gap:10px;padding:14px;box-sizing:border-box}',
        '.rt-wide{max-width:1100px}',
        '.rt-sm{max-width:620px}',
        '.rt-dh{display:flex;align-items:center;gap:10px;font-size:12.75px}',
        '.rt-dsub{flex:1;color:#555;font-size:11.05px}',
        '.rt-x{border:0;background:none;font-size:17px;cursor:pointer;margin-left:auto}',
        '.rt-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end}',
        '.rt-bar label,.rt-fields label,.rt-kv span{display:flex;flex-direction:column;gap:3px;font-size:10.2px;color:#444}',
        '.rt-grow{flex:1;min-width:180px}',
        '.rt-split{display:grid;grid-template-columns:1fr 1fr;gap:12px}',
        '.rt-col{min-width:0}',
        '.rt-sub{font-weight:600;margin:4px 0}',
        '.rt-h{max-height:340px;overflow:auto;border:1px solid #ddd}',
        '.rt-t{min-width:0!important;width:100%;border-collapse:collapse}',
        '.rt-t th,.rt-t td{padding:5px 6px;border-bottom:1px solid #eee;text-align:left;vertical-align:middle}',
        '.rt-t th{background:#f4f6f8;position:sticky;top:0}',
        '.rt-t .r{text-align:right}',
        '.rt-click{cursor:pointer}',
        '.rt-click:hover,.rt-on{background:#eef5ff}',
        '.rt-fields{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px}',
        '.rt-fields input{min-width:140px}',
        '.rt-sum{display:flex;gap:18px;justify-content:flex-end;flex-wrap:wrap;margin-top:10px;font-size:11.05px}',
        '.rt-sum div{display:flex;flex-direction:column;align-items:flex-end}',
        '.rt-sum span{color:#555}',
        '.rt-tot b{font-size:12.75px}',
        '.rt-err{color:#b00020;min-height:16px;margin-top:6px}',
        '.rt-okmsg{color:#1b6e2e;margin-top:6px}',
        '.rt-acts{white-space:nowrap}',
        '.rt-link{border:0;background:none;color:#0b5ed7;cursor:pointer;padding:2px 4px;font-size:11.05px}',
        '.rt-warn{color:#b02a37}',
        '.rt-ok{border:1px solid #1b7f3b;background:#1b7f3b;color:#fff;border-radius:4px;padding:3px 10px;cursor:pointer}',
        '.rt-no{border:1px solid #b02a37;background:#fff;color:#b02a37;border-radius:4px;padding:3px 8px;cursor:pointer}',
        '.rt-foot{display:flex;justify-content:flex-end;gap:8px}',
        '.rt-dlg button:not(.rt-x):not(.rt-link):not(.rt-ok):not(.rt-no){border:1px solid #888;background:#fff;border-radius:4px;padding:5px 12px;cursor:pointer}',
        '.rt-kv{display:grid;grid-template-columns:auto auto;gap:4px 12px;justify-content:start}',
        '.rt-muted{color:#888}',
        '.rt-tick{color:#1b7f3b}',
        '.rt-crumb{font-size:10.2px;color:#555;margin:0 0 6px 2px}',
        '.rt-cb{width:30px;text-align:center}',
        '.rt-body{display:grid;grid-template-columns:minmax(0,1fr) 250px;gap:14px;align-items:start}',
        '.rt-main{min-width:0}',
        '.rt-det{padding:12px}',
        '.rt-dhead{display:flex;gap:18px;align-items:center;border-bottom:1px solid #ddd;padding-bottom:6px;margin-bottom:10px;font-size:11.05px}',
        '.rt-meta{color:#555;font-size:10.2px}',
        '.rt-st-open{color:#c0392b}',
        '.rt-st-ok{color:#1b7f3b}',
        '.rt-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}',
        '.rt-f{display:grid;grid-template-columns:104px minmax(0,1fr);gap:6px;align-items:center;margin-bottom:6px;font-size:10.2px}',
        '.rt-fl{color:#333}',
        '.rt-f input,.rt-f textarea{width:100%;box-sizing:border-box;padding:4px 6px;border:1px solid #cfd6e0;border-radius:4px;background:#eef1f5;font:inherit;color:#222}',
        '.rt-f textarea{min-height:58px;resize:vertical}',
        '.rt-pair{display:flex;gap:4px;min-width:0}',
        '.rt-pair input:first-child{max-width:38%}',
        '.rt-dots{border:1px solid #cfd6e0;background:#fff;border-radius:4px;padding:0 8px;cursor:pointer}',
        '.rt-lbl{border:0;background:none;color:#0b5ed7;text-decoration:underline;cursor:pointer;padding:0;font-size:10.2px;text-align:left}',
        '.rt-idhead{display:flex;gap:12px;align-items:center;margin:12px 0 6px;font-size:11.05px}',
        '.rt-plus{color:#c0392b;font-size:12.75px}',
        '.rt-spacer{flex:1}',
        '.rt-entry{width:100%;border-collapse:collapse;font-size:10.2px}',
        '.rt-entry th,.rt-entry td{padding:4px;text-align:left;border-bottom:1px solid #eee}',
        '.rt-entry input{width:100%;box-sizing:border-box;padding:4px;border:1px solid #cfd6e0;background:#eef1f5}',
        '.rt-linehead{display:flex;gap:12px;align-items:center;margin:12px 0 6px;font-size:10.2px}',
        '.rt-lines td,.rt-lines th{font-size:10.2px}',
        '.rt-sel td{background:#fff6e5}',
        '.rt-tfoot{text-align:right;font-size:10.2px;color:#444;margin-top:6px}',
        '.rt-side{font-size:10.2px;position:sticky;top:12px}',
        '.rt-sh{font-weight:700;text-align:center;margin:6px 0 8px}',
        '.rt-sr{display:flex;justify-content:space-between;gap:8px;margin-bottom:6px}',
        '.rt-sr input{width:60px;text-align:right;border:1px solid #cfd6e0;background:#eef1f5}',
        '.rt-sug{border:1px solid #cfd6e0;border-radius:4px;background:#fff;max-height:220px;overflow:auto;margin:6px 0 10px}',
        '.rt-sug button{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #eef1f5;background:#fff;padding:6px 8px;cursor:pointer;font:inherit;font-size:10.2px}',
        '.rt-sug button:hover{background:#eef4ff}',
        '.rt-chip{display:inline-flex;gap:6px;align-items:center;border:1px solid #cfd6e0;border-radius:4px;padding:3px 8px;background:#f7f9fc;font-size:10.2px}'
      ].join('\n');
      document.head.appendChild(s);
    }

    function init(){
      css();
      ['cn','gr'].forEach(function(k){
        var root=document.getElementById(CFG[k].mount);
        if(!root)return;
        root.addEventListener('click',onClick);
        root.addEventListener('input',onInput);
        root.addEventListener('change',onChange);
      });
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
    else init();

    window.cnOpen=function(){open('cn')};
    window.grOpen=function(){open('gr')};
    return {open:open,sourcesOf:sourcesOf,openUnits:openUnits};
  })();
  /* ---------- Stock Movement Summary: pick an item and a period. The page shows the opening balance, every posted movement and the running balance. Last Supplier and Last Customer list the item's invoices. ---------- */
  (function stockMovement(){
    var $e=function(id){return document.getElementById(id)};
    var ESC=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    var UN=function(v){return String(Math.round((Number(v)||0)*100)/100)};
    var AMT=function(v){return (Number(v)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    var ISO=function(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)};
    var DMY=function(s){var t=String(s||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:String(s||'')};
    var DOC={'CASH INV':'Cash Invoice','SALES INV':'Sales Invoice','PURCHASE':'Supplier Invoice','ADJ':'Adjustment','CREDIT NOTE':'Credit Note','GOODS RETURNED':'Goods Returned'};
    var COLS=['','Date','DocNum','Doc Name','Area','QtyIn','QtyOut','RBal','Price','TotalCost','DoneBy'];
    var NUM={5:1,6:1,7:1,8:1,9:1};
    var LIST={sup:['Code','Name','Date','Inv Num','Qty','Packaging','Price','Bonus','Disc','Ref','Branch'],cus:['Code','Name','Date','Inv Num','Qty','Packaging','Price','Bonus','Disc']};
    var LNUM={4:1,6:1,7:1,8:1};
    var st={code:'',name:'',from:'',to:'',q:''},dr=null,bound=false;
    var lst={kind:'sup',rows:[],page:1,size:20,q:''};
    function arr(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
    function itemOf(code){return arr('nc_inventory_items').filter(function(i){return i&&(i.code||i.id)===code})[0]||null}
    function pkOf(code){var it=itemOf(code),n=it?Number(it.unit):0;return n>0?n:0}
    /* invoices by number, so a movement can show its customer or supplier */
    function docMaps(){
      var cs={},sp={},cr={},gr={};
      arr('nc_cash_invoices').concat(arr('nc_sales_invoices')).forEach(function(r){if(r&&r.no!=null)cs[r.no]=r});
      arr('nc_supplier_invoices_v2').forEach(function(r){if(r&&r.no!=null)sp[r.no]=r});
      arr('nc_credit_notes').forEach(function(r){if(r&&r.no!=null)cr[r.no]=r});arr('nc_goods_returned').forEach(function(r){if(r&&r.no!=null)gr[r.no]=r});return {cs:cs,sp:sp,cr:cr,gr:gr};
    }
    function lineFor(rec,code,key){var ls=rec&&Array.isArray(rec[key])?rec[key]:[];for(var i=0;i<ls.length;i++){if(ls[i]&&ls[i].code===code)return ls[i]}return null}
    /* posted journals for one item, oldest first */
    function movesFor(code){
      var list=[];
      arr('nc_inventory_journals').forEach(function(j,idx){if(j&&j.batched&&j.code===code)list.push({j:j,idx:idx,date:String(j.date||'')})});
      list.sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:a.idx-b.idx});
      return list;
    }
    function rowsFor(code,from,to){
      var pk=pkOf(code),m=docMaps(),moves=movesFor(code),opening=0;
      moves.forEach(function(o){if(from&&o.date<from)opening+=(o.j.io==='OUT'?-1:1)*(Number(o.j.qty)||0)});
      var rows=[{date:from,doc:'0',docName:'OP',area:'Opening Balance',qin:0,qout:0,bal:opening,price:0,total:0,user:'NA',pk:pk,open:1}];
      var bal=opening;
      moves.forEach(function(o){
        if(!o.date||(from&&o.date<from)||(to&&o.date>to))return;
        var j=o.j,out=j.io==='OUT',q=Number(j.qty)||0;
        var rec=j.ref!=null&&j.ref!==''?(out?(m.cs[j.ref]||m.gr[j.ref]):(m.sp[j.ref]||m.cr[j.ref])):null;
        var line=rec?lineFor(rec,code,rec.items?'items':'lines'):null;
        var price=j.price!=null&&j.price!==''?Number(j.price):(line?Number(line.price)||0:Number(j.ucost)||0);
        var total=!out&&j.total!=null&&j.total!==''?Number(j.total):(((j.price!=null&&j.price!=='')||line)?price*q/((j.pw!=='P'&&pk)?pk:1):price*q);
        bal+=out?-q:q;
        var party=rec?(rec.acctName||rec.name||rec.party||''):'';
        rows.push({date:o.date,doc:j.ref||j.no||'',docName:DOC[j.desc]||j.desc||'',
          area:j.ref?(party?party+' - ['+j.ref+' ]':String(j.ref)):'Adjustment',
          qin:out?0:q,qout:out?q:0,bal:bal,price:price,total:total,user:j.user||'',pk:pk});
      });
      return rows;
    }
    /* the cells of one movement, as text */
    function QTX(r,v){return window.ncPcsTextK(r.pk,v)}
    function vals(r){
      if(r.open)return ['',DMY(r.date),r.doc,r.docName,r.area,'','',QTX(r,r.bal),AMT(r.price),AMT(r.total),r.user];
      return ['',DMY(r.date),r.doc,r.docName,r.area,QTX(r,r.qin),QTX(r,r.qout),QTX(r,r.bal),AMT(r.price),AMT(r.total),r.user];
    }
    function visible(){
      if(!st.code)return [];
      var q=st.q.trim().toLowerCase();
      return rowsFor(st.code,st.from,st.to).filter(function(r){return !q||vals(r).join(' ').toLowerCase().indexOf(q)>-1});
    }
    function render(){
      var tb=$e('stmt'),rng=$e('stmRange');
      if(rng)rng.textContent=st.code?'Filter: date between '+DMY(st.from)+' and '+DMY(st.to)+' and Item '+st.code+' '+st.name:'';
      var sup=$e('stmLastSup'),cus=$e('stmLastCus');
      if(sup)sup.disabled=!st.code;
      if(cus)cus.disabled=!st.code;
      if(!tb)return;
      var rows=visible();
      var head='<thead><tr>'+COLS.map(function(c,i){return '<th'+(NUM[i]?' class="r"':'')+'>'+ESC(c)+'</th>'}).join('')+'</tr></thead>';
      var body=rows.length?rows.map(function(r){return '<tr>'+vals(r).map(function(v,i){return '<td'+(NUM[i]?' class="r"':'')+'>'+ESC(v)+'</td>'}).join('')+'</tr>'}).join(''):
        '<tr><td colspan="'+COLS.length+'" class="stm-empty">No records to display</td></tr>';
      tb.innerHTML=head+'<tbody>'+body+'</tbody>';
    }
    /* Filter Options: item picker and dates; nothing changes until Select */
    function itemsMatching(text){
      var q=String(text||'').trim().toLowerCase();
      return arr('nc_inventory_items').filter(function(i){
        if(!i||i.blk||!(i.code||i.id))return false;
        if(!q)return true;
        return String(i.code||i.id).toLowerCase().indexOf(q)>-1||String(i.desc||i.name||i.description||'').toLowerCase().indexOf(q)>-1;
      }).slice(0,200);
    }
    function nameOf(i){return i.desc||i.name||i.description||'Unnamed item'}
    function popOpen(){
      var list=itemsMatching($e('stmItem').value);
      $e('stmPopRows').innerHTML=list.length?list.map(function(i){
        var code=String(i.code||i.id),name=nameOf(i);
        return '<tr data-code="'+ESC(code)+'" data-name="'+ESC(name)+'"><td>'+ESC(code)+'</td><td>'+ESC(name)+'</td><td class="r">'+ESC(i.unit==null?'':i.unit)+'</td></tr>';
      }).join(''):'<tr><td colspan="3" class="stm-empty">No items match</td></tr>';
      $e('stmPop').hidden=false;
    }
    function popPick(code,name){
      dr={code:code,name:name};
      $e('stmItem').value=name;$e('stmItemX').hidden=false;$e('stmPop').hidden=true;
    }
    function openFilters(){
      dr={code:st.code,name:st.name};
      $e('stmBranch').value='MAIN';
      $e('stmItem').value=st.code?st.name:'';
      $e('stmItemX').hidden=!st.code;
      $e('stmFrom').value=st.from;$e('stmTo').value=st.to;
      $e('stmPop').hidden=true;
      $e('stmBack').hidden=false;$e('stmDrawer').hidden=false;
    }
    function closeFilters(){$e('stmBack').hidden=true;$e('stmDrawer').hidden=true;$e('stmPop').hidden=true}
    function applyFilters(){
      if(dr){st.code=dr.code||'';st.name=dr.code?dr.name:''}
      st.from=$e('stmFrom').value||st.from;st.to=$e('stmTo').value||st.to;
      closeFilters();render();
    }
    /* Last Supplier: posted supplier invoice lines for the item. Last Customer: posted cash and sales invoice lines. Newest first. */
    function listRows(kind){
      var rows=[];
      if(kind==='sup'){
        arr('nc_supplier_invoices_v2').forEach(function(r){
          if(!r||!r.bch)return;
          (Array.isArray(r.lines)?r.lines:[]).forEach(function(l){
            if(l&&l.code===st.code)rows.push({code:r.acct||'',name:r.name||r.acctName||'',date:String(r.date||''),inv:r.no,qty:l.qty,pack:l.pw||'W',price:l.price,bonus:l.bonus,disc:l.disc,ref:r.ref||'',branch:r.branch||'MAIN'});
          });
        });
      }else{
        arr('nc_cash_invoices').concat(arr('nc_sales_invoices')).forEach(function(r){
          if(!r||!r.batched)return;
          (Array.isArray(r.items)?r.items:[]).forEach(function(l){
            if(l&&l.code===st.code)rows.push({code:r.acct||'',name:r.acctName||'',date:String(r.date||''),inv:r.no,qty:l.qty,pack:l.pw||'W',price:l.price,bonus:l.bonus,disc:l.disc});
          });
        });
      }
      rows.sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:String(b.inv).localeCompare(String(a.inv))});
      return rows;
    }
    function listCells(kind,r){
      var c=[r.code,r.name,DMY(r.date),r.inv,UN(r.qty),r.pack,AMT(r.price),AMT(r.bonus),AMT(r.disc)];
      return kind==='sup'?c.concat([r.ref,r.branch]):c;
    }
    function listFiltered(){
      var q=lst.q.trim().toLowerCase();
      return lst.rows.filter(function(r){return !q||listCells(lst.kind,r).join(' ').toLowerCase().indexOf(q)>-1});
    }
    function listRender(){
      var all=listFiltered(),n=all.length,pages=Math.max(1,Math.ceil(n/lst.size));
      if(lst.page>pages)lst.page=pages;
      var from=(lst.page-1)*lst.size,slice=all.slice(from,from+lst.size),cols=LIST[lst.kind];
      var head='<thead><tr>'+cols.map(function(c,i){return '<th'+(LNUM[i]?' class="r"':'')+'>'+ESC(c)+'</th>'}).join('')+'</tr></thead>';
      var body=slice.length?slice.map(function(r){return '<tr>'+listCells(lst.kind,r).map(function(v,i){return '<td'+(LNUM[i]?' class="r"':'')+'>'+ESC(v)+'</td>'}).join('')+'</tr>'}).join(''):
        '<tr><td colspan="'+cols.length+'" class="stm-empty">No records to display</td></tr>';
      $e('stmListT').innerHTML=head+'<tbody>'+body+'</tbody>';
      $e('stmListRange').textContent=n?(from+1)+'-'+(from+slice.length)+' of '+n:'0 of 0';
      $e('stmListPrev').disabled=lst.page<=1;
      $e('stmListNext').disabled=lst.page>=pages;
    }
    function listOpen(kind){
      lst={kind:kind,rows:listRows(kind),page:1,size:lst.size||20,q:''};
      $e('stmListTitle').textContent=kind==='sup'?'Last Suppliers':'Last Customer';
      $e('stmListQ').value='';
      $e('stmListRows').value=String(lst.size);
      $e('stmListModal').hidden=false;
      listRender();
    }
    function exportCsv(){
      var lines=[COLS].concat(visible().map(vals));
      var csv=lines.map(function(l){return l.map(function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'}).join(',')}).join('\r\n');
      var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='stock-movement.csv';
      document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},0);
    }
    function on(id,ev,fn){var el=$e(id);if(el)el.addEventListener(ev,fn)}
    function bind(){
      if(bound)return;bound=true;
      on('stmFilter','click',openFilters);
      on('stmSelect','click',applyFilters);
      on('stmClose','click',closeFilters);
      on('stmBack','click',closeFilters);
      on('stmItem','focus',popOpen);
      on('stmItem','input',function(e){if(dr&&dr.code&&e.target.value!==dr.name){dr={code:'',name:''};$e('stmItemX').hidden=true}popOpen()});
      on('stmItemCaret','click',function(){if($e('stmPop').hidden)popOpen();else $e('stmPop').hidden=true});
      on('stmItemX','click',function(){dr={code:'',name:''};$e('stmItem').value='';$e('stmItemX').hidden=true;$e('stmPop').hidden=true});
      on('stmPopRows','click',function(e){var tr=e.target.closest?e.target.closest('tr[data-code]'):null;if(tr)popPick(tr.getAttribute('data-code'),tr.getAttribute('data-name'))});
      document.addEventListener('mousedown',function(e){if(!e.target.closest||!e.target.closest('.stm-combo')){var p=$e('stmPop');if(p)p.hidden=true}});
      on('stmQ','input',function(e){st.q=e.target.value;render()});
      on('stmQx','click',function(){st.q='';var q=$e('stmQ');if(q)q.value='';render()});
      on('stmExport','click',exportCsv);
      on('stmLastSup','click',function(){listOpen('sup')});
      on('stmLastCus','click',function(){listOpen('cus')});
      on('stmListQ','input',function(e){lst.q=e.target.value;lst.page=1;listRender()});
      on('stmListQx','click',function(){lst.q='';lst.page=1;var q=$e('stmListQ');if(q)q.value='';listRender()});
      on('stmListRows','change',function(e){lst.size=Number(e.target.value)||20;lst.page=1;listRender()});
      on('stmListPrev','click',function(){lst.page=Math.max(1,lst.page-1);listRender()});
      on('stmListNext','click',function(){lst.page+=1;listRender()});
      on('stmListClose','click',function(){$e('stmListModal').hidden=true});
    }
    /* The period opens on the current month up to today. Nothing is listed until an item is picked. */
    window.stmOpen=function(){
      bind();
      st.code='';st.name='';st.q='';
      var q=$e('stmQ');if(q)q.value='';
      var t=new Date();st.from=ISO(new Date(t.getFullYear(),t.getMonth(),1));st.to=ISO(t);
      closeFilters();
      var lm=$e('stmListModal');if(lm)lm.hidden=true;
      render();
    };
    window.stmClose=function(){closeFilters();var lm=$e('stmListModal');if(lm)lm.hidden=true};
  })();
  window.ncWsale=function(i){return i.wsale!=null?i.wsale:(i.price||0)};
  window.ncPriceFor=function(i,mode){return mode==='RETAILPRICE'?(i.price||0):window.ncWsale(i)};
  /* ---- Item Price List. Insert on a price box opens it: lists the item's prices, and the chosen one goes into the box. ---- */
  var NPL_ROWS=[['trade','Trade Price'],['price','Retail Price'],['wsale','Wsale Price'],['avgCost','Avg Cost'],['cost','Last Cost'],['minP','Min Price']];
  var nplClose=null;
  function nplE(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function nplStyle(){
    if(document.getElementById('nplStyle'))return;
    var st=document.createElement('style');st.id='nplStyle';
    st.textContent='.npl-back{position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;z-index:9999}'+
      '.npl-dlg{width:380px;background:#fff;border-radius:8px;box-shadow:0 12px 40px rgba(0,0,0,.25);font:11.9px/1.3 Arial,sans-serif;color:#222}'+
      '.npl-h{padding:16px 20px;font-size:15.3px;border-bottom:1px solid #e5e7eb}'+
      '.npl-body{padding:14px 20px}'+
      '.npl-f{display:flex;align-items:center;gap:10px;margin-bottom:10px;font-weight:400}'+
      '.npl-l{width:130px;flex:none;font-weight:400}'+
      '.npl-box{width:150px;height:32px;box-sizing:border-box;border:1px solid #d1d5db;border-radius:4px;background:#eef0f3;padding:0 10px;text-align:right}'+
      '.npl-f .npl-box{text-align:center;background:#fff}'+
      '.npl-rows{border-top:1px solid #e5e7eb;margin-top:6px;padding-top:12px}'+
      '.npl-row{display:flex;align-items:center;gap:10px;margin-bottom:10px;cursor:pointer;font-weight:400}'+
      '.npl-row input[type=radio]{margin-left:auto;width:18px;height:18px;accent-color:#e67e22}'+
      '.npl-foot{display:flex;justify-content:flex-end;gap:12px;padding:14px 20px;border-top:1px solid #e5e7eb}'+
      '.npl-ok{background:#1e9e4a;color:#fff;border:0;border-radius:4px;padding:8px 26px;cursor:pointer;font:inherit}'+
      '.npl-no{background:#fff;color:#1e9e4a;border:1px solid #1e9e4a;border-radius:4px;padding:8px 18px;cursor:pointer;font:inherit}';
    document.head.appendChild(st);
  }
  /* o: {code, pw (P/W shown, optional), defaultKey (row ticked first)}; onPick receives the chosen number */
  window.ncPriceList=function(o,onPick){
    var items=[];try{items=JSON.parse(localStorage.getItem('nc_inventory_items'))||[]}catch(e){}
    var it=items.filter(function(x){return x&&(x.code||x.id)===o.code})[0];
    if(!it)return false;
    nplStyle();
    if(nplClose)nplClose();
    var pk=window.ncPackSize(it),perPack=o.per==='pack'||(o.per!=='piece'&&String(o.pw==null?'W':o.pw)!=='P');var rawOf=function(key){var raw=it[key];return raw==null||raw===''||!isFinite(+raw)?0:+raw};var val=function(key){var v=rawOf(key);if(key==='avgCost'||key==='cost')v=perPack?v*pk:v;else v=perPack?v:v/pk;return window.ncRound4(v)};
    var rows=NPL_ROWS.map(function(r){return "<label class='npl-row'><span class='npl-l'>"+r[1]+"</span><input class='npl-box' readonly value='"+nplE(String(val(r[0])))+"'><input type='radio' name='npl' value='"+r[0]+"'"+(r[0]===o.defaultKey?' checked':'')+"></label>"}).join('');
    var back=document.createElement('div');back.id='nplBack';back.className='npl-back';
    back.innerHTML="<div class='npl-dlg' role='dialog' aria-label='Item Price List'><div class='npl-h'>Item Price List</div><div class='npl-body'>"+
      (o.pw!=null?"<div class='npl-f'><span class='npl-l'>PartWhole</span><input class='npl-box' readonly value='"+nplE(o.pw)+"'></div>":'')+
      "<div class='npl-f'><span class='npl-l'>Unit</span><input class='npl-box' readonly value='"+nplE(it.unit||'')+"'></div>"+
      "<div class='npl-rows'>"+rows+"</div></div>"+
      "<div class='npl-foot'><button type='button' class='npl-ok' data-npl='ok'>select</button><button type='button' class='npl-no' data-npl='no'>Cancel</button></div></div>";
    document.body.appendChild(back);
    var radios=function(){return [].slice.call(back.querySelectorAll("input[name='npl']"))};
    var checked=function(){return radios().filter(function(r){return r.checked})[0]};
    var close=function(){document.removeEventListener('keydown',onKey,true);back.remove();if(nplClose===close)nplClose=null};
    var choose=function(){var on=checked();if(!on)return;var v=val(on.value);close();onPick(v)};
    var onKey=function(e){
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
      else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();choose()}
      else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault();e.stopPropagation();
        var rs=radios(),i=rs.indexOf(checked());
        i=((i<0?0:i)+(e.key==='ArrowDown'?1:-1)+rs.length)%rs.length;
        rs[i].checked=true;rs[i].focus();
      }
    };
    nplClose=close;
    document.addEventListener('keydown',onKey,true);
    back.querySelector("[data-npl='ok']").onclick=choose;
    back.querySelector("[data-npl='no']").onclick=close;
    back.onclick=function(e){if(e.target===back)close()};
    var on=checked();if(on)on.focus();
    return true;
  };
  window.ncStockQty=function(code){
    var W=0,P=0,J=[];try{J=JSON.parse(localStorage.getItem('nc_inventory_journals'))||[]}catch(e){}
    J.forEach(function(j){if(!j.batched||j.code!==code)return;var q=(+j.qty||0)*(j.io==='OUT'?-1:1);if(j.pw==='P')P+=q;else W+=q});
    return W+P;
  };
  /* Price formula: cost basis ('avg' or 'last') and the three multipliers, kept in nc_price_formula. */
  window.ncPriceFormula=function(){
    var d={basis:'avg',minX:1.12,wsX:1.15,maxX:1.15};
    try{var s=JSON.parse(localStorage.getItem('nc_price_formula'))||{};
      if(s.basis==='last'||s.basis==='avg')d.basis=s.basis;
      ['minX','wsX','maxX'].forEach(function(k){if(+s[k]>0)d[k]=+s[k]});
    }catch(e){}
    return d;
  };
  /* Weighted average on receipt: avg = (onHand x oldAvg + received x unitCost) / (onHand + received). Nothing on hand: the average is the unit cost. Last cost is the unit cost of the latest receipt. Call before the receipt's movements are appended. */
  window.ncCostOnReceipt=function(recv){
    var items=[];try{items=JSON.parse(localStorage.getItem('nc_inventory_items'))||[]}catch(e){}
    var st={},out={};
    recv.forEach(function(r){
      var code=r.code,q=+r.qty||0,u=+r.unit||0;
      if(!code||!(q>0))return;
      if(!st[code]){
        var it=items.filter(function(x){return x&&(x.code||x.id)===code})[0];
        st[code]={q:Math.max(0,window.ncStockQty(code)),avg:it?+(it.avgCost||it.cost||0):0};
      }
      var s=st[code];
      s.avg=(s.q>0&&s.avg>0)?(s.q*s.avg+q*u)/(s.q+q):u;
      s.q+=q;
      out[code]={avg:Math.round(s.avg*10000)/10000,last:Math.round(u*10000)/10000};
    });
    return out;
  };
  /* Sets an item's cost fields and its three prices from the formula. Returns false when there is no cost to price from. */
  window.ncApplyCosts=function(it,c){
    var f=window.ncPriceFormula(),r4=function(n){return Math.round(n*10000)/10000},r2=function(n){return Math.round(n*100)/100};
    if(c){if(c.last!=null)it.cost=r4(c.last);if(c.avg!=null)it.avgCost=r4(c.avg)}
    var base=(f.basis==='last'?(+it.cost||0):(+it.avgCost||+it.cost||0))*window.ncPackSize(it);
    if(!(base>0))return false;
    it.minP=r2(base*f.minX);it.wsale=r2(base*f.wsX);it.maxP=r2(base*f.maxX);
    return true;
  };
  /* Applies one receipt's costs to the items it touched, then tells the open screens. */
  window.ncReceiveCosts=function(costs){
    var items=[];try{items=JSON.parse(localStorage.getItem('nc_inventory_items'))||[]}catch(e){}
    var n=0;
    items.forEach(function(it){
      var code=it.code||it.id;
      if(!Object.prototype.hasOwnProperty.call(costs,code))return;
      window.ncApplyCosts(it,costs[code]);n++;
    });
    if(n){try{localStorage.setItem('nc_inventory_items',JSON.stringify(items))}catch(e){}document.dispatchEvent(new Event('nc-items-changed'))}
    return n;
  };
  window.ncItemRow=function(i,k){
    var code=i.code||i.id||('ITEM'+((k||0)+1));
    return {code:code,name:i.desc||i.name||i.description||'Unnamed item',pkz:i.unit||i.units||'',stock:window.ncStockQty(code),minP:i.trade,min:i.minP,wsale:window.ncWsale(i),bar:i.bar||''};
  };
  window.ncItemTable=function(rows,attr){
    var E=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    var D=function(v){return v==null||v===''?'\u2014':E(v)};
    var Q=function(v,k){var n=Number(v)||0;return '<span class="'+(n<10?'qty-low':'qty-ok')+'">'+window.ncPcsTextK(k,n)+'</span>'};
    var N=function(v){return v==null||v===''?'\u2014':Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    return '<table class="itbl"><thead><tr><th>ItemCode</th><th>ItemName</th><th class="r">PKz</th><th class="r">Stock</th><th class="r">Min(P)</th><th class="r">Min</th><th class="r">WSale</th></tr></thead><tbody>'+rows.map(function(r,k){return '<tr role="option" '+attr+'="'+E(r.code)+'"'+(k===0?' class="act"':'')+'><td>'+E(r.code)+'</td><td>'+E(r.name)+'</td><td class="r">'+D(r.pkz)+'</td><td class="r">'+Q(r.stock,Number(r.pkz))+'</td><td class="r">'+N(r.minP)+'</td><td class="r">'+N(r.min)+'</td><td class="r">'+N(r.wsale)+'</td></tr>'}).join('')+'</tbody></table>';
  };
  /* ---------- Stock ledger: batches, expiry and first-in, first-out ----------
     Stock on hand is the sum of posted journals (see ncStockQty). A supplier receipt writes IN journals that carry a batch and an expiry month.
     A cash or sales invoice takes stock batch by batch, oldest receipt first, and never takes a batch past its expiry month. */
  window.ncLedger=(function(){
    var KEY='nc_inventory_journals';
    function read(){try{var v=JSON.parse(localStorage.getItem(KEY));return Array.isArray(v)?v:[]}catch(e){return []}}
    function iso(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
    function today(){return iso(new Date())}
    /* expiry is typed as mm/yyyy and kept as yyyy-mm; anything else gives null */
    function parseExpiry(text){
      var s=String(text==null?'':text).trim(),m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s),y,mo,d;
      if(m){y=+m[1];mo=+m[2];d=+m[3];if(mo<1||mo>12||d<1||d>31||y<2000||y>2100)return null;return y+'-'+('0'+mo).slice(-2)+'-'+('0'+d).slice(-2)}
      m=/^(\d{1,2})\s*[\/\-]\s*(\d{4})$/.exec(s);
      if(m){mo=+m[1];y=+m[2]}
      else if((m=/^\d{1,2}\/(\d{1,2})\/(\d{4})$/.exec(s))){mo=+m[1];y=+m[2]}
      else{m=/^(\d{4})-(\d{1,2})$/.exec(s);if(!m)return null;y=+m[1];mo=+m[2]}
      if(mo<1||mo>12||y<2000||y>2100)return null;
      return y+'-'+('0'+mo).slice(-2);
    }
    function showExpiry(v){var d=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v||''));if(d)return d[3]+'/'+d[2]+'/'+d[1];var m=/^(\d{4})-(\d{2})$/.exec(String(v||''));return m?m[2]+'/'+m[1]:''}
    /* a batch can be sold up to the last day of its expiry month */
    function lastDay(exp){var m=/^(\d{4})-(\d{2})(-\d{2})?$/.exec(String(exp||''));return m?iso(new Date(+m[1],+m[2],0)):null}
    function usable(b,day){var end=lastDay(b.expiry);return !end||end>=day}
    /* what is left in each batch of one item, oldest receipt first */
    function batches(code){
      var J=read(),map={},order=[];
      J.forEach(function(j,idx){
        if(!j.batched||j.code!==code)return;
        var key=(j.batch||'')+'|'+(j.expiry||'');
        if(!map[key]){map[key]={batch:j.batch||'',expiry:j.expiry||'',qty:0,first:null};order.push(key)}
        var b=map[key],q=+j.qty||0;
        if(j.io==='OUT'){b.qty-=q;return}
        b.qty+=q;
        var at=String(j.date||'')+'|'+('0000000'+idx).slice(-7);
        if(b.first===null||at<b.first)b.first=at;
      });
      return order.map(function(k){var b=map[k];b.first=b.first||'';return b}).sort(function(a,b){return a.first<b.first?-1:a.first>b.first?1:0});
    }
    /* Shares each request out across the batches, oldest first. Requests are taken in order, so two lines for one item draw on the same stock. */
    function allocate(requests){
      var day=today(),pools={};
      return requests.map(function(r){
        if(!pools[r.code])pools[r.code]=batches(r.code).filter(function(b){return b.qty>0&&usable(b,day)});
        var left=+r.need||0,parts=[];
        pools[r.code].forEach(function(b){
          if(left<=0||b.qty<=0)return;
          var take=Math.min(b.qty,left);
          parts.push({batch:b.batch,expiry:b.expiry,qty:take});
          b.qty-=take;left-=take;
        });
        return {parts:parts,short:left>0?left:0};
      });
    }
    /* Adds journals with the next document numbers. Returns false if the browser refused the save. */
    function append(entries){
      var J=read(),top=0;
      J.forEach(function(j){var n=parseInt(j.no,10);if(!isNaN(n)&&n>top)top=n});
      entries.forEach(function(e){top+=1;J.push(Object.assign({no:String(top),batched:1,branch:'MAIN',pw:'W'},e))});
      try{localStorage.setItem(KEY,JSON.stringify(J));return true}catch(err){return false}
    }
    /* stock that can still be sold: batches with quantity left and not past expiry */
    function available(code){var day=today();return batches(code).reduce(function(s,b){return b.qty>0&&usable(b,day)?s+b.qty:s},0)}
    return {today:today,parseExpiry:parseExpiry,showExpiry:showExpiry,batches:batches,allocate:allocate,append:append,available:available,usable:usable,lastDay:lastDay};
  })();
  /* Plans invoice lines against the stock on hand. need = qty + bonus, because bonus goods leave the shelf too. */
  window.ncPlanIssue=function(lines){
    /* Lines are entered in their own unit (W = packs, P = pieces). The stock ledger works in pieces, so needs go in pieces and the parts come back in the line's unit, with the pieces kept as pcs. */
    var f=lines.map(function(l){return window.ncPcsPer(l.code,l.pw)});
    var need=lines.map(function(l,i){return ((+l.qty||0)+(+l.bonus||0))*f[i]});
    var res=window.ncLedger.allocate(lines.map(function(l,i){return {code:l.code,need:need[i]}}));
    var short=[];
    res.forEach(function(r,i){if(r.short>0)short.push({name:lines[i].name||lines[i].code,pw:lines[i].pw||'W',need:window.ncRound4(need[i]/f[i]),short:window.ncRound4(r.short/f[i])})});
    return {
      parts:res.map(function(r,i){return r.parts.map(function(p){return {batch:p.batch,expiry:p.expiry,qty:window.ncRound4(p.qty/f[i]),pcs:p.qty}})}),
      shorts:res.map(function(r,i){return window.ncRound4(r.short/f[i])}),
      short:short
    };
  };
  /* Quotation to invoice: each line takes what the stock can give (oldest batch first). The quoted quantity is kept as req. */
  window.ncQuoteLines=function(items){
    var left={};
    return items.map(function(l){
      var req=+l.qty||0,f=window.ncPcsPer(l.code,l.pw);
      if(!Object.prototype.hasOwnProperty.call(left,l.code))left[l.code]=window.ncLedger.available(l.code);
      var take=window.ncRound4(Math.max(0,Math.min(req,left[l.code]/f)));
      left[l.code]=Math.max(0,window.ncRound4(left[l.code]-take*f));
      return Object.assign({},l,{req:req,qty:take});
    });
  };
  /* Per line: stock left for it, in the line's own unit, after the lines above it, and what is still pending against the quoted quantity. The running stock is kept in pieces. */
  window.ncLineStock=function(lines){
    var left={};
    return lines.map(function(l){
      var qty=+l.qty||0,req=l.req!=null?+l.req:qty,f=window.ncPcsPer(l.code,l.pw),need=qty+(+l.bonus||0);
      if(!Object.prototype.hasOwnProperty.call(left,l.code))left[l.code]=window.ncLedger.available(l.code);
      var avail=left[l.code]/f;
      left[l.code]=Math.max(0,window.ncRound4(left[l.code]-need*f));
      return {avail:window.ncRound4(avail),req:req,pend:Math.max(0,req-qty,need-avail)};
    });
  };
  /* Qty, Avail and Pending cells of an invoice line. A posted line shows no live stock; its pending is what was left open when it posted. */
  window.ncQtyCells=function(l,s,posted){
    var qty=+l.qty||0,req=posted?(l.req!=null?+l.req:qty):s.req,pend=posted?Math.max(0,req-qty):s.pend;
    var q='<span>'+qty+'</span>'+(req!==qty?"<span class='lp-req'>ordered "+req+"</span>":'');
    return '<td class="r">'+q+'</td><td class="r">'+(posted?'&mdash;':s.avail)+'</td><td class="r">'+(pend>0?"<span class='lp-pend'>"+pend+"</span>":'&mdash;')+'</td>';
  };
  /* One line per batch. Paid quantity is given out first, bonus after. */
  window.ncSplitLine=function(line,parts){
    var paid=+line.qty||0;
    return parts.map(function(p){var t=Math.min(p.qty,Math.max(0,paid));paid-=t;return Object.assign({},line,{qty:t,bonus:p.qty-t,batch:p.batch,expiry:p.expiry})});
  };
  /* Stock is kept in pieces. A W quantity counts packs of the item's pack size; a P quantity counts pieces. */
  window.ncRound4=function(n){return Math.round((+n||0)*10000)/10000};
  window.ncPackOf=function(code){
    var items=[];try{items=JSON.parse(localStorage.getItem('nc_inventory_items'))||[]}catch(e){}
    var it=items.filter(function(x){return x&&(x.code||x.id)===code})[0];
    return window.ncPackSize(it);
  };
  window.ncPcsPer=function(code,pw){return String(pw==null?'W':pw)==='P'?1:window.ncPackOf(code)};
  /* Pieces shown as packs and loose pieces: 1955 pieces of a 20-piece pack read "97 W 15 P". A pack size of 1 shows plain pieces. */
  window.ncPcsTextK=function(k,n){
    var v=window.ncRound4(n),neg=v<0,a=Math.abs(v),pk=+k>1?+k:0;
    var s=function(x){return x.toLocaleString('en-US',{maximumFractionDigits:4})};
    if(!pk)return (neg?'-':'')+s(a);
    var w=Math.floor(a/pk),p=window.ncRound4(a-w*pk),out=[];
    if(w)out.push(s(w)+' W');
    if(p)out.push(s(p)+' P');
    return (neg?'-':'')+(out.join(' ')||'0 W');
  };
  window.ncPcsText=function(code,n){return window.ncPcsTextK(window.ncPackOf(code),n)};
  /* Average cost is stored per unit (stock, sales cost and minimum prices all work per unit) and shown per pack: unit cost x pack size. */
  window.ncPackSize=function(it){var n=Number(it&&it.unit);return n>0?n:1};
  window.ncAvgPack=function(it){return (+((it&&it.avgCost)||0))*window.ncPackSize(it)};
  window.ncLastPack=function(it){return (+((it&&it.cost)||0))*window.ncPackSize(it)};
  window.ncUnitCost=function(code){
    var items=[];try{items=JSON.parse(localStorage.getItem('nc_inventory_items'))||[]}catch(e){}
    var it=items.filter(function(x){return (x.code||x.id)===code})[0];
    return it?+(it.avgCost||it.cost||0):0;
  };
  /* Takes the stock for a cash or sales invoice. Returns an error message, or '' once the stock is taken; r.items then holds one line per batch. */
  window.ncIssueStock=function(r,desc){
    var plan=window.ncPlanIssue(r.items);
    if(plan.short.length)return 'Not enough stock: '+plan.short.map(function(s){return s.name+' needs '+s.need+' '+s.pw+', short by '+s.short+' '+s.pw}).join('; ')+'.';
    var entries=[],split=[];
    r.items.forEach(function(l,i){
      var cost=window.ncUnitCost(l.code);l.ucost=cost*window.ncPcsPer(l.code,l.pw);
      plan.parts[i].forEach(function(p){entries.push({date:window.ncLedger.today(),code:l.code,name:l.name,desc:desc,ref:r.no,io:'OUT',qty:p.pcs,ucost:cost,total:+(p.pcs*cost).toFixed(2),user:r.doneBy||'',pw:l.pw||'W',price:+l.price||0,batch:p.batch,expiry:p.expiry})});
      /* Pending quantity stays on the line: each batch piece records its own quantity, and the last piece carries what was left open. */
      var pendTot=Math.max(0,(l.req!=null?+l.req:(+l.qty||0))-(+l.qty||0)),pieces=window.ncSplitLine(l,plan.parts[i]);
      if(!pieces.length&&pendTot>0)pieces=[Object.assign({},l,{qty:0,bonus:0,batch:'',expiry:''})];
      pieces.forEach(function(p,k){p.req=(+p.qty||0)+(k===pieces.length-1?pendTot:0)});
      split=split.concat(pieces);
    });
    if(!window.ncLedger.append(entries))return 'Could not save the stock movements. Nothing was posted.';
    r.items=split;
    return '';
  };
  /* The Batch / Expiry cell of an invoice line: the stored batch once posted, otherwise the batches it will take. */
  window.ncBatchCell=function(l,parts,short,posted){
    var E=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    if(posted)return l.batch?E(l.batch)+'<br>'+E(window.ncLedger.showExpiry(l.expiry)):'&mdash;';
    var html=(!parts||!parts.length)?"<span class='lp-short'>No stock</span>":parts.map(function(p){return E(p.batch||'-')+' '+E(window.ncLedger.showExpiry(p.expiry))+(parts.length>1?' &times;'+p.qty:'')}).join('<br>');
    if(short>0)html+="<br><span class='lp-short'>Short by "+short+"</span>";
    return html;
  };

  /* Shared pending-quotation picker used by both invoice modules. */
  (function pendingQuotationPicker(){
    var $=function(id){return document.getElementById(id)},all=[],chosen=null,callback=null,page=0,itemQuery='',day='';
    function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    function money(v){return Number(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    function date(v){var a=String(v||'').split('-');return a.length===3?a[2]+'/'+a[1]+'/'+a[0]:v||''}
    function filtered(){var q=$('pqSearch').value.trim().toLowerCase();return all.filter(function(r){return (!day||r.date===day)&&[r.no,r.date,r.customerId,r.customerName,r.currency,r.acctRef,r.orderNo].join(' ').toLowerCase().indexOf(q)>-1})}
    function render(){var list=filtered(),n=+$('pqPageSize').value||10,pages=Math.max(1,Math.ceil(list.length/n));if(page>=pages)page=pages-1;if(page<0)page=0;var from=page*n,part=list.slice(from,from+n);
      $('pqRows').innerHTML=part.length?part.map(function(r){return '<tr data-qno="'+esc(r.no)+'" style="cursor:pointer;background:'+(chosen&&chosen.no===r.no?'var(--bg)':'transparent')+'"><td><input type="radio" name="pqPick" '+(chosen&&chosen.no===r.no?'checked':'')+'></td><td>'+esc(r.no)+'</td><td>'+esc(date(r.date))+'</td><td>'+esc(r.customerId||'')+'</td><td>'+esc(r.customerName||'')+'</td><td>'+esc(r.currency||'KSh')+'</td><td>'+esc(r.orderNo||r.acctRef||'')+'</td><td style="text-align:right">'+money(r.amount)+'</td></tr>'}).join(''):'<tr><td colspan="8" style="text-align:center;padding:18px">No records to display</td></tr>';
      $('pqCount').textContent=list.length?(from+1)+'-'+(from+part.length)+' of '+list.length:'0-0 of 0';$('pqFirst').disabled=$('pqPrev').disabled=page===0;$('pqNext').disabled=$('pqLast').disabled=page>=pages-1;renderItems();
    }
    function renderItems(){if(!chosen){$('pqItemRows').innerHTML='<tr><td colspan="10" style="text-align:center;padding:18px">Select a quotation to view its items</td></tr>';return}
      var inv=JSON.parse(localStorage.getItem('nc_inventory_items')||'[]'),lookup={},invoiced={};inv.forEach(function(i){lookup[i.code]=i});JSON.parse(localStorage.getItem('nc_cash_invoices')||'[]').concat(JSON.parse(localStorage.getItem('nc_sales_invoices')||'[]')).filter(function(doc){return doc.sourceQuotationNo===chosen.no}).forEach(function(doc){(doc.items||[]).forEach(function(line){invoiced[line.code]=(invoiced[line.code]||0)+Number(line.qty||0)})});var q=itemQuery.toLowerCase();var its=(chosen.items||[]).filter(function(l){return !q||[l.code,l.name,l.unit].join(' ').toLowerCase().indexOf(q)>-1});
      $('pqItemRows').innerHTML=its.length?its.map(function(l){var stock=Number((lookup[l.code]||{}).stock||0),qty=Number(l.qty||0),done=Math.min(qty,invoiced[l.code]||0),pending=Math.max(0,qty-done),tofill=Math.min(pending,Math.max(0,stock));return '<tr><td>'+esc(l.code)+'</td><td>'+esc(l.name)+' ('+esc(l.unit||'Each')+')</td><td style="text-align:right">'+money(l.price)+'</td><td style="text-align:right">'+qty+'</td><td style="text-align:right">'+done+'</td><td style="text-align:right">'+pending+'</td><td style="text-align:right">'+stock+'</td><td style="text-align:right">'+tofill+'</td><td><input type="checkbox" '+(pending>0?'checked':'')+' disabled></td><td style="text-align:right">'+pending+'</td></tr>'}).join(''):'<tr><td colspan="10" style="text-align:center;padding:18px">No matching items</td></tr>';
    }
    window.openPendingQuotationPicker=function(onSelect,kind){all=JSON.parse(localStorage.getItem('nc_quotations')||'[]').slice().sort(function(a,b){return String(b.date).localeCompare(String(a.date))||String(b.no).localeCompare(String(a.no))});all=all.filter(function(q){return !kind||(window.ncCustType(q.customerId)||'cash')===kind});chosen=null;callback=onSelect;page=0;itemQuery='';day=pqTodayISO();$('pqDay').value=day;$('pqSearch').value='';$('pqItemSearch').value='';$('pqSelected').textContent='None';$('pqSelect').disabled=true;$('pendingQuoteModal').hidden=false;render()};
    $('pqRows').onclick=function(e){var tr=e.target.closest('[data-qno]');if(!tr)return;chosen=all.filter(function(r){return r.no===tr.dataset.qno})[0]||null;$('pqSelected').textContent=chosen?chosen.no+' — '+(chosen.customerName||''):'None';$('pqSelect').disabled=!chosen;render()};
    $('pqSelect').onclick=function(){if(!chosen||!callback)return;var fn=callback,r=chosen;$('pendingQuoteModal').hidden=true;callback=null;fn(r)};
    $('pqCancel').onclick=function(){$('pendingQuoteModal').hidden=true;callback=null};$('pqSearch').oninput=function(){page=0;render()};$('pqClear').onclick=function(){$('pqSearch').value='';page=0;render()};$('pqItemSearch').oninput=function(){itemQuery=this.value;renderItems()};$('pqItemClear').onclick=function(){itemQuery='';$('pqItemSearch').value='';renderItems()};
    $('pqPageSize').onchange=function(){page=0;render()};$('pqFirst').onclick=function(){page=0;render()};$('pqPrev').onclick=function(){page--;render()};$('pqNext').onclick=function(){page++;render()};$('pqLast').onclick=function(){page=Math.ceil(filtered().length/(+$('pqPageSize').value||10))-1;render()};
    $('pendingQuoteModal').addEventListener('click',function(e){if(e.target===this){this.hidden=true;callback=null}});document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$('pendingQuoteModal').hidden){$('pendingQuoteModal').hidden=true;callback=null;e.stopImmediatePropagation()}},true);
    function pqTodayISO(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
    function pqSetDay(v){day=v||'';$('pqDay').value=day;page=0;render()}
    function pqShiftDay(n){var base=day||pqTodayISO();var d=new Date(base+'T00:00');d.setDate(d.getDate()+n);pqSetDay(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'))}
    $('pqDay').onchange=function(){pqSetDay(this.value)};
    $('pqDayPrev').onclick=function(){pqShiftDay(-1)};$('pqDayNext').onclick=function(){pqShiftDay(1)};
    $('pqDayToday').onclick=function(){pqSetDay(pqTodayISO())};$('pqDayAll').onclick=function(){pqSetDay('')};
  })();

  (function cashInvoice(){
    /* Current time as HH:MM, stored on invoices so the dashboard can show sales by hour */
    window.ncNowHM=function(){var d=new Date();return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)};
    var KEY='nc_cash_invoices',$c=function(id){return document.getElementById(id)};
    var esc=function(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    var money=function(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    function load(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return[]}}
    var rows=load(KEY);
    function save(){try{localStorage.setItem(KEY,JSON.stringify(rows))}catch(e){}}
    var selected=null,page=0,editing=null,lines=[],ro=false,cust=null,curItem=null,msgT=null,delArm=0,delT=null,errT=null,curNo='',sourceQuotationNo=null;
    function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
    function dm(d){var t=String(d||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:d}
    function user(){var u=document.getElementById('uname');return (u&&u.textContent.trim())||'TELESALES02'}
    function note(t,kind){var m=$c('ciMsg');m.textContent=t;m.className='msg'+(kind?' '+kind:'');clearTimeout(msgT);msgT=setTimeout(function(){m.textContent=''},4000)}
    function customers(){return load('nc_customers').filter(function(c){return !c.blk}).sort(function(a,b){return String(a.name||'').localeCompare(String(b.name||''))})}
    function items(){return load('nc_inventory_items').filter(function(i){return !i.blk})}
    function itemByCode(c){return load('nc_inventory_items').filter(function(i){return i.code===c})[0]}
    function nextNo(){var mx=0;rows.forEach(function(r){var n=+String(r.no).replace(/\D/g,'');if(n>mx)mx=n});return 'CINV'+('0000000'+(mx+1)).slice(-7)}
    function lineTotals(l){var base=l.price*l.qty,disc=base*(l.disc||0)/100,vat=(base-disc)*(l.vat||0)/100;return {base:base,disc:disc,vat:vat,total:base-disc+vat}}
    function totals(){var t={nett:0,tax:0,disc:0,total:0,qty:0,excl:0,cost:0};lines.forEach(function(l){var x=lineTotals(l),it=itemByCode(l.code);t.nett+=x.base-x.disc;t.tax+=x.vat;t.disc+=x.disc;t.total+=x.total;t.qty+=l.qty;t.excl+=x.base;t.cost+=(it?window.ncUnitCost(l.code)*window.ncPcsPer(l.code,l.pw)*l.qty:0)});return t}

    /* ---------- list ---------- */
    function filtered(){
      var q=$c('ciSearch').value.trim().toLowerCase(),f=$c('ciFrom').value,t=$c('ciTo').value;
      return rows.filter(function(r){
        if(f&&r.date<f)return false;if(t&&r.date>t)return false;
        return !q||[r.no,r.date,dm(r.date),r.amount,r.acct,r.acctName,r.acctRef,r.doneBy].join(' ').toLowerCase().indexOf(q)>-1;
      }).sort(function(a,b){return String(b.date).localeCompare(String(a.date))||String(b.no).localeCompare(String(a.no))});
    }
    function render(){
      var list=filtered(),n=+$c('ciPageSize').value||20,pages=Math.max(1,Math.ceil(list.length/n));
      if(page>=pages)page=pages-1;if(page<0)page=0;
      var from=page*n,part=list.slice(from,from+n);
      $c('ciRows').innerHTML=part.length?part.map(function(r){
        return "<tr data-no='"+esc(r.no)+"' class='"+(selected===r.no?'selected':'')+"'><td><input type='radio' name='ciSel' "+(selected===r.no?'checked':'')+" aria-label='Select invoice'></td><td><a class='qno' data-open='"+esc(r.no)+"'>"+esc(r.no)+"</a></td><td>"+esc(dm(r.date))+"</td><td style='text-align:right'>"+money(r.amount)+"</td><td>"+esc(r.curr||'KSh')+"</td><td>"+esc(r.acct)+"</td><td>"+esc(r.acctName)+"</td><td>"+esc(r.acctRef||'')+"</td><td style='text-align:right'>"+(r.items||[]).length+"</td><td style='text-align:right'>"+(r.printed||0)+"</td><td><span class='ciDot "+(r.batched?'on':'')+"' title='"+(r.batched?'Posted':'Open')+"'></span></td><td>"+esc(r.doneBy||'')+"</td></tr>";
      }).join(''):"<tr><td colspan='12' style='text-align:center;padding:16px'>No records to display</td></tr>";
      $c('ciCount').textContent=list.length?(from+1)+'-'+(from+part.length)+' of '+list.length:'0-0 of 0';
      $c('ciFirst').disabled=$c('ciPrev').disabled=page===0;$c('ciNextP').disabled=$c('ciLast').disabled=page>=pages-1;
    }

    /* ---------- form helpers ---------- */
    function banner(t){var b=$c('ciErr');$c('ciErrTxt').textContent=t;b.hidden=false;b.style.display='flex';clearTimeout(errT);errT=setTimeout(hideBanner,5000)}
    function hideBanner(){var b=$c('ciErr');b.hidden=true;b.style.display='none';clearTimeout(errT)}
    function setCust(c){
      cust=c?{id:c.id,name:c.name}:null;$c('ciLastPrice').innerHTML=window.ncLastPriceHtml(curItem?lastPriceFor(curItem.code):null);$c('ciCust').value=c?c.id+' \u2014 '+c.name:'';
      var full=c?customers().filter(function(x){return x.id===c.id})[0]:null;
      $c('ciPin').value=full?full.pin||'':'';
      $c('ciCredit').textContent='Credit Limit: '+(full?money(full.limit):'');
      $c('ciBal').textContent='Balance: '+(full?money(window.ncActualBalance?window.ncActualBalance(true,full.id):full.bal):0);
      if(full&&full.payTerm)setSel('ciPay',full.payTerm);
    }
    function setSel(id,v){var el=$c(id);if(!Array.prototype.some.call(el.options,function(o){return o.value===v})){var o=document.createElement('option');o.value=o.textContent=v;el.appendChild(o)}el.value=v}
    function fillSelects(){
      var pt=document.getElementById('kPayTerm'),terms=pt?Array.prototype.map.call(pt.options,function(o){return o.value}):['Cash on Delivery','14 days','30 days'];
      $c('ciPay').innerHTML=terms.map(function(t){return '<option>'+esc(t)+'</option>'}).join('');
      $c('ciRep').innerHTML=window.ncSalesReps?window.ncSalesReps.options():'<option value=""></option><option value="Admin">Admin</option><option value="Shuaib">Shuaib</option>';
    }
    function lastPriceFor(code){return window.ncLastPrice(code,cust?cust.id:'')}
    function calcEntry(){
      var q=+$c('ciQty').value||0,p=+$c('ciPrice').value||0,d=+$c('ciDisc').value||0,v=+$c('ciVat').value||0;
      var tot=q*p,disc=tot*d/100,excl=tot-disc,vat=excl*v/100,nett=excl+vat;
      $c('ciTot').value=money(tot);$c('ciNett').value=money(nett);
      var cost=curItem&&curItem.cost?curItem.cost:0;$c('ciMrgn').value=p>0&&cost?((p-cost)/p*100).toFixed(2):'0.00';
    }
    function resetItemEntry(){curItem=null;['ciItemSearch','ciItemCode','ciPkz','ciPrice'].forEach(function(id){$c(id).value=''});$c('ciQty').value='1';$c('ciBns').value='0';$c('ciDisc').value='0.00';$c('ciItemSug').hidden=true;$c('ciLastPrice').textContent='0.00';calcEntry()}
    function renderLines(){
      var T=totals(),q=$c('ciLineQ').value.trim().toLowerCase(),shown=0,plan=window.ncPlanIssue(lines),stock=window.ncLineStock(lines);
      var html=lines.map(function(l,i){
        if(q&&(l.code+' '+l.name).toLowerCase().indexOf(q)<0)return '';shown++;
        var x=lineTotals(l),it=itemByCode(l.code),nc=it&&it.cost?it.cost*l.qty:0;
        return '<tr><td>'+esc(l.code)+'</td><td>'+esc(l.name)+'</td><td>'+window.ncBatchCell(l,plan.parts[i],plan.shorts[i],ro)+'</td><td>'+esc(l.unit||'Each')+'</td><td>'+money(l.price)+'</td>'+window.ncQtyCells(l,stock[i],ro)+'<td>W</td><td>'+money(x.base)+'</td><td>'+(l.disc||0)+'</td><td>'+money(x.vat)+'</td><td>'+money(nc)+'</td><td><input type="checkbox" disabled></td><td>'+esc(it?it.sub:'')+'</td><td>'+(ro?'':window.ncLineAct.btn(i))+'</td></tr>';
      }).join('');
      $c('ciLines').innerHTML=html||"<tr><td colspan='16' class='empty'>No records to display</td></tr>";
      $c('ciItemCount').textContent=lines.length;$c('ciLineRange').textContent=shown?'1-'+shown+' of '+shown:'0-0 of 0';
      $c('ciSumNett').textContent=money(T.nett);$c('ciSumTax').textContent=money(T.tax);$c('ciSumExcl').textContent=money(T.excl);$c('ciSumDisc').textContent=money(T.disc);$c('ciSumTotal').textContent=money(T.total);
      updChange();
    }
    function updChange(){var t=$c('ciTender').value,T=totals().total;$c('ciChange').value=t===''?'0.00':money(Math.max(0,+t-T))}
    function lock(on){
      ['ciCust','ciRep','ciRef','ciPay','ciPricing','ciCU','ciMethod','ciTender','ciItemSearch','ciQty','ciBns','ciPrice','ciDisc','ciVat','ciAdd','ciPost','ciSave'].forEach(function(id){$c(id).disabled=on});
    }
    function fillForm(r){
      setCust(r?{id:r.acct,name:r.acctName}:(customers().filter(function(c){return c.id==='CUS0111'})[0]||{id:'CUS0111',name:'CASH CUSTOMER (NR)'}));
            $c('ciRep').value=r?r.salesRep||'':'';$c('ciRef').value=r?r.acctRef||'':'';
      if(r&&r.payTerm)setSel('ciPay',r.payTerm);$c('ciPricing').value=r&&r.pricing?r.pricing:'WHOLESALEPRICE';
      $c('ciCU').value=r&&r.cuNo?r.cuNo:'00';
      $c('ciMethod').value=r&&r.method?r.method:'Cash';$c('ciTender').value=r&&r.tendered!=null?r.tendered:'';
      lines=r&&Array.isArray(r.items)?r.items.map(function(l){return Object.assign({},l)}):[];
    }
    function openForm(no,seed){
      var r=no?rows.filter(function(x){return x.no===no})[0]:null;
      editing=r?r.no:null;ro=!!(r&&r.batched);sourceQuotationNo=r&&r.sourceQuotationNo||null;hideBanner();fillSelects();
      curNo=r?r.no:nextNo();$c('ciNoLabel').textContent=r?r.no:'';
      $c('ciDate').value=r?r.date:today();$c('ciUser').textContent=r&&r.doneBy?r.doneBy:user();
      fillForm(r||seed||null);
      if(!r&&seed){ /* seeded from another document */ }
      $c('ciLineQ').value='';$c('ciExch').value='1';resetItemEntry();renderLines();
      $c('ciStatus').textContent=ro?'Posted':'Open';$c('ciStatus').style.color=ro?'#1f7a4d':'#dc5555';
      $c('ciFormErr').textContent=ro?'This invoice is posted and is read-only.':'';
      lock(ro);$c('ciDeleteIn').disabled=!editing||ro;$c('ciPrint').disabled=!editing;
      $c('ciPayBox').classList.remove('open');$c('ciFromMenu').hidden=true;$c('ciConvMenu').hidden=true;
      $c('ciModal').hidden=false;$c('v-cash').hidden=true;
      if(!ro)$c('ciCust').focus();
    }
    function closeForm(){$c('ciModal').hidden=true;$c('v-cash').hidden=false;render()}
    function info(title,body){$c('ciInfoT').textContent=title;$c('ciInfoB').innerHTML=body;$c('ciInfoM').hidden=false}

    /* ---------- suggestions ---------- */
    function showCust(v){
      var box=$c('ciCustSug'),q=v.toLowerCase(),m=customers().filter(function(c){return window.ncCustType(c)==='cash'&&(!q||(c.id+' '+c.name).toLowerCase().indexOf(q)>-1)}).slice(0,6);
      box.innerHTML=m.map(function(c){return '<button type="button" role="option" data-cid="'+esc(c.id)+'"><strong>'+esc(c.name)+'</strong><small>'+esc(c.id)+'</small></button>'}).join('');box.hidden=!m.length;
    }
    $c('ciCust').oninput=function(){cust=null;$c('ciLastPrice').innerHTML=window.ncLastPriceHtml(null);showCust(this.value.trim())};
    $c('ciCust').onfocus=function(){this.select();showCust('')};
    $c('ciCustSug').onclick=function(e){var b=e.target.closest('[data-cid]');if(!b)return;var c=customers().filter(function(x){return x.id===b.dataset.cid})[0];if(c){setCust(c);this.hidden=true}};
    function showItems(v){
      var box=$c('ciItemSug'),q=v.toLowerCase(),bar=false;if(!q){box.hidden=true;box.innerHTML='';return}
      var m=items().filter(function(i){return bar?String(i.bar||'').toLowerCase().indexOf(q)>-1:(i.code+' '+(i.desc||i.name||'')).toLowerCase().indexOf(q)>-1}).slice(0,8);
      box.innerHTML=ncItemTable(m.map(function(i,k){return ncItemRow(i,k)}),'data-icode');box.classList.add('wide');box.hidden=!m.length;
    }
    $c('ciItemSearch').oninput=function(){curItem=null;$c('ciItemCode').value='';showItems(this.value.trim())};
    $c('ciItemSug').onclick=function(e){
      var b=e.target.closest('[data-icode]');if(!b)return;var i=itemByCode(b.dataset.icode);if(!i)return;
      curItem=i;hideBanner();$c('ciItemCode').value=i.code;$c('ciItemSearch').value=i.desc||i.name;$c('ciPkz').value=i.unit||'';
      var retail=$c('ciPricing').value==='RETAILPRICE';$c('ciPrice').value=ncFmt2(ncPriceFor(i,retail?'RETAILPRICE':'WHOLESALEPRICE'));
      $c('ciVat').value=/16/.test(i.tax||'')?'16.00':'0.00';$c('ciLastPrice').innerHTML=window.ncLastPriceHtml(lastPriceFor(i.code));
      this.hidden=true;calcEntry();$c('ciQty').focus();$c('ciQty').select();
    };
    $c('ciQty').addEventListener('keydown',function(e){if(e.key==='Enter'||(e.key==='Tab'&&!e.shiftKey)){e.preventDefault();$c('ciPrice').focus();$c('ciPrice').select()}});
    $c('ciItemSearch').onkeydown=function(e){if(e.key==='Enter'&&!$c('ciItemSug').hidden){e.preventDefault();var b=$c('ciItemSug').querySelector('[data-icode]');if(b)b.click()}};
    document.addEventListener('click',function(e){
      if(!e.target.closest('#ciCust,#ciCustSug'))$c('ciCustSug').hidden=true;
      if(!e.target.closest('#ciItemSearch,#ciItemSug'))$c('ciItemSug').hidden=true;
      if(!e.target.closest('#ciFromBtn,#ciFromMenu'))$c('ciFromMenu').hidden=true;
      if(!e.target.closest('#ciConvBtn,#ciConvMenu'))$c('ciConvMenu').hidden=true;
    });
    ['ciQty','ciPrice','ciDisc','ciVat'].forEach(function(id){$c(id).addEventListener('input',calcEntry);$c(id).addEventListener('change',calcEntry)});
    $c('ciPricing').onchange=function(){if(curItem){var retail=this.value==='RETAILPRICE';$c('ciPrice').value=ncFmt2(ncPriceFor(curItem,retail?'RETAILPRICE':'WHOLESALEPRICE'));calcEntry()}};
    /* Insert on the Price box opens the Item Price List for the chosen item */
    $c('ciPrice').addEventListener('keydown',function(e){
      if(e.key!=='Insert')return;
      e.preventDefault();
      if(!curItem){banner('Choose an item first.');return}
      window.ncPriceList({code:curItem.code,pw:$c('ciPW').value,defaultKey:$c('ciPricing').value==='RETAILPRICE'?'price':'wsale'},function(v){$c('ciPrice').value=ncFmt2(v);calcEntry()});
    });
    $c('ciAdd').onclick=function(){
      if(ro)return;
      if(!curItem){banner('An Item must be selected first');return}
      var qty=+$c('ciQty').value;
      if(!(qty>0)||$c('ciPrice').value===''||!(+$c('ciPrice').value>=0)){banner('Enter a valid quantity and price.');return}
      lines.push({code:curItem.code,name:curItem.desc||curItem.name,unit:curItem.unit||'Each',qty:qty,bonus:+$c('ciBns').value||0,price:+$c('ciPrice').value,disc:+$c('ciDisc').value||0,vat:+$c('ciVat').value||0});
      resetItemEntry();renderLines();$c('ciFormErr').textContent='';$c('ciItemSearch').focus();
    };
    $c('ciLines').onclick=function(e){if(ro)return;var a=e.target.closest('[data-act]');if(!a)return;var line=lines[+a.dataset.act];if(!line)return;
      window.ncLineAct.menu(a,{item:line.code+' '+line.name,line:line,calc:window.ncLineAct.total,fields:window.ncLineFields.sale,
        onSave:function(v){Object.assign(line,v);renderLines()},
        onDelete:function(){var k=lines.indexOf(line);if(k>-1){lines.splice(k,1);renderLines()}}})};
    $c('ciLineQ').oninput=renderLines;$c('ciLineQx').onclick=function(){$c('ciLineQ').value='';renderLines()};
    $c('ciTender').oninput=updChange;
    $c('ciMore').onclick=function(){$c('ciPayBox').classList.toggle('open')};

    /* ---------- save / post ---------- */
    function build(batched){
      var T=totals(),tender=$c('ciTender').value;
      if(!cust){$c('ciFormErr').textContent='Choose a customer from the list.';return null}
      if(window.ncCustType(cust.id)==='sales'){$c('ciFormErr').textContent='This is a sales (credit) customer. Create the invoice in Sales Invoice.';return null}
      if(!lines.length){$c('ciFormErr').textContent='Add at least one item.';return null}
      if(tender!==''&&+tender+0.005<T.total){$c('ciPayBox').classList.add('open');$c('ciFormErr').textContent='Amount tendered (KSh '+money(+tender)+') is less than the invoice total (KSh '+money(T.total)+').';return null}
      var old=editing?rows.filter(function(x){return x.no===editing})[0]:null;
      return {no:editing||curNo,date:$c('ciDate').value,amount:+T.total.toFixed(2),curr:'KSh',acct:cust.id,acctName:cust.name,member:'',salesRep:$c('ciRep').value,acctRef:$c('ciRef').value.trim(),payTerm:$c('ciPay').value,pricing:$c('ciPricing').value,cuNo:$c('ciCU').value.trim(),method:$c('ciMethod').value,tendered:tender===''?null:+tender,items:lines.slice(),printed:old?old.printed||0:0,batched:batched?1:(old?old.batched||0:0),doneBy:$c('ciUser').textContent,branch:'MAIN',sourceQuotationNo:sourceQuotationNo,time:batched&&!(old&&old.batched)?window.ncNowHM():((old&&old.time)||window.ncNowHM())};
    }
    function commit(r,msg){var i=rows.findIndex(function(x){return x.no===r.no});if(i>=0)rows[i]=r;else rows.push(r);selected=r.no;save();closeForm();note(msg)}
    $c('ciForm').onsubmit=function(e){e.preventDefault();if(ro){$c('ciFormErr').textContent='This invoice is posted and cannot be edited.';return}var r=build(false);if(r)commit(r,editing?'Cash invoice updated.':'Cash invoice '+r.no+' created.')};
    $c('ciPost').onclick=function(){if(ro)return;var r=build(true);if(!r)return;var cc=window.ncCreditCheck('cust',r.acct,r.amount,/\d+\s*day/i.test(String(r.payTerm||'')));if(cc){$c('ciFormErr').textContent=cc;return}var low=window.ncBelowMin(r.items);if(low.length&&!window.ncMayBelowMin()){$c('ciFormErr').textContent='Cannot sell below minimum price';return}ncVerify(function(){var cc2=window.ncCreditCheck('cust',r.acct,r.amount,/\d+\s*day/i.test(String(r.payTerm||'')));if(cc2){$c('ciFormErr').textContent=cc2;return}var err=window.ncIssueStock(r,'CASH INV');if(err){$c('ciFormErr').textContent=err;return}commit(r,'Cash invoice '+r.no+' posted.');window.ncPostPrint('cash',r,function(){r.printed=(r.printed||0)+1;save()})},'post cash invoice '+r.no+(low.length?' at a price below minimum':''),low.length?window.ncSignedInEmail():null)};
    $c('ciCancel').onclick=closeForm;
    window.addEventListener('afterprint',function(){document.body.classList.remove('printing-cash')});
    $c('ciPrint').onclick=function(){
      var r=editing?rows.filter(function(x){return x.no===editing})[0]:null;
      if(!r){$c('ciFormErr').textContent='Save the cash invoice before printing.';return}
      $c('ciFormErr').textContent='';
      window.ncPreviewInvoice(r,'cash',function(){r.printed=(r.printed||0)+1;save()});
    };
    function del(){
      var r=rows.filter(function(x){return x.no===selected})[0];
      if(!r){note('Select an invoice to delete first.','error');return false}
      if(r.batched){note('Posted invoices cannot be deleted.','error');return false}
      rows=rows.filter(function(x){return x.no!==r.no});selected=null;save();render();note('Cash invoice deleted.');return true;
    }
    $c('ciDelete').onclick=function(){
      if(!selected){note('Select an invoice to delete first.','error');return}
      var no=selected;ncConfirmDelete('Are you sure you want to delete cash invoice '+no+'? This action cannot be undone.',function(){del()});
    };
    $c('ciDeleteIn').onclick=function(){if(!editing||ro)return;selected=editing;ncConfirmDelete('Are you sure you want to delete this cash invoice? This action cannot be undone.',function(){del();closeForm()})};

    /* ---------- header menus ---------- */
    $c('ciFromBtn').onclick=function(){$c('ciConvMenu').hidden=true;$c('ciFromMenu').hidden=!$c('ciFromMenu').hidden};
    $c('ciConvBtn').onclick=function(){$c('ciFromMenu').hidden=true;$c('ciConvMenu').hidden=!$c('ciConvMenu').hidden};
    $c('ciFromMenu').onclick=function(e){
      var b=e.target.closest('[data-from]');if(!b)return;this.hidden=true;
      if(b.dataset.from==='quote'){
        window.openPendingQuotationPicker(function(src){
          var seed={acct:src.customerId||'',acctName:src.customerName||'',acctRef:src.acctRef||'',salesRep:src.salesRep||'',items:window.ncQuoteLines(src.items||[])};
          editing=null;sourceQuotationNo=src.no;$c('ciDate').value=today();fillSelects();curNo=nextNo();ro=false;lock(false);$c('ciNoLabel').textContent='';$c('ciStatus').textContent='Open';$c('ciStatus').style.color='#dc5555';
          var full=customers().filter(function(c){return c.id===seed.acct})[0];fillForm({acct:seed.acct,acctName:full?full.name:seed.acctName,acctRef:seed.acctRef,salesRep:seed.salesRep,items:seed.items});resetItemEntry();renderLines();$c('ciDeleteIn').disabled=true;$c('ciPrint').disabled=true;$c('ciFormErr').textContent='Copied from quotation '+src.no+'. Review and save.';
        },'cash');
      }else{var src=rows.slice().sort(function(a,b){return String(b.date).localeCompare(String(a.date))||String(b.no).localeCompare(String(a.no))});info('New cash invoice from previous invoice',src.length?src.map(function(r){return '<button type="button" class="row" data-pick="'+esc(r.no)+'" data-kind="invoice"><span><b>'+esc(r.no)+'</b> · '+esc(dm(r.date))+'</span><span>'+esc(r.acctName||'')+' · KSh '+money(r.amount)+'</span></button>'}).join(''):'<p>No documents to copy from yet.</p>')}
    };
    $c('ciInfoB').onclick=function(e){var b=e.target.closest('[data-pick]');if(!b)return;var src=rows.filter(function(r){return r.no===b.dataset.pick})[0];if(!src)return;$c('ciInfoM').hidden=true;editing=null;sourceQuotationNo=src.sourceQuotationNo||null;var full=customers().filter(function(c){return c.id===src.acct})[0];$c('ciDate').value=today();fillSelects();curNo=nextNo();ro=false;lock(false);$c('ciNoLabel').textContent='';$c('ciStatus').textContent='Open';$c('ciStatus').style.color='#dc5555';fillForm({acct:src.acct,acctName:full?full.name:src.acctName,acctRef:src.acctRef||'',items:src.items||[]});resetItemEntry();renderLines();$c('ciDeleteIn').disabled=true;$c('ciPrint').disabled=true;$c('ciFormErr').textContent='Copied from '+src.no+'. Review and save.'};
    $c('ciConvMenu').onclick=function(e){
      var b=e.target.closest('[data-conv]');if(!b)return;this.hidden=true;
      if(!cust||!lines.length){$c('ciFormErr').textContent='Choose a customer and add items before converting.';return}
      if(!window.ncAddQuotation){$c('ciFormErr').textContent='Quotations module is not available.';return}
      var T=totals(),no=window.ncAddQuotation({date:today(),amount:+T.total.toFixed(2),currency:'KSh',customerId:cust.id,customerName:cust.name,registered:true,acctRef:$c('ciRef').value.trim(),orderNo:'',comments:'',items:lines.map(function(l){return {code:l.code,name:l.name,unit:l.unit,qty:l.qty,price:l.price,disc:l.disc,vat:l.vat}}),batched:0,doneBy:$c('ciUser').textContent,branch:'MAIN',salesRep:$c('ciRep').value});
      $c('ciFormErr').textContent='';info('Converted','<p>A new quotation <b>'+esc(no)+'</b> was created from these items.</p>');
    };

    /* ---------- summary links ---------- */
    $c('ciInfoX').onclick=function(){$c('ciInfoM').hidden=true};
    $c('ciInfoM').addEventListener('click',function(e){if(e.target===this)this.hidden=true});
    $c('ciLastCust').onclick=function(){
      if(!curItem){banner('An Item must be selected first');return}
      if(window.openLastCustomer)window.openLastCustomer(curItem.code,curItem.desc||curItem.name);
    };
    $c('ciProfit').onclick=function(){
      var T=totals(),p=T.nett-T.cost;
      info('Sales Profit','<table><tbody><tr><td>Sales (excl. VAT, after discount)</td><td style="text-align:right">KSh '+money(T.nett)+'</td></tr><tr><td>Cost of goods</td><td style="text-align:right">KSh '+money(T.cost)+'</td></tr><tr><td><b>Profit</b></td><td style="text-align:right"><b>KSh '+money(p)+'</b></td></tr><tr><td>Margin</td><td style="text-align:right">'+(T.nett?(p/T.nett*100).toFixed(2):'0.00')+'%</td></tr></tbody></table>'+(lines.some(function(l){var i=itemByCode(l.code);return !(i&&i.cost)})?'<p class="hint">Some items have no cost price set in Inventory, so profit may be overstated.</p>':''));
    };
    $c('ciBatch').onclick=function(){var plan=window.ncPlanIssue(lines);info('View Batch',lines.length?'<table><thead><tr><th>Item</th><th>Qty</th><th>Batch / Expiry</th></tr></thead><tbody>'+lines.map(function(l,i){return '<tr><td>'+esc(l.name)+'</td><td>'+l.qty+'</td><td>'+window.ncBatchCell(l,plan.parts[i],plan.shorts[i],ro)+'</td></tr>'}).join('')+'</tbody></table>':'<p>Add items to see their batches.</p>')};
    $c('ciRx').onclick=function(){
      if(!lines.length){banner('Add at least one item first.');return}
      info('Prescription Label Details','<table><thead><tr><th>Item</th><th>Directions</th></tr></thead><tbody>'+lines.map(function(l,i){return '<tr><td>'+esc(l.name)+'</td><td><input data-rxi="'+i+'" value="'+esc(l.rx||'')+'" placeholder="e.g. 1 tablet twice daily after meals" '+(ro?'disabled':'')+' style="width:100%"></td></tr>'}).join('')+'</tbody></table>');
    };
    $c('ciInfoB').addEventListener('input',function(e){var i=e.target.dataset.rxi;if(i!==undefined&&lines[+i])lines[+i].rx=e.target.value});

    /* ---------- list events ---------- */
    $c('ciNew').onclick=function(){openForm(null)};
    $c('ciEdit').onclick=function(){if(!selected){note('Select an invoice to edit first.','error');return}openForm(selected)};
    $c('ciRows').onclick=function(e){
      var a=e.target.closest('[data-open]');if(a){selected=a.dataset.open;openForm(selected);return}
      var tr=e.target.closest('tr[data-no]');if(tr){selected=tr.dataset.no;render()}
    };
    $c('ciFilterBtn').onclick=function(){$c('ciDates').hidden=!$c('ciDates').hidden};
    ['ciSearch','ciFrom','ciTo','ciPageSize'].forEach(function(id){$c(id).addEventListener(id==='ciSearch'?'input':'change',function(){page=0;render()})});
    $c('ciClear').onclick=function(){$c('ciSearch').value='';page=0;render();$c('ciSearch').focus()};
    function resetCashDateFilter(){var sel=$c('ciRange');sel.value='today';ncSetDateRange('ci','today');page=0;render();}
    $c('ciRange').addEventListener('change',function(){ncSetDateRange('ci',this.value);page=0;render()});
    $c('ciFrom').addEventListener('change',function(){$c('ciRange').value='custom';ncSetDateRange('ci','custom');page=0;render()});
    $c('ciTo').addEventListener('change',function(){$c('ciRange').value='custom';ncSetDateRange('ci','custom');page=0;render()});
    $c('ciFirst').onclick=function(){page=0;render()};$c('ciPrev').onclick=function(){page--;render()};
    $c('ciNextP').onclick=function(){page++;render()};
    $c('ciLast').onclick=function(){page=Math.ceil(filtered().length/(+$c('ciPageSize').value||20))-1;render()};
    document.addEventListener('keydown',function(e){
      if(e.key!=='Escape')return;
      if(!$c('ciInfoM').hidden){$c('ciInfoM').hidden=true;return}
      if(!$c('ciModal').hidden&&$c('lcM').hidden)closeForm();
    });
    window.cashOpen=function(){rows=load(KEY);resetCashDateFilter()};
    resetCashDateFilter();
  })();

  (function salesInvoice(){
    var KEY='nc_sales_invoices',$c=function(id){return document.getElementById(id)};
    var esc=function(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    var money=function(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    function load(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return[]}}
    var rows=load(KEY);
    function save(){try{localStorage.setItem(KEY,JSON.stringify(rows))}catch(e){}}
    var selected=null,page=0,editing=null,lines=[],ro=false,cust=null,curItem=null,msgT=null,delArm=0,delT=null,errT=null,curNo='',sourceQuotationNo=null;
    function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
    function dm(d){var t=String(d||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:d}
    function user(){var u=document.getElementById('uname');return (u&&u.textContent.trim())||'TELESALES02'}
    function note(t,kind){var m=$c('siMsg');m.textContent=t;m.className='msg'+(kind?' '+kind:'');clearTimeout(msgT);msgT=setTimeout(function(){m.textContent=''},4000)}
    function customers(){return load('nc_customers').filter(function(c){return !c.blk}).sort(function(a,b){return String(a.name||'').localeCompare(String(b.name||''))})}
    function items(){return load('nc_inventory_items').filter(function(i){return !i.blk})}
    function itemByCode(c){return load('nc_inventory_items').filter(function(i){return i.code===c})[0]}
    function nextNo(){var mx=0;rows.forEach(function(r){var n=+String(r.no).replace(/\D/g,'');if(n>mx)mx=n});return 'SINV'+('0000000'+(mx+1)).slice(-7)}
    function lineTotals(l){var base=l.price*l.qty,disc=base*(l.disc||0)/100,vat=(base-disc)*(l.vat||0)/100;return {base:base,disc:disc,vat:vat,total:base-disc+vat}}
    function totals(){var t={nett:0,tax:0,disc:0,total:0,qty:0,excl:0,cost:0};lines.forEach(function(l){var x=lineTotals(l),it=itemByCode(l.code);t.nett+=x.base-x.disc;t.tax+=x.vat;t.disc+=x.disc;t.total+=x.total;t.qty+=l.qty;t.excl+=x.base;t.cost+=(it?window.ncUnitCost(l.code)*window.ncPcsPer(l.code,l.pw)*l.qty:0)});return t}

    /* ---------- list ---------- */
    function filtered(){
      var q=$c('siSearch').value.trim().toLowerCase(),f=$c('siFrom').value,t=$c('siTo').value;
      return rows.filter(function(r){
        if(f&&r.date<f)return false;if(t&&r.date>t)return false;
        return !q||[r.no,r.date,dm(r.date),r.amount,r.acct,r.acctName,r.acctRef,r.doneBy].join(' ').toLowerCase().indexOf(q)>-1;
      }).sort(function(a,b){return String(b.date).localeCompare(String(a.date))||String(b.no).localeCompare(String(a.no))});
    }
    function render(){
      var list=filtered(),n=+$c('siPageSize').value||20,pages=Math.max(1,Math.ceil(list.length/n));
      if(page>=pages)page=pages-1;if(page<0)page=0;
      var from=page*n,part=list.slice(from,from+n);
      $c('siRows').innerHTML=part.length?part.map(function(r){
        return "<tr data-no='"+esc(r.no)+"' class='"+(selected===r.no?'selected':'')+"'><td><input type='radio' name='siSel' "+(selected===r.no?'checked':'')+" aria-label='Select invoice'></td><td><a class='qno' data-open='"+esc(r.no)+"'>"+esc(r.no)+"</a></td><td>"+esc(dm(r.date))+"</td><td style='text-align:right'>"+money(r.amount)+"</td><td>"+esc(r.curr||'KSh')+"</td><td>"+esc(r.acct)+"</td><td>"+esc(r.acctName)+"</td><td>"+esc(r.acctRef||'')+"</td><td style='text-align:right'>"+(r.items||[]).length+"</td><td style='text-align:right'>"+(r.printed||0)+"</td><td><span class='siDot "+(r.batched?'on':'')+"' title='"+(r.batched?'Posted':'Open')+"'></span></td><td>"+esc(r.doneBy||'')+"</td></tr>";
      }).join(''):"<tr><td colspan='12' style='text-align:center;padding:16px'>No records to display</td></tr>";
      $c('siCount').textContent=list.length?(from+1)+'-'+(from+part.length)+' of '+list.length:'0-0 of 0';
      $c('siFirst').disabled=$c('siPrev').disabled=page===0;$c('siNextP').disabled=$c('siLast').disabled=page>=pages-1;
    }

    /* ---------- form helpers ---------- */
    function banner(t){var b=$c('siErr');$c('siErrTxt').textContent=t;b.hidden=false;b.style.display='flex';clearTimeout(errT);errT=setTimeout(hideBanner,5000)}
    function hideBanner(){var b=$c('siErr');b.hidden=true;b.style.display='none';clearTimeout(errT)}
    function setCust(c){
      cust=c?{id:c.id,name:c.name}:null;$c('siLastPrice').innerHTML=window.ncLastPriceHtml(curItem?lastPriceFor(curItem.code):null);$c('siCust').value=c?c.id+' \u2014 '+c.name:'';
      var full=c?customers().filter(function(x){return x.id===c.id})[0]:null;
      $c('siPin').value=full?full.pin||'':'';
      $c('siCredit').textContent='Credit Limit: '+(full?money(full.limit):'');
      $c('siBal').textContent='Balance: '+(full?money(window.ncActualBalance?window.ncActualBalance(true,full.id):full.bal):0);
      if(full&&full.payTerm)setSel('siPay',full.payTerm);
    }
    function setSel(id,v){var el=$c(id);if(!Array.prototype.some.call(el.options,function(o){return o.value===v})){var o=document.createElement('option');o.value=o.textContent=v;el.appendChild(o)}el.value=v}
    function fillSelects(){
      var pt=document.getElementById('kPayTerm'),terms=pt?Array.prototype.map.call(pt.options,function(o){return o.value}):['Cash on Delivery','14 days','30 days'];
      $c('siPay').innerHTML=terms.map(function(t){return '<option>'+esc(t)+'</option>'}).join('');
      $c('siRep').innerHTML=window.ncSalesReps?window.ncSalesReps.options():'<option value=""></option><option value="Admin">Admin</option><option value="Shuaib">Shuaib</option>';
    }
    function lastPriceFor(code){return window.ncLastPrice(code,cust?cust.id:'')}
    function calcEntry(){
      var q=+$c('siQty').value||0,p=+$c('siPrice').value||0,d=+$c('siDisc').value||0,v=+$c('siVat').value||0;
      var tot=q*p,disc=tot*d/100,excl=tot-disc,vat=excl*v/100,nett=excl+vat;
      $c('siTot').value=money(tot);$c('siNett').value=money(nett);
      var cost=curItem&&curItem.cost?curItem.cost:0;$c('siMrgn').value=p>0&&cost?((p-cost)/p*100).toFixed(2):'0.00';
    }
    function resetItemEntry(){curItem=null;['siItemSearch','siItemCode','siPkz','siPrice'].forEach(function(id){$c(id).value=''});$c('siQty').value='1';$c('siBns').value='0';$c('siDisc').value='0.00';$c('siItemSug').hidden=true;$c('siLastPrice').textContent='0.00';calcEntry()}
    function renderLines(){
      var T=totals(),q=$c('siLineQ').value.trim().toLowerCase(),shown=0,plan=window.ncPlanIssue(lines),stock=window.ncLineStock(lines);
      var html=lines.map(function(l,i){
        if(q&&(l.code+' '+l.name).toLowerCase().indexOf(q)<0)return '';shown++;
        var x=lineTotals(l),it=itemByCode(l.code),nc=it&&it.cost?it.cost*l.qty:0;
        return '<tr><td>'+esc(l.code)+'</td><td>'+esc(l.name)+'</td><td>'+window.ncBatchCell(l,plan.parts[i],plan.shorts[i],ro)+'</td><td>'+esc(l.unit||'Each')+'</td><td>'+money(l.price)+'</td>'+window.ncQtyCells(l,stock[i],ro)+'<td>W</td><td>'+money(x.base)+'</td><td>'+(l.disc||0)+'</td><td>'+money(x.vat)+'</td><td>'+money(nc)+'</td><td><input type="checkbox" disabled></td><td>'+esc(it?it.sub:'')+'</td><td>'+(ro?'':window.ncLineAct.btn(i))+'</td></tr>';
      }).join('');
      $c('siLines').innerHTML=html||"<tr><td colspan='16' class='empty'>No records to display</td></tr>";
      $c('siItemCount').textContent=lines.length;$c('siLineRange').textContent=shown?'1-'+shown+' of '+shown:'0-0 of 0';
      $c('siSumNett').textContent=money(T.nett);$c('siSumTax').textContent=money(T.tax);$c('siSumExcl').textContent=money(T.excl);$c('siSumDisc').textContent=money(T.disc);$c('siSumTotal').textContent=money(T.total);
      updChange();
    }
    function updChange(){var t=$c('siTender').value,T=totals().total;$c('siChange').value=t===''?'0.00':money(Math.max(0,+t-T))}
    function lock(on){
      ['siCust','siRep','siRef','siPay','siPricing','siCU','siMethod','siTender','siItemSearch','siQty','siBns','siPrice','siDisc','siVat','siAdd','siPost','siSave'].forEach(function(id){$c(id).disabled=on});
    }
    function fillForm(r){
      setCust(r?{id:r.acct,name:r.acctName}:null);
            $c('siRep').value=r?r.salesRep||'':'';$c('siRef').value=r?r.acctRef||'':'';
      if(r&&r.payTerm)setSel('siPay',r.payTerm);$c('siPricing').value=r&&r.pricing?r.pricing:'WHOLESALEPRICE';
      $c('siCU').value=r&&r.cuNo?r.cuNo:'00';
      $c('siMethod').value=r&&r.method?r.method:'Cash';$c('siTender').value=r&&r.tendered!=null?r.tendered:'';
      lines=r&&Array.isArray(r.items)?r.items.map(function(l){return Object.assign({},l)}):[];
    }
    function openForm(no,seed){
      var r=no?rows.filter(function(x){return x.no===no})[0]:null;
      editing=r?r.no:null;ro=!!(r&&r.batched);sourceQuotationNo=r&&r.sourceQuotationNo||null;hideBanner();fillSelects();
      curNo=r?r.no:nextNo();$c('siNoLabel').textContent=r?r.no:'';
      $c('siDate').value=r?r.date:today();$c('siUser').textContent=r&&r.doneBy?r.doneBy:user();
      fillForm(r||seed||null);
      if(!r&&seed){ /* seeded from another document */ }
      $c('siLineQ').value='';$c('siExch').value='1';resetItemEntry();renderLines();
      $c('siStatus').textContent=ro?'Posted':'Open';$c('siStatus').style.color=ro?'#1f7a4d':'#dc5555';
      $c('siFormErr').textContent=ro?'This invoice is posted and is read-only.':'';
      lock(ro);$c('siDeleteIn').disabled=!editing||ro;$c('siPrint').disabled=!editing;
      $c('siPayBox').classList.remove('open');$c('siFromMenu').hidden=true;$c('siConvMenu').hidden=true;
      $c('siModal').hidden=false;$c('v-sinv').hidden=true;
      if(!ro)$c('siCust').focus();
    }
    function closeForm(){$c('siModal').hidden=true;$c('v-sinv').hidden=false;render()}
    function info(title,body){$c('siInfoT').textContent=title;$c('siInfoB').innerHTML=body;$c('siInfoM').hidden=false}

    /* ---------- suggestions ---------- */
    function showCust(v){
      var box=$c('siCustSug'),q=v.toLowerCase(),m=customers().filter(function(c){return window.ncCustType(c)==='sales'&&(!q||(c.id+' '+c.name).toLowerCase().indexOf(q)>-1)}).slice(0,6);
      box.innerHTML=m.map(function(c){return '<button type="button" role="option" data-cid="'+esc(c.id)+'"><strong>'+esc(c.name)+'</strong><small>'+esc(c.id)+'</small></button>'}).join('');box.hidden=!m.length;
    }
    $c('siCust').oninput=function(){cust=null;$c('siLastPrice').innerHTML=window.ncLastPriceHtml(null);showCust(this.value.trim())};
    $c('siCust').onfocus=function(){this.select();showCust('')};
    $c('siCustSug').onclick=function(e){var b=e.target.closest('[data-cid]');if(!b)return;var c=customers().filter(function(x){return x.id===b.dataset.cid})[0];if(c){setCust(c);this.hidden=true}};
    function showItems(v){
      var box=$c('siItemSug'),q=v.toLowerCase(),bar=false;if(!q){box.hidden=true;box.innerHTML='';return}
      var m=items().filter(function(i){return bar?String(i.bar||'').toLowerCase().indexOf(q)>-1:(i.code+' '+(i.desc||i.name||'')).toLowerCase().indexOf(q)>-1}).slice(0,8);
      box.innerHTML=ncItemTable(m.map(function(i,k){return ncItemRow(i,k)}),'data-icode');box.classList.add('wide');box.hidden=!m.length;
    }
    $c('siItemSearch').oninput=function(){curItem=null;$c('siItemCode').value='';showItems(this.value.trim())};
    $c('siItemSug').onclick=function(e){
      var b=e.target.closest('[data-icode]');if(!b)return;var i=itemByCode(b.dataset.icode);if(!i)return;
      curItem=i;hideBanner();$c('siItemCode').value=i.code;$c('siItemSearch').value=i.desc||i.name;$c('siPkz').value=i.unit||'';
      var retail=$c('siPricing').value==='RETAILPRICE';$c('siPrice').value=ncFmt2(ncPriceFor(i,retail?'RETAILPRICE':'WHOLESALEPRICE'));
      $c('siVat').value=/16/.test(i.tax||'')?'16.00':'0.00';$c('siLastPrice').innerHTML=window.ncLastPriceHtml(lastPriceFor(i.code));
      this.hidden=true;calcEntry();$c('siQty').focus();$c('siQty').select();
    };
    $c('siQty').addEventListener('keydown',function(e){if(e.key==='Enter'||(e.key==='Tab'&&!e.shiftKey)){e.preventDefault();$c('siPrice').focus();$c('siPrice').select()}});
    $c('siItemSearch').onkeydown=function(e){if(e.key==='Enter'&&!$c('siItemSug').hidden){e.preventDefault();var b=$c('siItemSug').querySelector('[data-icode]');if(b)b.click()}};
    document.addEventListener('click',function(e){
      if(!e.target.closest('#siCust,#siCustSug'))$c('siCustSug').hidden=true;
      if(!e.target.closest('#siItemSearch,#siItemSug'))$c('siItemSug').hidden=true;
      if(!e.target.closest('#siFromBtn,#siFromMenu'))$c('siFromMenu').hidden=true;
      if(!e.target.closest('#siConvBtn,#siConvMenu'))$c('siConvMenu').hidden=true;
    });
    ['siQty','siPrice','siDisc','siVat'].forEach(function(id){$c(id).addEventListener('input',calcEntry);$c(id).addEventListener('change',calcEntry)});
    $c('siPricing').onchange=function(){if(curItem){var retail=this.value==='RETAILPRICE';$c('siPrice').value=ncFmt2(ncPriceFor(curItem,retail?'RETAILPRICE':'WHOLESALEPRICE'));calcEntry()}};
    /* Insert on the Price box opens the Item Price List for the chosen item */
    $c('siPrice').addEventListener('keydown',function(e){
      if(e.key!=='Insert')return;
      e.preventDefault();
      if(!curItem){banner('Choose an item first.');return}
      window.ncPriceList({code:curItem.code,pw:$c('siPW').value,defaultKey:$c('siPricing').value==='RETAILPRICE'?'price':'wsale'},function(v){$c('siPrice').value=ncFmt2(v);calcEntry()});
    });
    $c('siAdd').onclick=function(){
      if(ro)return;
      if(!curItem){banner('An Item must be selected first');return}
      var qty=+$c('siQty').value;
      if(!(qty>0)||$c('siPrice').value===''||!(+$c('siPrice').value>=0)){banner('Enter a valid quantity and price.');return}
      lines.push({code:curItem.code,name:curItem.desc||curItem.name,unit:curItem.unit||'Each',qty:qty,bonus:+$c('siBns').value||0,price:+$c('siPrice').value,disc:+$c('siDisc').value||0,vat:+$c('siVat').value||0});
      resetItemEntry();renderLines();$c('siFormErr').textContent='';$c('siItemSearch').focus();
    };
    $c('siLines').onclick=function(e){if(ro)return;var a=e.target.closest('[data-act]');if(!a)return;var line=lines[+a.dataset.act];if(!line)return;
      window.ncLineAct.menu(a,{item:line.code+' '+line.name,line:line,calc:window.ncLineAct.total,fields:window.ncLineFields.sale,
        onSave:function(v){Object.assign(line,v);renderLines()},
        onDelete:function(){var k=lines.indexOf(line);if(k>-1){lines.splice(k,1);renderLines()}}})};
    $c('siLineQ').oninput=renderLines;$c('siLineQx').onclick=function(){$c('siLineQ').value='';renderLines()};
    $c('siTender').oninput=updChange;
    $c('siMore').onclick=function(){$c('siPayBox').classList.toggle('open')};

    /* ---------- save / post ---------- */
    function build(batched){
      var T=totals(),tender=$c('siTender').value;
      if(!cust){$c('siFormErr').textContent='Choose a customer from the list.';return null}
      if(window.ncCustType(cust.id)==='cash'){$c('siFormErr').textContent='This is a cash customer. Create the invoice in Cash Invoice.';return null}
      if(!lines.length){$c('siFormErr').textContent='Add at least one item.';return null}
      if(tender!==''&&+tender+0.005<T.total){$c('siPayBox').classList.add('open');$c('siFormErr').textContent='Amount tendered (KSh '+money(+tender)+') is less than the invoice total (KSh '+money(T.total)+').';return null}
      var old=editing?rows.filter(function(x){return x.no===editing})[0]:null;
      return {no:editing||curNo,date:$c('siDate').value,amount:+T.total.toFixed(2),curr:'KSh',acct:cust.id,acctName:cust.name,member:'',salesRep:$c('siRep').value,acctRef:$c('siRef').value.trim(),payTerm:$c('siPay').value,pricing:$c('siPricing').value,cuNo:$c('siCU').value.trim(),method:$c('siMethod').value,tendered:tender===''?null:+tender,items:lines.slice(),printed:old?old.printed||0:0,batched:batched?1:(old?old.batched||0:0),doneBy:$c('siUser').textContent,branch:'MAIN',sourceQuotationNo:sourceQuotationNo,time:batched&&!(old&&old.batched)?window.ncNowHM():((old&&old.time)||window.ncNowHM())};
    }
    function commit(r,msg){var i=rows.findIndex(function(x){return x.no===r.no});if(i>=0)rows[i]=r;else rows.push(r);selected=r.no;save();closeForm();note(msg)}
    $c('siForm').onsubmit=function(e){e.preventDefault();if(ro){$c('siFormErr').textContent='This invoice is posted and cannot be edited.';return}var r=build(false);if(r)commit(r,editing?'Sales invoice updated.':'Sales invoice '+r.no+' created.')};
    $c('siPost').onclick=function(){if(ro)return;var r=build(true);if(!r)return;var cc=window.ncCreditCheck('cust',r.acct,r.amount,/\d+\s*day/i.test(String(r.payTerm||'')));if(cc){$c('siFormErr').textContent=cc;return}var low=window.ncBelowMin(r.items);if(low.length&&!window.ncMayBelowMin()){$c('siFormErr').textContent='Cannot sell below minimum price';return}ncVerify(function(){var cc2=window.ncCreditCheck('cust',r.acct,r.amount,/\d+\s*day/i.test(String(r.payTerm||'')));if(cc2){$c('siFormErr').textContent=cc2;return}var err=window.ncIssueStock(r,'SALES INV');if(err){$c('siFormErr').textContent=err;return}commit(r,'Sales invoice '+r.no+' posted.');window.ncPostPrint('sales',r,function(){r.printed=(r.printed||0)+1;save()})},'post sales invoice '+r.no+(low.length?' at a price below minimum':''),low.length?window.ncSignedInEmail():null)};
    $c('siCancel').onclick=closeForm;
    window.addEventListener('afterprint',function(){document.body.classList.remove('printing-cash')});
    $c('siPrint').onclick=function(){
      var r=editing?rows.filter(function(x){return x.no===editing})[0]:null;
      if(!r){$c('siFormErr').textContent='Save the sales invoice before printing.';return}
      $c('siFormErr').textContent='';
      window.ncPreviewInvoice(r,'sales',function(){r.printed=(r.printed||0)+1;save()});
    };
    function del(){
      var r=rows.filter(function(x){return x.no===selected})[0];
      if(!r){note('Select an invoice to delete first.','error');return false}
      if(r.batched){note('Posted invoices cannot be deleted.','error');return false}
      rows=rows.filter(function(x){return x.no!==r.no});selected=null;save();render();note('Sales invoice deleted.');return true;
    }
    $c('siDelete').onclick=function(){
      if(!selected){note('Select an invoice to delete first.','error');return}
      var no=selected;ncConfirmDelete('Are you sure you want to delete sales invoice '+no+'? This action cannot be undone.',function(){del()});
    };
    $c('siDeleteIn').onclick=function(){if(!editing||ro)return;selected=editing;ncConfirmDelete('Are you sure you want to delete this sales invoice? This action cannot be undone.',function(){del();closeForm()})};

    /* ---------- header menus ---------- */
    $c('siFromBtn').onclick=function(){$c('siConvMenu').hidden=true;$c('siFromMenu').hidden=!$c('siFromMenu').hidden};
    $c('siConvBtn').onclick=function(){$c('siFromMenu').hidden=true;$c('siConvMenu').hidden=!$c('siConvMenu').hidden};
    $c('siFromMenu').onclick=function(e){
      var b=e.target.closest('[data-from]');if(!b)return;this.hidden=true;
      if(b.dataset.from==='quote'){
        window.openPendingQuotationPicker(function(src){
          var seed={acct:src.customerId||'',acctName:src.customerName||'',acctRef:src.acctRef||'',salesRep:src.salesRep||'',items:window.ncQuoteLines(src.items||[])};
          editing=null;sourceQuotationNo=src.no;$c('siDate').value=today();fillSelects();curNo=nextNo();ro=false;lock(false);$c('siNoLabel').textContent='';$c('siStatus').textContent='Open';$c('siStatus').style.color='#dc5555';
          var full=customers().filter(function(c){return c.id===seed.acct})[0];fillForm({acct:seed.acct,acctName:full?full.name:seed.acctName,acctRef:seed.acctRef,salesRep:seed.salesRep,items:seed.items});resetItemEntry();renderLines();$c('siDeleteIn').disabled=true;$c('siPrint').disabled=true;$c('siFormErr').textContent='Copied from quotation '+src.no+'. Review and save.';
        },'sales');
      }else{var src=rows.slice().sort(function(a,b){return String(b.date).localeCompare(String(a.date))||String(b.no).localeCompare(String(a.no))});info('New sales invoice from previous invoice',src.length?src.map(function(r){return '<button type="button" class="row" data-pick="'+esc(r.no)+'"><span><b>'+esc(r.no)+'</b> · '+esc(dm(r.date))+'</span><span>'+esc(r.acctName||'')+' · KSh '+money(r.amount)+'</span></button>'}).join(''):'<p>No documents to copy from yet.</p>')}
    };
    $c('siInfoB').onclick=function(e){var b=e.target.closest('[data-pick]');if(!b)return;var src=rows.filter(function(r){return r.no===b.dataset.pick})[0];if(!src)return;$c('siInfoM').hidden=true;editing=null;sourceQuotationNo=src.sourceQuotationNo||null;var full=customers().filter(function(c){return c.id===src.acct})[0];$c('siDate').value=today();fillSelects();curNo=nextNo();ro=false;lock(false);$c('siNoLabel').textContent='';$c('siStatus').textContent='Open';$c('siStatus').style.color='#dc5555';fillForm({acct:src.acct,acctName:full?full.name:src.acctName,acctRef:src.acctRef||'',items:src.items||[]});resetItemEntry();renderLines();$c('siDeleteIn').disabled=true;$c('siPrint').disabled=true;$c('siFormErr').textContent='Copied from '+src.no+'. Review and save.'};
    $c('siConvMenu').onclick=function(e){
      var b=e.target.closest('[data-conv]');if(!b)return;this.hidden=true;
      if(!cust||!lines.length){$c('siFormErr').textContent='Choose a customer and add items before converting.';return}
      if(!window.ncAddQuotation){$c('siFormErr').textContent='Quotations module is not available.';return}
      var T=totals(),no=window.ncAddQuotation({date:today(),amount:+T.total.toFixed(2),currency:'KSh',customerId:cust.id,customerName:cust.name,registered:true,acctRef:$c('siRef').value.trim(),orderNo:'',comments:'',items:lines.map(function(l){return {code:l.code,name:l.name,unit:l.unit,qty:l.qty,price:l.price,disc:l.disc,vat:l.vat}}),batched:0,doneBy:$c('siUser').textContent,branch:'MAIN',salesRep:$c('siRep').value});
      $c('siFormErr').textContent='';info('Converted','<p>A new quotation <b>'+esc(no)+'</b> was created from these items.</p>');
    };

    /* ---------- summary links ---------- */
    $c('siInfoX').onclick=function(){$c('siInfoM').hidden=true};
    $c('siInfoM').addEventListener('click',function(e){if(e.target===this)this.hidden=true});
    $c('siLastCust').onclick=function(){
      if(!curItem){banner('An Item must be selected first');return}
      if(window.openLastCustomer)window.openLastCustomer(curItem.code,curItem.desc||curItem.name);
    };
    $c('siProfit').onclick=function(){
      var T=totals(),p=T.nett-T.cost;
      info('Sales Profit','<table><tbody><tr><td>Sales (excl. VAT, after discount)</td><td style="text-align:right">KSh '+money(T.nett)+'</td></tr><tr><td>Cost of goods</td><td style="text-align:right">KSh '+money(T.cost)+'</td></tr><tr><td><b>Profit</b></td><td style="text-align:right"><b>KSh '+money(p)+'</b></td></tr><tr><td>Margin</td><td style="text-align:right">'+(T.nett?(p/T.nett*100).toFixed(2):'0.00')+'%</td></tr></tbody></table>'+(lines.some(function(l){var i=itemByCode(l.code);return !(i&&i.cost)})?'<p class="hint">Some items have no cost price set in Inventory, so profit may be overstated.</p>':''));
    };
    $c('siBatch').onclick=function(){var plan=window.ncPlanIssue(lines);info('View Batch',lines.length?'<table><thead><tr><th>Item</th><th>Qty</th><th>Batch / Expiry</th></tr></thead><tbody>'+lines.map(function(l,i){return '<tr><td>'+esc(l.name)+'</td><td>'+l.qty+'</td><td>'+window.ncBatchCell(l,plan.parts[i],plan.shorts[i],ro)+'</td></tr>'}).join('')+'</tbody></table>':'<p>Add items to see their batches.</p>')};
    $c('siRx').onclick=function(){
      if(!lines.length){banner('Add at least one item first.');return}
      info('Prescription Label Details','<table><thead><tr><th>Item</th><th>Directions</th></tr></thead><tbody>'+lines.map(function(l,i){return '<tr><td>'+esc(l.name)+'</td><td><input data-rxi="'+i+'" value="'+esc(l.rx||'')+'" placeholder="e.g. 1 tablet twice daily after meals" '+(ro?'disabled':'')+' style="width:100%"></td></tr>'}).join('')+'</tbody></table>');
    };
    $c('siInfoB').addEventListener('input',function(e){var i=e.target.dataset.rxi;if(i!==undefined&&lines[+i])lines[+i].rx=e.target.value});

    /* ---------- list events ---------- */
    $c('siNew').onclick=function(){openForm(null)};
    $c('siEdit').onclick=function(){if(!selected){note('Select an invoice to edit first.','error');return}openForm(selected)};
    $c('siRows').onclick=function(e){
      var a=e.target.closest('[data-open]');if(a){selected=a.dataset.open;openForm(selected);return}
      var tr=e.target.closest('tr[data-no]');if(tr){selected=tr.dataset.no;render()}
    };
    $c('siFilterBtn').onclick=function(){$c('siDates').hidden=!$c('siDates').hidden};
    ['siSearch','siFrom','siTo','siPageSize'].forEach(function(id){$c(id).addEventListener(id==='siSearch'?'input':'change',function(){page=0;render()})});
    $c('siClear').onclick=function(){$c('siSearch').value='';page=0;render();$c('siSearch').focus()};
    function resetSalesDateFilter(){var sel=$c('siRange');sel.value='today';ncSetDateRange('si','today');page=0;render();}
    $c('siRange').addEventListener('change',function(){ncSetDateRange('si',this.value);page=0;render()});
    $c('siFrom').addEventListener('change',function(){$c('siRange').value='custom';ncSetDateRange('si','custom');page=0;render()});
    $c('siTo').addEventListener('change',function(){$c('siRange').value='custom';ncSetDateRange('si','custom');page=0;render()});
    $c('siFirst').onclick=function(){page=0;render()};$c('siPrev').onclick=function(){page--;render()};
    $c('siNextP').onclick=function(){page++;render()};
    $c('siLast').onclick=function(){page=Math.ceil(filtered().length/(+$c('siPageSize').value||20))-1;render()};
    document.addEventListener('keydown',function(e){
      if(e.key!=='Escape')return;
      if(!$c('siInfoM').hidden){$c('siInfoM').hidden=true;return}
      if(!$c('siModal').hidden&&$c('lcM').hidden)closeForm();
    });
    window.salesOpen=function(){rows=load(KEY);resetSalesDateFilter()};
    resetSalesDateFilter();
  })();

  (function quotations(){
    var KEY='nc_quotations';
    var initial=[{no:'QOTI0002542',date:'2026-11-16',amount:3158.10,currency:'Kshs',customerId:'CUS0111',customerName:'CASH CUSTOMER (NR)',acctRef:'',batched:0,doneBy:'TELESALES02',branch:'MAIN'}];
    var rows;try{rows=JSON.parse(localStorage.getItem(KEY))}catch(e){}
    if(!Array.isArray(rows))rows=initial.slice();
    rows.forEach(function(r){r.currency='KSh'});
    var selected=null,page=0,editing=null,quoteItems=[],quotationReadOnly=false;
    var $q=function(id){return document.getElementById(id)};
    var money=function(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    function todayLocal(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
    var escq=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    function save(){try{localStorage.setItem(KEY,JSON.stringify(rows))}catch(e){}}
    function quotationCustomers(){try{var a=JSON.parse(localStorage.getItem('nc_customers'));return Array.isArray(a)?a:[]}catch(e){return []}}
    function populateQuotationCustomers(currentId){
      var sel=$q('qCustomerId'),customers=quotationCustomers().slice().sort(function(a,b){return String(a.name||'').localeCompare(String(b.name||''))});
      var html='<option value="">Select a customer</option>'+customers.map(function(c){var status=Number(c.reg)===1?'Registered':'Non-registered';return '<option value="'+escq(c.id)+'">'+escq(c.id+' — '+c.name+' ('+status+')')+'</option>'}).join('')+'<option value="__walkin__">Non-registered / Walk-in customer</option>'; 
      $q('qCustomerOptions').innerHTML=customers.map(function(c){var status=Number(c.reg)===1?'Registered':'Non-registered';return '<option value="'+escq(c.id+' — '+c.name+' ('+status+')')+'"></option>'}).join('')+'<option value="Non-registered / Walk-in customer"></option>';$q('qCustomerSearch').value='';
      if(currentId&&!customers.some(function(c){return c.id===currentId})){html+='<option value="'+escq(currentId)+'">'+escq(currentId+' — Existing quotation customer')+'</option>'}
      sel.innerHTML=html;sel.value=currentId||'';
      var chosen=customers.find(function(c){return c.id===sel.value});
      $q('qCustomerName').value=chosen?chosen.name:(currentId?$q('qCustomerName').value:'');
      $q('qWalkinWrap').hidden=sel.value!=='__walkin__';
      $q('qWalkinName').value=(sel.value==='__walkin__'?$q('qCustomerName').value:'');var current=customers.find(function(c){return c.id===sel.value});$q('qCustomerSearch').value=current?(current.id+' — '+current.name+' ('+(Number(current.reg)===1?'Registered':'Non-registered')+')'):(sel.value==='__walkin__'?'Non-registered / Walk-in customer':'');
    }
    function note(t,kind){$q('qMsg').textContent=t;$q('qMsg').className='msg'+(kind?' '+kind:'')}
    function filtered(){
      var s=$q('qSearch').value.trim().toLowerCase(),a=$q('qFrom').value,b=$q('qTo').value;
      return rows.filter(function(r){
        var text=[r.no,r.date,r.amount,r.currency,r.customerId,r.customerName,r.acctRef,r.doneBy,r.branch].join(' ').toLowerCase();
        return (!s||text.indexOf(s)>=0)&&(!a||r.date>=a)&&(!b||r.date<=b);
      }).sort(function(x,y){return y.date.localeCompare(x.date)||y.no.localeCompare(x.no)});
    }
    function render(){
      var all=filtered(),size=+$q('qPageSize').value||20,pages=Math.max(1,Math.ceil(all.length/size));
      page=Math.max(0,Math.min(page,pages-1));var part=all.slice(page*size,(page+1)*size);
      $q('qRows').innerHTML=part.map(function(r){
        return `<tr data-no="${escq(r.no)}" class="${selected===r.no?'selected':''}"><td><input type="radio" name="qselect" ${selected===r.no?'checked':''} aria-label="Select quotation"></td><td><a class="qno" data-open="${escq(r.no)}">${escq(r.no)}</a></td><td>${escq(r.date.split('-').reverse().join('/'))}</td><td style="text-align:right">${money(r.amount)}</td><td>KSh</td><td>${escq(r.customerId)}</td><td>${escq(r.customerName)}</td><td>${escq(r.acctRef)}</td><td>${r.batched?'<span style="color:#16a34a">●</span>':'<span class="qdot"></span>'}</td><td>${escq(r.doneBy)}</td><td>${escq(r.branch)}</td></tr>`;
      }).join('')||`<tr><td colspan="11" class="empty">No quotations match your filters.</td></tr>`;
      var start=all.length?page*size+1:0,end=Math.min((page+1)*size,all.length);
      $q('qCount').textContent=start+'-'+end+' of '+all.length;
      $q('qFirst').disabled=$q('qPrev').disabled=page===0;
      $q('qLast').disabled=$q('qNext').disabled=page>=pages-1;
    }
    function nextNo(){var max=0;rows.forEach(function(r){var n=+(r.no||'').replace(/\D/g,'');if(n>max)max=n});return 'QOTI'+String(max+1).padStart(7,'0')}
    function closeQuotation(){ $q('qModal').hidden=true; $q('qItemSuggest').hidden=true; $q('v-quotes').hidden=false; }
    function addDays(iso,n){var d=new Date(iso+'T00:00');d.setDate(d.getDate()+n);return qDayISO(d)}
    function weekdayOf(iso){var d=new Date(iso+'T00:00');return isNaN(d)?'':d.toLocaleDateString('en-GB',{weekday:'long'})}
    /* Sales Rep list from Setups > Sales Representatives; a name no longer on the list is kept so an old quotation still shows it. */
    function fillReps(id,cur){var s=$q(id);s.innerHTML=window.ncSalesReps?window.ncSalesReps.options():'<option value=""></option>';if(cur&&!Array.prototype.some.call(s.options,function(o){return o.value===cur})){var o=document.createElement('option');o.value=o.textContent=cur;s.appendChild(o)}s.value=cur||''}
    /* The quotation on the form as it stands, for printing before it is saved. */
    function quoteDraft(){
      var customer=quotationCustomers().find(function(c){return c.id===$q('qCustomerId').value});
      if(!quoteItems.length){$q('qFormError').textContent='Add at least one inventory item before printing.';return null}
      $q('qFormError').textContent='';
      return {no:$q('qNo').value,date:$q('qDate').value,customerId:customer?customer.id:'',customerName:customer?customer.name:($q('qCustomerId').value==='__walkin__'?$q('qWalkinName').value.trim():$q('qCustomerName').value.trim()),acctRef:$q('qAcctRef').value.trim(),comments:$q('qComments').value.trim(),salesRep:$q('qSalesRep').value,doneBy:$q('qDoneBy').value.trim(),items:quoteItems.slice()};
    }
    function currentUser(){var u=document.getElementById('uname');return (u&&u.textContent.trim())||'TELESALES02'}
    function lastPriceForCode(code){return window.ncLastPrice(code,$q('qCustomerId').value)}
    function resetEntry(){$q('qItemSearch').value='';$q('qItemCode').value='';$q('qItemPkz').value='';$q('qItemPrice').value='';$q('qItemQty').value='1';$q('qItemBns').value='0';$q('qItemDisc').value='0.00';$q('qItemVat').value='0.00';$q('qItemSelect').value='';$q('qItemSuggest').hidden=true;curCost=0;curSub='';entryCalc();}
    function entryCalc(){var qty=+$q('qItemQty').value||0,price=+$q('qItemPrice').value||0,disc=+$q('qItemDisc').value||0,vat=+$q('qItemVat').value||0;var base=qty*price,dAmt=base*disc/100,vAmt=(base-dAmt)*vat/100,nett=base-dAmt+vAmt,excl=vat?price/(1+vat/100):price;$q('qItemExc').value=money(excl);$q('qItemTotal').value=money(base);$q('qItemNett').value=money(nett);$q('qItemMrgn').value=money(curCost?(price-curCost)*qty:0);$q('qNoItems').value=quoteItems.length;$q('qLastPrice').innerHTML=window.ncLastPriceHtml(lastPriceForCode($q('qItemCode').value));}
    function openForm(no){
      var r=no?rows.find(function(x){return x.no===no}):null;editing=r?r.no:null;quotationReadOnly=false;
      $q('qNoLabel').textContent=r?r.no:'-';$q('qNo').value=r?r.no:nextNo();
      $q('qDate').value=r?r.date:todayLocal();$q('qDayName').value=weekdayOf($q('qDate').value);
      $q('qExpiry').value=r&&r.expiry?r.expiry:addDays($q('qDate').value,30);
      $q('qScheme').value=(r&&r.scheme)||'';$q('qMember').value=(r&&r.member)||'';$q('qExch').value=(r&&r.exch!=null)?r.exch:'';
      $q('qPricing').value=(r&&r.pricing)||'WHOLESALEPRICE';
      $q('qAmount').value=r?r.amount:0;$q('qCurrency').value='KSh';
      $q('qCustomerName').value=r?r.customerName:'';populateQuotationCustomers(r?r.customerId:'');
      $q('qAcctRef').value=r?r.acctRef:'';$q('qDoneBy').value=(r&&r.doneBy)?r.doneBy:currentUser();$q('qUserName').textContent=$q('qDoneBy').value;
      fillReps('qSalesRep',r?(r.salesRep||''):'');
      $q('qBranch').value=r?r.branch:'MAIN';$q('qOrderNo').value=(r&&r.orderNo)||'';$q('qComments').value=(r&&r.comments)||'';
      $q('qStatus').textContent=(r&&r.batched)?'Posted':'Open';$q('qStatus').className=(r&&r.batched)?'qf-posted':'qf-open';
      quoteItems=r&&Array.isArray(r.items)?r.items.slice():[];linePage=0;pwState='W';$q('qPW').textContent='W';
      populateQuotationItems();resetEntry();
      $q('qFormError').textContent='';
      $q('v-quotes').hidden=true;$q('qModal').hidden=false;
      Array.from($q('qForm').querySelectorAll('input,select,textarea,button')).forEach(function(el){
        if(el.id==='qCancel'||el.id==='qPrint'||el.id==='qClone')return;
        el.disabled=quotationReadOnly;
      });
      renderQuoteLines();
      if(!quotationReadOnly)$q('qCustomerSearch').focus();
    }
    function populateQuotationItems(){var items=[];try{items=JSON.parse(localStorage.getItem('nc_inventory_items'))||[]}catch(e){};var sel=$q('qItemSelect');sel.innerHTML='<option value="">Search Item ...</option>'+items.filter(function(x){return !x.blk}).map(function(x,i){var code=x.code||x.id||('ITEM'+(i+1)),name=x.name||x.description||x.desc||'Unnamed item',price=ncWsale(x),retail=x.price||0;return '<option value="'+escq(code)+'" data-name="'+escq(name)+'" data-price="'+escq(price)+'" data-retail="'+escq(retail)+'" data-unit="'+escq(x.unit||x.units||'Each')+'" data-sub="'+escq(x.sub||'')+'" data-cost="'+escq(x.avgCost||x.cost||0)+'" data-vat="'+(/16/.test(String(x.tax||''))?'16':'0')+'">'+escq(name)+'</option>'}).join('');$q('qItemSearch').value='';$q('qItemSuggest').hidden=true;$q('qItemCode').value='';$q('qItemPrice').value='';}
var qpk={q:'',page:0,size:20};
function qpickRows(query){var v=String(query||'').trim().toLowerCase(),barOn=!!(document.getElementById('qBarcode')&&document.getElementById('qBarcode').checked),list=[];try{list=JSON.parse(localStorage.getItem('nc_inventory_items'))||[]}catch(e){};return list.filter(function(x){return !x.blk}).map(function(x,i){return ncItemRow(x,i)}).filter(function(r){return !v||String(r.code).toLowerCase().indexOf(v)>=0||String(r.name).toLowerCase().indexOf(v)>=0||(barOn&&String(r.bar).toLowerCase().indexOf(v)>=0)}).sort(function(a,b){return String(a.name).localeCompare(String(b.name),undefined,{numeric:true,sensitivity:'base'})});}
function renderItemPicker(){var box=$q('qItemSuggest'),rows=qpickRows(qpk.q),size=qpk.size,pages=Math.max(1,Math.ceil(rows.length/size));if(qpk.page>pages-1)qpk.page=pages-1;if(qpk.page<0)qpk.page=0;var start=qpk.page*size,slice=rows.slice(start,start+size),from=rows.length?start+1:0,to=Math.min(start+size,rows.length),first=qpk.page===0,last=qpk.page>=pages-1;
box.innerHTML=ncItemTable(slice,'data-item-code')+"<div class='ipick-foot'><select data-pgsize aria-label='Rows per page'>"+[20,50,100].map(function(n){return "<option value='"+n+"'"+(n===size?' selected':'')+">"+n+" rows</option>"}).join('')+"</select><span>"+from+"-"+to+" of "+rows.length+"</span><button type='button' data-pg='first' aria-label='First page'"+(first?' disabled':'')+">|&lsaquo;</button><button type='button' data-pg='prev' aria-label='Previous page'"+(first?' disabled':'')+">&lsaquo;</button><button type='button' data-pg='next' aria-label='Next page'"+(last?' disabled':'')+">&rsaquo;</button><button type='button' data-pg='last' aria-label='Last page'"+(last?' disabled':'')+">&rsaquo;|</button></div>";
box.classList.add('wide');box.hidden=false;$q('qItemSearch').setAttribute('aria-expanded','true');placeItemPicker();}
/* The item list sits on the page, under the Name box, as the cash and sales lists do. Inside the scrolling entry row it was clipped to a sliver. */
document.body.appendChild($q('qItemSuggest'));
function placeItemPicker(){var box=$q('qItemSuggest'),inp=$q('qItemSearch');if(box.hidden)return;var r=inp.getBoundingClientRect();if(!inp.offsetParent||r.bottom<0||r.top>window.innerHeight){box.hidden=true;return}box.style.position='fixed';box.style.left=Math.max(8,r.left)+'px';box.style.minWidth=r.width+'px';var h=box.offsetHeight,below=r.bottom+3;box.style.top=(below+h>window.innerHeight&&r.top-3-h>0?r.top-3-h:below)+'px'}
window.addEventListener('scroll',placeItemPicker,true);window.addEventListener('resize',placeItemPicker);
function showItemSuggestions(query){qpk.q=String(query||'').trim();qpk.page=0;renderItemPicker();}
function chooseQuotationItem(code,focusQty){populateQuotationItems();var sel=$q('qItemSelect'),o=Array.from(sel.options).find(function(x){return x.value===code});if(!o)return;sel.value=code;$q('qItemSearch').value=o.dataset.name;$q('qItemCode').value=o.value;$q('qItemPkz').value=o.dataset.unit||'';var retail=$q('qPricing').value==='RETAILPRICE';$q('qItemPrice').value=ncFmt2((retail?o.dataset.retail:o.dataset.price)||0);$q('qItemVat').value=ncFmt2(o.dataset.vat||0);curCost=Number(o.dataset.cost)||0;curSub=o.dataset.sub||'';$q('qItemSuggest').hidden=true;$q('qItemSearch').setAttribute('aria-expanded','false');entryCalc();if(focusQty){$q('qItemQty').focus();$q('qItemQty').select()}}
    $q('qItemQty').addEventListener('keydown',function(e){if(e.key==='Enter'||(e.key==='Tab'&&!e.shiftKey)){e.preventDefault();$q('qItemPrice').focus();$q('qItemPrice').select()}});
    $q('qItemSelect').onchange=function(){var o=this.options[this.selectedIndex];if(o&&o.value)chooseQuotationItem(o.value,true);};
    $q('qItemSearch').oninput=function(){var v=this.value.trim();$q('qItemCode').value='';$q('qItemPrice').value='';$q('qItemSelect').value='';curCost=0;curSub='';$q('qItemPkz').value='';entryCalc();showItemSuggestions(v);};
    $q('qItemSuggest').onclick=function(e){var pg=e.target.closest('[data-pg]');if(pg){var n=Math.max(1,Math.ceil(qpickRows(qpk.q).length/qpk.size));if(pg.dataset.pg==='first')qpk.page=0;else if(pg.dataset.pg==='last')qpk.page=n-1;else if(pg.dataset.pg==='prev')qpk.page--;else qpk.page++;renderItemPicker();return;}var b=e.target.closest('[data-item-code]');if(b)chooseQuotationItem(b.dataset.itemCode,true);};
    $q('qItemSearch').onclick=function(){qpk.q=this.value.trim();qpk.page=0;renderItemPicker();};
    $q('qItemSuggest').onchange=function(e){if(e.target.dataset&&e.target.dataset.pgsize!==undefined){qpk.size=+e.target.value;qpk.page=0;renderItemPicker();}};
    $q('qItemSearch').onkeydown=function(e){if(e.key==='Escape'){$q('qItemSuggest').hidden=true;}if(e.key==='Enter'&&!$q('qItemSuggest').hidden){var b=$q('qItemSuggest').querySelector('[data-item-code]');if(b){e.preventDefault();chooseQuotationItem(b.dataset.itemCode,true);}}};
    $q('qPricing').onchange=function(){var code=$q('qItemSelect').value;if(code)chooseQuotationItem(code);};
    function renderQuoteLines(){
      var sum=0,tax=0,disc=0,qty=0,excl=0,price=0;
      quoteItems.forEach(function(it){var base=it.price*it.qty,d=base*(it.disc||0)/100,v=(base-d)*(it.vat||0)/100;sum+=base-d+v;tax+=v;disc+=d;qty+=it.qty;excl+=base-d;price+=it.price;});
      var q=($q('qLineSearch').value||'').trim().toLowerCase();
      var idx=quoteItems.map(function(it,i){return i}).filter(function(i){var it=quoteItems[i];return !q||[it.code,it.name].join(' ').toLowerCase().indexOf(q)>=0});
      var size=+$q('qLinePageSize').value||20,pages=Math.max(1,Math.ceil(idx.length/size));
      if(linePage>pages-1)linePage=pages-1;if(linePage<0)linePage=0;
      var part=idx.slice(linePage*size,(linePage+1)*size);
      $q('qLineRows').innerHTML=part.map(function(i){
        var it=quoteItems[i],base=it.price*it.qty,d=base*(it.disc||0)/100,v=(base-d)*(it.vat||0)/100,t=base-d+v;
        return '<tr><td><input type="checkbox" aria-label="Select line"></td><td>'+escq(it.code)+'</td><td>'+escq(it.name)+'</td><td>'+escq(it.unit||'Each')+'</td><td class="r">'+money(it.price)+'</td><td class="r">'+it.qty+(Number(it.bns)>0?'<br><small>+ '+escq(it.bns)+' bonus</small>':'')+'</td><td>'+escq(it.pw||'W')+'</td><td class="r">'+money(base)+'</td><td class="r">'+(it.disc||0)+'</td><td class="r">'+money(v)+'</td><td class="r">'+money(t)+'</td><td>'+escq(it.sub||'')+'</td><td>'+(quotationReadOnly?'':window.ncLineAct.btn(i))+'</td></tr>';
      }).join('')||'<tr><td colspan="13" class="empty">No records to display</td></tr>';
      $q('qLineCount').textContent=idx.length?(linePage*size+1)+'-'+(linePage*size+part.length)+' of '+idx.length:'0-0 of 0';
      $q('qLineFirst').disabled=$q('qLinePrev').disabled=linePage===0;
      $q('qLineLast').disabled=$q('qLineNext').disabled=linePage>=pages-1;
      $q('qItemCount').textContent='Items: '+quoteItems.length;
      $q('qNoItems').value=quoteItems.length;
      $q('qAmount').value=sum.toFixed(2);
      $q('qSumNett').textContent='KSh '+money(sum);$q('qSumTax').textContent='KSh '+money(tax);$q('qSumDisc').textContent='KSh '+money(disc);$q('qSumTotal').textContent='KSh '+money(sum);
    }
    $q('qAddItem').onclick=function(){if(quotationReadOnly){$q('qFormError').textContent='Posted quotations are locked. You cannot add items.';return;}var o=$q('qItemSelect').options[$q('qItemSelect').selectedIndex],qty=+$q('qItemQty').value,price=+$q('qItemPrice').value;if(!$q('qItemSelect').value||!(qty>0)||!(price>=0)){$q('qFormError').textContent='Select an inventory item and enter a valid quantity and price.';return;}quoteItems.push({code:$q('qItemCode').value,name:(o&&o.dataset.name)||(o&&o.text)||'',unit:(o&&o.dataset.unit)||'Each',sub:curSub,cost:curCost,qty:qty,price:price,disc:+$q('qItemDisc').value||0,vat:+$q('qItemVat').value||0,bns:+$q('qItemBns').value||0,pw:pwState});linePage=9999;renderQuoteLines();$q('qFormError').textContent='';resetEntry();$q('qItemSearch').focus();};
    $q('qLineRows').onclick=function(e){if(quotationReadOnly)return;var a=e.target.closest('[data-act]');if(!a)return;var line=quoteItems[+a.dataset.act];if(!line)return;
      window.ncLineAct.menu(a,{item:line.code+' '+line.name,line:line,calc:window.ncLineAct.total,fields:window.ncLineFields.quote,
        onSave:function(v){Object.assign(line,v);renderQuoteLines()},
        onDelete:function(){var k=quoteItems.indexOf(line);if(k>-1){quoteItems.splice(k,1);renderQuoteLines()}}})};
    $q('qRows').onclick=function(e){
      var tr=e.target.closest('tr[data-no]');if(!tr)return;selected=tr.dataset.no;
      if(e.target.matches('[data-open]'))openForm(selected);else render();
    };
    $q('qCustomerId').onchange=function(){var id=$q('qCustomerId').value,c=quotationCustomers().find(function(x){return x.id===id});$q('qWalkinWrap').hidden=id!=='__walkin__';$q('qCustomerName').value=c?c.name:'';if(id!=='__walkin__')$q('qWalkinName').value='';else $q('qWalkinName').focus();entryCalc()};
    function showCustomerSuggestions(query){var box=$q('qCustomerSuggest'),v=query.toLowerCase(),customers=quotationCustomers().slice().sort(function(a,b){return String(a.name||'').localeCompare(String(b.name||''))});if(!v){box.hidden=true;box.innerHTML='';return;}var matches=customers.filter(function(c){return String(c.name||'').toLowerCase().indexOf(v)>=0||String(c.id||'').toLowerCase().indexOf(v)>=0}).slice(0,5);box.innerHTML=matches.map(function(c){var status=Number(c.reg)===1?'Registered':'Non-registered';return '<button type="button" role="option" data-customer-id="'+escq(c.id)+'"><strong>'+escq(c.name||'Unnamed customer')+'</strong><small>'+escq(c.id)+' · '+status+'</small></button>'}).join('');box.hidden=!matches.length;$q('qCustomerSearch').setAttribute('aria-expanded',matches.length?'true':'false');}
function chooseQuotationCustomer(id){var c=quotationCustomers().find(function(x){return String(x.id)===String(id)});if(!c)return;$q('qCustomerId').value=c.id;$q('qCustomerName').value=c.name||'';$q('qCustomerSearch').value=(c.name||'')+' — '+c.id;$q('qWalkinWrap').hidden=true;$q('qWalkinName').value='';$q('qCustomerSuggest').hidden=true;$q('qCustomerSearch').setAttribute('aria-expanded','false');entryCalc();}
$q('qCustomerSearch').oninput=function(){var v=this.value.trim();$q('qCustomerId').value='';$q('qCustomerName').value='';$q('qWalkinWrap').hidden=true;entryCalc();showCustomerSuggestions(v);};
$q('qCustomerSuggest').onclick=function(e){var b=e.target.closest('[data-customer-id]');if(b)chooseQuotationCustomer(b.dataset.customerId);};
$q('qCustomerSearch').onkeydown=function(e){if(e.key==='Escape')$q('qCustomerSuggest').hidden=true;if(e.key==='Enter'&&!$q('qCustomerSuggest').hidden){var b=$q('qCustomerSuggest').querySelector('button');if(b){e.preventDefault();chooseQuotationCustomer(b.dataset.customerId);}}};

    document.addEventListener('click',function(e){if(!e.target.closest('#qItemSearch')&&!e.target.closest('#qItemSuggest'))$q('qItemSuggest').hidden=true;if(!e.target.closest('#qCustomerSearch')&&!e.target.closest('#qCustomerSuggest'))$q('qCustomerSuggest').hidden=true;});
    $q('qWalkinName').oninput=function(){$q('qCustomerName').value=this.value.trim()};
    $q('qNew').onclick=function(){openForm(null)};
    $q('qEdit').onclick=function(){if(!selected){note('Select a quotation to edit.','error');return}openForm(selected)};
    $q('qDelete').onclick=function(){
      if(!selected){note('Select a quotation to delete.','error');return}
      var target=rows.find(function(r){return r.no===selected});
      if(target&&target.batched){
        note('This quotation has been posted and cannot be deleted.','error');
        setTimeout(function(){
          if($q('qMsg').textContent==='This quotation has been posted and cannot be deleted.'){
            $q('qMsg').textContent='';
            $q('qMsg').className='msg';
          }
        },3000);
        return;
      }
      var qNo=selected;ncConfirmDelete('Are you sure you want to delete quotation '+qNo+'? This action cannot be undone.',function(){
      rows=rows.filter(function(r){return r.no!==qNo});selected=null;save();render();note('Quotation deleted.');});
    };
    $q('qPost').onclick=function(){
      if(!selected){note('Select a quotation to post.','error');return}
      var r=rows.find(function(x){return x.no===selected});if(r&&r.batched){note('This quotation is already posted and locked.','error');return}if(r){ncVerify(function(){r.batched=1;save();render();note('Quotation posted successfully.');window.ncPostPrint('quote',r,null)},'post quotation '+r.no)}
    };
    $q('qForm').onsubmit=function(e){
      e.preventDefault();
      if(quotationReadOnly){$q('qFormError').textContent='This quotation is posted and cannot be edited.';return;}
      var amount=+$q('qAmount').value;
      var customer=quotationCustomers().find(function(c){return c.id===$q('qCustomerId').value});
      var walkin=$q('qCustomerId').value==='__walkin__',customerId=customer?customer.id:(walkin?'NR-'+Date.now():''),customerName=customer?customer.name:(walkin?$q('qWalkinName').value.trim():'');
      if(!customer&&editing&&!walkin){var prior=rows.find(function(x){return x.no===editing});if(prior&&prior.customerId===$q('qCustomerId').value){customerId=prior.customerId;customerName=prior.customerName;}}
      if(!$q('qDate').value||(!customer&&!walkin)||!customerName||!(amount>=0)||!quoteItems.length){
        $q('qFormError').textContent='Choose a registered customer or enter a non-registered customer name, and add at least one inventory item.';return;
      }
      var r={no:$q('qNo').value,date:$q('qDate').value,amount:amount,currency:'KSh',customerId:customerId,customerName:customerName,registered:!!customer,acctRef:$q('qAcctRef').value.trim(),orderNo:$q('qOrderNo').value.trim(),comments:$q('qComments').value.trim(),scheme:$q('qScheme').value.trim(),member:$q('qMember').value.trim(),expiry:$q('qExpiry').value,exch:$q('qExch').value,pricing:$q('qPricing').value,items:quoteItems.slice(),batched:0,doneBy:$q('qDoneBy').value.trim(),branch:$q('qBranch').value.trim(),salesRep:$q('qSalesRep').value};
      if(editing){var i=rows.findIndex(function(x){return x.no===editing});if(i>=0){r.batched=rows[i].batched;rows[i]=r}}else rows.push(r);
      selected=r.no;save();closeQuotation();qSetDay(r.date);note(editing?'Quotation updated.':'Quotation created.');
    };
    $q('qCancel').onclick=closeQuotation;
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$q('qModal').hidden){closeQuotation();}});
    $q('qDeleteInForm').onclick=function(){if(editing){closeQuotation();$q('qDelete').click()}else{closeQuotation()}};
    $q('qPostInForm').onclick=function(){if(editing){closeQuotation();$q('qPost').click()}else note('Save the quotation before posting.','error')};
    $q('qClone').onclick=function(){editing=null;quotationReadOnly=false;$q('qNo').value=nextNo();$q('qNoLabel').textContent='-';$q('qDate').value=todayLocal();$q('qDayName').value=weekdayOf($q('qDate').value);$q('qExpiry').value=addDays($q('qDate').value,30);$q('qStatus').textContent='Open';$q('qStatus').className='qf-open';$q('qFormError').textContent='';Array.from($q('qForm').querySelectorAll('input,select,textarea,button')).forEach(function(el){el.disabled=false});renderQuoteLines();note('Quotation cloned. Save to create a new quotation.')};
    $q('qPrint').onclick=function(){var d=quoteDraft();if(d)window.ncPreviewQuotation(d)};
    $q('qPrintList').onclick=function(){if(!selected){note('Select a quotation to print.','error');return}var r=rows.find(function(x){return x.no===selected});if(r)window.ncPreviewQuotation(r)};
    $q('qFilterBtn').onclick=function(){$q('qFilterRow').hidden=!$q('qFilterRow').hidden};
    ['qSearch','qFrom','qTo','qPageSize'].forEach(function(id){$q(id).addEventListener(id==='qSearch'?'input':'change',function(){page=0;render()})});
    $q('qClear').onclick=function(){$q('qSearch').value='';render();$q('qSearch').focus()};
    $q('qFirst').onclick=function(){page=0;render()};$q('qPrev').onclick=function(){page--;render()};
    $q('qNext').onclick=function(){page++;render()};$q('qLast').onclick=function(){page=Math.ceil(filtered().length/(+$q('qPageSize').value||20))-1;render()};

    /* Last Customer: recent sales of the selected item (or all items) from saved quotations */
    (function(){
      var pg=0,ovr=null;
      function dm(d){var t=String(d||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:d}
      function data(){
        var code=ovr?ovr.code:$q('qItemCode').value,out=[],q=$q('lcQ').value.trim().toLowerCase();
        rows.filter(function(r){return !r.batched}).concat(JSON.parse(localStorage.getItem('nc_cash_invoices')||'[]').map(function(c){return {no:c.no,date:c.date,customerId:c.acct,customerName:c.acctName,items:c.items}})).sort(function(a,b){return String(b.date).localeCompare(String(a.date))||String(b.no).localeCompare(String(a.no))}).forEach(function(r){
          (r.items||[]).forEach(function(l){
            if(code&&l.code!==code)return;
            var o={code:r.customerId,name:r.customerName,date:dm(r.date),inv:r.no,qty:l.qty,pack:l.unit||'Each',price:l.price,bonus:0,disc:l.disc||0,item:l.name};
            if(!q||[o.code,o.name,o.date,o.inv,o.item].join(' ').toLowerCase().indexOf(q)>-1)out.push(o);
          });
        });
        return out;
      }
      function draw(){
        var all=data(),n=+$q('lcN').value,pages=Math.max(1,Math.ceil(all.length/n));if(pg>=pages)pg=pages-1;if(pg<0)pg=0;
        var from=pg*n,part=all.slice(from,from+n),code=$q('qItemCode').value;
        $q('lcSub').textContent=code?'\u2014 '+(ovr?ovr.label:($q('qItemSearch').value||code)):'\u2014 all items';
        var th='border-bottom:1px solid var(--line);padding:8px;text-align:left',td='border-bottom:1px solid var(--line);padding:7px 8px',r='text-align:right';
        $q('lcT').innerHTML="<thead style='background:var(--bg)'><tr><th style='"+th+"'>Code</th><th style='"+th+"'>Name</th><th style='"+th+"'>Date</th><th style='"+th+"'>Inv Num</th><th style='"+th+r+"'>Qty</th><th style='"+th+"'>Packaging</th><th style='"+th+r+"'>Price</th><th style='"+th+r+"'>Bonus</th><th style='"+th+r+"'>Disc</th></tr></thead><tbody>"+(part.length?part.map(function(o){return "<tr><td style='"+td+"'>"+escq(o.code)+"</td><td style='"+td+"'>"+escq(o.name)+"</td><td style='"+td+"'>"+escq(o.date)+"</td><td style='"+td+"'><a href='#' style='color:var(--accent)'>"+escq(o.inv)+"</a></td><td style='"+td+r+"'>"+o.qty+"</td><td style='"+td+"'>"+escq(o.pack)+"</td><td style='"+td+r+"'>"+money(o.price)+"</td><td style='"+td+r+"'>"+money(o.bonus)+"</td><td style='"+td+r+"'>"+money(o.disc)+"</td></tr>"}).join(''):"<tr><td colspan='9' style='padding:18px;text-align:center;color:var(--muted)'>No previous sales found</td></tr>")+"</tbody>";
        $q('lcRange').textContent=all.length?(from+1)+'-'+(from+part.length)+' of '+all.length:'0-0 of 0';
        $q('lcFirst').disabled=$q('lcPrev').disabled=pg===0;$q('lcNext').disabled=$q('lcLast').disabled=pg>=pages-1;
        window.__lcPages=pages;
      }
      var lcT=null;function lcHide(){var b=$q('lcErr');b.hidden=true;b.style.display='none';clearTimeout(lcT)}
      $q('qItemCode').addEventListener('input',lcHide);$q('qItemSearch').addEventListener('input',lcHide);$q('qItemSuggest').addEventListener('click',lcHide);
      $q('qLastCustomer').onclick=function(e){e.preventDefault();ovr=null;
        if(!$q('qItemCode').value){var b=$q('lcErr');b.hidden=false;b.style.display='flex';clearTimeout(lcT);lcT=setTimeout(lcHide,5000);window.scrollTo(0,0);var sc=b.closest('.mbox,.scroll');if(sc)sc.scrollTop=0;return}
        lcHide();pg=0;$q('lcQ').value='';$q('lcM').hidden=false;draw();$q('lcQ').focus()};
      window.openLastCustomer=function(code,label){ovr={code:code,label:label};pg=0;$q('lcQ').value='';$q('lcM').hidden=false;draw()};
      $q('lcQ').oninput=function(){pg=0;draw()};
      $q('lcQx').onclick=function(){$q('lcQ').value='';pg=0;draw()};
      $q('lcN').onchange=function(){pg=0;draw()};
      $q('lcFirst').onclick=function(){pg=0;draw()};$q('lcPrev').onclick=function(){pg--;draw()};
      $q('lcNext').onclick=function(){pg++;draw()};$q('lcLast').onclick=function(){pg=window.__lcPages-1;draw()};
      $q('lcClose').onclick=function(){$q('lcM').hidden=true};
      $q('lcM').addEventListener('click',function(e){if(e.target===this)this.hidden=true});
      document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$q('lcM').hidden){$q('lcM').hidden=true;e.stopImmediatePropagation()}},true);
    })();
    window.ncAddQuotation=function(r){r.no=nextNo();rows.push(r);save();render();return r.no};
    var linePage=0,curCost=0,curSub='',pwState='W';
    function qDayISO(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
    function qBetween(){var b=$q('qFrom').closest('.date-between');if(b)b.style.display=$q('qRange').value==='custom'?'inline-flex':'none'}
    function qSyncDay(){var f=$q('qFrom').value,t=$q('qTo').value;$q('qDay').value=(f&&f===t)?f:''}
    function qSetDay(v){
      if(!v){$q('qFrom').value='';$q('qTo').value='';$q('qRange').value='all';}
      else if(v===qDayISO(new Date())){$q('qRange').value='today';ncSetDateRange('q','today');}
      else{$q('qFrom').value=v;$q('qTo').value=v;$q('qRange').value='custom';}
      $q('qDay').value=v||'';qBetween();page=0;render();
    }
    function qShiftDay(n){var base=$q('qDay').value||qDayISO(new Date());var d=new Date(base+'T00:00');d.setDate(d.getDate()+n);qSetDay(qDayISO(d))}
    function resetQuoteDateFilter(){qSetDay(qDayISO(new Date()))}
    $q('qDay').addEventListener('change',function(){qSetDay(this.value)});
    $q('qDayPrev').onclick=function(){qShiftDay(-1)};
    $q('qDayNext').onclick=function(){qShiftDay(1)};
    $q('qDayToday').onclick=function(){qSetDay(qDayISO(new Date()))};
    $q('qDayAll').onclick=function(){qSetDay('')};
    $q('qRange').addEventListener('change',function(){if(this.value==='all'){qSetDay('');return}ncSetDateRange('q',this.value);qSyncDay();qBetween();page=0;render()});
    $q('qFrom').addEventListener('change',function(){$q('qRange').value='custom';ncSetDateRange('q','custom');qSyncDay();page=0;render()});
    $q('qTo').addEventListener('change',function(){$q('qRange').value='custom';ncSetDateRange('q','custom');qSyncDay();page=0;render()});
    $q('qDate').addEventListener('change',function(){$q('qDayName').value=weekdayOf(this.value);if(!editing)$q('qExpiry').value=addDays(this.value,30)});
    ['qItemQty','qItemPrice','qItemDisc','qItemBns'].forEach(function(id){$q(id).addEventListener('input',entryCalc)});
    /* Insert on the Price box opens the Item Price List for the chosen item */
    $q('qItemPrice').addEventListener('keydown',function(e){
      if(e.key!=='Insert')return;
      e.preventDefault();
      var code=$q('qItemCode').value;
      if(!code){$q('qFormError').textContent='Choose an item first.';return}
      window.ncPriceList({code:code,pw:pwState,defaultKey:$q('qPricing').value==='RETAILPRICE'?'price':'wsale'},function(v){$q('qItemPrice').value=ncFmt2(v);entryCalc()});
    });
    $q('qItemVat').addEventListener('input',entryCalc);
    $q('qPW').onclick=function(){if(quotationReadOnly)return;pwState=pwState==='W'?'P':'W';this.textContent=pwState};
    $q('qBarcode').addEventListener('change',function(){var t=$q('qItemSearch').value.trim();if(t)showItemSuggestions(t)});
    $q('qItemToggle').onclick=function(){var body=$q('qItemBody'),show=body.hidden;body.hidden=!show;this.setAttribute('aria-expanded',String(show));this.textContent=show?'−':'+'};
    $q('qLineSearch').oninput=function(){linePage=0;renderQuoteLines()};
    $q('qLineClear').onclick=function(){$q('qLineSearch').value='';linePage=0;renderQuoteLines();$q('qLineSearch').focus()};
    $q('qLinePageSize').onchange=function(){linePage=0;renderQuoteLines()};
    $q('qLineFirst').onclick=function(){linePage=0;renderQuoteLines()};
    $q('qLinePrev').onclick=function(){linePage--;renderQuoteLines()};
    $q('qLineNext').onclick=function(){linePage++;renderQuoteLines()};
    $q('qLineLast').onclick=function(){linePage=9999;renderQuoteLines()};
    window.quotesOpen=function(){resetQuoteDateFilter()};
    resetQuoteDateFilter();save();render();
  })();


  /* ---------- shared transaction date filters ---------- */
  function ncTodayISO(){
    var d=new Date();
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  }
  function ncDateRange(kind){
    var now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate()),end=new Date(start);
    if(kind==='yesterday'){start.setDate(start.getDate()-1);end=new Date(start)}
    else if(kind==='week'){var day=start.getDay(),monday=(day+6)%7;start.setDate(start.getDate()-monday);end=new Date(start);end.setDate(end.getDate()+6)}
    else if(kind==='month'){start=new Date(start.getFullYear(),start.getMonth(),1);end=new Date(start.getFullYear(),start.getMonth()+1,0)}
    return {from:start.getFullYear()+'-'+String(start.getMonth()+1).padStart(2,'0')+'-'+String(start.getDate()).padStart(2,'0'),
            to:end.getFullYear()+'-'+String(end.getMonth()+1).padStart(2,'0')+'-'+String(end.getDate()).padStart(2,'0')};
  }
  function ncSetDateRange(prefix,kind){
    var range=kind==='custom'?{from:$(prefix+'From').value||ncTodayISO(),to:$(prefix+'To').value||ncTodayISO()}:ncDateRange(kind);
    $(prefix+'From').value=range.from;$(prefix+'To').value=range.to;
    var between=document.querySelector('#'+prefix+'From')?.closest('.date-between');
    if(between)between.style.display=kind==='custom'?'inline-flex':'none';
  }


  /* ---------- Stock Manager (pricing view of inventory items) ---------- */
  (function stockManager(){
    var $m=function(id){return document.getElementById(id)};
    var KEY='nc_inventory_items';
    var esc=function(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    var money=function(n){return (Number(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    var n2=function(n){return (Number(n)||0).toFixed(2)};
    var PENCIL="<svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/><path d='M18.4 2.6a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4 9.4-9.4z'/></svg>";
    var page=0;
    function load(){try{var v=JSON.parse(localStorage.getItem(KEY));return Array.isArray(v)?v:[]}catch(e){return []}}
    function view(){
      var st=$m('smStatus').value,q=$m('smQ').value.trim().toLowerCase();
      return load().filter(function(i){
        if(st==='active'&&i.blk)return false;
        if(st==='blocked'&&!i.blk)return false;
        return !q||[i.code,i.desc,i.sub].join(' ').toLowerCase().indexOf(q)>-1;
      }).sort(function(a,b){return String(a.desc||'').localeCompare(String(b.desc||''),undefined,{numeric:true,sensitivity:'base'})});
    }
    function render(){
      var list=view(),n=+$m('smRows').value||20,pages=Math.max(1,Math.ceil(list.length/n));
      if(page>pages-1)page=pages-1;
      if(page<0)page=0;
      var slice=list.slice(page*n,page*n+n);
      var head="<thead><tr><th>SubGroup</th><th>ItemCode</th><th>Item Name</th><th class='r'>PkSz</th><th class='r'>Trade</th><th class='r'>Retail</th><th class='r'>WsalePrc</th><th class='r'>LastCost</th><th class='r'>AvgCostPerPack</th><th class='r'>MinPrice</th><th class='r'>MaxPrice</th><th>VAT</th><th class='c'>Incl</th><th class='c'>Actions</th></tr></thead>";
      var body=slice.map(function(i){
        var cost=window.ncLastPack(i);
        return "<tr><td>"+esc(i.sub)+"</td><td>"+esc(i.code)+"</td><td class='nm'>"+esc(i.desc)+"</td><td class='r'>"+esc(i.unit)+"</td>"+
          "<td class='r'>"+money(i.trade)+"</td><td class='r'>"+money(i.price)+"</td><td class='r'>"+money(i.wsale)+"</td><td class='r'>"+money(cost)+"</td><td class='r'>"+money(window.ncAvgPack(i))+"</td><td class='r'>"+money(i.minP)+"</td><td class='r'>"+money(i.maxP)+"</td><td>"+esc(i.tax)+"</td>"+
          "<td class='c'><input type='checkbox' class='smInc' data-code='"+esc(i.code)+"'"+(i.inc?' checked':'')+" aria-label='Include "+esc(i.desc)+"'></td>"+
          "<td class='c'><button type='button' class='smEdit' data-edit='"+esc(i.code)+"' aria-label='Edit "+esc(i.desc)+"' title='Edit item'>"+PENCIL+"</button></td></tr>";
      }).join('');
      $m('smt').innerHTML=head+"<tbody>"+(body||"<tr><td colspan='14' class='empty'>No items match the search or status.</td></tr>")+"</tbody>";
      var from=list.length?page*n+1:0,to=Math.min(page*n+n,list.length);
      $m('smRange').textContent=from+'-'+to+' of '+list.length;
      $m('smPrev').disabled=page===0;$m('smNext').disabled=page>=pages-1;
      $m('smStat').textContent=$m('smStatus').options[$m('smStatus').selectedIndex].text;
    }
    $m('smt').onclick=function(e){
      var b=e.target.closest('[data-edit]');
      if(b)window.invEditItem(b.dataset.edit);
    };
    $m('smt').onchange=function(e){
      var t=e.target;
      if(t.classList.contains('smInc'))window.invSetFlag(t.dataset.code,'inc',t.checked);
    };
    document.addEventListener('nc-items-changed',function(){if(!$m('v-sm').hidden)render()});
    $m('smQ').oninput=function(){page=0;render()};
    $m('smQx').onclick=function(){$m('smQ').value='';page=0;render();$m('smQ').focus()};
    $m('smStatus').onchange=function(){page=0;render()};
    $m('smRows').onchange=function(){page=0;render()};
    $m('smPrev').onclick=function(){page--;render()};
    $m('smNext').onclick=function(){page++;render()};
    $m('smFilter').onclick=function(){$m('smFilt').hidden=!$m('smFilt').hidden};
    $m('smExcel').onclick=function(){
      var head=['SubGroup','ItemCode','Item Name','PkSz','Trade','Retail','WsalePrc','LastCost','AvgCostPerPack','MinPrice','MaxPrice','VAT','Incl'];
      var lines=[head].concat(view().map(function(i){return [i.sub,i.code,i.desc,i.unit,n2(i.trade),n2(i.price),n2(i.wsale),n2(window.ncLastPack(i)),n2(window.ncAvgPack(i)),n2(i.minP),n2(i.maxP),i.tax,i.inc?'Yes':'No']}));
      var csv=lines.map(function(l){return l.map(function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'}).join(',')}).join('\r\n');
      var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='stock-manager.csv';
      document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},0);
    };
    window.smOpen=function(){page=0;render()};
    render();
  })();

  /* ---------- Inventory Reports: Price List, Stock to Expiry, Dead Stock ---------- */
  (function inventoryReports(){
    var $r=function(id){return document.getElementById(id)};
    var esc=function(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    var money=function(n){return (Number(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    var qty=function(n){return (Number(n)||0).toLocaleString('en-US',{maximumFractionDigits:4})};
    var dmy=function(d){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(d||''));return m?m[3]+'/'+m[2]+'/'+m[1]:''};
    var ms=function(d){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(d||''));return m?Date.UTC(+m[1],+m[2]-1,+m[3]):NaN};
    var daysBetween=function(a,b){return Math.round((ms(b)-ms(a))/86400000)};
    var iso=function(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)};
    function read(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
    function items(){return read('nc_inventory_items').filter(function(i){return i&&i.code}).sort(function(a,b){return String(a.desc||'').localeCompare(String(b.desc||''),undefined,{numeric:true,sensitivity:'base'})})}
    function unitCost(i){return +(i.avgCost||i.cost||0)}
    function search(){return $r('irQ').value.trim().toLowerCase()}
    function matches(q,parts){return !q||parts.join(' ').toLowerCase().indexOf(q)>-1}

    /* one pass over the journals: stock on hand, batches, last sale and last movement for each item */
    function stockMap(){
      var M={};
      read('nc_inventory_journals').forEach(function(j){
        if(!j.batched||!j.code)return;
        var s=M[j.code]||(M[j.code]={qty:0,bat:{},lastSale:'',lastMove:''});
        var q=(+j.qty||0)*(j.io==='OUT'?-1:1),d=String(j.date||'');
        s.qty+=q;
        var key=(j.batch||'')+'|'+(j.expiry||''),b=s.bat[key]||(s.bat[key]={batch:j.batch||'',expiry:j.expiry||'',qty:0});
        b.qty+=q;
        if(d>s.lastMove)s.lastMove=d;
        if(j.io==='OUT'&&(j.desc==='CASH INV'||j.desc==='SALES INV')&&d>s.lastSale)s.lastSale=d;
      });
      return M;
    }

    function priceRows(){
      var st=$r('irStatus').value,q=search();
      return items().filter(function(i){
        if(st==='active'&&i.blk)return false;
        if(st==='blocked'&&!i.blk)return false;
        return matches(q,[i.code,i.desc,i.sub]);
      }).map(function(i){return {code:i.code,name:i.desc||'',pk:i.unit,wsale:window.ncWsale(i),min:i.minP,vat:i.tax}});
    }

    function expiryRows(){
      var within=$r('irWithin').value,q=search(),today=window.ncLedger.today(),M=stockMap(),out=[],cut=null;
      if(within!=='all'&&within!=='expired'){var t=new Date();cut=iso(new Date(t.getFullYear(),t.getMonth()+(+within)+1,0))}
      items().forEach(function(i){
        var s=M[i.code];if(!s)return;
        Object.keys(s.bat).forEach(function(k){
          var b=s.bat[k];
          if(!(b.qty>0)||!b.expiry)return;
          var end=window.ncLedger.lastDay(b.expiry);if(!end)return;
          if(within==='expired'&&end>=today)return;
          if(cut&&end>cut)return;
          if(!matches(q,[i.code,i.desc,i.sub,b.batch]))return;
          out.push({code:i.code,name:i.desc||'',batch:b.batch,expiry:b.expiry,end:end,days:daysBetween(today,end),qty:b.qty,value:b.qty*unitCost(i)});
        });
      });
      return out.sort(function(a,b){return a.end<b.end?-1:a.end>b.end?1:(a.name<b.name?-1:a.name>b.name?1:0)});
    }

    function deadRows(){
      var days=+$r('irDays').value||90,q=search(),today=window.ncLedger.today(),M=stockMap(),out=[];
      var t=new Date(),cutoff=iso(new Date(t.getFullYear(),t.getMonth(),t.getDate()-days));
      items().forEach(function(i){
        var s=M[i.code];if(!s||!(s.qty>0))return;
        if(s.lastSale&&s.lastSale>=cutoff)return;
        if(!matches(q,[i.code,i.desc,i.sub]))return;
        out.push({code:i.code,name:i.desc||'',pk:i.unit,qty:s.qty,value:s.qty*unitCost(i),lastSale:s.lastSale,days:s.lastSale?daysBetween(s.lastSale,today):null,lastMove:s.lastMove});
      });
      return out.sort(function(a,b){return b.value-a.value});
    }

    var KINDS={
      price:{
        file:'price-list',
        cols:[['ItemCode'],['Item Name'],['PkSz',1],['WsalePrc',1],['MinPrice',1],['VAT']],
        rows:priceRows,
        cells:function(r){return [[r.code],[r.name],[r.pk,1],[money(r.wsale),1],[money(r.min),1],[r.vat]]},
        summary:function(list){return list.length+' items'},
        empty:'No items match the search or status.'
      },
      expiry:{
        file:'stock-to-expiry',
        cols:[['ItemCode'],['Item Name'],['Batch'],['Expiry'],['Status'],['Qty',1],['Value at cost',1]],
        rows:expiryRows,
        cells:function(r){return [[r.code],[r.name],[r.batch||'-'],[window.ncLedger.showExpiry(r.expiry)],[r.days<0?'Expired':r.days+' days left'],[qty(r.qty),1],[money(r.value),1]]},
        summary:function(list){var q=0,v=0;list.forEach(function(r){q+=r.qty;v+=r.value});return list.length+' batches · '+qty(q)+' units · value KSh '+money(v)},
        empty:'No batches expire in this window.'
      },
      dead:{
        file:'dead-stock',
        cols:[['ItemCode'],['Item Name'],['PkSz',1],['On hand',1],['Value at cost',1],['Last sale'],['Days since sale',1],['Last movement']],
        rows:deadRows,
        cells:function(r){return [[r.code],[r.name],[r.pk,1],[qty(r.qty),1],[money(r.value),1],[r.lastSale?dmy(r.lastSale):'Never sold'],[r.lastSale?String(r.days):'-',1],[dmy(r.lastMove)]]},
        summary:function(list){var v=0;list.forEach(function(r){v+=r.value});return list.length+' items · value KSh '+money(v)},
        empty:'Every item with stock has sold within this period.'
      }
    };

    var kind='price',page=0,lastList=[];
    function setKind(k){document.querySelectorAll('#v-invrep .ir-f').forEach(function(l){l.style.display=l.getAttribute('data-ir')===k?'':'none'})}
    function render(){
      var K=KINDS[kind],list=K.rows();lastList=list;
      var n=+$r('irRows').value||20,pages=Math.max(1,Math.ceil(list.length/n));
      if(page>pages-1)page=pages-1;
      if(page<0)page=0;
      var slice=list.slice(page*n,page*n+n);
      var head="<thead><tr>"+K.cols.map(function(c){return "<th"+(c[1]?" class='r'":'')+">"+c[0]+"</th>"}).join('')+"</tr></thead>";
      var body=slice.map(function(r){return "<tr>"+K.cells(r).map(function(c){return "<td"+(c[1]?" class='r'":'')+">"+esc(c[0])+"</td>"}).join('')+"</tr>"}).join('');
      $r('irt').innerHTML=head+"<tbody>"+(body||"<tr><td colspan='"+K.cols.length+"' class='empty'>"+K.empty+"</td></tr>")+"</tbody>";
      var from=list.length?page*n+1:0,to=Math.min(page*n+n,list.length);
      $r('irRange').textContent=from+'-'+to+' of '+list.length;
      $r('irSum').textContent=K.summary(list);
      $r('irPrev').disabled=page===0;$r('irNext').disabled=page>=pages-1;
    }

    $r('irKind').onchange=function(){kind=this.value;page=0;setKind(kind);render()};
    $r('irQ').oninput=function(){page=0;render()};
    $r('irQx').onclick=function(){$r('irQ').value='';page=0;render();$r('irQ').focus()};
    ['irStatus','irWithin','irDays','irRows'].forEach(function(id){$r(id).onchange=function(){page=0;render()}});
    $r('irPrev').onclick=function(){page--;render()};
    $r('irNext').onclick=function(){page++;render()};
    $r('irExcel').onclick=function(){
      var K=KINDS[kind];
      var lines=[K.cols.map(function(c){return c[0]})].concat(lastList.map(function(r){return K.cells(r).map(function(c){return c[0]})}));
      var csv=lines.map(function(l){return l.map(function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'}).join(',')}).join('\r\n');
      var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=K.file+'.csv';
      document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},0);
    };
    $r('irPdf').onclick=function(){
      window.ncAsk({title:'Which price are you sending?',text:'The PDF lists the items on this screen with the price you choose.',options:[{label:'Cancel',value:null},{label:'Minimum price',value:'min'},{label:'Wholesale price',value:'wsale',primary:true}]}).then(function(which){
        if(!which)return;
        var rows=priceRows().map(function(r){return {code:r.code,name:r.name,pk:r.pk,price:which==='min'?r.min:r.wsale,vat:r.vat}});
        return window.ncPriceListPdf(rows,which==='min'?'Minimum Price':'Wholesale Price').then(function(bytes){
          var url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
          var a=document.createElement('a');a.href=url;a.download=which==='min'?'price-list-minimum.pdf':'price-list-wholesale.pdf';
          document.body.appendChild(a);a.click();
          setTimeout(function(){URL.revokeObjectURL(url);a.remove()},1500);
        });
      }).catch(function(e){$r('irSum').textContent='Could not create the PDF: '+(e&&e.message?e.message:e)});
    };
    document.addEventListener('nc-items-changed',function(){if(!$r('v-invrep').hidden)render()});
    window.irOpen=function(){page=0;setKind(kind);render()};
    setKind(kind);
  })();

  /* ---------- Inventory Journals (stock in / out adjustments) ---------- */
  (function inventoryJournals(){
    var $j=function(id){return document.getElementById(id)};
    var KEY='nc_inventory_journals';
    function load(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
    function save(){try{localStorage.setItem(KEY,JSON.stringify(rows))}catch(e){}}
    var esc=function(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    var money=function(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    var dm=function(d){var t=String(d||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:d};
    var todayISO=function(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)};
    var userName=function(){var u=document.getElementById('uname');return (u&&u.textContent.trim())||'USER'};
    var invItems=function(){return load('nc_inventory_items').filter(function(i){return !i.blk}).sort(function(a,b){return String(a.code).localeCompare(String(b.code))})};
    /* Sample journals from the reference screen (posted, so they show the green Batched dot and stay locked) */
    var SAMPLE=[
      {no:'873',date:'2026-11-17',code:'E11369',name:'ERACEF 1G INJ',desc:'ADJ',ref:'',io:'IN',qty:100,pw:'W',ucost:120,total:12000,user:'Moses_orege',batched:1,branch:'MAIN'},
      {no:'874',date:'2026-11-17',code:'C10944',name:'CALPOL INFANT SUSP 60ML',desc:'ADJ',ref:'',io:'IN',qty:12,pw:'W',ucost:218.5,total:2622,user:'Moses_orege',batched:1,branch:'MAIN'}
    ];
    var rows=load(KEY);
    if(localStorage.getItem(KEY)===null){rows=SAMPLE.slice();save()}
    var picked={},sel=null,editing=null,curCost=0;

    function nextNo(){var m=0;rows.forEach(function(r){var n=parseInt(r.no,10);if(n>m)m=n});return String(m+1)}
    /* Rows written by receipts, sales, credit notes and goods returned are stock movements, not journal adjustments; they stay in the store and in Stock Movement. */
    var DOC_DESC=['PURCHASE','CASH INV','SALES INV','CREDIT NOTE','GOODS RETURNED'];
    function isDoc(r){return !r.adj&&DOC_DESC.indexOf(String(r.desc||'').toUpperCase())>-1}
    function filtered(){
      var f=$j('ijFrom').value,t=$j('ijTo').value,s=$j('ijQ').value.trim().toLowerCase();
      return rows.filter(function(r){
        if(isDoc(r))return false;
        if(f&&r.date<f)return false;if(t&&r.date>t)return false;
        return !s||[r.no,r.code,r.name,r.desc,r.ref,r.user,r.batch||'',dm(r.date)].join(' ').toLowerCase().indexOf(s)>-1;
      }).sort(function(a,b){return String(b.date).localeCompare(String(a.date))||String(b.no).localeCompare(String(a.no),undefined,{numeric:true})});
    }
    function picks(){
      var out=Object.keys(picked).map(function(no){return rows.filter(function(r){return r.no===no})[0]}).filter(Boolean);
      if(!out.length&&sel){var r=rows.filter(function(x){return x.no===sel})[0];if(r)out.push(r)}
      return out;
    }
    function msg(t,isErr){var m=$j('ijMsg');m.textContent=t;m.style.color=isErr?'#e0323c':'';clearTimeout(msg.t);msg.t=setTimeout(function(){m.textContent=''},4000)}

    function render(){
      var list=filtered(),cols=['Date','DocNum','ItemCode','ItemName','Description','Batch','Expiry','I/O','Qty','P/W','Cost','UserName','Batched','Branch'],right={Qty:1,Cost:1};
      var head="<thead><tr><th><input type='checkbox' id='ijAll' aria-label='Select all journals'></th>"+cols.map(function(c){return "<th"+(right[c]?" class='r'":'')+">"+c+"</th>"}).join('')+"</tr></thead>";
      var body=list.map(function(r){
        return "<tr data-no='"+esc(r.no)+"'"+(sel===r.no?" class='sel'":'')+"><td><input type='checkbox' class='ijpick' data-no='"+esc(r.no)+"'"+(picked[r.no]?' checked':'')+" aria-label='Select journal "+esc(r.no)+"'></td>"+
          "<td>"+dm(r.date)+"</td><td>"+esc(r.no)+"</td><td>"+esc(r.code)+"</td><td>"+esc(r.name)+"</td><td>"+esc(r.desc)+"</td><td>"+esc(r.batch||'—')+"</td><td>"+esc(window.ncLedger.showExpiry(r.expiry)||'—')+"</td><td>"+esc(r.io)+"</td>"+
          "<td class='r'>"+esc(r.pw==='P'?Number(r.qty).toLocaleString('en-US'):window.ncPcsTextK(window.ncPackOf(r.code),r.qty))+"</td><td>"+esc(r.pw)+"</td><td class='r'>"+money(r.total)+"</td><td>"+esc(r.user)+"</td>"+
          "<td><span class='bch"+(r.batched?'':' off')+"' title='"+(r.batched?'Posted':'Not posted')+"'></span></td><td>"+esc(r.branch)+"</td></tr>";
      }).join('');
      var emptyTxt=rows.some(function(r){return !isDoc(r)})?'No journals match the current search or dates.':'No records to display';
      $j('ij').innerHTML=head+"<tbody>"+(body||"<tr><td colspan='15' class='empty'>"+emptyTxt+"</td></tr>")+"</tbody>";
      $j('ijCount').textContent=list.length+(list.length===1?' journal':' journals');
      var all=$j('ijAll');if(all)all.checked=list.length>0&&list.every(function(r){return picked[r.no]});
    }
    $j('ij').onclick=function(e){
      if(e.target.closest('input'))return;
      var tr=e.target.closest('tr[data-no]');if(!tr)return;
      sel=tr.dataset.no;picked={};picked[sel]=1;render();
    };
    $j('ij').onchange=function(e){
      var t=e.target;
      if(t.id==='ijAll'){filtered().forEach(function(r){if(t.checked)picked[r.no]=1;else delete picked[r.no]})}
      else if(t.classList.contains('ijpick')){if(t.checked)picked[t.dataset.no]=1;else delete picked[t.dataset.no]}
      else return;
      render();
    };

    /* List buttons */
    $j('ijNew').onclick=function(){openForm(null)};
    $j('ijEdit').onclick=function(){
      var p=picks();if(!p.length){msg('Select a journal to edit first.',true);return}
      if(p[0].batched){msg('Posted journals are locked.',true);return}
      openForm(p[0].no);
    };
    $j('ijDel').onclick=function(){
      var p=picks();if(!p.length){msg('Select a journal to delete first.',true);return}
      var del=p.filter(function(r){return !r.batched}),kept=p.length-del.length;
      if(!del.length){msg('Posted journals cannot be deleted.',true);return}
      ncConfirmDelete('Are you sure you want to delete '+del.length+' journal(s)? This action cannot be undone.',function(){
      var gone={};del.forEach(function(r){gone[r.no]=1});
      rows=rows.filter(function(r){return !gone[r.no]});
      picked={};sel=null;save();render();
      msg(kept?del.length+' deleted. '+kept+' posted journal(s) were kept.':del.length+' deleted.');});
    };
    /* Runs the posted order against the batches: every removal must still fit the stock in its batch. Returns the first problem, or ''. */
    function postCheck(list){
      var left={},loaded={},bad='';
      list.forEach(function(r){
        if(bad)return;
        if(!loaded[r.code]){loaded[r.code]=1;window.ncLedger.batches(r.code).forEach(function(b){left[r.code+'\u0001'+bkey(b)]=b.qty})}
        var k=r.code+'\u0001'+(r.batch||'')+'|'+(r.expiry||''),have=+left[k]||0,q=+r.qty||0;
        if(r.io==='OUT'){if(have<q)bad='Journal '+r.no+' needs '+q+' from batch '+(r.batch||'(no batch)')+', but only '+have+' is left. Nothing was posted.';else left[k]=have-q}
        else left[k]=have+q;
      });
      return bad;
    }
    $j('ijPost').onclick=function(){
      var p=picks().filter(function(r){return !r.batched});
      if(!p.length){msg('Select an unposted journal to post.',true);return}
      p.sort(function(a,b){return String(a.date).localeCompare(String(b.date))||String(a.no).localeCompare(String(b.no),undefined,{numeric:true})});
      var bad=postCheck(p);
      if(bad){msg(bad,true);return}
      ncVerify(function(){
        /* Checked again, because stock may have moved while the password was being checked. */
        var late=postCheck(p);
        if(late){msg(late,true);return}
        p.forEach(function(r){
          /* An excess receipt is costed like a purchase: the cost is worked out from the stock held before this journal. */
          if(r.io==='IN')window.ncReceiveCosts(window.ncCostOnReceipt([{code:r.code,qty:+r.qty||0,unit:+r.ucost||0}]));
          r.batched=1;save();
        });
        render();msg('Posted '+p.length+' journal(s).');
      },'post '+p.length+' journal(s)');
    };
    $j('ijFilter').onclick=function(){var opening=$j('ijFilt').hidden;$j('ijFilt').hidden=!opening;if(!opening){$j('ijFrom').value='';$j('ijTo').value='';render()}};
    ['ijFrom','ijTo','ijQ'].forEach(function(id){$j(id).oninput=render;$j(id).onchange=render});
    $j('ijQx').onclick=function(){$j('ijQ').value='';render()};
    $j('ijExport').onclick=function(){
      var head=['Date','DocNum','ItemCode','ItemName','Description','Batch','Expiry','I/O','Qty','P/W','Unit Cost','Cost','UserName','Batched','Branch'];
      var lines=[head].concat(filtered().map(function(r){return [dm(r.date),r.no,r.code,r.name,r.desc,r.batch||'',window.ncLedger.showExpiry(r.expiry),r.io,r.qty,r.pw,r.ucost,r.total,r.user,r.batched?'Yes':'No',r.branch]}));
      var csv=lines.map(function(l){return l.map(function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'}).join(',')}).join('\r\n');
      var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='inventory-journals.csv';
      document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},0);
      msg('Exported '+(lines.length-1)+' journal(s).');
    };

    /* New / edit form. Two adjustments: remove expired stock (OUT, from the batch picked) or receive excess stock (IN, with batch, expiry and unit cost). */
    /* Item picker: type a code, name or bar code; the matches are listed and one is chosen by click or Enter. */
    function itemHits(q){
      var t=String(q||'').trim().toLowerCase();
      return invItems().filter(function(i){return (String(i.code)+' '+String(i.desc||i.name||'')+' '+String(i.bar||'')).toLowerCase().indexOf(t)>-1}).slice(0,8);
    }
    function pickItem(code){
      var it=invItems().filter(function(i){return i.code===code})[0];
      $j('ijItem').value=code||'';
      $j('ijItemSearch').value=it?(it.code+' - '+(it.desc||'')):'';
      $j('ijItemSug').hidden=true;
    }
    function fillItems(code){pickItem(code||'')}
    var batchOpts=[];
    function isOut(){return $j('ijAdj').value==='EXPIRED'}
    function avgOf(it){return it?Number(it.avgCost||it.cost||0):0}
    function bkey(b){return (b.batch||'')+'|'+(b.expiry||'')}
    function calcTotal(){$j('ijTotal').value=money((Number($j('ijQty').value)||0)*curCost*window.ncPcsPer($j('ijItem').value,$j('ijPW').value))}
    /* The batches of the item that still hold stock. Expired batches stay in the list, because an expired batch is what gets removed. */
    function fillBatches(prefKey){
      var code=$j('ijItem').value,day=window.ncLedger.today();
      batchOpts=code?window.ncLedger.batches(code).filter(function(b){return b.qty>0||(prefKey&&bkey(b)===prefKey)}):[];
      $j('ijBatchSel').innerHTML=batchOpts.length?batchOpts.map(function(b,k){
        return "<option value='"+k+"'>"+esc(b.batch||'(no batch)')+' &middot; exp '+esc(window.ncLedger.showExpiry(b.expiry)||'none')+' &middot; '+esc(b.qty)+' left'+(window.ncLedger.usable(b,day)?'':' &middot; EXPIRED')+'</option>';
      }).join(''):"<option value=''>No stock in any batch</option>";
      if(prefKey){var at=batchOpts.map(bkey).indexOf(prefKey);if(at>-1)$j('ijBatchSel').value=String(at)}
    }
    function applyAdj(){
      var out=isOut();
      $j('ijBatchOutWrap').hidden=!out;$j('ijBatchInWrap').hidden=out;$j('ijExpInWrap').hidden=out;
      $j('ijCost').readOnly=out;
    }
    function showCost(){$j('ijCost').value=isOut()?money(curCost):String(Math.round(curCost*10000)/10000)}
    /* Removal is valued at the average cost; an excess receipt keeps the cost typed for it. */
    function syncItem(keepCost,prefKey){
      var code=$j('ijItem').value,it=invItems().filter(function(i){return i.code===code})[0];
      if(!keepCost||isOut())curCost=avgOf(it);
      $j('ijUnit').textContent=it&&it.unit!=null&&it.unit!==''?'pack '+it.unit:'';
      fillBatches(keepCost?prefKey:null);
      showCost();calcTotal();
    }
    function openForm(no){
      editing=no;var r=no?rows.filter(function(x){return x.no===no})[0]:null;
      $j('ijAdj').value=r?(r.adj||(r.io==='OUT'?'EXPIRED':'EXCESS')):'EXPIRED';
      applyAdj();
      fillItems(r?r.code:'');
      $j('ijDate').value=r?r.date:todayISO();
      $j('ijRef').value=r?(r.ref||''):'';
      $j('ijDesc').value=r?String(r.desc||'').replace(/^(EXPIRED REMOVAL|EXCESS RECEIPT)( - )?/,''):'';
      $j('ijBatchIn').value=r?(r.batch||''):'';
      $j('ijExpIn').value=r?window.ncLedger.showExpiry(r.expiry):'';
      $j('ijQty').value=r?r.qty:1;
      $j('ijPW').value=r?r.pw:'W';
      curCost=r?Number(r.ucost||0):0;
      $j('ijNo').textContent=r?r.no:nextNo();
      $j('ijUser').textContent=r?r.user:userName();
      $j('ijFormErr').textContent='';
      syncItem(!!r,r?(r.batch||'')+'|'+(r.expiry||''):'');
      $j('ijList').hidden=true;$j('ijForm').hidden=false;
    }
    function closeForm(){editing=null;$j('ijForm').hidden=true;$j('ijList').hidden=false}
    $j('ijItemSearch').oninput=function(){
      $j('ijItem').value='';$j('ijFormErr').textContent='';syncItem(false);
      var q=this.value.trim(),box=$j('ijItemSug');
      if(!q){box.hidden=true;box.innerHTML='';return}
      var m=itemHits(q);
      box.innerHTML=m.length?window.ncItemTable(m.map(function(i,k){return window.ncItemRow(i,k)}),'data-ij-code'):"<p style='padding:10px;color:var(--muted)'>No item matches.</p>";
      box.hidden=false;
    };
    $j('ijItemSug').onclick=function(e){
      var b=e.target.closest('[data-ij-code]');if(!b)return;
      pickItem(b.dataset.ijCode);$j('ijFormErr').textContent='';syncItem(false);$j('ijQty').focus();$j('ijQty').select();
    };
    $j('ijItemSearch').onkeydown=function(e){
      if(e.key==='Escape'){$j('ijItemSug').hidden=true;return}
      if(e.key==='Enter'&&!$j('ijItemSug').hidden){e.preventDefault();var b=$j('ijItemSug').querySelector('[data-ij-code]');if(b)b.click()}
    };
    document.addEventListener('click',function(e){if(!e.target.closest('#ijItemSearch,#ijItemSug'))$j('ijItemSug').hidden=true});
    $j('ijQty').oninput=calcTotal;
    $j('ijAdj').onchange=function(){
      var it=invItems().filter(function(i){return i.code===$j('ijItem').value})[0];
      if(isOut())curCost=avgOf(it);
      applyAdj();$j('ijFormErr').textContent='';showCost();calcTotal();
    };
    $j('ijCost').oninput=function(){curCost=parseFloat(String(this.value).replace(/,/g,''))||0;calcTotal()};
    $j('ijClose').onclick=closeForm;
    $j('ijCancel').onclick=closeForm;
    $j('ijFormEl').onsubmit=function(e){
      e.preventDefault();
      var date=$j('ijDate').value,code=$j('ijItem').value,qty=Number($j('ijQty').value),out=isOut();
      var it=invItems().filter(function(i){return i.code===code})[0];
      var old=editing?rows.filter(function(x){return x.no===editing})[0]:null;
      var batch='',expiry='',err='';
      if(!date)err='Choose a journal date.';
      else if(!code)err='Choose an item.';
      else if(!(qty>0))err='Quantity must be more than zero.';
      else if(out){
        var b=batchOpts[Number($j('ijBatchSel').value)];
        if(!b)err='Choose the batch to remove. Expired batches are listed too.';
        else if(qty*window.ncPcsPer(code,$j('ijPW').value)>b.qty)err='Only '+window.ncPcsText(code,b.qty)+' left in batch '+(b.batch||'(no batch)')+'.';
        else{batch=b.batch||'';expiry=b.expiry||''}
      }else{
        batch=$j('ijBatchIn').value.trim();
        expiry=window.ncLedger.parseExpiry($j('ijExpIn').value)||'';
        if(!batch)err='Enter the batch number of the excess stock.';
        else if(!expiry)err='Expiry must be a month, for example 01/2028.';
        else if(!(curCost>=0))err='Enter a valid unit cost.';
      }
      if(err){$j('ijFormErr').textContent=err;return}
      var unit=out?avgOf(it):Math.round(curCost*10000)/10000;
      var pcs=window.ncRound4(qty*window.ncPcsPer(code,$j('ijPW').value));
      var note=$j('ijDesc').value.trim();
      var rec={no:editing||nextNo(),date:date,code:code,name:it?it.desc:'',desc:(out?'EXPIRED REMOVAL':'EXCESS RECEIPT')+(note?' - '+note:''),ref:$j('ijRef').value.trim(),
        io:out?'OUT':'IN',adj:out?'EXPIRED':'EXCESS',batch:batch,expiry:expiry,qty:pcs,pw:$j('ijPW').value,ucost:unit,total:Math.round(pcs*unit*100)/100,
        user:old?old.user:userName(),batched:old?old.batched:0,branch:'MAIN'};
      if(old)rows[rows.indexOf(old)]=rec;else rows.push(rec);
      save();sel=rec.no;picked={};picked[rec.no]=1;closeForm();render();
      msg(old?'Journal '+rec.no+' updated.':'Journal '+rec.no+' created.');
    };

    window.ijOpen=function(){rows=load(KEY);closeForm();render()};
    render();
  })();

  /* ---------- Supplier Purchase ---------- */
  (function supplierPurchase(){
    var $s=function(id){return document.getElementById(id)};
    var counties=['Baringo','Bomet','Bungoma','Busia','Elgeyo-Marakwet','Embu','Garissa','Homa Bay','Isiolo','Kajiado','Kakamega','Kericho','Kiambu','Kilifi','Kirinyaga','Kisii','Kisumu','Kitui','Kwale','Laikipia','Lamu','Machakos','Makueni','Mandera','Marsabit','Meru','Migori','Mombasa','Murang’a','Nairobi','Nakuru','Nandi','Narok','Nyamira','Nyandarua','Nyeri','Samburu','Siaya','Taita-Taveta','Tana River','Tharaka-Nithi','Trans Nzoia','Turkana','Uasin Gishu','Vihiga','Wajir','West Pokot'];
    var data={
      'p-purchase-orders':{title:'Purchase Orders',heads:['Order No','Date','Supplier','Reference','Amount','Status']},
      'p-supplier-invoices':{title:'Supplier Invoices',heads:['Invoice No','Date','Supplier','Reference','Amount','Status']},
      'p-goods-returned':{title:'Goods Returned',heads:['Return No','Date','Supplier','Invoice No','Reason','Amount','Status']},
      'p-supplier-journals':{title:'Supplier Journals',heads:['Entry No','Date','Supplier','Description','Reference','Debit','Credit']},
      'p-supplier-ageing':{title:'Supplier Ageing',heads:['Supplier ID','Supplier Name','Current','1-30 Days','31-60 Days','61-90 Days','90+ Days','Balance']},
      'p-supplier-statements':{title:'Supplier Statements',heads:['Date','Supplier','Reference','Description','Debit','Credit','Balance']},
      'p-supplier-inquiries':{title:'Supplier Inquiries',heads:['Inquiry No','Date','Supplier','Subject','Requested By','Status']},
      'p-purchases-reports':{title:'Purchases Reports',heads:['Report','Period','Supplier','Purchases','Returns','Net Purchases']}
    };
    function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    var SEED=[{"id": "SUP0025", "name": "ABC PHARMACY LMTD", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0038", "name": "ACOL PHARMA", "category": "Trade Creditors", "email": "", "phone": "254718924974", "country": "Kenya", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 139819.81, "blocked": false, "pin": ""}, {"id": "SUP0022", "name": "AMILAX PHARMA", "category": "Trade Creditors", "email": "", "phone": "254790540857", "country": "Kenya", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0027", "name": "ANMED SOLUTIONS", "category": "Trade Creditors", "email": "", "phone": "254712978565", "country": "Kenya", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 517950, "blocked": false, "pin": ""}, {"id": "SUP0028", "name": "AR PHARMACEUTICAL LIMITED", "category": "Trade Creditors", "email": "", "phone": "254791470758", "country": "Kenya", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0003", "name": "BIOBASE PHARMA LTD", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0060", "name": "BIODEAL LOBORATORIES LTD", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 300000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0001", "name": "MED-AFRO SUPPLIES LIMITED", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 100000000, "balance": 4283023.82, "blocked": false, "pin": ""}, {"id": "SUP0032", "name": "BIOPHARMA LIMITED", "category": "Trade Creditors", "email": "", "phone": "25417768794", "country": "Kenya", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 280199.25, "blocked": false, "pin": ""}, {"id": "SUP0023", "name": "BIOPHASE LIMITED", "category": "Trade Creditors", "email": "", "phone": "254718816219", "country": "Kenya", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0004", "name": "CASH SUPPLIER", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 100000000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0048", "name": "CITY LINK PHARMA LTD", "category": "Trade Creditors", "email": "", "phone": "254711322801", "country": "Kenya", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0011", "name": "COMET HEALTHCARE LTD", "category": "Trade Creditors", "email": "", "phone": "254725519844", "country": "Kenya", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 113080, "blocked": false, "pin": ""}, {"id": "SUP0067", "name": "CROWN HEALTHCARE", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0083", "name": "DANNES PHARMACY LIMITED", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 100000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0055", "name": "DAWA LIMITED", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0058", "name": "DUOLIFE PHAMACEUTICAL LTD", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "MOMBASA", "currency": "Kshs", "credit": 100000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0046", "name": "EASTLEIGH PHARMACEUTICAL CO. LTD", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 0, "blocked": false, "pin": ""}, {"id": "SUP0005", "name": "ELDOHOSP PHARMACEUTICALS LTD", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 10000000, "balance": 305722.3, "blocked": false, "pin": ""}, {"id": "SUP0073", "name": "EUROPA HEALTHCARE LTD", "category": "Trade Creditors", "email": "", "phone": "", "country": "", "town": "NAIROBI", "currency": "Kshs", "credit": 1000000, "balance": 0, "blocked": false, "pin": ""}];
    var CATS=['Trade Creditors','Other Creditors','Cash Supplier'];
    var list=null;try{list=JSON.parse(localStorage.getItem('nc_suppliers_v2'))}catch(e){}
    if(!Array.isArray(list))list=SEED.slice();
    function save(){try{localStorage.setItem('nc_suppliers_v2',JSON.stringify(list))}catch(e){}}
    window.ncSuppliers=function(){return list};
    function actualBalS(c){return window.ncActualBalance?window.ncActualBalance(false,c.id):Number(c.balance||0)}
    window.ncSuppliersOpen=function(){renderSuppliers()};
    var sel={},page=0,delArm=0,delT=null,mT=null,editing=null;
    var fm=function(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
    var selKeys=function(){return Object.keys(sel).filter(function(k){return sel[k]})};
    var byId=function(id){return list.filter(function(c){return c.id===id})[0]};
    function note(t){$s('sMsg').textContent=t;clearTimeout(mT);mT=setTimeout(function(){$s('sMsg').textContent=''},4000)}
    function resetDel(){delArm=0;$s('sDel').textContent='Delete'}
    function genId(){var mx=0;list.forEach(function(c){var t=/^SUP([0-9]+)$/.exec(c.id);if(t&&+t[1]>mx)mx=+t[1]});return 'SUP'+('0000'+(mx+1)).slice(-4)}
    function opts(id,arr,all){$s(id).innerHTML=(all?"<option value=''>"+all+"</option>":'')+arr.map(function(x){return '<option>'+x+'</option>'}).join('')}
    opts('sFCat',CATS,'All categories');opts('sCat',CATS);
    function view(){var q=$s('sq').value.trim().toLowerCase(),b=$s('sFCat').value;return list.filter(function(c){return (!b||c.category===b)&&(!q||[c.id,c.name,c.phone,c.email,c.town,c.category].join(' ').toLowerCase().indexOf(q)>-1)}).sort(function(x,y){return x.name.localeCompare(y.name)})}
    var HEAD=['SupplierID','SupplierName','Category','Email','Phone','Country','Town','Currency','CreditLimit','Balance','Blocked'];
    function renderSuppliers(){
      var l=view(),n=+$s('sRows').value,pages=Math.max(1,Math.ceil(l.length/n));if(page>=pages)page=pages-1;
      var from=page*n,rows=l.slice(from,from+n),all=rows.length>0&&rows.every(function(c){return sel[c.id]});
      $s('sCount').innerHTML='<b>'+rows.length+'</b> suppliers displayed out of <b>'+list.length+'</b> suppliers';
      $s('st').innerHTML="<thead><tr><th><input type='checkbox' id='sAllCb' aria-label='Select all on page' "+(all?'checked':'')+'></th>'+HEAD.map(function(h,i){return "<th class='"+(i===8||i===9?'r':'')+"'>"+h+'</th>'}).join('')+'</tr></thead><tbody>'+(rows.length?rows.map(function(c){return "<tr class='"+(sel[c.id]?'sel':'')+"' data-code='"+esc(c.id)+"'><td><input type='checkbox' data-sel='"+esc(c.id)+"' "+(sel[c.id]?'checked':'')+" aria-label='Select "+esc(c.id)+"'></td><td><button class='lk' data-edit='"+esc(c.id)+"'>"+esc(c.id)+'</button></td><td>'+esc(c.name)+'</td><td>'+esc(c.category)+'</td><td>'+esc(c.email)+'</td><td>'+esc(c.phone)+'</td><td>'+esc(c.country)+'</td><td>'+esc(c.town)+'</td><td>'+esc(c.currency)+"</td><td class='r'>"+fm(c.credit)+"</td><td class='r'>"+fm(actualBalS(c))+"</td><td><input type='checkbox' disabled "+(c.blocked?'checked':'')+" aria-label='Blocked'></td></tr>"}).join(''):"<tr><td class='empty' colspan='12'>No suppliers match your search.</td></tr>")+'</tbody>';
      $s('sRange').textContent=l.length?(from+1)+'-'+(from+rows.length)+' of '+l.length:'0-0 of 0';
      $s('sPrev').disabled=page===0;$s('sNext').disabled=page>=pages-1;
    }
    function openForm(id){var c=id?byId(id):null;editing=c?c.id:null;$s('sFt').textContent=c?'Edit supplier':'New supplier';
      $s('sName').value=c?c.name:'';$s('sId').value=c?c.id:genId();$s('sPhone').value=c?c.phone:'254';$s('sEmail').value=c?c.email:'';$s('sCountry').value=c?c.country:'Kenya';$s('sTown').value=c?c.town:'NAIROBI';
      $s('sCat').value=c?c.category:CATS[0];$s('sCur').value=c?c.currency:'Kshs';$s('sLimit').value=c?c.credit:'';$s('sBal').value=c?fm(c.balance):'0.00';$s('sPin').value=c?c.pin:'';
      $s('sErr').textContent='';$s('sModal').hidden=false;$s('sName').focus()}
    function setBlk(v){var k=selKeys();if(!k.length){note('Select the suppliers first.');return}list.forEach(function(c){if(sel[c.id])c.blocked=!!v});save();renderSuppliers();note(k.length+' supplier(s) '+(v?'blocked':'unblocked')+'.')}
    $s('st').onchange=function(e){var t=e.target;if(t.id==='sAllCb'){var n=+$s('sRows').value;view().slice(page*n,page*n+n).forEach(function(c){sel[c.id]=t.checked?1:0})}else if(t.dataset.sel!==undefined){sel[t.dataset.sel]=t.checked?1:0}renderSuppliers()};
    $s('st').onclick=function(e){var b=e.target.closest('[data-edit]');if(b){openForm(b.dataset.edit);return}if(e.target.closest('input,button'))return;var tr=e.target.closest('tbody tr[data-code]');if(!tr)return;var k=tr.dataset.code,only=sel[k]&&selKeys().length===1;sel={};if(!only)sel[k]=1;renderSuppliers()};
    $s('sq').oninput=function(){page=0;renderSuppliers()};
    $s('sqx').onclick=function(){$s('sq').value='';page=0;renderSuppliers();$s('sq').focus()};
    ['sFCat','sRows'].forEach(function(id){$s(id).onchange=function(){page=0;renderSuppliers()}});
    $s('sPrev').onclick=function(){page--;renderSuppliers()};$s('sNext').onclick=function(){page++;renderSuppliers()};
    $s('sFilter').onclick=function(){$s('sFilt').hidden=!$s('sFilt').hidden};
    $s('sNew').onclick=function(){openForm(null)};
    $s('sEdit').onclick=function(){var k=selKeys();if(k.length!==1){note('Select one supplier to edit.');return}openForm(k[0])};
    $s('sAct').onclick=function(e){e.stopPropagation();$s('sMenu').hidden=!$s('sMenu').hidden};
    $s('sBlk').onclick=function(){setBlk(1)};$s('sUnb').onclick=function(){setBlk(0)};
    document.addEventListener('click',function(){$s('sMenu').hidden=true});
    $s('sDel').onclick=function(){var k=selKeys();if(!k.length){note('Select the suppliers to delete first.');return}
      var busyS=k.filter(function(id){return window.ncHasActivity(false,id)});
      if(busyS.length){note(busyS.join(', ')+(busyS.length===1?' has':' have')+' transactions and cannot be deleted. Nothing was deleted.');return}
      ncConfirmDelete('Are you sure you want to delete '+k.length+' supplier(s)? This action cannot be undone.',function(){
      list=list.filter(function(c){return !sel[c.id]});sel={};save();resetDel();renderSuppliers();note(k.length+' supplier(s) deleted.')})};
    $s('sInq').onclick=function(){var k=selKeys();if(k.length!==1){note('Select one supplier for an inquiry.');return}
      var c=byId(k[0]),avail=c.credit-actualBalS(c);$s('sqT').textContent=c.name;
      var rows=[['Supplier ID',c.id],['Category',c.category],['Town',c.town||'-'],['Country',c.country||'-'],['Phone',c.phone||'-'],['Email',c.email||'-'],['PIN',c.pin||'-'],['Credit limit',c.currency+' '+fm(c.credit)],['Balance',c.currency+' '+fm(actualBalS(c))],['Available credit',c.currency+' '+fm(avail)],['Status',c.blocked?'Blocked':'Active']];
      $s('sqB').innerHTML='<dl class="qdl">'+rows.map(function(r){return '<dt>'+r[0]+'</dt><dd>'+esc(r[1])+'</dd>'}).join('')+'</dl>';$s('sInqM').hidden=false;$s('sqClose').focus()};
    var SUP_LISTING=[["ABACUS PHARMA AFRICA LTD","254020232223","NAIROBI","","","SUP0054"],["ABC PHARMACY LTD","25472508205","NAIROBI","","","SUP0031"],["ACE PHARMACEUTICALS LTD","254727738109","NAIROBI","info@acepharm.co.ke","","SUP0052"],["ADVANCED HEALTHCARE TECHNOLOGIES LTD","254706274488","NAIROBI","info@advancedhct.com","","SUP0011"],["ALLMED MEDICAL SUPPLIES","254721987707","NAIROBI","","","SUP0040"],["AMOUD DISTRIBUTORS LTD","254757370471","NAIROBI","","","SUP0110"],["APTUS PHARMA LTD","","NAIROBI","","","SUP0126"],["AR PHARMACEUTICALS LTD","254791470758","NAIROBI","account@ar-pharmaceutical.co.ke","","SUP0095"],["ASPIRA BIOHEALTH LLP","915555555","","","India","SUP0047"],["AUM PHARMACEUTICALS LTD","","NAIROBI","","","SUP0138"],["BELEA PHARMACY LTD","254766921092","NAIROBI","","","SUP0055"],["BEYOND HOSPITAL SUPPLIES LTD","254703177580","NAIROBI","","","SUP0066"],["BIOBASE GLOVES","254721177259","NAIROBI","","","SUP0071"],["BIODEAL LABORATORIES LTD","254720333829","NAIROBI","","","SUP0065"],["BIONICHE LIMITED","","CBD","","","SUP0161"],["BIOPHARMA LTD","254717768794","NAIROBI","","","SUP0046"],["BIOPHASE KENYA LTD","254718816219","NAIROBI","","","SUP0099"],["CAAV CARE PHARMACEUTICAL","","CBD","","","SUP0155"],["CASH SUPPLIER","254700000000","NAIROBI","","","SUP0019"],["CATALYST PHARMACEUTICALS LTD","","NAIROBI","","","SUP0159"],["CHENZEN GENERAL SUPPLIERS LTD","254722222222","NAIROBI","","","SUP0118"],["CHERATIMO CHEMIST LTD","254710830430","NAIROBI","","","SUP0079"],["CITYLINK PHARMA LTD","","NAIROBI","","","SUP0148"],["COMET","254725519844","NAIROBI","","","SUP0058"],["CROWN HEALTHCARE","254721200400","NAIROBI","info@crownkenya.com","","SUP0009"],["DANNES PHARMACY LTD","254712131887","NAIROBI","","","SUP0120"],["DANVANTRI ENTERPRISES","254000000000","NAIROBI","","","SUP0113"],["DARU SALAM PHARMA LTD","","NAIROBI","","","SUP0146"],["DAWA LIMITED","254208561554","NAIROBI","","","SUP0045"],["DAWAFLOW PHARMA LTD","254748606609","NAIROBI","","","SUP0114"],["DAWASAFE LIMITED","254725474335","NAIROBI","","","SUP0094"],["DELIX PHARMA","","NAIROBI","","","SUP0137"],["DINLAS PHARMA","25421406421","NAIROBI","","","SUP0044"],["DOORIS COMPANY LTD","","NAIROBI","","","SUP0145"],["DUOLIFE PHARMACEUTICALS LTD","254712345678","NAIROBI","","","SUP0102"],["EASTLEIGH PHARMACEUTICAL CO.LTD","254113835282","NAIROBI","","","SUP0032"],["ELDOHOSP PHARMACEUTICALS LTD","254723649988","NAIROBI","sales@epl.co.ke","","SUP0002"],["EQPAL LIMITED","","NAIROBI","","","SUP0132"],["FAHOLO CHEMICALS LIMITED","25470471649","NAIROBI","","","SUP0006"],["FINSBURY TRADING LIMITED","254734140303","NAIROBI","","","SUP0103"],["FOURENT KENYA LTD","","CBD","","","SUP0157"],["GALAXY PHARMACEUTICAL LTD","254722714617","NAIROBI","","","SUP0043"],["GENERICS AFRICA LIMITED","254712345567","NAIROBI","","","SUP0060"],["GERALD BICARBONATE","254712345678","NAIROBI","","","SUP0069"],["GLOBE PHARMACY LTD","","NAIROBI","","","SUP0160"],["GOLD TREE PHARMA LTD","254740812248","NAIROBI","","","SUP0030"],["GOODMAN AGENCIES LIMITED","254709865100","NAIROBI","","","SUP0072"],["GOODMED HEALTHCARE LIMITED","254712345678","NAIROBI","","","SUP0090"],["GOODSTRAIN PHARMA LTD","","NAIROBI","","","SUP0133"],["GREENLIFE PHARMA LTD","254708773205","NAIROBI","greenlifepharmaltd2@gmail.com","","SUP0075"],["HARLEYS LIMITED","254722202030","NAIROBI","","","SUP0029"],["HASSCON PHARMACEUTICALS K LTD","254722505612","NAIROBI","","","SUP0021"],["HEALTHY TOUCH PRODUCTS LTD","","NAIROBI","","","SUP0164"],["HIGHRIDGE PHARMACEUTICALS LTD","254724256865","NAIROBI","","","SUP0085"],["IMPACT CHEMICALS LIMITED","254722824725","NAIROBI","sales@impactchemicals.co.ke","","SUP0010"],["INSPIRE PHARMACEUTICALS LIMITED","254723456567","NAIROBI","","","SUP0013"],["ISMAEL DUNTOW","","NAIROBI","","","SUP0140"],["ISMAEL MEDICAL SUPPLIES LTD","254796","NAIROBI","","","SUP0037"],["ISOPHARMA","254745007583","NAIROBI","","","SUP0008"],["JANDIKA MEDICAL SUPPLY","254716502003","NAIROBI","Jameskariuki923@gmail.com","","SUP0121"],["JEMKAS PHARMA KENYA LTD","","NAIROBI","","","SUP0152"],["JITATMA PHARMA LIMITED","25443900770","NAIROBI","","","SUP0064"],["KAHCHEM PHARMA LIMITED","","NAIROBI","","","SUP0153"],["KEFFARR PHARMACEUTICALS","","CBD","","","SUP0129"],["KENTONS LIMITED","254773000000","MOMBASA","","","SUP0024"],["KING PLASTIC INDUSTRIES LTD","254799862433","NAIROBI","","","SUP0127"],["KISAO PHARMACY LTD","254722653974","MIGORI","","","SUP0117"],["KRISHNA CHEMIST LTD","254722366988","NAIROBI","KRISHNACHEMIST@GMAIL.COM","","SUP0104"],["LAB AND ALLIED LTD","254722406189","NAIROBI","","","SUP0089"],["LABOREX KENYA LIMITED","254206939000","NAIROBI","","","SUP0078"],["LANTA PHARMA","254707595136","NAIROBI","","","SUP0020"],["MADAWA PHARMACEUTICAL","254727738138","NAIROBI","Info@madawa.co.ke","","SUP0122"],["MAKKAH (K) PHARMA LTD","254725021914","GARISSA","makkahpharmacy@gmail.com","","SUP0003"],["MEDCURE HEALTHCARE LTD","254724672906","NAIROBI","","","SUP0025"],["MEDFRAZY HEALTHCARE LTD","254705677558","NAIROBI","","","SUP0098"],["MEDHUT LIMITED","254729661918","NAIROBI","","","SUP0105"],["MEDIGLOBE SOLUTIONS LTD","254722222222","NAIROBI","","","SUP0041"],["MEDINA REMEDIES LIMITED","254783633333","NAIROBI","","","SUP0015"],["MEDIO CARE","254740324066","NAIROBI","","","SUP0115"],["MEDIPAL MEDICAL SUPPLIES","25471234567","NAIROBI","","","SUP0076"],["MEDSERV AFRICA","254724040388","NAIROBI","","","SUP0017"],["MICRAJ HEALTHCARE","254722712864","NAIROBI","","","SUP0067"],["MSG MEDICA LTD","","CBD","","","SUP0167"],["NAIROBI PHARMACEUTICALS (KENYA) LTD","254712345678","NAIROBI","","","SUP0093"],["NATIONAL PHARMACY LTD","254731469419","CBD","","","SUP0036"],["NEEMA PHARMACY","","CBD","","","SUP0139"],["NEXTGEN PHARMACEUTICALS LTD","254791578060","NAIROBI","","","SUP0023"],["NILA PHARMACEUTICALS","254721427832","NAIROBI","nila@nilapharm.com","","SUP0004"],["NUTRIFACTOR KENYA","254712345678","NAIROBI","","","SUP0091"],["NUTRIFIX BEAUTY & WELLNESS LTD","","CBD","","","SUP0136"],["NYOBUNGA ENTERPRISES LTD","","NAIROBI","","","SUP0151"],["OFFICEMAX","","CBD","","","SUP0125"],["OPERA PHARMA (K) LTD","254726210907","NAIROBI","","","SUP0106"],["PEFRIC (E.A) LTD.","","CBD","","","SUP0124"],["PHARMA & ALLIED","254798674535","NAIROBI","info@pharmaalliedltd.com","","SUP0005"],["PHARMA SPECIALITIES LIMITED","254722206313","NAIROBI","","","SUP0092"],["PHARMACO HEALTHCARE LTD","","NAIROBI","","","SUP0144"],["PHARMASTORE HEALTHCARECARE LTD","254715056056","NAIROBI","","","SUP0087"],["PHILLIPS THERAPEUTICS LIMITED","","NAIROBI","","","SUP0143"],["PHILMED LTD","254714285993","NAIROBI","infophilmedltd@gmail.com","","SUP0007"],["PILL PACK HEALTHCARE","254720502502","NAIROBI","","","SUP0014"],["PRAYOSHA HEALTHCARE LTD","254722222222","NAIROBI","","","SUP0042"],["PRO-MED PHARMACEUTICALS","254722203400","NAIROBI","","","SUP0077"],["PRUNUS PHARMA","254700433752","NAIROBI","INFO@PRUNUSAFRICA.COM","","SUP0018"],["PSM PHARMACEUTICALS LTD","254721831421","NAIROBI","","","SUP0109"],["QUEST PHARMACEUTICALS LIMITED","254799848884","NAIROBI","","","SUP0063"],["RADIANCE PHARMACEUTICALS LTD","254711638779","NAIROBI","","","SUP0100"],["REDDYS PHARMA LTD","254781797777","NAIROBI","hr@reddyspharma.com,admin@reddyspharma.com","","SUP0068"],["REGAL","254722683974","NAIROBI","","","SUP0111"],["RIPPLE PHARMACEUTICALS LTD","254722627487","NAIROBI","info@ripplepharma.com","","SUP0088"],["SABION PHARMACEUTICALS LTD","254799916362","NAIROBI","info@sabionpharma.com","","SUP0097"],["SAI PHARMACEUTICALS KENYA LIMITED","","CBD","","","SUP0135"],["SAICARE ENTERPRISES LIMITED","254712345678","NAIROBI","","","SUP0081"],["SALAMA PHARMACEUTICALS LIMITED","","NAIROBI","","","SUP0142"],["SALVACARE BIOTECHNOLOGY VENTURES","","NAIROBI","","","SUP0156"],["SANO PHARMA LTD","254721676457","NAIROBI","","","SUP0057"],["SCORP MEDITECH LTD","254717565592","NAIROBI","","","SUP0083"],["SEHA PHARMA LTD","","NAIROBI","","","SUP0154"],["SETMAX LTD","254799250350","NAIROBI","","","SUP0128"],["SHAJ PHARMA LTD","254712824980","NAIROBI","","","SUP0028"],["SHALINA HEALTHCARE KENTA LTD","254777777777","NAIROBI","","","SUP0027"],["SHREE RAM OVERSEAS LTD","254708185931","NAIROBI","","","SUP0096"],["SIGNATURE HEALTHCARE LIMITED","254721678681","NAIROBI","","","SUP0084"],["SIMBA PHARMACEUTICALS LTD","254716639225","NAIROBI","","","SUP0022"],["SIYAT DAGLY","25471234567","NAIROBI","","","SUP0048"],["SKYHEALTHCARE LIMITED","254115979515","NAIROBI","","","SUP0101"],["SOFBEN PHARMACEUTICALS","254720287787","NAIROBI","","","SUP0062"],["SPARSH BIOTECH LTD","2547","NAIROBI","","","SUP0107"],["SPHINX PHARMACEUTICALS","254722565305","NAIROBI","","","SUP0033"],["SUN PHARMACEUTICALS","25471234567","NAIROBI","","","SUP0073"],["SUNPAR PHARMA LTD","254722206557","NAIROBI","","","SUP0038"],["SURGILINKS LTD","254700000000","CBD","","","SUP0123"],["SURGIPHARM","254722204707","NAIROBI","","","SUP0012"],["SYMBIO HEALTHCARE LIMITED","25417684669","NAIROBI","info@symbio.co.ke","","SUP0070"],["SYNER-MED PHARMACEUTICALS","25478688000","NAIROBI","","","SUP0039"],["TAHACARE PERK LTD","","NAIROBI","","","SUP0162"],["TAHRIR INDIA","254700000000","","","India","SUP0134"],["THERALIFE PHARMA LTD","","CBD","","","SUP0165"],["TOPSTONE PHARMA LIMITED","254745000000","NAIROBI","","","SUP0050"],["TRANSWIDE PHARMACEUTICALS LTD","254722553816","NAIROBI","","","SUP0082"],["TRIDEM PHARMA KENYA LTD","254700000000","NAIROBI","","","SUP0112"],["TRUPHARMA LIMITED","254777777777","NAIROBI","","","SUP0026"],["TWIN MEDEX LIMITED","254738102332","NAIROBI","","","SUP0061"],["UBUNTU LIFECARE SOLUTIONS","254757228280","NAIROBI","admin@ubuntulifecaresolutions.com","","SUP0141"],["UNISEL LIMITED","","NAIROBI","","","SUP0147"],["UNITED PHARMA","254719621910","NAIROBI","","","SUP0034"],["VELLEX SUPPLIERS","","NAIROBI","","","SUP0169"],["VETERAN PHARMACEUTICALS","25471234567","NAIROBI","","","SUP0051"],["VICTORIA HEALTHCARE LIMITED","254731603263","KISUMU","","","SUP0016"],["VINCARE CONSULTING LIITED","254115480532","NAIROBI","","","SUP0168"],["VINCENT","25471071872","NAIROBI","","","SUP0116"],["VIVA HEALTHCARE LTD","","CBD","","","SUP0158"],["VIYA HEALTHCARE","254701727174","NAIROBI","","","SUP0086"],["VOX DEI LABS","254722224454","NAIROBI","","","SUP0080"],["WALIZ PHARMACY LTD","254722987060","NAIROBI","","","SUP0049"],["WILKITSON PHARMA LTD","254705714976","NAIROBI","","","SUP0108"],["WILUX CHEMICALS LIMITED","254701123122","NAIROBI","","","SUP0059"],["WIN-PHARMA LTD","254722449999","NAIROBI","wp@winpharma.co.ke","","SUP0001"],["YASSIR PHARMACY","","NAIROBI","","","SUP0163"],["YUHAMO PHARMACY","254722434414","NAIROBI","","","SUP0053"],["ZADCHEM HEALTHCARE LIMITED","254713634868","NAIROBI","info@zadchem.health","","SUP0166"],["ZAIN PHARMA LIMITED","25471234567","NAIROBI","","","SUP0035"],["ZAWADI HEALTHCARE LTD","254759367027","NAIROBI","","","SUP0056"],["ZENGENTA PHARMACEUTICALS","254714878285","NAIROBI","info@zengenta.co.ke","","SUP0074"]];
    /* Adds suppliers that are not in the list yet, and fills blank fields on those that are (matched by name). The address is not imported. Nothing is deleted. */
    $s('sImport').onclick=function(){
      var nk=function(t){return String(t||'').toUpperCase().replace(/\s+/g,' ').trim()};
      var byName={};list.forEach(function(c){var k=nk(c.name);if(!byName[k])byName[k]=c});
      var seen={},added=0,updated=0,dup=0;
      SUP_LISTING.forEach(function(r){
        var k=nk(r[0]);
        if(seen[k]){dup++;return}
        seen[k]=true;
        var c=byName[k];
        if(c){
          var ch=false;
          if(!c.phone&&r[1]){c.phone=r[1];ch=true}
          if(!c.email&&r[3]){c.email=r[3];ch=true}
          if(!c.town&&r[2]){c.town=r[2];ch=true}
          if(!c.country&&r[4]){c.country=r[4];ch=true}
          if(ch)updated++;
          return;
        }
        var free=/^SUP[0-9]+$/.test(r[5])&&!list.some(function(x){return x.id===r[5]});
        var o={id:free?r[5]:genId(),name:r[0],category:CATS[0],email:r[3],phone:r[1],country:r[4],town:r[2],currency:'Kshs',credit:0,balance:0,blocked:false,pin:''};
        list.push(o);byName[k]=o;added++;
      });
      save();renderSuppliers();
      note('Import: '+added+' added, '+updated+' updated with blank fields filled'+(dup?', '+dup+' duplicate name(s) skipped':'')+'. Nothing was deleted.');
    };
    $s('sqClose').onclick=function(){$s('sInqM').hidden=true};
    $s('sCancel').onclick=function(){$s('sModal').hidden=true};
    document.addEventListener('keydown',function(e){if(e.key==='Escape'){$s('sModal').hidden=true;$s('sInqM').hidden=true;$s('sMenu').hidden=true}});
    $s('sForm').onsubmit=function(e){e.preventDefault();
      var name=$s('sName').value.trim(),limit=$s('sLimit').value===''?0:+$s('sLimit').value,email=$s('sEmail').value.trim(),err='';
      if(!name)err='Enter the supplier name.';else if(!(limit>=0))err='Credit limit must be 0 or more.';else if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))err='Enter a valid email address.';
      if(err){$s('sErr').textContent=err;return}
      var old=editing?byId(editing):null;
      var o={id:editing||genId(),name:name.toUpperCase(),category:$s('sCat').value,email:email,phone:$s('sPhone').value.trim(),country:$s('sCountry').value.trim(),town:$s('sTown').value.trim().toUpperCase(),currency:$s('sCur').value,credit:limit,balance:old?old.balance:0,blocked:old?old.blocked:false,pin:$s('sPin').value.trim().toUpperCase()};
      if(old)list[list.indexOf(old)]=o;else list.push(o);
      save();$s('sModal').hidden=true;renderSuppliers();note(old?'Supplier updated.':'Supplier added with ID '+o.id+'.')};
    function generic(v){var d=data[v];$s('supplierPageTitle').textContent=d?d.title:'Supplier Account Setup';$s('supplierSetupPanel').hidden=v!=='p-supplier-setup';$s('supplierToolbar').hidden=v!=='p-supplier-setup';$s('supplierGenericPanel').hidden=v==='p-supplier-setup';if(!d)return;$s('supplierGenericHead').innerHTML='<tr>'+d.heads.map(function(h){return '<th>'+h+'</th>'}).join('')+'</tr>';var key='nc_'+v.replace(/^p-/,'').replace(/-/g,'_');var rows=[];try{rows=JSON.parse(localStorage.getItem(key)||'[]')}catch(e){};$s('supplierGenericRows').innerHTML=rows.length?rows.map(function(r){return '<tr>'+d.heads.map(function(h){var k=h.toLowerCase().replace(/[^a-z0-9]+(.)/g,function(_,c){return c.toUpperCase()});return '<td>'+esc(r[k]||r[h]||'')+'</td>'}).join('')+'</tr>'}).join(''):'<tr><td colspan="'+d.heads.length+'" style="text-align:center;padding:18px">No records to display</td></tr>'}
    window.supplierPurchaseOpen=function(v){generic(v)};renderSuppliers();
  })();

  /* ---------- Last price: what this customer was last charged for an item ---------- */
  (function lastPriceByCustomer(){
    function money(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    function dmy(d){var t=String(d||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:''}
    function read(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
    /* latest cash invoice, sales invoice or quotation of this customer that includes the item; null when this customer has none */
    window.ncLastPrice=function(code,custId){
      if(!code||!custId)return null;
      var best=null;
      function take(r,acct){
        if(String(acct||'')!==String(custId))return;
        var l=(r.items||[]).filter(function(x){return x.code===code})[0];if(!l)return;
        var key=[String(r.date||''),String(r.time||''),String(r.no||'')].join('|');
        if(!best||key>best.key)best={key:key,price:Number(l.price)||0,date:r.date||''};
      }
      read('nc_cash_invoices').forEach(function(r){take(r,r.acct)});
      read('nc_sales_invoices').forEach(function(r){take(r,r.acct)});
      read('nc_quotations').forEach(function(r){take(r,r.customerId)});
      return best;
    };
    window.ncLastPriceHtml=function(info){
      if(!info)return '0.00';
      return money(info.price)+(info.date?"<span class='lp-date'>"+dmy(info.date)+'</span>':'');
    };
  })();

  /* ---------- Line actions: shared Edit / Delete menu and line editor ---------- */
  (function lineActions(){
    var menu=null,ed=null,cur=null,anchor=null;
    function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    function f2(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    var PENCIL="<svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 20h9'/><path d='M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'/></svg>";
    function total(l){var b=(+l.price||0)*(+l.qty||0),d=b*(+l.disc||0)/100,v=(b-d)*(+l.vat||0)/100;return b-d+v}
    window.ncLineFields={
      sale:[{k:'qty',l:'Qty',kind:'pos'},{k:'price',l:'Price',kind:'nonneg'},{k:'disc',l:'Disc %',kind:'pct'},{k:'vat',l:'VAT %',kind:'pct'}],
      quote:[{k:'qty',l:'Qty',kind:'pos'},{k:'price',l:'Price',kind:'nonneg'},{k:'bns',l:'Bonus',kind:'nonneg'},{k:'disc',l:'Disc %',kind:'pct'},{k:'vat',l:'VAT %',kind:'pct'}],
      supplier:[{k:'price',l:'Price',kind:'nonneg'},{k:'disc',l:'Disc %',kind:'pct'},{k:'vat',l:'VAT %',kind:'pct'}]
    };
    function closeMenu(){if(menu)menu.hidden=true;cur=null;anchor=null}
    function closeEditor(){if(ed){ed.wrap.hidden=true;ed.c=null}}
    /* Escape closes only the menu or editor that is open; capture phase keeps the invoice screens' own Escape handlers from closing the invoice */
    document.addEventListener('keydown',function(e){if(e.key!=='Escape')return;if((menu&&!menu.hidden)||(ed&&!ed.wrap.hidden)){e.stopImmediatePropagation();closeMenu();closeEditor()}},true);
    function ensureMenu(){
      if(menu)return menu;
      menu=document.createElement('div');menu.className='ln-menu';menu.hidden=true;
      menu.innerHTML="<button type='button' data-ln='edit'>Edit line</button><button type='button' class='ln-del' data-ln='delete'>Delete line</button>";
      document.body.appendChild(menu);
      menu.addEventListener('click',function(e){
        var b=e.target.closest('[data-ln]');if(!b||!cur)return;var c=cur;
        if(b.dataset.ln==='edit'){closeMenu();openEditor(c);return}
        closeMenu();ncConfirmDelete('Are you sure you want to delete this line? This action cannot be undone.',function(){c.onDelete()});
      });
      document.addEventListener('mousedown',function(e){if(menu&&!menu.hidden&&!menu.contains(e.target)&&!e.target.closest('.ln-act'))closeMenu()});
      window.addEventListener('scroll',placeMenu,true);window.addEventListener('resize',placeMenu);
      return menu;
    }
    /* keep the menu beside its button while the page scrolls; close it if the button scrolls out of view */
    function placeMenu(){
      if(!menu||menu.hidden||!anchor)return;
      var r=anchor.getBoundingClientRect();
      if(!document.body.contains(anchor)||r.bottom<0||r.top>window.innerHeight){closeMenu();return}
      var w=menu.offsetWidth;
      menu.style.top=(r.bottom+4)+'px';
      menu.style.left=Math.max(8,Math.min(r.right-w,window.innerWidth-w-8))+'px';
    }
    function openMenu(btn,c){
      ensureMenu();cur=c;anchor=btn;menu.dataset.arm='';menu.querySelector('.ln-del').textContent='Delete line';
      menu.hidden=false;placeMenu();
    }
    function ensureEditor(){
      if(ed)return ed;
      var wrap=document.createElement('div');wrap.id='lnModal';wrap.className='modal';wrap.hidden=true;
      wrap.innerHTML="<form id='lnForm' class='mbox' novalidate><h3>Edit line</h3><p class='ln-item' id='lnItem'></p><div class='mgrid' id='lnGrid'></div><div class='ln-total'><span>Line total</span><strong id='lnTot'>0.00</strong></div><p class='msg error' id='lnErr' role='alert'></p><div class='mbtn'><button type='button' class='ghost' id='lnCancel'>Cancel</button><button class='primary' type='submit'>Save line</button></div></form>";
      document.body.appendChild(wrap);
      ed={wrap:wrap,form:wrap.querySelector('form'),c:null};
      ed.form.addEventListener('input',recalc);
      ed.form.querySelector('#lnCancel').onclick=closeEditor;
      ed.form.onsubmit=function(e){e.preventDefault();saveEditor()};
      wrap.addEventListener('mousedown',function(e){if(e.target===wrap)closeEditor()});
      return ed;
    }
    function readVals(){
      var o={};ed.c.fields.forEach(function(f){var el=ed.form.querySelector("[data-k='"+f.k+"']");o[f.k]=f.t==='text'?el.value.trim():(el.value===''?NaN:+el.value)});return o;
    }
    function recalc(){
      if(!ed||!ed.c)return;
      var t=ed.c.calc(Object.assign({},ed.c.line,readVals()));
      ed.form.querySelector('#lnTot').textContent=isFinite(t)?f2(t):'--';
    }
    function openEditor(c){
      ensureEditor();ed.c=c;
      ed.form.querySelector('#lnItem').textContent=c.item||'';
      ed.form.querySelector('#lnGrid').innerHTML=c.fields.map(function(f){
        var v=c.line[f.k];
        var shown=/^(price|disc|vat)$/.test(f.k)?(+v||0).toFixed(2):(v==null?0:+v);
        return "<label>"+esc(f.l)+(f.t==='text'?"<input data-k='"+f.k+"' type='text' autocomplete='off' value='"+esc(v||'')+"'>":"<input data-k='"+f.k+"' type='number' step='any' min='0' value='"+shown+"'>")+'</label>';
      }).join('');
      ed.form.querySelector('#lnErr').textContent='';
      recalc();ed.wrap.hidden=false;
      var first=ed.form.querySelector('input');if(first){first.focus();first.select()}
    }
    function saveEditor(){
      var c=ed.c,v=readVals(),err='';
      c.fields.forEach(function(f){
        var n=v[f.k];
        if(f.t==='text'){if(!n)err=err||f.l+' is required.';else if(f.kind==='exp'&&!window.ncLedger.parseExpiry(n))err=err||f.l+' must be a month, for example 01/2028.';return}
        if(isNaN(n))err=err||f.l+' must be a number.';
        else if(f.kind==='pos'&&!(n>0))err=err||f.l+' must be more than zero.';
        else if(f.kind!=='pos'&&n<0)err=err||f.l+' cannot be negative.';
        else if(f.kind==='pct'&&n>100)err=err||f.l+' cannot be more than 100.';
      });
      if(err){ed.form.querySelector('#lnErr').textContent=err;return}
      closeEditor();c.onSave(v);
    }
    window.ncLineAct={
      total:total,
      btn:function(i){return "<button type='button' class='ln-act' data-act='"+i+"' aria-label='Edit or delete line' title='Edit or delete line'>"+PENCIL+'</button>'},
      menu:openMenu
    };
  })();

  /* ---------- Supplier Invoices ---------- */
  (function supplierInvoices(){
    var $s=function(id){return document.getElementById(id)};
    var KEY='nc_supplier_invoices_v2';
    var SEED=[{no:'SPV10001078',date:'2026-11-17',amount:164380,acct:'SUP0010',name:'KENTONS LIMITED',cur:'Kshs',items:4,printed:0,bch:true,branch:'MAIN',doneBy:'Moses_orege'},{no:'SPV10001079',date:'2026-11-17',amount:60000,acct:'SUP0086',name:'MED-AFRO',cur:'Kshs',items:1,printed:0,bch:true,branch:'MAIN',doneBy:'Moses_orege'}];
    var list=null;try{list=JSON.parse(localStorage.getItem(KEY))}catch(e){}
    if(!Array.isArray(list))list=SEED.slice();
    function save(){try{localStorage.setItem(KEY,JSON.stringify(list))}catch(e){}if(window.purchaseReportRender)window.purchaseReportRender()}
    function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    function fm(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    function dm(d){var t=String(d||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:d}
    function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
    function user(){var u=document.getElementById('uname');return (u&&u.textContent.trim())||'Moses_orege'}
    var sel={},page=0,delArm=0,delT=null,mT=null,editing=null;
    var selKeys=function(){return Object.keys(sel).filter(function(k){return sel[k]})};
    var byNo=function(n){return list.filter(function(r){return r.no===n})[0]};
    function note(t){$s('vMsg').textContent=t;clearTimeout(mT);mT=setTimeout(function(){$s('vMsg').textContent=''},4000)}
    function resetDel(){delArm=0;$s('vDel').textContent='Delete'}
    function genNo(){var mx=10001000;list.forEach(function(r){var t=/^SPV([0-9]+)$/.exec(r.no);if(t&&+t[1]>mx)mx=+t[1]});return 'SPV'+(mx+1)}
    function view(){var q=$s('vq').value.trim().toLowerCase(),f=$s('vFrom').value,t=$s('vTo').value;return list.filter(function(r){if(f&&r.date<f)return false;if(t&&r.date>t)return false;return !q||[r.no,dm(r.date),r.amount,r.acct,r.name,r.cur,r.branch,r.doneBy].join(' ').toLowerCase().indexOf(q)>-1}).sort(function(a,b){return String(b.date).localeCompare(String(a.date))||String(a.no).localeCompare(String(b.no))})}
    var HEAD=['DocNumber','DocDate','DocAmt','AcctRef','AcctName','Curr','Items','PrintedCopies','BCH','Branch','DoneBy'];
    function render(){
      var l=view(),n=+$s('vRows').value,pages=Math.max(1,Math.ceil(l.length/n));if(page>=pages)page=pages-1;
      var from=page*n,rows=l.slice(from,from+n),all=rows.length>0&&rows.every(function(r){return sel[r.no]});
      $s('vCount').innerHTML='<b>'+rows.length+'</b> invoices displayed out of <b>'+list.length+'</b> invoices';
      $s('vt').innerHTML="<thead><tr><th><input type='checkbox' id='vAllCb' aria-label='Select all on page' "+(all?'checked':'')+'></th>'+HEAD.map(function(h,i){return "<th class='"+(i===2||i===6||i===7?'r':'')+"'>"+h+'</th>'}).join('')+'</tr></thead><tbody>'+(rows.length?rows.map(function(r){return "<tr class='"+(sel[r.no]?'sel':'')+"' data-code='"+esc(r.no)+"'><td><input type='checkbox' data-sel='"+esc(r.no)+"' "+(sel[r.no]?'checked':'')+" aria-label='Select "+esc(r.no)+"'></td><td><button class='lk' data-edit='"+esc(r.no)+"'>"+esc(r.no)+'</button></td><td>'+dm(r.date)+"</td><td class='r'>"+fm(r.amount)+'</td><td>'+esc(r.acct)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.cur)+"</td><td class='r'>"+(r.items||0)+"</td><td class='r'>"+(r.printed||0)+"</td><td><span class='bch"+(r.bch?'':' off')+"' title='"+(r.bch?'Batched':'Not batched')+"'></span></td><td>"+esc(r.branch)+'</td><td>'+esc(r.doneBy)+'</td></tr>'}).join(''):"<tr><td class='empty' colspan='12'>No records to display</td></tr>")+'</tbody>';
      $s('vRange').textContent=l.length?(from+1)+'-'+(from+rows.length)+' of '+l.length:'0-0 of 0';
      $s('vPrev').disabled=page===0;$s('vNext').disabled=page>=pages-1;
    }
    /* ---------- form: same layout as Create Quotations ---------- */
    var svLines=[],curItem=null,pwState='W',vPosted=false,vPick={q:'',size:20};
    function expiryOf(text){return window.ncLedger.parseExpiry(text)}
    function findItem(code){var items=[];try{items=JSON.parse(localStorage.getItem('nc_inventory_items'))||[]}catch(e){}return items.filter(function(x){return !x.blk&&(x.code||x.id)===code})[0]||null}
    function itemRows(q){
      var v=String(q||'').trim().toLowerCase(),barOn=!!$s('vBarcode').checked,items=[];
      try{items=JSON.parse(localStorage.getItem('nc_inventory_items'))||[]}catch(e){}
      return items.filter(function(x){return !x.blk}).map(function(x,i){return window.ncItemRow(x,i)}).filter(function(r){return !v||String(r.code).toLowerCase().indexOf(v)>=0||String(r.name).toLowerCase().indexOf(v)>=0||(barOn&&String(r.bar).toLowerCase().indexOf(v)>=0)}).sort(function(a,b){return String(a.name).localeCompare(String(b.name),undefined,{numeric:true,sensitivity:'base'})});
    }
    function placePicker(){var box=$s('vItemSuggest'),inp=$s('vItemSearch');if(box.hidden)return;var r=inp.getBoundingClientRect();if(!inp.offsetParent||r.bottom<0||r.top>window.innerHeight){box.hidden=true;return}box.style.position='fixed';box.style.left=Math.max(8,r.left)+'px';box.style.minWidth=r.width+'px';var h=box.offsetHeight,below=r.bottom+3;box.style.top=(below+h>window.innerHeight&&r.top-3-h>0?r.top-3-h:below)+'px'}
    function renderPicker(){
      var box=$s('vItemSuggest'),rows=itemRows(vPick.q),shown=rows.slice(0,vPick.size);
      box.innerHTML=(rows.length?window.ncItemTable(shown,'data-item-code'):"<p class='vpick-none'>No item matches.</p>")+"<div class='ipick-foot'><span>"+(rows.length>vPick.size?'First '+vPick.size+' of '+rows.length+'. Keep typing to narrow the list.':rows.length+' item(s)')+'</span></div>';
      box.hidden=false;$s('vItemSearch').setAttribute('aria-expanded','true');placePicker();
    }
    function pickItem(code){
      var it=findItem(code);if(!it)return;
      curItem={code:code,name:it.desc||it.name||it.description||'Unnamed item',pkz:it.unit||it.units||'',cost:+(it.avgCost||it.cost||0),vat:/16/.test(String(it.tax||''))?'16':'0'};
      $s('vItemSearch').value=curItem.name;$s('vItemCode').value=code;$s('vItemPkz').value=curItem.pkz;
      $s('vItemPrice').value=curItem.cost?curItem.cost.toFixed(2):'';$s('vItemVat').value=ncFmt2(curItem.vat);
      $s('vItemSuggest').hidden=true;$s('vItemSearch').setAttribute('aria-expanded','false');entryCalc();$s('vItemQty').focus();$s('vItemQty').select();
    }
    function entryCalc(){
      var qty=+$s('vItemQty').value||0,price=+$s('vItemPrice').value||0,disc=+$s('vItemDisc').value||0,vat=+$s('vItemVat').value||0;
      var base=qty*price,dAmt=base*disc/100,vAmt=(base-dAmt)*vat/100,nett=base-dAmt+vAmt,excl=vat?price/(1+vat/100):price;
      $s('vItemExc').value=fm(excl);$s('vItemTotal').value=fm(base);$s('vItemNett').value=fm(nett);$s('vNoItems').value=svLines.length;
    }
    /* A line is priced per pack: Qty and Bonus are packs, and each pack holds Units (the item's pack size) of stock. */
    function pkzOf(l){var n=Number(l.pkz);return n>0?n:1}
    /* Lines saved before the batch dialog have a single batch key and count packs as units */
    function recvOf(l){
      if('batch' in l&&!Array.isArray(l.batches))return (+l.qty||0)+(+l.bonus||0);
      return ((+l.qty||0)+(+l.bonus||0))*pkzOf(l);
    }
    /* Lines saved before the batch dialog carried one batch on the line itself */
    function batchesOf(l){
      if(Array.isArray(l.batches))return l.batches;
      return l.batch?[{loc:'L1',locName:'MAIN',qty:recvOf(l),expiry:l.expiry||'',batch:l.batch}]:[];
    }
    function receivedOk(l){var bs=batchesOf(l),got=bs.reduce(function(s,b){return s+(+b.qty||0)},0),recv=recvOf(l);return recv>0&&Math.abs(got-recv)<0.000001}
    function batchLines(l){return batchesOf(l).map(function(b){return "<br><small class='vs-bl'>Batch "+esc(b.batch)+' &middot; Exp '+esc(window.ncLedger.showExpiry(b.expiry))+' &middot; '+esc(b.qty)+'</small>'}).join('')}
    function resetEntry(){
      curItem=null;['vItemSearch','vItemCode','vItemPkz','vItemPrice'].forEach(function(id){$s(id).value=''});
      $s('vItemQty').value='1';$s('vItemBns').value='0';$s('vItemDisc').value='0.00';$s('vItemVat').value='0.00';
      $s('vItemSuggest').hidden=true;entryCalc();
    }
    function vLinesRender(){
      var q=$s('vLineSearch').value.trim().toLowerCase(),html='';
      svLines.forEach(function(l,i){
        var bText=batchesOf(l).map(function(b){return b.batch}).join(' ');
        if(q&&(l.code+' '+l.name+' '+bText).toLowerCase().indexOf(q)<0)return;
        var excl=(+l.price||0)*(+l.qty||0)*(1-(+l.disc||0)/100);
        html+="<tr><td>"+esc(l.code)+"</td><td>"+esc(l.name)+batchLines(l)+"</td><td class='r'>"+esc(l.pkz||'')+"</td><td class='r'>"+fm(l.price)+"</td><td class='r'>"+esc(l.qty)+(l.bonus?"<br><small>+"+esc(l.bonus)+" bonus</small>":'')+"</td><td>"+esc(l.pw||'W')+"</td><td class='r'>"+fm(window.ncLineAct.total(l))+"</td><td class='r'>"+(l.disc||0)+"</td><td class='r'>"+(l.vat||0)+"</td><td class='r'>"+fm(excl)+"</td><td>"+(receivedOk(l)?"<span class='qf-refill' title='Stock received'></span>":'')+"</td><td>"+(vPosted?'':window.ncLineAct.btn(i))+"</td></tr>";
      });
      $s('vLines').innerHTML=html||"<tr><td colspan='12' class='empty'>No records to display</td></tr>";
      var T={nett:0,tax:0,disc:0};
      svLines.forEach(function(l){var base=(+l.price||0)*(+l.qty||0),d=base*(+l.disc||0)/100;T.nett+=base-d;T.disc+=d;T.tax+=(base-d)*(+l.vat||0)/100});
      $s('vSumNett').textContent=fm(T.nett);$s('vSumTax').textContent=fm(T.tax);$s('vSumDisc').textContent=fm(T.disc);$s('vSumTotal').textContent=fm(T.nett+T.tax);
      $s('vItemCount').textContent='Items: '+svLines.length;$s('vItemsCount').textContent=svLines.length;
      $s('vAmt').value=(T.nett+T.tax).toFixed(2);$s('vItems').value=svLines.length;$s('vNoItems').value=svLines.length;
    }
    function setLocked(on){
      Array.prototype.forEach.call($s('vForm').querySelectorAll('input,select,textarea,button'),function(el){
        if(el.id==='vCancel'||el.id==='vLineSearch'||el.id==='vLineClear')return;el.disabled=on;
      });
      $s('vDelInForm').disabled=on||!editing;$s('vPost').disabled=on;
      if(on)$s('vItemSuggest').hidden=true;
    }
    function openForm(no){
      var r=no?byNo(no):null;editing=r?r.no:null;vPosted=!!(r&&r.bch);
      svLines=r&&Array.isArray(r.lines)?r.lines.map(function(l){return Object.assign({},l)}):[];
      $s('vAcctSug').hidden=true;$s('vNameSug').hidden=true;
      $s('vNoLabel').textContent=r?r.no:'New';$s('vBranchLabel').textContent=r?(r.branch||'MAIN'):'MAIN';$s('vBranch').value=r?(r.branch||'MAIN'):'MAIN';
      $s('vDate').value=r?r.date:today();$s('vAcct').value=r?r.acct:'';$s('vName').value=r?r.name:'';
      $s('vPayDue').value=(r&&r.payDue)||'';$s('vSupDate').value=(r&&r.supDate)||'';
      $s('vOrderNo').value=(r&&r.orderNo)||'';$s('vRef').value=(r&&r.ref)||'';$s('vGrn').value=(r&&r.grn)||'';
      $s('vPurCode').value=(r&&r.purCode)||'PURCHASE-LOCAL';$s('vCuNo').value=(r&&r.cuNo)||'';$s('vComments').value=(r&&r.comments)||'';
      $s('vCur').value=r?r.cur:'Kshs';$s('vExch').value=(r&&r.exch!=null)?r.exch:'';
      $s('vUserName').textContent=(r&&r.doneBy)?r.doneBy:user();
      $s('vStatus').textContent=vPosted?'Posted':'Open';$s('vStatus').className=vPosted?'qf-posted':'qf-open';
      pwState='W';$s('vPW').textContent='W';$s('vErr').textContent='';$s('vLineSearch').value='';
      resetEntry();vLinesRender();setLocked(vPosted);
      $s('vModal').hidden=false;$s('vAcct').focus();
    }
    /* Supplier picker: type an ID or part of a name in either box; the matches are listed and one is picked by click or Enter. */
    function supHits(q){
      var t=String(q||'').trim().toLowerCase();
      return (window.ncSuppliers?window.ncSuppliers():[]).filter(function(s){return !t||(String(s.id)+' '+String(s.name||'')).toLowerCase().indexOf(t)>-1}).slice(0,12);
    }
    function showSupSug(box,q){
      if(!String(q||'').trim()){box.hidden=true;return}
      var m=supHits(q);
      box.innerHTML=m.map(function(s){return '<button type="button" role="option" data-vsid="'+esc(s.id)+'"><strong>'+esc(s.name)+'</strong><small>'+esc(s.id)+'</small></button>'}).join('');
      box.hidden=!m.length;
    }
    function pickSup(id){
      var s=(window.ncSuppliers?window.ncSuppliers():[]).filter(function(x){return x.id===id})[0];
      if(!s)return;
      $s('vAcct').value=s.id;$s('vName').value=s.name;$s('vAcctSug').hidden=true;$s('vNameSug').hidden=true;
    }
    $s('vAcct').addEventListener('input',function(){
      var v=$s('vAcct').value.trim().toUpperCase(),m=(window.ncSuppliers?window.ncSuppliers():[]).filter(function(s){return s.id===v})[0];
      if(m)$s('vName').value=m.name;
      $s('vNameSug').hidden=true;showSupSug($s('vAcctSug'),$s('vAcct').value);
    });
    $s('vName').addEventListener('input',function(){$s('vAcctSug').hidden=true;showSupSug($s('vNameSug'),$s('vName').value)});
    $s('vAcct').addEventListener('focus',function(){this.select();showSupSug($s('vAcctSug'),this.value)});
    $s('vName').addEventListener('focus',function(){this.select();showSupSug($s('vNameSug'),this.value)});
    function supSugPick(e){var b=e.target.closest('[data-vsid]');if(b)pickSup(b.dataset.vsid)}
    $s('vAcctSug').addEventListener('click',supSugPick);
    $s('vNameSug').addEventListener('click',supSugPick);
    function supKey(box){return function(e){
      if(e.key==='Escape'){if(!box.hidden){e.stopPropagation();box.hidden=true}return}
      if(e.key==='Enter'&&!box.hidden){var b=box.querySelector('[data-vsid]');if(b){e.preventDefault();pickSup(b.dataset.vsid)}}
    }}
    $s('vAcct').addEventListener('keydown',supKey($s('vAcctSug')));
    $s('vName').addEventListener('keydown',supKey($s('vNameSug')));
    document.addEventListener('click',function(e){
      if(!e.target.closest('#vAcct,#vAcctSug'))$s('vAcctSug').hidden=true;
      if(!e.target.closest('#vName,#vNameSug'))$s('vNameSug').hidden=true;
    });
    $s('vItemSearch').oninput=function(){curItem=null;$s('vItemCode').value='';$s('vItemPkz').value='';$s('vItemPrice').value='';vPick.q=this.value.trim();renderPicker();entryCalc()};
    $s('vItemSearch').onclick=function(){vPick.q=this.value.trim();renderPicker()};
    $s('vItemSearch').onkeydown=function(e){if(e.key==='Escape')$s('vItemSuggest').hidden=true;if(e.key==='Enter'&&!$s('vItemSuggest').hidden){var b=$s('vItemSuggest').querySelector('[data-item-code]');if(b){e.preventDefault();pickItem(b.dataset.itemCode)}}};
    $s('vItemSuggest').onclick=function(e){var b=e.target.closest('[data-item-code]');if(b)pickItem(b.dataset.itemCode)};
    $s('vBarcode').onchange=function(){if(!$s('vItemSuggest').hidden)renderPicker()};
    document.body.appendChild($s('vItemSuggest'));
    window.addEventListener('scroll',placePicker,true);window.addEventListener('resize',placePicker);
    document.addEventListener('mousedown',function(e){if(!$s('vItemSuggest').hidden&&!e.target.closest('#vItemSuggest')&&e.target!==$s('vItemSearch'))$s('vItemSuggest').hidden=true});
    ['vItemQty','vItemPrice','vItemDisc','vItemBns'].forEach(function(id){$s(id).oninput=entryCalc});
    /* Insert on the Unit cost box opens the Item Price List for the chosen item */
    $s('vItemQty').addEventListener('keydown',function(e){if(e.key==='Enter'||(e.key==='Tab'&&!e.shiftKey)){e.preventDefault();$s('vItemPrice').focus();$s('vItemPrice').select()}});
    $s('vItemPrice').addEventListener('keydown',function(e){
      if(e.key!=='Insert')return;
      e.preventDefault();
      if(!curItem){$s('vErr').textContent='Choose an item from the list first.';return}
      window.ncPriceList({code:curItem.code,pw:pwState,per:'pack',defaultKey:'cost'},function(v){$s('vItemPrice').value=ncFmt2(v);entryCalc()});
    });
    $s('vItemVat').oninput=entryCalc;
    $s('vItemDisc').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$s('vAddItem').click()}});
    $s('vPW').onclick=function(){if(vPosted)return;pwState=pwState==='W'?'P':'W';this.textContent=pwState};
    /* Add on the item row checks the line, then opens Stocks Into Store for its batches. The line is kept only when Create is pressed. */
    $s('vAddItem').onclick=function(){
      if(vPosted)return;
      if(!$s('vName').value.trim()||!$s('vRef').value.trim()){$s('vErr').textContent='Enter the supplier name and reference before adding an item.';return}
      var q=+$s('vItemQty').value,p=$s('vItemPrice').value===''?NaN:+$s('vItemPrice').value,d=$s('vItemDisc').value===''?0:+$s('vItemDisc').value,v=+$s('vItemVat').value||0,b=+$s('vItemBns').value||0,err='';
      if(!curItem)err='Choose an item from the list first.';
      else if(!(q>0))err='Enter a quantity greater than zero.';
      else if(!(b>=0))err='Enter a valid bonus.';
      else if(!(p>=0))err='Enter a valid unit cost.';
      else if(!(d>=0&&d<=100))err='Discount must be between 0 and 100.';
      if(err){$s('vErr').textContent=err;return}
      $s('vErr').textContent='';
      vsOpen({code:curItem.code,name:curItem.name,pkz:curItem.pkz,qty:q,bonus:b,pw:pwState,price:p,disc:d,vat:v});
    };
    /* ---------- Stocks Into Store: batches (qty, expiry, batch number) for one line ---------- */
    var vsPending=null,vsBatches=[];
    function vsSofar(){return vsBatches.reduce(function(s,b){return s+(+b.qty||0)},0)}
    function vsRefresh(){
      var recv=vsPending?recvOf(vsPending):0,got=vsSofar();
      $s('vsRows').innerHTML=vsBatches.length?vsBatches.map(function(b,i){return '<tr><td>'+esc(b.loc)+'</td><td>'+esc(b.locName)+"</td><td class='r'>"+esc(b.qty)+'</td><td>'+esc(window.ncLedger.showExpiry(b.expiry))+'</td><td>'+esc(b.batch)+"</td><td><button type='button' class='vs-rm' data-vs-rm='"+i+"' aria-label='Remove this batch'>&times;</button></td></tr>"}).join(''):"<tr><td class='empty' colspan='6'>No batches yet</td></tr>";
      $s('vsRecv').value=recv;$s('vsSofar').value=got;
      $s('vsQty').value=Math.max(0,recv-got);
      $s('vsCreate').disabled=!(recv>0&&Math.abs(got-recv)<0.000001);
    }
    function vsOpen(p){
      vsPending=p;vsBatches=[];
      $s('vsCode').value=p.code;$s('vsName').value=p.name;$s('vsLoc').value='L1';
      $s('vsExp').value='';$s('vsBatch').value='';$s('vsErr').textContent='';
      vsRefresh();$s('vStock').hidden=false;$s('vsExp').focus();
    }
    function vsClose(){$s('vStock').hidden=true;vsPending=null;vsBatches=[]}
    $s('vsAdd').onclick=function(){
      if(!vsPending)return;
      var left=recvOf(vsPending)-vsSofar(),q=+$s('vsQty').value,batch=$s('vsBatch').value.trim().toUpperCase(),exp=expiryOf($s('vsExp').value),err='';
      if(!(q>0))err='Enter the quantity going into stock, greater than zero.';
      else if(q>left+0.000001)err='Qty In is more than the '+left+' still to receive.';
      else if(!exp)err='Choose the expiry date from the calendar.';
      else if(!batch)err='Enter the batch number.';
      if(err){$s('vsErr').textContent=err;return}
      vsBatches.push({loc:'L1',locName:'MAIN',qty:q,expiry:exp,batch:batch});
      $s('vsErr').textContent='';$s('vsExp').value='';$s('vsBatch').value='';vsRefresh();$s('vsExp').focus();
    };
    ['vsExp','vsBatch','vsQty'].forEach(function(id){$s(id).addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$s('vsAdd').click()}})});
    $s('vsRows').onclick=function(e){var b=e.target.closest('[data-vs-rm]');if(!b)return;vsBatches.splice(+b.dataset.vsRm,1);vsRefresh()};
    $s('vsCreate').onclick=function(){
      var p=vsPending,recv=p?recvOf(p):0;
      if(!p||!(recv>0)||Math.abs(vsSofar()-recv)>0.000001){$s('vsErr').textContent='The batches must add up to '+recv+' before you press Create.';return}
      svLines.push(Object.assign({},p,{batches:vsBatches.map(function(b){return Object.assign({},b)})}));
      vsClose();$s('vErr').textContent='';resetEntry();vLinesRender();$s('vItemSearch').focus();
    };
    $s('vsCancel').onclick=vsClose;
    $s('vStock').addEventListener('mousedown',function(e){if(e.target===this)vsClose()});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$s('vStock').hidden){e.stopImmediatePropagation();vsClose()}},true);
    $s('vLineSearch').oninput=vLinesRender;
    $s('vLineClear').onclick=function(){$s('vLineSearch').value='';vLinesRender()};
    $s('vLines').onclick=function(e){if(vPosted)return;var a=e.target.closest('[data-act]');if(!a)return;var line=svLines[+a.dataset.act];if(!line)return;
      /* Quantity and batches are fixed once the stock is received: change them by deleting the line and adding it again */
      window.ncLineAct.menu(a,{item:line.code+' '+line.name,line:Object.assign({},line),calc:window.ncLineAct.total,fields:window.ncLineFields.supplier,
        onSave:function(v){line.price=v.price;line.disc=v.disc;line.vat=v.vat;vLinesRender()},
        onDelete:function(){var k=svLines.indexOf(line);if(k>-1){svLines.splice(k,1);vLinesRender()}}})};
    $s('vt').onchange=function(e){var t=e.target;if(t.id==='vAllCb'){var n=+$s('vRows').value;view().slice(page*n,page*n+n).forEach(function(r){sel[r.no]=t.checked?1:0})}else if(t.dataset.sel!==undefined){sel[t.dataset.sel]=t.checked?1:0}render()};
    $s('vt').onclick=function(e){var b=e.target.closest('[data-edit]');if(b){openForm(b.dataset.edit);return}if(e.target.closest('input,button'))return;var tr=e.target.closest('tbody tr[data-code]');if(!tr)return;var k=tr.dataset.code,only=sel[k]&&selKeys().length===1;sel={};if(!only)sel[k]=1;render()};
    $s('vq').oninput=function(){page=0;render()};
    $s('vqx').onclick=function(){$s('vq').value='';page=0;render();$s('vq').focus()};
    ['vRows','vFrom','vTo'].forEach(function(id){$s(id).onchange=function(){page=0;render()}});
    $s('vPrev').onclick=function(){page--;render()};$s('vNext').onclick=function(){page++;render()};
    $s('vFilter').onclick=function(){$s('vFilt').hidden=!$s('vFilt').hidden};
    $s('vNew').onclick=function(){openForm(null)};
    $s('vEdit').onclick=function(){var k=selKeys();if(k.length!==1){note('Select one invoice to edit.');return}openForm(k[0])};
    $s('vDel').onclick=function(){var k=selKeys();if(!k.length){note('Select the invoices to delete first.');return}
      if(list.some(function(r){return sel[r.no]&&r.bch})){note('Posted supplier invoices cannot be deleted, because their stock is already received.');return}
      ncConfirmDelete('Are you sure you want to delete '+k.length+' supplier invoice(s)? This action cannot be undone.',function(){
      list=list.filter(function(r){return !sel[r.no]});sel={};save();resetDel();render();note(k.length+' invoice(s) deleted.')})};
    $s('vCancel').onclick=function(){$s('vModal').hidden=true;$s('vItemSuggest').hidden=true};
    document.addEventListener('keydown',function(e){if(e.key==='Escape')$s('vModal').hidden=true});
    function buildRecord(post){
      var acct=$s('vAcct').value.trim().toUpperCase(),name=$s('vName').value.trim(),err='';
      if(!$s('vDate').value)err='Choose the invoice date.';
      else if(!acct)err='Enter the supplier ID.';
      else if(!name)err='Enter the supplier name.';
      else if(!$s('vRef').value.trim())err='Enter the reference.';
      else if(!svLines.length)err='Add at least one item.';
      if(err)return err;
      var old=editing?byNo(editing):null,T=0;
      svLines.forEach(function(l){T+=window.ncLineAct.total(l)});
      return {no:editing||genNo(),date:$s('vDate').value,amount:+T.toFixed(2),acct:acct,name:name.toUpperCase(),cur:$s('vCur').value,items:svLines.length,lines:svLines.map(function(l){return Object.assign({},l)}),printed:old?old.printed||0:0,bch:post?1:0,branch:(old&&old.branch)||'MAIN',doneBy:old?old.doneBy:user(),payDue:$s('vPayDue').value,supDate:$s('vSupDate').value,orderNo:$s('vOrderNo').value.trim(),ref:$s('vRef').value.trim(),grn:$s('vGrn').value.trim(),purCode:$s('vPurCode').value,cuNo:$s('vCuNo').value.trim(),comments:$s('vComments').value.trim(),exch:$s('vExch').value===''?null:+$s('vExch').value};
    }
    function commitRecord(rec,msg){var i=list.findIndex(function(r){return r.no===rec.no});if(i>=0)list[i]=rec;else list.push(rec);save();$s('vModal').hidden=true;$s('vItemSuggest').hidden=true;render();note(msg)}
    $s('vForm').onsubmit=function(e){e.preventDefault();
      if(vPosted){$s('vErr').textContent='This invoice is posted and cannot be edited.';return}
      var rec=buildRecord(false);if(typeof rec==='string'){$s('vErr').textContent=rec;return}
      commitRecord(rec,editing?'Supplier invoice updated.':'Supplier invoice '+rec.no+' saved.')};
    $s('vPost').onclick=function(){
      if(vPosted)return;
      var rec=buildRecord(true);if(typeof rec==='string'){$s('vErr').textContent=rec;return}
      var cc=window.ncCreditCheck('sup',rec.acct,rec.amount,true);if(cc){$s('vErr').textContent=cc;return}
      ncVerify(function(){
      var cc2=window.ncCreditCheck('sup',rec.acct,rec.amount,true);if(cc2){$s('vErr').textContent=cc2;return}
      var day=window.ncLedger.today();
      /* One IN movement per batch. The line's cost is shared out per unit received, so the batches add back to the line cost. */
      var entries=[],recvs=[];
      rec.lines.forEach(function(l){
        var recv=recvOf(l),bs=batchesOf(l),cost=+((+l.qty||0)*(+l.price||0)*(1-(+l.disc||0)/100)).toFixed(2),unit=recv>0?cost/recv:0,spent=0;
        recvs.push({code:l.code,qty:recv,unit:unit});
        bs.forEach(function(b,i){
          var t=i===bs.length-1?+(cost-spent).toFixed(2):+((+b.qty||0)*unit).toFixed(2);spent+=t;
          entries.push({date:day,code:l.code,name:l.name,desc:'PURCHASE',ref:rec.no,io:'IN',qty:+b.qty||0,pw:'W',price:+l.price||0,ucost:+unit.toFixed(4),total:t,user:rec.doneBy,batch:b.batch,expiry:b.expiry});
        });
      });
      /* Average and last cost are worked out from the stock on hand before this receipt is added. */
      var costs=window.ncCostOnReceipt(recvs);
      if(!window.ncLedger.append(entries)){$s('vErr').textContent='Could not save the stock movements. Nothing was posted.';return}
      window.ncReceiveCosts(costs);
      commitRecord(rec,'Supplier invoice '+rec.no+' posted. Stock received.')},'post supplier invoice '+rec.no)};
    $s('vDelInForm').onclick=function(){if(!editing||vPosted)return;ncConfirmDelete('Are you sure you want to delete this supplier invoice? This action cannot be undone.',function(){list=list.filter(function(r){return r.no!==editing});save();$s('vModal').hidden=true;render();note('Supplier invoice deleted.')})};
    window.ncSupplierInvoices=function(){return list};
    window.supplierInvoicesOpen=function(){page=0;render()};render();
  })();

  /* ---------- Supplier Payments ---------- */
  /* ---------- Receipt and payment allocations, period lock ---------- */
  (function ncAllocations(){
    var AK='nc_allocations';
    function readArr(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return[]}}
    function readObj(){try{return JSON.parse(localStorage.getItem(AK))||{}}catch(e){return{}}}
    function m2(n){return Math.round((Number(n)||0)*100)/100}
    function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    function money(v){return Number(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    function dmy(d){var t=String(d||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:String(d||'')}
    function keyOf(kind,acct,no){return (kind==='cust'?'cust:':'sup:')+String(acct||'').trim().toUpperCase()+':'+no}
    function applied(kind,acct,no){return m2(readObj()[keyOf(kind,acct,no)]||0)}
    function byDate(a,b){return String(a.date).localeCompare(String(b.date))||String(a.no).localeCompare(String(b.no))}
    window.ncAllocApplied=applied;
    window.ncPeriodClosedTo=function(){try{return (JSON.parse(localStorage.getItem('nc_company_profile'))||{}).closedTo||''}catch(e){return''}};
    window.ncPeriodText=function(){var c=window.ncPeriodClosedTo();return c?'Transactions period are closed up to '+dmy(c):''};
    window.ncPeriodError=function(date){var c=window.ncPeriodClosedTo();return (c&&date&&String(date)<=c)?'Transactions period are closed up to '+dmy(c)+'.':''};
    window.ncOpenInvoices=function(kind,acct){
      var a=String(acct||'').trim().toUpperCase();if(!a)return[];
      var out;
      if(kind==='cust'){
        out=readArr('nc_cash_invoices').concat(readArr('nc_sales_invoices')).filter(function(x){return String(x.acct||'').toUpperCase()===a&&x.batched}).map(function(x){return {no:x.no,date:String(x.date||''),amount:m2(x.amount),balance:window.ncInvoiceUnpaid?m2(window.ncInvoiceUnpaid(x)):0}});
      }else{
        out=readArr('nc_supplier_invoices_v2').filter(function(x){return String(x.acct||'').toUpperCase()===a&&x.bch}).map(function(x){return {no:x.no,date:String(x.date||''),amount:m2(x.amount),balance:Math.max(0,m2(m2(x.amount)-applied('sup',a,x.no)))}});
      }
      return out.filter(function(r){return r.balance>0}).sort(byDate);
    };
    window.ncCheckAllocations=function(kind,acct,allocs,amount){
      var open=window.ncOpenInvoices(kind,acct),err='',total=0;
      allocs.forEach(function(a){
        if(err)return;
        var o=open.filter(function(r){return r.no===a.no})[0];
        if(!o){err='Invoice '+a.no+' is no longer open.';return}
        if(a.amount>o.balance+0.001){err='The allocation to '+a.no+' is more than its balance.';return}
        total+=a.amount;
      });
      if(!err&&total>m2(amount)+0.001)err='The allocations are more than the amount.';
      return err;
    };
    window.ncApplyAllocations=function(kind,acct,allocs){
      var o=readObj();
      allocs.forEach(function(a){var k=keyOf(kind,acct,a.no);o[k]=m2(Number(o[k]||0)+a.amount)});
      localStorage.setItem(AK,JSON.stringify(o));
    };
  window.ncAccountPicker=function(cfg){
    var input=document.getElementById(cfg.input),drop=document.getElementById(cfg.drop),clr=document.getElementById(cfg.clear),car=document.getElementById(cfg.caret);
    var items=[],hi=-1,listOn=false,blurT=null;
    function close(){drop.hidden=true;hi=-1}
    function matches(q){var t=String(q||'').trim().toUpperCase(),all=cfg.accounts()||[];return (t?all.filter(function(x){return String(x.name||'').toUpperCase().indexOf(t)>-1}):all).slice(0,80)}
    function open(q){
      if(!listOn){close();return}
      items=matches(q);hi=-1;
      drop.innerHTML=items.length?items.map(function(x,i){return "<div class='qf-opt' data-i='"+i+"'><span>"+esc(String(x.name||'').toUpperCase())+"</span><small>"+esc(x.id)+"</small></div>"}).join(''):"<div class='qf-opt none'>No match</div>";
      drop.hidden=false;
    }
    function mark(){drop.querySelectorAll('.qf-opt[data-i]').forEach(function(o,i){o.classList.toggle('hi',i===hi)});var cur=drop.querySelector('.qf-opt.hi');if(cur&&cur.scrollIntoView)cur.scrollIntoView({block:'nearest'})}
    function pick(x){if(!x)return;input.value=String(x.name||'').toUpperCase();close();cfg.onPick(x.id,x.name)}
    input.addEventListener('input',function(){open(input.value);cfg.onTyped(input.value)});
    input.addEventListener('focus',function(){clearTimeout(blurT)});
    input.addEventListener('keydown',function(e){
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        if(!listOn)return;
        if(drop.hidden)open(input.value);
        if(!items.length)return;
        e.preventDefault();
        var step=e.key==='ArrowDown'?1:-1;
        hi=hi<0?(step>0?0:items.length-1):(hi+step+items.length)%items.length;
        mark();
      }else if(e.key==='Enter'){
        if(!drop.hidden&&items.length){e.preventDefault();pick(items[hi>=0?hi:0])}
      }else if(e.key==='Escape'){
        if(!drop.hidden){e.preventDefault();e.stopPropagation();close()}
      }
    });
    drop.addEventListener('mousedown',function(e){var o=e.target.closest('[data-i]');if(!o)return;e.preventDefault();pick(items[+o.dataset.i])});
    input.addEventListener('blur',function(){blurT=setTimeout(close,150)});
    car.addEventListener('click',function(){if(!listOn)return;if(!drop.hidden){close();return}input.focus();open('')});
    clr.addEventListener('click',function(){input.value='';close();cfg.onClear();input.focus()});
    return {setMode:function(m){listOn=!!m.list;input.readOnly=!m.editable;car.disabled=!listOn;clr.disabled=!m.editable;if(!listOn)close()}};
  };
  window.ncAllocPanel=function(cfg){
    var inv=[],applied=[],sel=null,q='',locked=false;
    var body=cfg.body,foot=cfg.foot;
    var TRASH="<svg viewBox='0 0 24 24' width='14' height='14' aria-hidden='true'><path fill='currentColor' d='M6 7h12l-1 13H7L6 7zm3-3h6l1 2H8l1-2z'/></svg>";
    body.innerHTML=
      "<div class='al-form'>"+
        "<div class='al-f'><span class='al-lab'>Date</span><input data-f='date' readonly placeholder='DD/MM/YYYY' aria-label='Date'></div>"+
        "<div class='al-f'><span class='al-lab'>Doc</span><input data-f='doc' readonly aria-label='Doc'></div>"+
        "<div class='al-f'><span class='al-lab'>Doc Num</span><input data-f='no' readonly aria-label='Doc number'></div>"+
        "<div class='al-f'><span class='al-lab'>Amount</span><input data-f='amt' readonly aria-label='Amount'></div>"+
        "<div class='al-f'><span class='al-lab'>Allocation</span><input data-f='alloc' inputmode='decimal' placeholder='0.00' aria-label='Allocation'></div>"+
        "<div class='al-f'><span class='al-lab'>Balance</span><input data-f='bal' readonly aria-label='Balance'></div>"+
        "<button type='button' class='al-upd' data-role='upd'>Update</button>"+
      "</div>"+
      "<div class='al-bhead'><b>Allocations Balances</b><input type='search' class='al-search' data-role='q' placeholder='Search' aria-label='Search balances'></div>"+
      "<div class='al-bbody' data-role='bbody'></div>";
    foot.innerHTML="<div class='al-ahead'><b>Allocated Balances</b><span class='al-total' data-role='total'></span></div><div class='al-abody' data-role='abody'></div>";
    function fld(n){return body.querySelector("[data-f='"+n+"']")}
    function invOf(no){return inv.filter(function(x){return x.no===no})[0]||null}
    function pendingFor(no){if(locked)return 0;var t=0;applied.forEach(function(a){if(a.no===no)t+=a.amount});return m2(t)}
    function remainingOf(no){var r=invOf(no);return r?m2(r.balance-pendingFor(no)):0}
    function totalApplied(){var t=0;applied.forEach(function(a){t+=a.amount});return m2(t)}
    function clearForm(){sel=null;['date','doc','no','amt','alloc','bal'].forEach(function(n){fld(n).value=''})}
    function fillForm(no){
      var r=invOf(no);if(!r){clearForm();return}
      sel=no;
      fld('date').value=dmy(r.date);fld('doc').value='Invoice';fld('no').value=r.no;fld('amt').value=money(r.amount);
      fld('bal').value=money(remainingOf(no));fld('alloc').value=remainingOf(no).toFixed(2);
    }
    function paintBalances(){
      var bb=body.querySelector("[data-role='bbody']");
      if(!inv.length){bb.innerHTML="<p class='al-none'>NO BALANCES TO ALLOCATE</p>";return}
      var t=q.trim().toLowerCase();
      var rows=inv.filter(function(x){return remainingOf(x.no)>0.005}).filter(function(x){return !t||[x.no,dmy(x.date),money(x.amount)].join(' ').toLowerCase().indexOf(t)>-1});
      if(!rows.length){bb.innerHTML="<p class='al-none'>"+(t?'No balances match your search':'All balances are allocated')+"</p>";return}
      bb.innerHTML="<table class='al-t'><thead><tr><th>Date</th><th>Doc Type</th><th>Doc Num</th><th>MemberName</th><th>Doc Ref</th><th class='r'>Amount</th><th class='r'>Allocation</th><th class='r'>Balance</th></tr></thead><tbody>"+
        rows.map(function(x){return "<tr class='"+(sel===x.no?'sel':'')+"' data-no='"+esc(x.no)+"'><td>"+esc(dmy(x.date))+"</td><td>Invoice</td><td>"+esc(x.no)+"</td><td></td><td></td><td class='r'>"+money(x.amount)+"</td><td class='r'>"+money(pendingFor(x.no))+"</td><td class='r'>"+money(remainingOf(x.no))+"</td></tr>"}).join('')+
        "</tbody></table><div class='al-count'>1-"+rows.length+" of "+rows.length+"</div>";
    }
    function paintApplied(){
      var ab=foot.querySelector("[data-role='abody']"),tot=foot.querySelector("[data-role='total']");
      tot.textContent='Total Allocated Amount: '+money(totalApplied());
      if(!applied.length){ab.innerHTML="<p class='al-none'>No allocations yet. Select an invoice above.</p>";return}
      var rd=cfg.date?dmy(cfg.date()):'',rn=cfg.docNo?cfg.docNo():'';
      ab.innerHTML="<table class='al-t'><thead><tr><th>Date</th><th>Doc Type</th><th>Doc Num</th><th class='r'>Amount</th><th class='r'>Allocation</th><th>AllocateTo</th><th class='c'>Actions</th></tr></thead><tbody>"+
        applied.map(function(a){return "<tr><td>"+esc(rd)+"</td><td>Receipt</td><td>"+esc(rn)+"</td><td class='r'>"+money(a.bal)+"</td><td class='r'>"+money(a.amount)+"</td><td>"+esc(a.no)+"</td><td class='c'>"+(locked?'':"<button type='button' class='al-del' data-del='"+esc(a.no)+"' aria-label='Remove allocation to "+esc(a.no)+"' title='Remove'>"+TRASH+"</button>")+"</td></tr>"}).join('')+
        "</tbody></table>";
    }
    function syncAmount(){
      var el=cfg.amount&&cfg.amount();if(!el)return;
      if(applied.length){el.value=totalApplied().toFixed(2);el.readOnly=true}
      else{el.readOnly=locked}
      el.classList.toggle('al-locked',!!el.readOnly);
    }
    function paintAll(){
      paintBalances();paintApplied();syncAmount();
      fld('alloc').disabled=locked;body.querySelector("[data-role='upd']").disabled=locked;
    }
    function update(){
      if(locked||!sel)return;
      var r=invOf(sel);if(!r)return;
      var v=m2(+String(fld('alloc').value).replace(/,/g,'')),rem=remainingOf(sel);
      if(!(v>0)){cfg.err&&cfg.err('Enter the amount to allocate to '+r.no+'.');return}
      if(v>rem+0.001){cfg.err&&cfg.err('The allocation to '+r.no+' is more than its balance of '+money(rem)+'.');return}
      var ex=applied.filter(function(a){return a.no===r.no})[0];
      if(ex)ex.amount=m2(ex.amount+v);else applied.push({no:r.no,date:r.date,amount:v,bal:rem});
      cfg.err&&cfg.err('');
      clearForm();paintAll();
    }
    body.addEventListener('click',function(e){
      if(e.target.closest("[data-role='upd']")){update();return}
      var tr=e.target.closest('tr[data-no]');if(!tr||locked)return;
      var no=tr.dataset.no;
      if(sel===no){clearForm();paintBalances();return}
      fillForm(no);paintBalances();
    });
    body.addEventListener('input',function(e){if(e.target&&e.target.dataset&&e.target.dataset.role==='q'){q=e.target.value;paintBalances()}});
    body.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target&&e.target.dataset&&e.target.dataset.f==='alloc'){e.preventDefault();update()}});
    foot.addEventListener('click',function(e){
      var b=e.target.closest('[data-del]');if(!b||locked)return;
      var no=b.dataset.del;
      applied=applied.filter(function(a){return a.no!==no});
      cfg.err&&cfg.err('');paintAll();
    });
    function setRows(acctId,list,lock){
      var acct=String(acctId||'').trim();
      inv=acct?(window.ncOpenInvoices(cfg.kind,acct)||[]):[];
      applied=(list||[]).filter(function(a){return a&&a.no}).map(function(a){return {no:String(a.no),date:String(a.date||''),amount:m2(a.amount),bal:a.bal!=null?m2(a.bal):m2(a.amount)}});
      locked=!!lock;q='';
      var s=body.querySelector("[data-role='q']");if(s)s.value='';
      clearForm();cfg.err&&cfg.err('');paintAll();
    }
    function collect(){return applied.filter(function(a){return a.amount>0}).map(function(a){return {no:a.no,date:a.date,amount:a.amount,bal:a.bal}})}
    function autoAllocate(){
      if(locked)return;
      var el=cfg.amount&&cfg.amount(),want=m2(+String(el?el.value:'').replace(/,/g,''));
      if(!(want>0)){cfg.err&&cfg.err('Enter the amount received first, then press Allocations.');return}
      applied=[];
      var rem=want,out=[];
      inv.forEach(function(r){var b=remainingOf(r.no);if(b<=0.005||rem<=0.005)return;var a=m2(Math.min(b,rem));out.push({no:r.no,date:r.date,amount:a,bal:b});rem=m2(rem-a)});
      applied=out;clearForm();
      if(!out.length)cfg.err&&cfg.err('There are no open balances to allocate.');
      else if(rem>0.005)cfg.err&&cfg.err('Only '+money(want-rem)+' of '+money(want)+' could be allocated. The amount is now the allocated total.');
      else cfg.err&&cfg.err('');
      paintAll();
    }
    return {setRows:setRows,collect:collect,autoAllocate:autoAllocate,refresh:syncAmount};
  };
  })();
  (function supplierPayments(){
    var $s=function(id){return document.getElementById(id)};
    var KEY='nc_supplier_payments';
    var list=[];try{var v0=JSON.parse(localStorage.getItem(KEY));if(Array.isArray(v0))list=v0}catch(e){}
    function save(){try{localStorage.setItem(KEY,JSON.stringify(list))}catch(e){}if(window.purchaseReportRender)window.purchaseReportRender()}
    function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    function fm(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    function dm(d){var t=String(d||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:d}
    function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
    function user(){var u=document.getElementById('uname');return (u&&u.textContent.trim())||'Moses_orege'}
    var sel={},page=0,mT=null,editing=null,posted=false;
    var selKeys=function(){return Object.keys(sel).filter(function(k){return sel[k]})};
    var byNo=function(n){return list.filter(function(r){return r.no===n})[0]};
    function note(t){$s('spMsg').textContent=t;clearTimeout(mT);mT=setTimeout(function(){$s('spMsg').textContent=''},4000)}
    function genNo(){var mx=10001000;list.forEach(function(r){var t=/^SPY([0-9]+)$/.exec(r.no);if(t&&+t[1]>mx)mx=+t[1]});return 'SPY'+(mx+1)}
    function view(){var q=$s('spq').value.trim().toLowerCase(),f=$s('spFrom').value,t=$s('spTo').value;return list.filter(function(r){if(f&&r.date<f)return false;if(t&&r.date>t)return false;return !q||[r.no,dm(r.date),r.acct,r.name,r.method,r.ref,fm(r.amount),r.branch,r.doneBy].join(' ').toLowerCase().indexOf(q)>-1}).sort(function(a,b){return String(b.date).localeCompare(String(a.date))||String(b.no).localeCompare(String(a.no))})}
    var HEAD=['DocNo','Date','GCS','A/C','Name','Amount','CashBook','Mode','AccountNo','Ref','ChequeStatus','Posted','UserName','Branch'];
    function chequeBadge(r){if(r.method!=='Cheque')return '';var k=!r.bch?['cs-unp','Unprocessed']:(String(r.chequeDate||r.date||'')>today()?['cs-pd','Post-dated']:['cs-proc','Processed']);return "<span class='cs-badge "+k[0]+"'>"+k[1]+'</span>'}
    function markTrunc(id){$s(id).querySelectorAll('tbody td').forEach(function(td){if(td.scrollWidth>td.clientWidth+1&&!td.title)td.title=td.textContent.trim()})}
    function fillCbSel(id,cur){var names=window.ncCashbookAccounts?window.ncCashbookAccounts():[];if(cur&&names.indexOf(cur)<0)names=names.concat([cur]);$s(id).innerHTML="<option value=''>CashBook...</option>"+names.map(function(c){return "<option value='"+esc(c)+"'>"+esc(c)+"</option>"}).join('');$s(id).value=cur||''}
    function render(){
      var l=view(),n=+$s('spRows').value,pages=Math.max(1,Math.ceil(l.length/n));if(page>=pages)page=pages-1;
      var from=page*n,rows=l.slice(from,from+n),all=rows.length>0&&rows.every(function(r){return sel[r.no]});
      var fF=$s('spFrom').value,fT=$s('spTo').value,fTot=l.reduce(function(t,r){return t+(+r.amount||0)},0);
      $s('spSum').innerHTML='Filter: '+((fF||fT)?'date between <b>'+(fF?dm(fF):'first')+'</b> and <b>'+(fT?dm(fT):'last')+'</b>':'<b>all dates</b>')+' and Total - <b>'+fm(fTot)+'</b>';
      $s('spCount').innerHTML='<b>'+rows.length+'</b> payments displayed out of <b>'+list.length+'</b> payments';
      $s('spt').innerHTML="<thead><tr><th><input type='checkbox' id='spAllCb' aria-label='Select all on page' "+(all?'checked':'')+'></th>'+HEAD.map(function(h){return "<th class='"+(h==='Amount'?'r':'')+"'>"+h+'</th>'}).join('')+'</tr></thead><tbody>'+(rows.length?rows.map(function(r){return "<tr class='"+(sel[r.no]?'sel':'')+"' data-code='"+esc(r.no)+"'><td><input type='checkbox' data-sel='"+esc(r.no)+"' "+(sel[r.no]?'checked':'')+" aria-label='Select "+esc(r.no)+"'></td><td><button class='lk' data-edit='"+esc(r.no)+"'>"+esc(r.no)+'</button></td><td>'+dm(r.date)+'</td><td>S</td><td>'+esc(r.acct)+'</td><td>'+esc(r.name)+"</td><td class='r'>"+fm(r.amount)+'</td><td>'+esc(r.cashbook||'')+'</td><td>'+esc(String(r.method||'').toUpperCase())+'</td><td>'+esc(r.accountNo||'')+'</td><td>'+esc(r.ref)+'</td><td>'+chequeBadge(r)+"</td><td><span class='bch"+(r.bch?'':' off')+"' title='"+(r.bch?'Posted':'Not posted')+"'></span></td><td>"+esc(r.doneBy)+'</td><td>'+esc(r.branch)+'</td></tr>'}).join(''):"<tr><td class='empty' colspan='"+(HEAD.length+1)+"'>No payments match your search.</td></tr>")+'</tbody>';
      markTrunc('spt');
      $s('spRange').textContent=l.length?(from+1)+'-'+(from+rows.length)+' of '+l.length:'0-0 of 0';
      $s('spPrev').disabled=page===0;$s('spNext').disabled=page>=pages-1;
    }
    function suppliers(){return (window.ncSuppliers&&window.ncSuppliers())||[]}
    var alloc=window.ncAllocPanel({kind:'sup',body:$s('spAllocBody'),foot:$s('spAllocFoot'),amount:function(){return $s('spAmt')},docNo:function(){return $s('spNoLabel').textContent},date:function(){return $s('spDate').value},err:function(m){$s('spErr').textContent=m}});
    function setAcct(id){var prev=$s('spAcct').value;$s('spAcct').value=id;if(prev!==id||!id)alloc.setRows($s('spAcctType').value==='Supplier'?id:'',[],posted)}
    var pick=window.ncAccountPicker({input:'spName',drop:'spNameDrop',clear:'spNameClr',caret:'spNameCar',
      accounts:function(){return suppliers().filter(function(x){return !x.blocked}).map(function(x){return {id:x.id,name:x.name}})},
      onPick:function(id){setAcct(id)},
      onTyped:function(t){if($s('spAcctType').value!=='Supplier')return;var u=String(t||'').trim().toUpperCase(),m=suppliers().filter(function(x){return !x.blocked&&String(x.name||'').trim().toUpperCase()===u});setAcct(m.length===1?String(m[0].id):'')},
      onClear:function(){if($s('spAcctType').value==='Supplier')setAcct('')}});
    function syncType(){var other=$s('spAcctType').value==='Other';$s('spIdRow').hidden=!other;pick.setMode({list:!other&&!posted,editable:!posted})}
    function showPage(on){$s('spModal').hidden=!on;$s('v-supay').hidden=!!on}
    function openForm(no){
      var r=no?byNo(no):null;editing=r?r.no:null;posted=!!(r&&r.bch);
      $s('spTitle').textContent=r?'Supplier Payment':'New Payment';$s('spCrumb').textContent=r?'Home / Cashbook / Payment':'Home / Cashbook / New Payment';$s('spNoLabel').textContent=r?r.no:'0';
      $s('spDate').value=r?r.date:today();
      $s('spAcctType').value=r?(r.acctType||'Supplier'):'Supplier';
      $s('spAcct').value=r?r.acct:'';$s('spName').value=r?r.name:'';
      $s('spMethod').value=r?r.method:'Bank Transfer';$s('spRef').value=r?r.ref:'';$s('spCashbook').value=r?(r.cashbook||''):'';$s('spAccountNo').value=r?(r.accountNo||''):'';$s('spExch').value=r&&r.exchRate?r.exchRate:'';$s('spDesc').value=r?(r.desc||''):'';
      syncType();
      $s('spChqDate').value=r?(r.chequeDate||(r.method==='Cheque'?r.date:'')):'';syncCheque();
      $s('spAmt').value=r?(+r.amount).toFixed(2):'';$s('spNote').value=r?(r.note||''):'';
      $s('spBranchLabel').textContent=r?(r.branch||'MAIN'):'MAIN';
      $s('spStatus').textContent=posted?'Posted':'Open';$s('spStatus').className=posted?'':'qf-open';
      $s('spErr').textContent='';
      ['spDate','spAcctType','spAcct','spName','spMethod','spCashbook','spAccountNo','spRef','spChqDate','spDesc','spExch','spAmt','spNote'].forEach(function(id){$s(id).disabled=posted});
      $s('spSave').disabled=posted;$s('spPost').disabled=posted;$s('spDelInForm').disabled=!r||posted;$s('spAllocBtn').disabled=posted;
      fillCbSel('spCashbook',r?(r.cashbook||''):'');$s('spPeriod').textContent=window.ncPeriodText();
      alloc.setRows($s('spAcctType').value==='Supplier'?$s('spAcct').value:'',(r&&r.allocations)||[],posted);
      showPage(true);
    }
    /* Cheque payment: the cheque date is the payment date, so the top Date follows it and is locked. */
    function syncCheque(){
      var chq=$s('spMethod').value==='Cheque';
      $s('spChqRow').hidden=!chq;
      if(chq){if(!$s('spChqDate').value)$s('spChqDate').value=$s('spDate').value||today();$s('spDate').value=$s('spChqDate').value;$s('spDate').readOnly=true}
      else $s('spDate').readOnly=false;
    }
    function build(post){
      var sup=$s('spAcctType').value==='Supplier',acct=$s('spAcct').value.trim().toUpperCase(),name=$s('spName').value.trim(),amt=+String($s('spAmt').value).replace(/,/g,''),err='',old=editing?byNo(editing):null;
      if(!$s('spDate').value)err='Choose the payment date.';
      else if($s('spMethod').value==='Cheque'&&!$s('spChqDate').value)err='Enter the cheque date.';
      else if(!acct)err=sup?'Type the supplier name and choose it from the list.':'Enter the account ID.';
      else if(!name)err='Enter the supplier name.';
      else if(!$s('spRef').value.trim())err='Enter the payment reference.';
      else if(!(amt>0))err='Enter the amount paid.';
      var allocs=sup?alloc.collect():[];
      if(!err)err=window.ncPeriodError($s('spDate').value);
      if(!err&&sup)err=window.ncCheckAllocations('sup',acct,allocs,amt);
      if(err){$s('spErr').textContent=err;return null}
      return {no:editing||genNo(),date:$s('spMethod').value==='Cheque'?$s('spChqDate').value:$s('spDate').value,cashbook:$s('spCashbook').value.trim(),accountNo:$s('spAccountNo').value.trim(),acctType:$s('spAcctType').value,exchRate:+$s('spExch').value||0,desc:$s('spDesc').value.trim(),allocations:allocs,acct:acct,name:name.toUpperCase(),method:$s('spMethod').value,ref:$s('spRef').value.trim(),chequeDate:$s('spMethod').value==='Cheque'?($s('spChqDate').value||$s('spDate').value):'',amount:+amt.toFixed(2),note:$s('spNote').value.trim(),bch:post?1:0,branch:old&&old.branch?old.branch:'MAIN',doneBy:old&&old.doneBy?old.doneBy:user()};
    }
    function commit(rec,msg){var i=list.findIndex(function(r){return r.no===rec.no});if(i>=0)list[i]=rec;else list.push(rec);if(rec.bch&&rec.allocations&&rec.allocations.length)window.ncApplyAllocations('sup',rec.acct,rec.allocations);save();showPage(false);render();note(msg)}
    $s('spForm').onsubmit=function(e){e.preventDefault();if(posted)return;var rec=build(false);if(!rec)return;commit(rec,'Payment '+rec.no+' saved. It is not posted yet.')};
    $s('spPost').onclick=function(){if(posted)return;var rec=build(true);if(!rec)return;ncVerify(function(){commit(rec,'Payment '+rec.no+' posted.')},'post supplier payment '+rec.no)};
    $s('spDelInForm').onclick=function(){if(!editing||posted)return;ncConfirmDelete('Are you sure you want to delete this supplier payment? This action cannot be undone.',function(){list=list.filter(function(r){return r.no!==editing});save();showPage(false);render();note('Supplier payment deleted.')})};
    $s('spCancel').onclick=function(){showPage(false)};
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$s('spModal').hidden)showPage(false)});
    $s('spAcctType').addEventListener('change',function(){syncType();$s('spAcct').value='';$s('spName').value='';alloc.setRows('',[],posted)});
    $s('spAllocBtn').onclick=function(){alloc.autoAllocate()};
    $s('spMethod').addEventListener('change',function(){syncCheque()});
    $s('spChqDate').addEventListener('input',function(){if($s('spMethod').value==='Cheque')$s('spDate').value=this.value});
    $s('spChqDate').addEventListener('change',function(){if($s('spMethod').value==='Cheque')$s('spDate').value=this.value});
    $s('spt').onclick=function(e){var b=e.target.closest('[data-edit]');if(b){openForm(b.dataset.edit);return}if(e.target.closest('input,button'))return;var tr=e.target.closest('tbody tr[data-code]');if(!tr)return;var k=tr.dataset.code,only=sel[k]&&selKeys().length===1;sel={};if(!only)sel[k]=1;render()};
    $s('spt').onchange=function(e){var t=e.target;if(t.id==='spAllCb'){var n=+$s('spRows').value,rows=view().slice(page*n,page*n+n);rows.forEach(function(r){sel[r.no]=t.checked?1:0});render()}else if(t.dataset&&t.dataset.sel){sel[t.dataset.sel]=t.checked?1:0;render()}};
    $s('spq').oninput=function(){page=0;render()};
    $s('spqx').onclick=function(){$s('spq').value='';page=0;render();$s('spq').focus()};
    ['spRows','spFrom','spTo'].forEach(function(id){$s(id).onchange=function(){page=0;render()}});
    $s('spPrev').onclick=function(){page--;render()};$s('spNext').onclick=function(){page++;render()};
    $s('spFilter').onclick=function(){$s('spFilt').hidden=!$s('spFilt').hidden};
    $s('spNew').onclick=function(){openForm(null)};
    $s('spEdit').onclick=function(){var k=selKeys();if(k.length!==1){note('Select one payment to edit.');return}openForm(k[0])};
    $s('spDel').onclick=function(){var k=selKeys();if(!k.length){note('Select the payments to delete first.');return}
      if(list.some(function(r){return sel[r.no]&&r.bch})){note('Posted supplier payments cannot be deleted.');return}
      ncConfirmDelete('Are you sure you want to delete '+k.length+' supplier payment(s)? This action cannot be undone.',function(){list=list.filter(function(r){return !sel[r.no]});sel={};save();render();note(k.length+' payment(s) deleted.')})};
    window.ncSupplierPayments=function(){return list};
    /* The date filter is always today when the list is opened */
    window.supplierPaymentsOpen=function(){var t=window.ncLedger.today();$s('spFrom').value=t;$s('spTo').value=t;page=0;render()};window.supplierPaymentsOpen();
  })();

  /* ---------- Customer Receipts ---------- */
  (function customerReceipts(){
    var $s=function(id){return document.getElementById(id)};
    var KEY='nc_customer_receipts';
    var list=[];try{var v0=JSON.parse(localStorage.getItem(KEY));if(Array.isArray(v0))list=v0}catch(e){}
    function save(){try{localStorage.setItem(KEY,JSON.stringify(list))}catch(e){}}
    function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    function fm(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    function dm(d){var t=String(d||'').split('-');return t.length===3?t[2]+'/'+t[1]+'/'+t[0]:d}
    function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
    function user(){var u=document.getElementById('uname');return (u&&u.textContent.trim())||'Moses_orege'}
    var sel={},page=0,mT=null,editing=null,posted=false;
    var selKeys=function(){return Object.keys(sel).filter(function(k){return sel[k]})};
    var byNo=function(n){return list.filter(function(r){return r.no===n})[0]};
    function note(t){$s('crMsg').textContent=t;clearTimeout(mT);mT=setTimeout(function(){$s('crMsg').textContent=''},4000)}
    function genNo(){var mx=10001000;list.forEach(function(r){var t=/^RCP([0-9]+)$/.exec(r.no);if(t&&+t[1]>mx)mx=+t[1]});return 'RCP'+(mx+1)}
    function view(){var q=$s('crq').value.trim().toLowerCase(),f=$s('crFrom').value,t=$s('crTo').value;return list.filter(function(r){if(f&&r.date<f)return false;if(t&&r.date>t)return false;return !q||[r.no,dm(r.date),r.acct,r.name,r.method,r.ref,fm(r.amount),r.branch,r.doneBy].join(' ').toLowerCase().indexOf(q)>-1}).sort(function(a,b){return String(b.date).localeCompare(String(a.date))||String(b.no).localeCompare(String(a.no))})}
    var HEAD=['DocNo','Date','GCS','A/C','Name','Amount','CashBook','Mode','Ref','Posted','UserName','Branch'];
    function markTrunc(id){$s(id).querySelectorAll('tbody td').forEach(function(td){if(td.scrollWidth>td.clientWidth+1&&!td.title)td.title=td.textContent.trim()})}
    function fillCbSel(id,cur){var names=window.ncCashbookAccounts?window.ncCashbookAccounts():[];if(cur&&names.indexOf(cur)<0)names=names.concat([cur]);$s(id).innerHTML="<option value=''>CashBook...</option>"+names.map(function(c){return "<option value='"+esc(c)+"'>"+esc(c)+"</option>"}).join('');$s(id).value=cur||''}
    function render(){
      var l=view(),n=+$s('crRows').value,pages=Math.max(1,Math.ceil(l.length/n));if(page>=pages)page=pages-1;
      var from=page*n,rows=l.slice(from,from+n),all=rows.length>0&&rows.every(function(r){return sel[r.no]});
      var fF=$s('crFrom').value,fT=$s('crTo').value,fTot=l.reduce(function(t,r){return t+(+r.amount||0)},0);
      $s('crSum').innerHTML='Filter: '+((fF||fT)?'date between <b>'+(fF?dm(fF):'first')+'</b> and <b>'+(fT?dm(fT):'last')+'</b>':'<b>all dates</b>')+' and Total - <b>'+fm(fTot)+'</b>';
      $s('crCount').innerHTML='<b>'+rows.length+'</b> receipts displayed out of <b>'+list.length+'</b> receipts';
      $s('crt').innerHTML="<thead><tr><th><input type='checkbox' id='crAllCb' aria-label='Select all on page' "+(all?'checked':'')+'></th>'+HEAD.map(function(h){return "<th class='"+(h==='Amount'?'r':'')+"'>"+h+'</th>'}).join('')+'</tr></thead><tbody>'+(rows.length?rows.map(function(r){return "<tr class='"+(sel[r.no]?'sel':'')+"' data-code='"+esc(r.no)+"'><td><input type='checkbox' data-sel='"+esc(r.no)+"' "+(sel[r.no]?'checked':'')+" aria-label='Select "+esc(r.no)+"'></td><td><button class='lk' data-edit='"+esc(r.no)+"'>"+esc(r.no)+'</button></td><td>'+dm(r.date)+'</td><td>C</td><td>'+esc(r.acct)+'</td><td>'+esc(r.name)+"</td><td class='r'>"+fm(r.amount)+'</td><td>'+esc(r.cashbook||'')+'</td><td>'+esc(String(r.method||'').toUpperCase())+'</td><td>'+esc(r.ref)+"</td><td><span class='bch"+(r.bch?'':' off')+"' title='"+(r.bch?'Posted':'Not posted')+"'></span></td><td>"+esc(r.doneBy)+'</td><td>'+esc(r.branch)+'</td></tr>'}).join(''):"<tr><td class='empty' colspan='"+(HEAD.length+1)+"'>No receipts match your search.</td></tr>")+'</tbody>';
      markTrunc('crt');
      $s('crRange').textContent=l.length?(from+1)+'-'+(from+rows.length)+' of '+l.length:'0-0 of 0';
      $s('crPrev').disabled=page===0;$s('crNext').disabled=page>=pages-1;
    }
    function customers(){return (window.ncCustomers&&window.ncCustomers())||[]}
    var alloc=window.ncAllocPanel({kind:'cust',body:$s('crAllocBody'),foot:$s('crAllocFoot'),amount:function(){return $s('crAmt')},docNo:function(){return $s('crNoLabel').textContent},date:function(){return $s('crDate').value},err:function(m){$s('crErr').textContent=m}});
    function setAcct(id){var prev=$s('crAcct').value;$s('crAcct').value=id;if(prev!==id||!id)alloc.setRows($s('crAcctType').value==='Customer'?id:'',[],posted)}
    var pick=window.ncAccountPicker({input:'crName',drop:'crNameDrop',clear:'crNameClr',caret:'crNameCar',
      accounts:function(){return customers().filter(function(x){return !x.blk}).map(function(x){return {id:x.id,name:x.name}})},
      onPick:function(id){setAcct(id)},
      onTyped:function(t){if($s('crAcctType').value!=='Customer')return;var u=String(t||'').trim().toUpperCase(),m=customers().filter(function(x){return !x.blk&&String(x.name||'').trim().toUpperCase()===u});setAcct(m.length===1?String(m[0].id):'')},
      onClear:function(){if($s('crAcctType').value==='Customer')setAcct('')}});
    function syncType(){var other=$s('crAcctType').value==='Other';$s('crIdRow').hidden=!other;pick.setMode({list:!other&&!posted,editable:!posted})}
    function showPage(on){$s('crModal').hidden=!on;$s('v-crec').hidden=!!on}
    function openForm(no){
      var r=no?byNo(no):null;editing=r?r.no:null;posted=!!(r&&r.bch);
      $s('crTitle').textContent=r?'Customer Receipt':'New Receipt';$s('crCrumb').textContent=r?'Home / Cashbook / Receipt':'Home / Cashbook / New Receipt';$s('crNoLabel').textContent=r?r.no:'0';
      $s('crDate').value=r?r.date:today();
      $s('crAcctType').value=r?(r.acctType||'Customer'):'Customer';
      $s('crAcct').value=r?r.acct:'';$s('crName').value=r?r.name:'';
      $s('crMethod').value=r?r.method:'Cash';$s('crChqDate').value=r?(r.chequeDate||(r.method==='Cheque'?r.date:'')):'';$s('crRef').value=r?r.ref:'';$s('crCashbook').value=r?(r.cashbook||''):'';$s('crExch').value=r&&r.exchRate?r.exchRate:'';$s('crDesc').value=r?(r.desc||''):'';
      $s('crAmt').value=r?(+r.amount).toFixed(2):'';$s('crNote').value=r?(r.note||''):'';
      syncCr();
      syncType();
      $s('crBranchLabel').textContent=r?(r.branch||'MAIN'):'MAIN';
      $s('crStatus').textContent=posted?'Posted':'Open';$s('crStatus').className=posted?'':'qf-open';
      $s('crErr').textContent='';
      ['crDate','crAcctType','crAcct','crName','crMethod','crChqDate','crCashbook','crRef','crDesc','crExch','crAmt','crNote'].forEach(function(id){$s(id).disabled=posted});
      $s('crSave').disabled=posted;$s('crPost').disabled=posted;$s('crDelInForm').disabled=!r||posted;$s('crAllocBtn').disabled=posted;
      fillCbSel('crCashbook',r?(r.cashbook||''):'');$s('crPeriod').textContent=window.ncPeriodText();
      alloc.setRows($s('crAcctType').value==='Customer'?$s('crAcct').value:'',(r&&r.allocations)||[],posted);
      showPage(true);
    }
    /* Cheque receipt: the cheque date is the receipt date, so the top Date follows it and is locked. */
    function syncCr(){
      var chq=$s('crMethod').value==='Cheque';
      $s('crChqRow').hidden=!chq;
      if(chq){if(!$s('crChqDate').value)$s('crChqDate').value=$s('crDate').value||today();$s('crDate').value=$s('crChqDate').value;$s('crDate').readOnly=true}
      else $s('crDate').readOnly=false;
    }
    function build(post){
      var cust=$s('crAcctType').value==='Customer',acct=$s('crAcct').value.trim().toUpperCase(),name=$s('crName').value.trim(),amt=+String($s('crAmt').value).replace(/,/g,''),err='',old=editing?byNo(editing):null;
      if(!$s('crDate').value)err='Choose the receipt date.';
      else if($s('crMethod').value==='Cheque'&&!$s('crChqDate').value)err='Enter the cheque date.';
      else if(!acct)err=cust?'Type the customer name and choose it from the list.':'Enter the account ID.';
      else if(!name)err='Enter the customer name.';
      else if(!$s('crRef').value.trim())err='Enter the receipt reference.';
      else if(!(amt>0))err='Enter the amount received.';
      var allocs=cust?alloc.collect():[];
      if(!err)err=window.ncPeriodError($s('crDate').value);
      if(!err&&cust)err=window.ncCheckAllocations('cust',acct,allocs,amt);
      if(err){$s('crErr').textContent=err;return null}
      return {no:editing||genNo(),date:$s('crMethod').value==='Cheque'?$s('crChqDate').value:$s('crDate').value,cashbook:$s('crCashbook').value.trim(),acctType:$s('crAcctType').value,exchRate:+$s('crExch').value||0,desc:$s('crDesc').value.trim(),allocations:allocs,acct:acct,name:name.toUpperCase(),method:$s('crMethod').value,ref:$s('crRef').value.trim(),chequeDate:$s('crMethod').value==='Cheque'?$s('crChqDate').value:'',amount:+amt.toFixed(2),note:$s('crNote').value.trim(),bch:post?1:0,branch:old&&old.branch?old.branch:'MAIN',doneBy:old&&old.doneBy?old.doneBy:user()};
    }
    function commit(rec,msg){var i=list.findIndex(function(r){return r.no===rec.no});if(i>=0)list[i]=rec;else list.push(rec);if(rec.bch&&rec.allocations&&rec.allocations.length)window.ncApplyAllocations('cust',rec.acct,rec.allocations);save();showPage(false);render();note(msg)}
    $s('crForm').onsubmit=function(e){e.preventDefault();if(posted)return;var rec=build(false);if(!rec)return;commit(rec,'Receipt '+rec.no+' saved. It is not posted yet.')};
    $s('crPost').onclick=function(){if(posted)return;var rec=build(true);if(!rec)return;ncVerify(function(){commit(rec,'Receipt '+rec.no+' posted.')},'post customer receipt '+rec.no)};
    $s('crDelInForm').onclick=function(){if(!editing||posted)return;ncConfirmDelete('Are you sure you want to delete this customer receipt? This action cannot be undone.',function(){list=list.filter(function(r){return r.no!==editing});save();showPage(false);render();note('Customer receipt deleted.')})};
    $s('crCancel').onclick=function(){showPage(false)};
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$s('crModal').hidden)showPage(false)});
    $s('crAcctType').addEventListener('change',function(){syncType();$s('crAcct').value='';$s('crName').value='';alloc.setRows('',[],posted)});
    $s('crMethod').addEventListener('change',function(){syncCr()});
    $s('crChqDate').addEventListener('input',function(){if($s('crMethod').value==='Cheque')$s('crDate').value=this.value});
    $s('crChqDate').addEventListener('change',function(){if($s('crMethod').value==='Cheque')$s('crDate').value=this.value});
    $s('crAllocBtn').onclick=function(){alloc.autoAllocate()};
    $s('crt').onclick=function(e){var b=e.target.closest('[data-edit]');if(b){openForm(b.dataset.edit);return}if(e.target.closest('input,button'))return;var tr=e.target.closest('tbody tr[data-code]');if(!tr)return;var k=tr.dataset.code,only=sel[k]&&selKeys().length===1;sel={};if(!only)sel[k]=1;render()};
    $s('crt').onchange=function(e){var t=e.target;if(t.id==='crAllCb'){var n=+$s('crRows').value,rows=view().slice(page*n,page*n+n);rows.forEach(function(r){sel[r.no]=t.checked?1:0});render()}else if(t.dataset&&t.dataset.sel){sel[t.dataset.sel]=t.checked?1:0;render()}};
    $s('crq').oninput=function(){page=0;render()};
    $s('crqx').onclick=function(){$s('crq').value='';page=0;render();$s('crq').focus()};
    ['crRows','crFrom','crTo'].forEach(function(id){$s(id).onchange=function(){page=0;render()}});
    $s('crPrev').onclick=function(){page--;render()};$s('crNext').onclick=function(){page++;render()};
    $s('crFilter').onclick=function(){$s('crFilt').hidden=!$s('crFilt').hidden};
    $s('crNew').onclick=function(){openForm(null)};
    $s('crEdit').onclick=function(){var k=selKeys();if(k.length!==1){note('Select one receipt to edit.');return}openForm(k[0])};
    $s('crDel').onclick=function(){var k=selKeys();if(!k.length){note('Select the receipts to delete first.');return}
      if(list.some(function(r){return sel[r.no]&&r.bch})){note('Posted customer receipts cannot be deleted.');return}
      ncConfirmDelete('Are you sure you want to delete '+k.length+' customer receipt(s)? This action cannot be undone.',function(){list=list.filter(function(r){return !sel[r.no]});sel={};save();render();note(k.length+' receipt(s) deleted.')})};
    window.ncCustomerReceipts=function(){return list};
    /* The date filter is always today when the list is opened */
    window.customerReceiptsOpen=function(){var t=window.ncLedger.today();$s('crFrom').value=t;$s('crTo').value=t;page=0;render()};window.customerReceiptsOpen();
  })();

  /* ---------- Analysis Report (Dashboard tab) ---------- */
  (function analysisReport(){
    var $a=function(id){return document.getElementById(id)};
    var MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var esc=function(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    function ld(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
    function money(v){return 'KSh '+Number(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    function whole(v){return 'KSh '+Math.round(v||0).toLocaleString('en-US')}
    function sh(v){var s=v<0?'-':'';v=Math.abs(v);return s+(v>=1e6?(+(v/1e6).toFixed(2))+'M':v>=1e3?(+(v/1e3).toFixed(1))+'K':Math.round(v)+'')}
    function nice(v){var e=Math.pow(10,Math.floor(Math.log10(v||1))),n=v/e,st=[1,1.2,1.5,2,2.5,3,4,5,6,8,10];for(var i=0;i<st.length;i++)if(st[i]>=n)return st[i]*e;return 10*e}
    function iso(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
    function parseISO(v){var t=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v||'');if(!t)return null;var d=new Date(+t[1],+t[2]-1,+t[3]);return d.getFullYear()===+t[1]?d:null}
    function fd(d){return d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}
    function addD(d,n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)}
    function lastDay(y,m){return new Date(y,m+1,0).getDate()}
    function span(a,b){return Math.round((b-a)/864e5)+1}
    function today(){var t=new Date();return new Date(t.getFullYear(),t.getMonth(),t.getDate())}
    function companyName(){try{var p=JSON.parse(localStorage.getItem('nc_company_profile'))||{};return p.name||'MED-AFRO SUPPLIES LIMITED'}catch(e){return 'MED-AFRO SUPPLIES LIMITED'}}
    /* Percent change. null when the earlier figure is zero, because there is nothing to compare with. */
    function pc(cur,prev){if(!prev)return cur?null:0;return (cur-prev)/Math.abs(prev)*100}

    /* Figures are read from the same records as the Sales Report and Purchase Report */
    function snap(){
      var posted=function(list,fn){return list.filter(function(r){return r.bch}).map(fn)};
      var inv=window.ncSupplierInvoices?window.ncSupplierInvoices():ld('nc_supplier_invoices_v2');
      var pay=window.ncSupplierPayments?window.ncSupplierPayments():ld('nc_supplier_payments');
      return {
        L:window.ncSalesLines?window.ncSalesLines():[],
        E:ld('nc_expenses').map(function(e){return {d:String(e.date||''),amt:+e.amount||0,acc:e.account||'Unnamed account'}}),
        I:posted(inv,function(r){return {d:String(r.date||''),amt:+r.amount||0}}).concat(posted(ld('nc_goods_returned'),function(r){return {d:String(r.date||''),amt:-(+r.amount||0)}})),
        P:posted(pay,function(r){return {d:String(r.date||''),amt:+r.amount||0}})
      };
    }
    function metrics(D,a,b){
      var A=iso(a),B=iso(b),o={sales:0,gp:0,cogs:0,exp:0,net:0,pur:0,pay:0,owed:0,nc:0,acc:{}};
      D.L.forEach(function(x){if(x.dt<a||x.dt>b)return;o.sales+=x.s;o.gp+=x.p;if(x.nc&&!x.cn)o.nc++});
      D.E.forEach(function(e){if(e.d>=A&&e.d<=B){o.exp+=e.amt;o.acc[e.acc]=(o.acc[e.acc]||0)+e.amt}});
      D.I.forEach(function(x){if(x.d>=A&&x.d<=B)o.pur+=x.amt;if(x.d<=B)o.owed+=x.amt});
      D.P.forEach(function(x){if(x.d>=A&&x.d<=B)o.pay+=x.amt;if(x.d<=B)o.owed-=x.amt});
      o.cogs=o.sales-o.gp;o.net=o.gp-o.exp;o.owed=Math.round(o.owed*100)/100;
      return o;
    }

    /* Period rules. Each period is compared with the matching earlier period. */
    function resolve(q,ca,cb){
      var t=today(),y=t.getFullYear(),m=t.getMonth(),r={};
      if(q==='today'){r.a=t;r.b=t;r.pa=addD(t,-1);r.pb=r.pa;r.label='Today';r.plabel='yesterday'}
      else if(q==='yesterday'){var yd=addD(t,-1);r.a=yd;r.b=yd;r.pa=addD(t,-2);r.pb=r.pa;r.label='Yesterday';r.plabel='the day before'}
      else if(q==='month'){r.a=new Date(y,m,1);r.b=t;r.pa=new Date(y,m-1,1);r.pb=new Date(y,m-1,Math.min(t.getDate(),lastDay(y,m-1)));r.label='This month';r.plabel='last month (same days)'}
      else if(q==='lastm'){r.a=new Date(y,m-1,1);r.b=new Date(y,m,0);r.pa=new Date(y,m-2,1);r.pb=new Date(y,m-1,0);r.label='Last month';r.plabel='the month before'}
      else if(q==='year'){r.a=new Date(y,0,1);r.b=t;r.pa=new Date(y-1,0,1);r.pb=new Date(y-1,m,Math.min(t.getDate(),lastDay(y-1,m)));r.label='This year';r.plabel='last year (same days)'}
      else if(q==='lasty'){r.a=new Date(y-1,0,1);r.b=new Date(y-1,11,31);r.pa=new Date(y-2,0,1);r.pb=new Date(y-2,11,31);r.label='Last year';r.plabel='the year before'}
      else{r.a=ca;r.b=cb;var L=span(ca,cb);r.pb=addD(ca,-1);r.pa=addD(ca,-L);r.label='Custom range';r.plabel='the same number of days before'}
      r.days=span(r.a,r.b);
      return r;
    }

    /* Buckets for the chart: days for ranges up to 62 days, otherwise calendar months */
    function buckets(a,b,mode){
      var out=[],s=a;
      while(s<=b){var e=mode==='day'?s:new Date(s.getFullYear(),s.getMonth()+1,0);if(e>b)e=b;out.push({a:s,b:e});s=addD(e,1)}
      return out;
    }
    function label(bk,mode,i){var d=bk.a;if(mode==='month')return MN[d.getMonth()]+(d.getMonth()===0?" '"+String(d.getFullYear()).slice(2):'');return (i===0||d.getDate()===1)?d.getDate()+' '+MN[d.getMonth()]:String(d.getDate())}

    function chart(D,r){
      var single=r.days===1,mode=single?'day':(r.days<=62?'day':'month');
      var B=buckets(single?addD(r.b,-13):r.a,r.b,mode),n=B.length,pB=single?[]:buckets(r.pa,r.pb,mode);
      var S=[],N=[],PN=[];
      B.forEach(function(bk){var m=metrics(D,bk.a,bk.b);S.push(m.sales);N.push(m.net)});
      pB.forEach(function(bk){PN.push(metrics(D,bk.a,bk.b).net)});
      var np=Math.min(n,PN.length),hasLine=np>0,all=S.concat(N,hasLine?PN.slice(0,np):[]);
      var hi=Math.max.apply(null,all.concat([0])),lo=Math.min.apply(null,all.concat([0]));
      var top=hi>0?nice(hi):0,bot=lo<0?-nice(-lo):0;if(top===0&&bot===0)top=1;
      var W=640,H=250,pl=62,pr=10,pt=12,pb=26,iw=W-pl-pr,ih=H-pt-pb,slot=iw/n,bw=Math.min(18,slot*.34);
      var Y=function(v){return pt+ih*(top-v)/(top-bot)},z=Y(0),axis='',g='',step=Math.ceil(n/12);
      for(var k=0;k<=4;k++){var v=top-(top-bot)*k/4,yy=Y(v);axis+="<line class='gl' x1='"+pl+"' x2='"+(W-pr)+"' y1='"+yy+"' y2='"+yy+"'/><text class='ax' x='"+(pl-6)+"' y='"+(yy+3)+"' text-anchor='end'>"+sh(v)+"</text>"}
      axis+="<line class='arp-zero' x1='"+pl+"' x2='"+(W-pr)+"' y1='"+z+"' y2='"+z+"'/>";
      B.forEach(function(bk,i){
        var cx=pl+slot*(i+.5),ys=Y(S[i]),yn=Y(N[i]),lb=esc(label(bk,mode,i));
        if(i%step===0)axis+="<text class='ax' x='"+cx+"' y='"+(H-8)+"' text-anchor='middle'>"+lb+"</text>";
        g+="<rect class='chs' x='"+(cx-bw-1)+"' y='"+Math.min(ys,z)+"' width='"+bw+"' height='"+Math.abs(ys-z)+"' rx='2'><title>"+lb+" - Sales: "+money(S[i])+"</title></rect>";
        g+="<rect class='"+(N[i]>=0?'chp':'arp-neg')+"' x='"+(cx+1)+"' y='"+Math.min(yn,z)+"' width='"+bw+"' height='"+Math.abs(yn-z)+"' rx='2'><title>"+lb+" - Net profit: "+money(N[i])+"</title></rect>";
      });
      if(hasLine){
        var pts=[];for(var j=0;j<np;j++)pts.push((pl+slot*(j+.5)).toFixed(1)+','+Y(PN[j]).toFixed(1));
        g+="<polyline class='arp-prev' points='"+pts.join(' ')+"'/>";
        for(var j2=0;j2<np;j2++)g+="<circle class='arp-prev-dot' cx='"+(pl+slot*(j2+.5)).toFixed(1)+"' cy='"+Y(PN[j2]).toFixed(1)+"' r='2.6'><title>Previous "+esc(label(pB[j2],mode,j2))+" - Net profit: "+money(PN[j2])+"</title></circle>";
      }
      var svg="<svg viewBox='0 0 "+W+" "+H+"' width='100%' role='img' aria-label='Sales and net profit compared with the previous period'>"+axis+g+"</svg>";
      var legend="<div class='lg'><span><i class='k-s'></i>Sales</span><span><i class='k-p'></i>Net profit</span>"+(hasLine?"<span><i class='arp-kl'></i>Previous period net profit</span>":'')+"</div>";
      var note=all.some(function(x){return x})?'':"<p class='hint' style='text-align:center'>No sales or expenses in this range.</p>";
      $a('arChart').innerHTML=svg+legend+note;
      $a('arGU').textContent=(mode==='day'?'Daily':'Monthly')+(single?', last 14 days to '+fd(r.b):(hasLine?', dashed line = '+r.plabel:''));
    }

    /* Plain answer to "are we going in a good direction?" */
    function verdict(c,p,r){
      if(!(c.sales||c.exp||c.pur||c.pay||c.gp))return {st:'na',tag:'No data',ans:'Not enough activity to tell yet.',lines:['Nothing has been posted for this period. Figures appear here once sales, purchases or expenses are recorded.']};
      var hasPrev=!!(p.sales||p.exp||p.pur||p.pay||p.gp),np=pc(c.net,p.net),sp=pc(c.sales,p.sales),L=[],st,tag,ans;
      if(c.net>0){
        if(hasPrev&&c.net<p.net){st='warn';tag='Watch closely';ans='Partly. The business is profitable, but profit is lower than '+r.plabel+'.'}
        else{st='good';tag='Good direction';ans=hasPrev&&c.net>p.net?'Yes. The business is profitable and better than '+r.plabel+'.':'Yes. The business is profitable in this period.'}
      }else if(c.net===0){st='warn';tag='Watch closely';ans='Not yet. The business broke even in this period.'}
      else{st='bad';tag='Action needed';ans='No. The business made a loss in this period.'}
      if(c.net>0)L.push('Net profit is '+money(c.net)+(c.sales>0?', which is '+(c.net/c.sales*100).toFixed(1)+'% of sales.':'.'));
      else if(c.net<0)L.push('Net loss is '+money(-c.net)+'. Expenses and cost of goods are higher than the sales made.');
      else L.push('Sales exactly cover the cost of goods and expenses.');
      if(!hasPrev)L.push('There are no figures for '+r.plabel+' to compare with.');
      else if(np===null)L.push('There was no net profit in '+r.plabel+' to compare with.');
      else L.push('Compared with '+r.plabel+', net profit is '+(np>=0?'up ':'down ')+Math.abs(np).toFixed(1)+'%.');
      if(sp!==null&&sp!==0)L.push('Sales are '+(sp>0?'up ':'down ')+Math.abs(sp).toFixed(1)+'% on '+r.plabel+'.');
      if(c.gp>0&&c.exp>c.gp)L.push('Expenses of '+money(c.exp)+' are larger than the gross profit of '+money(c.gp)+', which is what pulls the result down.');
      if(c.pur>0&&c.pur>c.sales)L.push('Purchases of '+money(c.pur)+' are higher than the sales of '+money(c.sales)+', so stock is building up faster than it sells.');
      if(c.owed>0)L.push(money(c.owed)+' is still owed to suppliers at the end of this period.');
      if(c.nc>0)L.push(c.nc+(c.nc===1?' sold line has':' sold lines have')+' no cost price in Inventory Setup, so profit on '+(c.nc===1?'it is':'them is')+' overstated until the cost is entered.');
      return {st:st,tag:tag,ans:ans,lines:L};
    }

    function dtxt(v,r,good){
      if(v===null)return {t:'No figures for '+r.plabel,c:'flat'};
      if(Math.abs(v)<0.05)return {t:'No change on '+r.plabel,c:'flat'};
      var up=v>0;return {t:(up?'▲ ':'▼ ')+Math.abs(v).toFixed(1)+'% vs '+r.plabel,c:good===null?'flat':(up===good?'up':'down')};
    }
    function kpis(c,p,r){
      var mc=c.sales?c.net/c.sales*100:0,mp=p.sales?p.net/p.sales*100:null,md;
      if(mp===null)md={t:'No figures for '+r.plabel,c:'flat'};
      else if(Math.abs(mc-mp)<0.05)md={t:'No change on '+r.plabel,c:'flat'};
      else md={t:(mc>mp?'▲ ':'▼ ')+Math.abs(mc-mp).toFixed(1)+' pts vs '+r.plabel,c:mc>mp?'up':'down'};
      var cards=[
        ['Sales',whole(c.sales),dtxt(pc(c.sales,p.sales),r,true)],
        ['Purchases (net of returns)',whole(c.pur),dtxt(pc(c.pur,p.pur),r,null)],
        ['Expenses',whole(c.exp),dtxt(pc(c.exp,p.exp),r,false)],
        ['Gross profit',whole(c.gp),dtxt(pc(c.gp,p.gp),r,true)],
        ['Net profit',whole(c.net),dtxt(pc(c.net,p.net),r,true)],
        ['Net margin',mc.toFixed(1)+'%',md]
      ];
      $a('arKpis').innerHTML=cards.map(function(k){return "<div class='arp-kpi'><small>"+esc(k[0])+"</small><b>"+esc(k[1])+"</b><span class='arp-d "+k[2].c+"'>"+esc(k[2].t)+"</span></div>"}).join('');
    }

    function table(id,head,rows){
      $a(id).innerHTML="<thead><tr>"+head.map(function(h,i){return "<th>"+esc(h)+"</th>"}).join('')+"</tr></thead><tbody>"+rows.join('')+"</tbody>";
    }
    function chgAmt(v){return v===null?'n/a':(v>=0?'+':'')+v.toFixed(1)+'%'}
    function chgPts(d){return (d>=0?'+':'')+d.toFixed(1)+' pts'}
    function amtRow(lbl,cv,pv,bold){return "<tr"+(bold?" class='tot'":"")+"><td>"+esc(lbl)+"</td><td>"+money(cv)+"</td><td>"+money(pv)+"</td><td>"+chgAmt(pc(cv,pv))+"</td></tr>"}
    function pctRow(lbl,cv,pv){return "<tr><td>"+esc(lbl)+"</td><td>"+cv.toFixed(1)+"%</td><td>"+pv.toFixed(1)+"%</td><td>"+chgPts(cv-pv)+"</td></tr>"}

    function tables(c,p){
      var gm=function(o){return o.sales?o.gp/o.sales*100:0},nm=function(o){return o.sales?o.net/o.sales*100:0};
      table('arPL',['Line','This period','Previous','Change'],[
        amtRow('Sales (after discount and credit notes, excl. VAT)',c.sales,p.sales),
        amtRow('Less: cost of goods sold',c.cogs,p.cogs),
        amtRow('Gross profit',c.gp,p.gp,true),
        pctRow('Gross margin',gm(c),gm(p)),
        amtRow('Less: expenses',c.exp,p.exp),
        amtRow('Net profit',c.net,p.net,true),
        pctRow('Net margin',nm(c),nm(p))
      ]);
      table('arSup',['Line','This period','Previous','Change'],[
        amtRow('Purchases received (net of goods returned)',c.pur,p.pur),
        amtRow('Payments made to suppliers',c.pay,p.pay),
        amtRow('Owed to suppliers at period end',c.owed,p.owed,true)
      ]);
      var names={};Object.keys(c.acc).concat(Object.keys(p.acc)).forEach(function(k){names[k]=1});
      var list=Object.keys(names).sort(function(x,y){return ((c.acc[y]||0)-(c.acc[x]||0))||x.localeCompare(y)});
      var share=function(v){return c.sales?(v/c.sales*100).toFixed(1)+'%':'n/a'};
      var rows=list.map(function(k){var cv=c.acc[k]||0,pv=p.acc[k]||0;return "<tr><td>"+esc(k)+"</td><td>"+money(cv)+"</td><td>"+money(pv)+"</td><td>"+chgAmt(pc(cv,pv))+"</td><td>"+share(cv)+"</td></tr>"});
      rows.push("<tr class='tot'><td>Total expenses</td><td>"+money(c.exp)+"</td><td>"+money(p.exp)+"</td><td>"+chgAmt(pc(c.exp,p.exp))+"</td><td>"+share(c.exp)+"</td></tr>");
      if(!list.length)rows.unshift("<tr><td colspan='5' style='text-align:center;padding:14px'>No expenses recorded in either period</td></tr>");
      table('arExp',['Expense account','This period','Previous','Change','% of sales'],rows);
    }

    window.analysisRender=function(){
      var q=$a('arQ').value,cu=q==='custom';
      $a('arFrom').closest('label').style.display=cu?'':'none';$a('arTo').closest('label').style.display=cu?'':'none';
      var ca=parseISO($a('arFrom').value),cb=parseISO($a('arTo').value);
      if(cu){
        if(!ca||!cb){$a('arErr').textContent='Choose both dates for a custom range.';return}
        if(ca>cb){$a('arErr').textContent='The start date must be on or before the end date.';return}
      }
      $a('arErr').textContent='';
      var r=resolve(q,ca,cb),D=snap(),c=metrics(D,r.a,r.b),p=metrics(D,r.pa,r.pb),v=verdict(c,p,r);
      var per=fd(r.a)+' to '+fd(r.b)+' ('+r.days+(r.days===1?' day':' days')+'), compared with '+fd(r.pa)+' to '+fd(r.pb);
      $a('arPeriod').textContent=per;$a('arPh').textContent=per;$a('arCo').textContent=companyName();
      $a('arVerdict').innerHTML="<div class='arp-vh'><span class='arp-q'>Are we going in a good direction?</span><span class='arp-st arp-st-"+v.st+"'>"+esc(v.tag)+"</span></div><p class='arp-ans'>"+esc(v.ans)+"</p><ul>"+v.lines.map(function(t){return '<li>'+esc(t)+'</li>'}).join('')+"</ul>";
      kpis(c,p,r);
      chart(D,r);
      tables(c,p);
      $a('arNote').textContent='Sales are after discount, excluding VAT and after posted credit notes. Cost of goods uses each item\'s cost price from Inventory Setup. Gross profit equals the Total Profit on the Sales Report. Net profit is gross profit less the expenses recorded under Financial Records. Purchases are stock bought: they reduce profit only when the stock is sold, so they are shown for stock and cash context.';
    };

    $a('arQ').addEventListener('change',function(){
      if(this.value==='custom'&&(!$a('arFrom').value||!$a('arTo').value)){var t=today();$a('arFrom').value=iso(new Date(t.getFullYear(),t.getMonth(),1));$a('arTo').value=iso(t)}
      window.analysisRender();
    });
    $a('arFrom').addEventListener('change',function(){window.analysisRender()});
    $a('arTo').addEventListener('change',function(){window.analysisRender()});
    /* Print: copy the report into a print area directly under the page body, so it flows over as many pages as it needs */
    $a('arPrint').addEventListener('click',function(){
      var old=document.getElementById('arPrintHost');if(old)old.remove();
      var host=document.createElement('div');host.id='arPrintHost';
      var copy=$a('rpAnalysis').cloneNode(true);
      copy.removeAttribute('hidden');copy.removeAttribute('id');
      copy.querySelectorAll('.arp-print,.arp-filter,.msg').forEach(function(e){e.remove()});
      copy.querySelectorAll('[id]').forEach(function(e){e.removeAttribute('id')});
      host.appendChild(copy);document.body.appendChild(host);
      document.body.classList.add('ar-printing');
      var done=function(){document.body.classList.remove('ar-printing');var hh=document.getElementById('arPrintHost');if(hh)hh.remove();window.removeEventListener('afterprint',done)};
      window.addEventListener('afterprint',done);
      window.print();
    });
  })();

  /* ---------- Purchase Report (Dashboard tab) ---------- */
  (function purchaseReport(){
    var $p=function(id){return document.getElementById(id)};
    var MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var esc=function(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
    function ld(k){try{var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch(e){return []}}
    function money(v){return 'KSh '+Number(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    function sh(v){return v>=1e6?(+(v/1e6).toFixed(2))+'M':v>=1e3?(+(v/1e3).toFixed(1))+'K':Math.round(v)+''}
    function nice(v){var e=Math.pow(10,Math.floor(Math.log10(v||1))),n=v/e,st=[1,1.2,1.5,2,2.5,3,4,5,6,8,10];for(var i=0;i<st.length;i++)if(st[i]>=n)return st[i]*e;return 10*e}
    function pd(v){var t=(v||'').split('/');if(t.length!==3)return null;var d=+t[0],m=+t[1],y=+t[2],o=new Date(y,m-1,d);return (y>=2000&&y<=2200&&o.getFullYear()===y&&o.getMonth()===m-1&&o.getDate()===d)?o:null}
    function dmy(d){return ('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear()}
    function iso(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
    function fd(d){return d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}
    function addD(d,n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)}
    /* Posted records only: invoices from the Supplier Invoices list, payments from the Supplier Payments list */
    /* Posted goods returned count against purchases and the amount owed, as negative invoices that are not counted as received */
    function returns(){return ld('nc_goods_returned').filter(function(r){return r.bch}).map(function(r){return {d:String(r.date||''),amt:-(+r.amount||0),k:r.acct||r.name,nm:r.name||r.acct,r:1}})}
    function invoices(){return (window.ncSupplierInvoices?window.ncSupplierInvoices():ld('nc_supplier_invoices_v2')).filter(function(r){return r.bch}).map(function(r){return {d:String(r.date||''),amt:+r.amount||0,k:r.acct||r.name,nm:r.name||r.acct}})}
    function payments(){return (window.ncSupplierPayments?window.ncSupplierPayments():ld('nc_supplier_payments')).filter(function(r){return r.bch}).map(function(r){return {d:String(r.date||''),amt:+r.amount||0,k:r.acct||r.name,nm:r.name||r.acct}})}
    /* Quick ranges match the Sales Report */
    function quick(v){var t=new Date(),a=new Date(t.getFullYear(),t.getMonth(),t.getDate()),b=new Date(a);
      if(v==='today')return [a,b];
      if(v==='yesterday'){a.setDate(a.getDate()-1);return [a,new Date(a)]}
      if(v==='7'){a.setDate(a.getDate()-6);return [a,b]}
      if(v==='week'){a.setDate(a.getDate()-(t.getDay()+6)%7);return [a,b]}
      if(v==='lastw'){a=new Date(t.getFullYear(),t.getMonth(),t.getDate()-(t.getDay()+6)%7-7);return [a,new Date(a.getFullYear(),a.getMonth(),a.getDate()+6)]}
      if(v==='30'){a.setDate(a.getDate()-29);return [a,b]}
      if(v==='month')return [new Date(t.getFullYear(),t.getMonth(),1),b];
      if(v==='lastm')return [new Date(t.getFullYear(),t.getMonth()-1,1),new Date(t.getFullYear(),t.getMonth(),0)];
      if(v==='year')return [new Date(t.getFullYear(),0,1),b];
      return null;
    }
    function setQuick(v){var r=quick(v);if(!r)return;$p('pa').value=dmy(r[0]);$p('pb').value=dmy(r[1]);$p('pq').value=v}
    /* Totals of posted records dated a to b (yyyy-mm-dd), optionally for one supplier */
    function sum(L,a,b,k){var o={n:0,s:0};L.forEach(function(x){if(x.d>=a&&x.d<=b&&(!k||x.k===k)){if(!x.r)o.n++;o.s+=x.amt}});return o}
    /* Unpaid at the end of a period: everything posted up to that date, less payments posted up to that date */
    function owedAt(I,P,b,k){var s=0;I.forEach(function(x){if(x.d<=b&&(!k||x.k===k))s+=x.amt});P.forEach(function(x){if(x.d<=b&&(!k||x.k===k))s-=x.amt});return Math.round(s*100)/100}
    function spark(vals,cls){
      var W=72,H=30,p=3,n=vals.length,hi=Math.max.apply(null,vals.concat([0]));
      var Y=function(v){return hi?p+(H-2*p)*(1-v/hi):H-p},X=function(i){return n>1?p+(W-2*p)*i/(n-1):W/2};
      var P2=vals.map(function(v,i){return [X(i),Y(v)]}),dd=[],mm=[],k,path,h,al,be,s2,tau;
      for(k=0;k<n-1;k++)dd.push((P2[k+1][1]-P2[k][1])/((P2[k+1][0]-P2[k][0])||1));
      if(n===2)mm=[dd[0],dd[0]];
      else if(n>2){mm[0]=dd[0];mm[n-1]=dd[n-2];for(k=1;k<n-1;k++)mm[k]=dd[k-1]*dd[k]<=0?0:(dd[k-1]+dd[k])/2;}
      for(k=0;k<n-1;k++){if(!dd[k]){mm[k]=0;mm[k+1]=0}else{al=mm[k]/dd[k];be=mm[k+1]/dd[k];s2=al*al+be*be;if(s2>9){tau=3/Math.sqrt(s2);mm[k]=tau*al*dd[k];mm[k+1]=tau*be*dd[k]}}}
      path=n?'M'+P2[0][0].toFixed(2)+','+P2[0][1].toFixed(2):'';
      for(k=0;k<n-1;k++){h=P2[k+1][0]-P2[k][0];path+=' C'+(P2[k][0]+h/3).toFixed(2)+','+(P2[k][1]+mm[k]*h/3).toFixed(2)+' '+(P2[k+1][0]-h/3).toFixed(2)+','+(P2[k+1][1]-mm[k+1]*h/3).toFixed(2)+' '+P2[k+1][0].toFixed(2)+','+P2[k+1][1].toFixed(2)}
      var last=n?P2[n-1]:[W-p,H-p];
      return "<svg class='spk "+cls+"' viewBox='0 0 "+W+" "+H+"' width='"+W+"' height='"+H+"' aria-hidden='true'><line class='gl' x1='0' x2='"+W+"' y1='"+Y(0)+"' y2='"+Y(0)+"'/><path d='"+path+"' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/><circle cx='"+last[0]+"' cy='"+last[1]+"' r='2.5' fill='currentColor'/></svg>";
    }
    var runK=0,runB=0,reduceMotion=function(){return window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches};
    function animateKpis(KP){
      var id=++runK,els=document.querySelectorAll('#pkp b[data-kpi]');
      if(reduceMotion()){els.forEach(function(el){var k=KP[+el.dataset.kpi];el.textContent=k[3](k[2])});return}
      var start=null,DUR=900;
      function step(now){
        if(id!==runK)return;
        if(start===null)start=now;
        var p=Math.min(1,(now-start)/DUR),e=1-Math.pow(1-p,3);
        els.forEach(function(el){var k=KP[+el.dataset.kpi];el.textContent=k[3](p<1?k[2]*e:k[2])});
        if(p<1)requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }
    function drawBars(host,frame){
      var id=++runB;
      host.innerHTML=frame(0);
      if(reduceMotion()){host.innerHTML=frame(1);return}
      var t0=null,DUR=450;
      function grow(now){if(id!==runB)return;if(t0===null)t0=now;var p=Math.min(1,(now-t0)/DUR),e=1-Math.pow(1-p,3);host.innerHTML=frame(e);if(p<1)requestAnimationFrame(grow)}
      requestAnimationFrame(grow);
    }
    function render(){
      var a=pd($p('pa').value),b=pd($p('pb').value);
      if(!a||!b||a>b){$p('pdErr').textContent=(!a||!b)?'Enter valid dates as dd/mm/yyyy (year 2000 to 2200).':'Start date must be on or before the end date.';return}
      $p('pdErr').textContent='';
      var INV=invoices().concat(returns()),PAY=payments(),A=iso(a),B=iso(b);
      /* Supplier list: every supplier with a posted invoice or payment */
      var names={};INV.concat(PAY).forEach(function(x){if(!names[x.k])names[x.k]=x.nm});
      var keys=Object.keys(names).sort(function(u,v){return names[u].localeCompare(names[v])});
      var prevK=$p('ps').value;
      $p('ps').innerHTML="<option value=''>All suppliers</option>"+keys.map(function(k){return "<option value='"+esc(k)+"'>"+esc(names[k])+"</option>"}).join('');
      $p('ps').value=names[prevK]?prevK:'';
      var K=$p('ps').value,fI=K?INV.filter(function(x){return x.k===K}):INV,fP=K?PAY.filter(function(x){return x.k===K}):PAY;
      /* The period before this one, of equal length, for the change figures */
      var span=Math.round((b-a)/864e5)+1,pA=iso(addD(a,-span)),pB=iso(addD(a,-1));
      var cI=sum(fI,A,B),cP=sum(fP,A,B),vI=sum(fI,pA,pB),vP=sum(fP,pA,pB);
      var owed=owedAt(fI,fP,B),owedPrev=owedAt(fI,fP,pB);
      var chg=function(x,y,mode){var d=x-y,inv=mode==='owed',up=inv?d<0:d>0,down=inv?d>0:d<0;return {cls:mode==='neutral'?'flat':up?'up':down?'down':'flat',pc:y?d/Math.abs(y)*100:null}};
      /* Buckets: days for ranges up to 62 days, then months, then years when there are more than 24 months */
      var groups=[],unit;
      if(span<=62){unit='day';for(var t=new Date(a);t<=b;t=addD(t,1))groups.push({l:t.getDate()+' '+MN[t.getMonth()],a:iso(t),b:iso(t)})}
      else{
        unit='month';var y=a.getFullYear(),m=a.getMonth();
        while(y<b.getFullYear()||(y===b.getFullYear()&&m<=b.getMonth())){
          var ms=iso(new Date(y,m,1)),me=iso(new Date(y,m+1,0));
          groups.push({l:MN[m]+(a.getFullYear()!==b.getFullYear()?' '+String(y).slice(2):''),a:ms<A?A:ms,b:me>B?B:me,y:String(y)});
          if(++m>11){m=0;y++}
        }
        if(groups.length>24){unit='year';var gy=[],seen={};groups.forEach(function(g){if(!seen[g.y]){seen[g.y]={l:g.y,a:g.a,b:g.b,y:g.y};gy.push(seen[g.y])}else seen[g.y].b=g.b});groups=gy}
      }
      var R=groups.map(function(g){return {i:sum(fI,g.a,g.b),p:sum(fP,g.a,g.b),o:owedAt(fI,fP,g.b)}});
      /* Running totals for the sparklines; the unpaid line shows the balance at each bucket end */
      var cn=0,cs=0,cy=0,TS=[[],[],[],[]];
      R.forEach(function(r){cn+=r.i.n;cs+=r.i.s;cy+=r.p.s;TS[0].push(cn);TS[1].push(cs);TS[2].push(cy);TS[3].push(Math.max(0,r.o))});
      var KP=[
        ['▤','Invoices Received',cI.n,function(v){return Math.round(v).toLocaleString('en-US')},chg(cI.n,vI.n,'neutral')],
        ['KSh','Total Purchases',cI.s,money,chg(cI.s,vI.s,'neutral')],
        ['✔','Payments Made',cP.s,money,chg(cP.s,vP.s,'neutral')],
        ['⚠','Unpaid to Suppliers',owed,money,chg(owed,owedPrev,'owed')]
      ];
      var kpiHtml=function(k,i){var c=k[4],pct=c.pc===null?'—':((c.pc>0?'+':'')+c.pc.toFixed(1)+'%');return "<div class='spkrow'>"+spark(TS[i],c.cls)+"<span class='spkp "+c.cls+"' title='vs the previous period of the same length'>"+pct+"</span></div>"};
      $p('pkp').innerHTML=KP.map(function(k,i){return "<div class='box kpi'><i>"+k[0]+"</i><div><small>"+k[1]+"</small><b data-kpi='"+i+"'>"+k[3](0)+"</b>"+kpiHtml(k,i)+"</div></div>"}).join('');
      animateKpis(KP);
      $p('dper').textContent='📅 '+fd(a)+' - '+fd(b)+(K?' · '+names[K]:'');
      /* Purchases versus payments bar graph */
      var n=groups.length,S=R.map(function(r){return r.i.s}),PS=R.map(function(r){return r.p.s});
      var scaleMax=nice(Math.max.apply(null,S.concat(PS).concat([1]))),stepL=Math.ceil(n/12);
      var W=600,H=230,pl=60,pr=10,pt=12,pb=26,iw=W-pl-pr,ih=H-pt-pb,base=pt+ih,slot=iw/n,bw=Math.min(18,slot*.36);
      var axis='';
      for(var q=0;q<=4;q++){var yy=pt+ih*q/4;axis+="<line class='gl' x1='"+pl+"' x2='"+(W-pr)+"' y1='"+yy+"' y2='"+yy+"'/><text class='ax' x='"+(pl-6)+"' y='"+(yy+3)+"' text-anchor='end'>"+sh(scaleMax*(4-q)/4)+"</text>"}
      groups.forEach(function(gr,i){var lx=pl+slot*(i+.5);if(i%stepL===0)axis+="<text class='ax' x='"+lx+"' y='"+(H-8)+"' text-anchor='"+(lx>W-40?'end':'middle')+"'>"+esc(gr.l)+"</text>"});
      var frame=function(e){
        var g='';
        groups.forEach(function(gr,i){
          var cx=pl+slot*(i+.5),hs=ih*Math.max(0,S[i])/scaleMax*e,hp=ih*Math.max(0,PS[i])/scaleMax*e;
          g+="<rect class='chs' x='"+(cx-bw-1)+"' y='"+(base-hs)+"' width='"+bw+"' height='"+hs+"' rx='2'><title>"+esc(gr.l)+" - Purchases: "+money(S[i])+"</title></rect><rect class='chp' x='"+(cx+1)+"' y='"+(base-hp)+"' width='"+bw+"' height='"+hp+"' rx='2'><title>"+esc(gr.l)+" - Payments: "+money(PS[i])+"</title></rect>";
        });
        return "<svg viewBox='0 0 "+W+" "+H+"' width='100%' role='img' aria-label='Purchases versus payments bar graph'>"+axis+g+"</svg>";
      };
      var none=!S.concat(PS).some(function(v){return v>0});
      $p('pc').innerHTML="<div class='pcp'></div><div class='lg'><span><i class='k-s'></i>Purchases (KSh)</span><span><i class='k-p'></i>Payments (KSh)</span></div>"+(none?"<p class='hint' style='text-align:center'>No purchases or payments in this period.</p>":'');
      drawBars($p('pc').querySelector('.pcp'),frame);
      $p('pcU').textContent='by '+unit;
      /* Supplier rows: anyone with activity in the period or an unpaid balance at its end */
      var rowsS=keys.filter(function(k){return !K||k===K}).map(function(k){var ci=sum(fI,A,B,k),cp=sum(fP,A,B,k);return {k:k,nm:names[k],n:ci.n,pur:ci.s,pay:cp.s,owed:owedAt(fI,fP,B,k)}}).filter(function(r){return r.n||r.pay||Math.abs(r.owed)>=0.005}).sort(function(u,v){return v.pur-u.pur||v.owed-u.owed||u.nm.localeCompare(v.nm)});
      var tot=rowsS.reduce(function(o,r){o.n+=r.n;o.pur+=r.pur;o.pay+=r.pay;o.owed+=r.owed;return o},{n:0,pur:0,pay:0,owed:0});
      tot.owed=Math.round(tot.owed*100)/100;
      var tops=rowsS.filter(function(r){return r.pur>0}).slice(0,5),tmx=tops.length?tops[0].pur:1;
      $p('tsu').innerHTML=tops.length?"<ol class='tc'>"+tops.map(function(t,i){return "<li><div class='tr'><span class='rk'>"+(i+1)+"</span><b>"+esc(t.nm)+"</b></div><div class='tb'><i style='width:"+(t.pur/tmx*100)+"%'></i></div><small>"+money(t.pur)+' · '+(cI.s?(t.pur/cI.s*100).toFixed(1):'0.0')+"%</small></li>"}).join('')+"</ol>":"<p class='hint'>No purchases in this period.</p>";
      /* Post-dated cheques: supplier cheques whose clearing date is after today. Not affected by the period filter. */
      var d0=new Date(),nowIso=d0.getFullYear()+'-'+('0'+(d0.getMonth()+1)).slice(-2)+'-'+('0'+d0.getDate()).slice(-2);
      var clearsOn=function(r){return String(r.chequeDate||r.date||'')};
      var pdc=(window.ncSupplierPayments?window.ncSupplierPayments():[]).filter(function(r){return r.method==='Cheque'&&clearsOn(r)>nowIso}).sort(function(a,b){return clearsOn(a).localeCompare(clearsOn(b))||String(a.name).localeCompare(String(b.name))});
      var pdays={},porder=[];
      pdc.forEach(function(r){var d=clearsOn(r);if(!pdays[d]){pdays[d]={rows:[],sum:0};porder.push(d)}pdays[d].rows.push(r);pdays[d].sum+=Number(r.amount)||0});
      var pdcTotal=pdc.reduce(function(t,r){return t+(Number(r.amount)||0)},0);
      var longDate=function(iso){var p=iso.split('-');return new Date(+p[0],+p[1]-1,+p[2]).toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short',year:'numeric'})};
      $p('pdcN').textContent=pdc.length?pdc.length+' cheque(s) · '+money(pdcTotal):'';
      $p('pdc').innerHTML=pdc.length?"<table id='pdcT'><thead><tr><th>Supplier · cheque no.</th><th class='r'>Amount</th></tr></thead><tbody>"+porder.map(function(d){
          var g=pdays[d];
          return "<tr class='pdc-day'><td colspan='2'>Clears "+esc(longDate(d))+" · "+g.rows.length+" cheque(s)</td><td class='r'>"+money(g.sum)+"</td></tr>"+g.rows.map(function(r){return "<tr><td>"+esc(r.name)+"<div class='pdc-ref'>"+esc(r.ref)+(r.bch?'':" <span class='pdc-np'>not posted</span>")+"</div></td><td class='r'>"+money(Number(r.amount)||0)+"</td></tr>"}).join('');
        }).join('')+"</tbody></table>":"<p class='hint'>No post-dated cheques.</p>";
      $p('pt').innerHTML="<thead><tr><th>Supplier</th><th class='r'>Invoices</th><th class='r'>Purchases</th><th class='r'>Payments</th><th class='r'>Unpaid</th></tr></thead><tbody>"+(rowsS.length?rowsS.map(function(r){return "<tr><td>"+esc(r.nm)+"</td><td class='r'>"+r.n+"</td><td class='r'>"+money(r.pur)+"</td><td class='r'>"+money(r.pay)+"</td><td class='r'>"+money(r.owed)+"</td></tr>"}).join(''):"<tr><td colspan='5' class='empty'>No supplier activity in this period</td></tr>")+"</tbody><tfoot><tr><td>Grand Total</td><td class='r'>"+tot.n+"</td><td class='r'>"+money(tot.pur)+"</td><td class='r'>"+money(tot.pay)+"</td><td class='r'>"+money(tot.owed)+"</td></tr></tfoot>";
    }
    $p('pq').onchange=function(){if(quick(this.value)){setQuick(this.value);render()}};
    ['pa','pb'].forEach(function(id){
      var nat=$p(id+'n');
      $p(id).oninput=function(){$p('pq').value='';var d=this.value.replace(/\D/g,'').slice(0,8);this.value=d.slice(0,2)+(d.length>2?'/'+d.slice(2,4):'')+(d.length>4?'/'+d.slice(4):'');if(d.length===8)render()};
      nat.onchange=function(){var t=nat.value.split('-');if(t.length===3){$p(id).value=t[2]+'/'+t[1]+'/'+t[0];$p('pq').value='';render()}};
      nat.addEventListener('pointerdown',function(){var o=pd($p(id).value);if(o)nat.value=iso(o)});
      $p(id).parentNode.querySelector('.cal').onclick=function(){var o=pd($p(id).value);if(o)nat.value=iso(o);try{nat.showPicker()}catch(e){nat.focus()}};
    });
    $p('ps').onchange=function(){render()};
    $p('preset').onclick=function(){$p('ps').value='';setQuick('today');render()};
    /* Called when the Purchase tab opens and after any supplier invoice or payment is saved */
    window.purchaseReportRender=function(){if($p('pq').value==='today')setQuick('today');render()};
    setQuick('today');render();
  })();

  /* ---------- Cashbook Acc Setup ---------- */
  (function cbAcc(){
    var $s=function(id){return document.getElementById(id)};
    var KEY='nc_cashbook_accounts',editId=null;
    function load(){try{var v=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(v)?v:[]}catch(e){return[]}}
    function store(list){localStorage.setItem(KEY,JSON.stringify(list))}
    function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    function sorted(list){return list.slice().sort(function(a,b){return String(a.name).localeCompare(String(b.name))})}
    window.ncCashbookAccounts=function(){return sorted(load()).map(function(a){return a.name})};
    function err(t){$s('cbaErr').textContent=t||''}
    function clearForm(){editId=null;$s('cbaName').value='';$s('cbaNo').value='';$s('cbaSave').textContent='Save';err('')}
    function render(){
      var list=sorted(load());
      $s('cbaCount').textContent=list.length+(list.length===1?' cashbook account':' cashbook accounts')+' set up';
      $s('cbaRows').innerHTML=list.length?list.map(function(a){return '<tr><td>'+esc(a.name)+'</td><td>'+esc(a.accountNo||'')+'</td><td><button type="button" class="ia-b" data-cba-edit="'+esc(a.id)+'">Edit</button> <button type="button" class="ia-r" data-cba-del="'+esc(a.id)+'">Delete</button></td></tr>'}).join(''):'<tr><td colspan="3" style="text-align:center;padding:16px">No cashbook accounts set up yet</td></tr>';
    }
    function save(e){
      e.preventDefault();
      var name=$s('cbaName').value.trim(),no=$s('cbaNo').value.trim(),list=load();
      if(!name){err('Enter the cashbook account name.');$s('cbaName').focus();return}
      if(list.some(function(a){return a.id!==editId&&String(a.name).toLowerCase()===name.toLowerCase()})){err('A cashbook account named "'+name+'" already exists.');return}
      if(editId){list=list.map(function(a){return a.id===editId?{id:a.id,name:name,accountNo:no,createdAt:a.createdAt}:a})}
      else{list.push({id:'cba'+Date.now()+Math.floor(Math.random()*1000),name:name,accountNo:no,createdAt:new Date().toISOString()})}
      store(list);clearForm();render();
    }
    function startEdit(id){
      var a=load().find(function(x){return x.id===id});if(!a)return;
      editId=id;$s('cbaName').value=a.name;$s('cbaNo').value=a.accountNo||'';$s('cbaSave').textContent='Update';err('');$s('cbaName').focus();
    }
    function remove(id){
      var a=load().find(function(x){return x.id===id});if(!a)return;
      window.ncConfirmDelete('Are you sure you want to delete the cashbook account "'+a.name+'"? Receipts and payments already posted keep their cashbook name.',function(){
        store(load().filter(function(x){return x.id!==id}));if(editId===id)clearForm();render();
      },'Delete cashbook account');
    }
    $s('cbaForm').addEventListener('submit',save);
    $s('cbaClear').onclick=clearForm;
    $s('cbaNew').onclick=function(){clearForm();$s('cbaName').focus()};
    $s('cbaRows').addEventListener('click',function(ev){
      var b=ev.target.closest('button');if(!b)return;
      if(b.dataset.cbaEdit)startEdit(b.dataset.cbaEdit);else if(b.dataset.cbaDel)remove(b.dataset.cbaDel);
    });
    window.cbAccOpen=function(){clearForm();render()};
    render();
  })();

  /* ---------- General Ledger: Expense Account Setup and Expenses ---------- */
  (function glExpenses(){
    var $s=function(id){return document.getElementById(id)};
    var ACC_KEY='nc_expense_accounts',EXP_KEY='nc_expenses',accEdit=null,expEdit=null;
    function readList(k){try{var v=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(v)?v:[]}catch(e){return[]}}
    function accounts(){return readList(ACC_KEY)}
    function expenses(){return readList(EXP_KEY)}
    /* A posted expense is locked: it cannot be changed or deleted. Older records without the flag count as unposted. */
    function isPosted(x){return !!(x&&x.posted)}
    function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    function money(n){return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
    function byName(l){return l.slice().sort(function(a,b){return String(a.name).localeCompare(String(b.name))})}
    function userName(){var me=signedInUser();return me?(me.name||me.email||''):''}
    window.ncExpenseAccounts=function(){return byName(accounts()).map(function(a){return a.name})};
    function accErr(t){$s('glAccErr').textContent=t||''}
    function expErr(t){$s('glExpErr').textContent=t||''}

    /* Expense accounts */
    function clearAcc(){accEdit=null;$s('glAccName').value='';$s('glAccCode').value='';$s('glAccSave').textContent='Save';accErr('')}
    function renderAcc(){
      var list=byName(accounts());
      $s('glAccCount').textContent=list.length+(list.length===1?' expense account':' expense accounts')+' set up';
      $s('glAccRows').innerHTML=list.length?list.map(function(a){return '<tr><td>'+esc(a.name)+'</td><td>'+esc(a.code||'')+'</td><td><button type="button" class="ia-b" data-gl-acc-edit="'+esc(a.id)+'">Edit</button> <button type="button" class="ia-r" data-gl-acc-del="'+esc(a.id)+'">Delete</button></td></tr>'}).join(''):'<tr><td colspan="3" style="text-align:center;padding:16px">No expense accounts set up yet</td></tr>';
    }
    function saveAcc(e){
      e.preventDefault();
      var name=$s('glAccName').value.trim(),code=$s('glAccCode').value.trim(),list=accounts();
      if(!name){accErr('Enter the expense account name.');$s('glAccName').focus();return}
      if(list.some(function(a){return a.id!==accEdit&&String(a.name).toLowerCase()===name.toLowerCase()})){accErr('An expense account named "'+name+'" already exists.');return}
      if(accEdit){
        list=list.map(function(a){return a.id===accEdit?{id:a.id,name:name,code:code,createdAt:a.createdAt}:a});
        /* Expenses keep the account name they were recorded under, so renaming updates them too. */
        localStorage.setItem(EXP_KEY,JSON.stringify(expenses().map(function(x){return x.accountId===accEdit?Object.assign({},x,{account:name}):x})));
      }else{
        list.push({id:'gla'+Date.now()+Math.floor(Math.random()*1000),name:name,code:code,createdAt:new Date().toISOString()});
      }
      localStorage.setItem(ACC_KEY,JSON.stringify(list));clearAcc();renderAcc();fillAcctSel('');
    }
    function startEditAcc(id){
      var a=accounts().find(function(x){return x.id===id});if(!a)return;
      accEdit=id;$s('glAccName').value=a.name;$s('glAccCode').value=a.code||'';$s('glAccSave').textContent='Update';accErr('');$s('glAccName').focus();
    }
    function removeAcc(id){
      var a=accounts().find(function(x){return x.id===id});if(!a)return;
      if(expenses().some(function(x){return x.accountId===id})){accErr('"'+a.name+'" has expenses recorded, so it cannot be deleted.');return}
      window.ncConfirmDelete('Are you sure you want to delete the expense account "'+a.name+'"?',function(){
        localStorage.setItem(ACC_KEY,JSON.stringify(accounts().filter(function(x){return x.id!==id})));
        if(accEdit===id)clearAcc();renderAcc();fillAcctSel('');
      },'Delete expense account');
    }

    /* Expenses */
    function fillAcctSel(cur){
      $s('glExpAcct').innerHTML="<option value=''>Select an expense account</option>"+byName(accounts()).map(function(a){return "<option value='"+esc(a.id)+"'"+(a.id===cur?' selected':'')+'>'+esc(a.name)+'</option>'}).join('');
    }
    function fillCashSel(cur){
      var names=window.ncCashbookAccounts?window.ncCashbookAccounts():[];
      if(cur&&names.indexOf(cur)<0)names=names.concat([cur]);
      $s('glExpCashbook').innerHTML="<option value=''>None</option>"+names.map(function(n){return "<option value='"+esc(n)+"'"+(n===cur?' selected':'')+'>'+esc(n)+'</option>'}).join('');
    }
    function genNo(){var mx=0;expenses().forEach(function(x){var t=/^EXP([0-9]+)$/.exec(x.no);if(t&&+t[1]>mx)mx=+t[1]});return 'EXP'+String(mx+1).padStart(5,'0')}
    function inPeriod(x){var f=$s('glExpFrom').value,t=$s('glExpTo').value;return (!f||x.date>=f)&&(!t||x.date<=t)}
    function clearExp(){
      expEdit=null;$s('glExpDate').value=window.ncLedger.today();$s('glExpPayee').value='';$s('glExpAmt').value='';$s('glExpMode').value='Cash';
      $s('glExpRef').value='';$s('glExpDesc').value='';$s('glExpSave').textContent='Record';expErr('');fillAcctSel('');fillCashSel('');
    }
    function renderExp(){
      var list=expenses().filter(inPeriod).sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:(a.no<b.no?1:-1)});
      var total=list.reduce(function(s,x){return s+Number(x.amount||0)},0);
      $s('glExpCount').textContent=list.length+(list.length===1?' expense':' expenses')+' in the period';
      $s('glExpTotal').textContent='Total: KSh '+money(total);
      $s('glExpRows').innerHTML=list.length?list.map(function(x){var p=isPosted(x);return '<tr><td>'+esc(x.no)+'</td><td>'+esc(x.date)+'</td><td>'+esc(x.account)+'</td><td>'+esc(x.payee||'')+'</td><td>'+esc(x.mode)+'</td><td>'+esc(x.paidFrom||'')+'</td><td>'+esc(x.ref||'')+'</td><td>'+esc(x.desc||'')+"</td><td class='r'>"+money(x.amount)+'</td><td>'+esc(x.user||'')+"</td><td style='font-weight:600;color:"+(p?'#15a34a':'#dc2626')+"'>"+(p?'Posted':'Unposted')+'</td><td>'+(p?'<small>Locked</small>':'<button type="button" class="ia-g" data-gl-exp-post="'+esc(x.no)+'">Post</button> <button type="button" class="ia-b" data-gl-exp-edit="'+esc(x.no)+'">Edit</button> <button type="button" class="ia-r" data-gl-exp-del="'+esc(x.no)+'">Delete</button>')+'</td></tr>'}).join(''):'<tr><td colspan="12" style="text-align:center;padding:16px">No expenses recorded for this period</td></tr>';
    }
    function saveExp(e){
      e.preventDefault();
      var date=$s('glExpDate').value,acc=accounts().find(function(a){return a.id===$s('glExpAcct').value}),amt=Number($s('glExpAmt').value),list=expenses();
      if(expEdit){var old=expenses().find(function(r){return r.no===expEdit});if(isPosted(old)){expErr('Posted expenses cannot be changed.');return}}
      if(!date){expErr('Choose the expense date.');$s('glExpDate').focus();return}
      if(!acc){expErr('Choose an expense account. Set one up in Expense Account Setup first.');$s('glExpAcct').focus();return}
      if(!(amt>0)){expErr('Enter an amount greater than zero.');$s('glExpAmt').focus();return}
      var rec={no:expEdit||genNo(),date:date,accountId:acc.id,account:acc.name,payee:$s('glExpPayee').value.trim(),amount:Math.round(amt*100)/100,
        paidFrom:$s('glExpCashbook').value,mode:$s('glExpMode').value,ref:$s('glExpRef').value.trim(),desc:$s('glExpDesc').value.trim(),user:userName(),recordedAt:new Date().toISOString()};
      if(expEdit){list=list.map(function(x){return x.no===expEdit?Object.assign({},x,rec,{no:x.no,user:x.user,recordedAt:x.recordedAt}):x})}
      else{list.push(rec)}
      localStorage.setItem(EXP_KEY,JSON.stringify(list));clearExp();renderExp();
    }
    function startEditExp(no){
      var x=expenses().find(function(r){return r.no===no});if(!x)return;
      if(isPosted(x)){expErr('Posted expenses cannot be changed.');return}
      expEdit=no;fillAcctSel(x.accountId);fillCashSel(x.paidFrom||'');
      $s('glExpDate').value=x.date;$s('glExpPayee').value=x.payee||'';$s('glExpAmt').value=x.amount;$s('glExpMode').value=x.mode||'Cash';
      $s('glExpRef').value=x.ref||'';$s('glExpDesc').value=x.desc||'';$s('glExpSave').textContent='Update';expErr('');$s('glExpAmt').focus();
    }
    function removeExp(no){
      var x=expenses().find(function(r){return r.no===no});if(!x)return;
      if(isPosted(x)){expErr('Posted expenses cannot be deleted.');return}
      window.ncConfirmDelete('Are you sure you want to delete expense '+x.no+' for KSh '+money(x.amount)+' ('+x.account+')?',function(){
        localStorage.setItem(EXP_KEY,JSON.stringify(expenses().filter(function(r){return r.no!==no})));
        if(expEdit===no)clearExp();renderExp();
      },'Delete expense');
    }

    function postExp(no){
      var x=expenses().find(function(r){return r.no===no});if(!x||isPosted(x))return;
      window.ncVerify(function(){
        localStorage.setItem(EXP_KEY,JSON.stringify(expenses().map(function(r){return r.no===no?Object.assign({},r,{posted:true,postedAt:new Date().toISOString()}):r})));
        expErr('');if(expEdit===no)clearExp();renderExp();
      },'post expense '+x.no);
    }

    $s('glAccForm').addEventListener('submit',saveAcc);
    $s('glAccClear').onclick=clearAcc;
    $s('glAccNew').onclick=function(){clearAcc();$s('glAccName').focus()};
    $s('glAccRows').addEventListener('click',function(ev){
      var b=ev.target.closest('button');if(!b)return;
      if(b.dataset.glAccEdit)startEditAcc(b.dataset.glAccEdit);else if(b.dataset.glAccDel)removeAcc(b.dataset.glAccDel);
    });
    $s('glExpForm').addEventListener('submit',saveExp);
    $s('glExpClear').onclick=clearExp;
    $s('glExpFrom').addEventListener('change',renderExp);
    $s('glExpTo').addEventListener('change',renderExp);
    $s('glExpRows').addEventListener('click',function(ev){
      var b=ev.target.closest('button');if(!b)return;
      if(b.dataset.glExpEdit)startEditExp(b.dataset.glExpEdit);else if(b.dataset.glExpDel)removeExp(b.dataset.glExpDel);else if(b.dataset.glExpPost)postExp(b.dataset.glExpPost);
    });
    window.glExpSetupOpen=function(){clearAcc();renderAcc()};
    window.glExpensesOpen=function(){
      var t=window.ncLedger.today();
      $s('glExpFrom').value=t.slice(0,8)+'01';$s('glExpTo').value=t;
      clearExp();renderExp();
    };
    renderAcc();
  })();

  /* ---------- Users and roles ---------- */
  var ROLES_KEY="nc_roles";
  var VIEW_LIST=[];
  items.forEach(function(g){(g[2]||[]).forEach(function(v){VIEW_LIST.push({key:v[0],label:v[1],group:g[1]})})});
  VT['noaccess']='No access';PN['noaccess']='Home';
  /* A permission, not a screen: it is ticked on a role like a screen. The Administrator role always has it. */
  var PERM_BELOW_MIN='perm-sell-below-min';
  VIEW_LIST.push({key:PERM_BELOW_MIN,label:'Sell below minimum price',group:'Permissions',perm:true});
  var DEFAULT_ROLES=[
    {id:'admin',name:'Administrator',views:[]},
    {id:'accountant',name:'Accountant',views:['dash','s-cust-setup','p-supplier-setup','s-invoice','s-cash-inv','s-credit','s-journals','s-ageing','s-statement','s-reports','inv-reports','p-supplier-invoices','p-goods-returned','p-supplier-journals','p-supplier-ageing','p-supplier-statements','p-purchases-reports','cb-acc-setup','cb-customer-receipts','cb-supplier-payments']},
    {id:'sales',name:'Sales',views:['dash','s-cust-setup','s-quotes','s-invoice','s-cash-inv','s-credit','s-dnote','s-statement','s-ageing']},
    {id:'stores',name:'Stores',views:['dash','inv-setup','inv-journal','st-mgr','st-entry','stock-mgr','price-formula','stock-move','inv-reports','p-supplier-invoices','p-goods-returned']}
  ];
  var EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function escH(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function usersMap(){return read(USERS_KEY)||{}}
  /* A user saved before roles existed has no role or status: they are treated as an active Administrator. */
  function roleIdOf(u){return u.role||'admin'}
  function isActive(u){return u.active!==false}
  function loadRoles(){
    var r=read(ROLES_KEY);
    if(!Array.isArray(r)||!r.length){r=DEFAULT_ROLES.map(function(x){return {id:x.id,name:x.name,views:x.views.slice()}});write(ROLES_KEY,r)}
    if(!r.some(function(x){return x.id==='admin'}))r.unshift({id:'admin',name:'Administrator',views:[]});
    r.forEach(function(x){if(!Array.isArray(x.views))x.views=[]});
    return r;
  }
  function roleName(id){var r=loadRoles().filter(function(x){return x.id===id})[0];return r?r.name:'(role removed)'}
  /* Access hours belong to a role: a daily window such as 08:00 to 18:00 (it may run past midnight). Blank means any time. The Administrator role is never limited. */
  function minsOf(t){var m=/^(\d{1,2}):(\d{2})$/.exec(String(t||''));return m?(+m[1])*60+(+m[2]):null}
  function inWindow(from,to){
    var a=minsOf(from),b=minsOf(to);if(a===null||b===null||a===b)return true;
    var d=new Date(),now=d.getHours()*60+d.getMinutes();
    return a<b?(now>=a&&now<b):(now>=a||now<b);
  }
  function roleHours(u){var rid=roleIdOf(u);if(rid==='admin')return null;var r=loadRoles().filter(function(x){return x.id===rid})[0];return r&&r.from&&r.to?r:null}
  function inAccessHours(u){var r=roleHours(u);return !r||inWindow(r.from,r.to)}
  function hoursLabel(r){return r.id!=='admin'&&r.from&&r.to?r.from+' to '+r.to:'Any time'}
  function setHours(r,from,to){if(from&&to){r.from=from;r.to=to}else{delete r.from;delete r.to}}
  function signedInUser(){var s=read(SESSION_KEY);if(!s||!s.email)return null;var u=usersMap()[s.email];return u&&isActive(u)&&inAccessHours(u)?u:null}
  function canView(key){
    var u=signedInUser();if(!u)return false;
    var rid=roleIdOf(u);if(rid==='admin')return true;
    var role=loadRoles().filter(function(x){return x.id===rid})[0];
    return !!role&&role.views.indexOf(key)>-1;
  }
  function firstView(){var f=VIEW_LIST.filter(function(v){return !v.perm&&canView(v.key)})[0];return f?f.key:null}
  function hasPerm(u,key){if(!u)return false;var rid=roleIdOf(u);if(rid==='admin')return true;var role=loadRoles().filter(function(x){return x.id===rid})[0];return !!role&&role.views.indexOf(key)>-1}
  window.ncMayBelowMin=function(){return hasPerm(signedInUser(),PERM_BELOW_MIN)};
  window.ncSignedInEmail=function(){var me=signedInUser();return me?me.email:null};
  /* Lines sold below the item's minimum price, net of the line discount. An item with no minimum set is never below it. */
  window.ncBelowMin=function(lines){
    var list=read('nc_inventory_items')||[];
    return (lines||[]).filter(function(l){
      var it=list.filter(function(i){return i&&(i.code||i.id)===l.code})[0];
      var min=it?Number(it.minP):0;
      if(!(min>0))return false;
      var net=(+l.price||0)*(1-(+l.disc||0)/100);
      return Math.round(net*100)<Math.round(min*100);
    });
  };
  function activeAdmins(users){return Object.keys(users).filter(function(e){return roleIdOf(users[e])==='admin'&&isActive(users[e])}).length}
  /* Hides menu entries the signed-in user cannot open; a group with nothing left in it is hidden too. */
  function applyNav(){
    document.querySelectorAll('#nav button[data-view]').forEach(function(b){b.style.display=canView(b.dataset.view)?'':'none'});
    document.querySelectorAll('#nav > button[data-open]').forEach(function(t){
      var sub=document.getElementById('sub'+t.dataset.open);
      var any=!!sub&&[].some.call(sub.querySelectorAll('button[data-view]'),function(x){return x.style.display!=='none'});
      t.style.display=any?'':'none';
      if(sub&&!any)sub.classList.remove('open');
    });
  }
  function umsg(id,text){$(id).textContent=text||''}
  /* Delete buttons need a second click: the first click arms the button for four seconds. */
  function takeOpenView(){var v=sessionStorage.getItem('nc_open_view');sessionStorage.removeItem('nc_open_view');return v}
  function armed(btn,label){
    if(btn.dataset.armed==='1'){btn.dataset.armed='';btn.textContent=label;return true}
    btn.dataset.armed='1';btn.textContent='Click again to confirm';
    setTimeout(function(){if(btn.dataset.armed==='1'){btn.dataset.armed='';btn.textContent=label}},4000);
    return false;
  }
  function fillRoles(sel,current){sel.innerHTML=loadRoles().map(function(r){return '<option value="'+escH(r.id)+'">'+escH(r.name)+'</option>'}).join('');sel.value=current}

  function renderUsers(){
    var users=usersMap(),me=signedInUser();
    var keys=Object.keys(users).sort(function(a,b){return String(users[a].name||a).toLowerCase()<String(users[b].name||b).toLowerCase()?-1:1});
    $('usBody').innerHTML=keys.length?keys.map(function(e){var u=users[e];
      return '<tr><td>'+escH(u.name||e.split('@')[0])+(me&&me.email===e?' <small>(you)</small>':'')+'</td><td>'+escH(e)+'</td><td>'+escH(roleName(roleIdOf(u)))+'</td><td>'+(isActive(u)?'Active':'Disabled')+'</td><td><button type="button" class="us-btn" data-us-edit="'+escH(e)+'">Edit</button></td></tr>'
    }).join(''):'<tr><td colspan="5">No users yet.</td></tr>';
    var keep=$('usNewRole').value;fillRoles($('usNewRole'),keep||'sales');
  }
  function renderRoles(){
    var users=usersMap();
    $('usRoles').innerHTML=loadRoles().map(function(r){
      var n=Object.keys(users).filter(function(e){return roleIdOf(users[e])===r.id}).length;
      return '<tr><td>'+escH(r.name)+(r.id==='admin'?' <small>(locked)</small>':'')+'</td><td>'+n+'</td><td>'+(r.id==='admin'?'All screens':r.views.length+' of '+VIEW_LIST.length)+'</td><td>'+escH(hoursLabel(r))+'</td><td><button type="button" class="us-btn" data-rl-edit="'+escH(r.id)+'">'+(r.id==='admin'?'View':'Edit')+'</button></td></tr>';
    }).join('');
  }

  $('usAdd').onclick=async function(){
    var name=$('usNewName').value.trim(),email=$('usNewEmail').value.trim().toLowerCase(),rid=$('usNewRole').value,pw=$('usNewPw').value,pw2=$('usNewPw2').value,err='';
    if(!name)err="Enter the user's name.";
    else if(!EMAIL_RE.test(email))err='Enter a valid email address. It is the sign-in name.';
    else if(!rid)err='Choose a role.';
    else if(pw.length<8)err='Password must be at least 8 characters.';
    else if(pw!==pw2)err='The two passwords do not match.';
    else if(usersMap()[email])err='A user with this email already exists.';
    if(err){umsg('usMsg',err);return}
    var btn=this;btn.disabled=true;
    try{
      var h=await hash(pw),users=usersMap();
      if(users[email]){umsg('usMsg','A user with this email already exists.');return}
      users[email]={email:email,name:name,role:rid,active:true,salt:h.salt,hash:h.hash,created:Date.now()};
      write(USERS_KEY,users);
      $('usNewName').value='';$('usNewEmail').value='';$('usNewPw').value='';$('usNewPw2').value='';
      renderUsers();renderRoles();umsg('usMsg','User added. They can sign in with this email and password.');
    }finally{btn.disabled=false}
  };
  $('usBody').onclick=function(e){var b=e.target.closest('button[data-us-edit]');if(b)openUser(b.dataset.usEdit)};

  var ueEmail=null;
  function openUser(e){
    var u=usersMap()[e];if(!u)return;
    ueEmail=e;
    $('ueName').value=u.name||'';$('ueEmail').value=e;
    fillRoles($('ueRole'),roleIdOf(u));
    $('ueStatus').value=isActive(u)?'active':'disabled';
    $('uePw').value='';$('uePw2').value='';$('ueErr').textContent='';
    var me=signedInUser(),self=!!me&&me.email===e;
    $('ueStatus').disabled=self;$('ueRole').disabled=self;$('ueDelete').disabled=self;
    var d=$('ueDelete');d.dataset.armed='';d.textContent='Delete user';
    $('usEdit').hidden=false;
  }
  $('ueCancel').onclick=function(){$('usEdit').hidden=true};
  $('ueSave').onclick=async function(){
    var e=ueEmail,users=usersMap(),u=users[e];
    if(!u){$('ueErr').textContent='This user no longer exists.';return}
    var name=$('ueName').value.trim(),rid=$('ueRole').value,active=$('ueStatus').value==='active',pw=$('uePw').value,pw2=$('uePw2').value;
    var me=signedInUser(),self=!!me&&me.email===e,err='';
    if(!name)err='Enter the name.';
    else if(!loadRoles().some(function(r){return r.id===rid}))err='Choose a role.';
    else if(self&&!active)err='You cannot disable the account you are signed in with.';
    else if(self&&rid!==roleIdOf(u))err='You cannot change the role of the account you are signed in with.';
    else if(pw&&pw.length<8)err='The new password must be at least 8 characters.';
    else if(pw!==pw2)err='The two new passwords do not match.';
    else if(roleIdOf(u)==='admin'&&isActive(u)&&(rid!=='admin'||!active)&&activeAdmins(users)<=1)err='At least one active administrator is needed.';
    if(err){$('ueErr').textContent=err;return}
    var btn=this;btn.disabled=true;
    try{
      u.name=name;u.role=rid;u.active=active;
      if(pw){var h=await hash(pw);u.salt=h.salt;u.hash=h.hash}
      write(USERS_KEY,users);
      $('usEdit').hidden=true;renderUsers();renderRoles();applyNav();
      umsg('usMsg','Saved '+name+'.');
    }finally{btn.disabled=false}
  };
  $('ueDelete').onclick=function(){
    var e=ueEmail,users=usersMap(),u=users[e],me=signedInUser();
    if(!u)return;
    if(me&&me.email===e){$('ueErr').textContent='You cannot delete the account you are signed in with.';return}
    if(roleIdOf(u)==='admin'&&isActive(u)&&activeAdmins(users)<=1){$('ueErr').textContent='At least one active administrator is needed.';return}
    if(!armed(this,'Delete user'))return;
    delete users[e];write(USERS_KEY,users);
    $('usEdit').hidden=true;renderUsers();renderRoles();umsg('usMsg','User deleted.');
  };

  var rlId=null;
  function openRole(id){
    var roles=loadRoles(),r=id?roles.filter(function(x){return x.id===id})[0]:null;
    if(id&&!r)return;
    rlId=id;
    var locked=id==='admin',cur=r||{name:$('usRoleName').value.trim(),views:[]};
    $('rlName').value=cur.name||'';$('rlName').disabled=locked;
    $('rlFrom').value=cur.from||'';$('rlTo').value=cur.to||'';$('rlFrom').disabled=locked;$('rlTo').disabled=locked;
    $('rlNote').textContent=locked?'The Administrator role always has every screen. It cannot be changed or removed.':'Tick the screens and permissions this role has. Users with this role see only those screens.';
    $('rlErr').textContent='';
    var groups=[],byG={};
    VIEW_LIST.forEach(function(v){if(!byG[v.group]){byG[v.group]=[];groups.push(v.group)}byG[v.group].push(v)});
    $('rlScreens').innerHTML=groups.map(function(g){
      return '<h4 class="us-sub">'+g+'</h4><div class="us-checks">'+byG[g].map(function(v){
        var on=locked||cur.views.indexOf(v.key)>-1;
        return '<label><input type="checkbox" data-rl-key="'+v.key+'"'+(on?' checked':'')+(locked?' disabled':'')+'> '+v.label+'</label>'
      }).join('')+'</div>';
    }).join('');
    var d=$('rlDelete');d.hidden=!id||locked;d.dataset.armed='';d.textContent='Delete role';
    $('rlSave').hidden=locked;$('rlCancel').textContent=locked?'Close':'Cancel';
    $('rlEdit').hidden=false;
  }
  $('usRoles').onclick=function(e){var b=e.target.closest('button[data-rl-edit]');if(b)openRole(b.dataset.rlEdit)};
  $('usRoleAdd').onclick=function(){
    if(!$('usRoleName').value.trim()){umsg('usRoleMsg','Type a name for the new role first.');return}
    umsg('usRoleMsg','');openRole(null);
  };
  $('rlCancel').onclick=function(){$('rlEdit').hidden=true};
  $('rlSave').onclick=function(){
    var name=$('rlName').value.trim(),roles=loadRoles(),r=rlId?roles.filter(function(x){return x.id===rlId})[0]:null;
    var views=[].map.call(document.querySelectorAll('#rlScreens input[data-rl-key]:checked'),function(x){return x.dataset.rlKey});
    var from=$('rlFrom').value,to=$('rlTo').value,me=signedInUser(),err='';
    if(!name)err='Enter a role name.';
    else if(roles.some(function(x){return x.id!==rlId&&x.name.toLowerCase()===name.toLowerCase()}))err='A role with this name already exists.';
    else if(!views.some(function(k){return k!==PERM_BELOW_MIN}))err='Tick at least one screen.';
    else if(!!from!==!!to)err='Set both the start and the end time, or leave both blank.';
    else if(from&&to&&from===to)err='The start and end time cannot be the same.';
    else if(r&&me&&roleIdOf(me)===r.id&&from&&to&&!inWindow(from,to))err='This would sign you out now. Choose hours that include the current time.';
    else if(r&&me&&roleIdOf(me)===r.id&&views.indexOf('sec-users')<0)err='This would remove your own access to Users & Roles.';
    if(err){$('rlErr').textContent=err;return}
    if(r){r.name=name;r.views=views;setHours(r,from,to)}else{var nr={id:'r'+Date.now().toString(36),name:name,views:views};setHours(nr,from,to);roles.push(nr)}
    write(ROLES_KEY,roles);
    $('rlEdit').hidden=true;$('usRoleName').value='';
    renderRoles();renderUsers();applyNav();
    umsg('usRoleMsg',(r?'Saved ':'Created ')+name+'.');
  };
  $('rlDelete').onclick=function(){
    if(!rlId||rlId==='admin')return;
    var users=usersMap(),n=Object.keys(users).filter(function(e){return roleIdOf(users[e])===rlId}).length;
    if(n){$('rlErr').textContent='This role has '+n+' user'+(n===1?'':'s')+'. Move them to another role first.';return}
    if(!armed(this,'Delete role'))return;
    write(ROLES_KEY,loadRoles().filter(function(x){return x.id!==rlId}));
    $('rlEdit').hidden=true;renderRoles();renderUsers();applyNav();umsg('usRoleMsg','Role deleted.');
  };

  /* Change password: any signed-in user, for their own account. The current password must match. */
  $('chgPw').onclick=function(){
    if(!signedInUser())return;
    $('pwCur').value='';$('pwNew').value='';$('pwNew2').value='';$('pwErr').textContent='';$('pwMsg').textContent='';
    $('pwSave').hidden=false;$('pwCancel').textContent='Cancel';$('pwModal').hidden=false;$('pwCur').focus();
  };
  $('pwCancel').onclick=function(){$('pwModal').hidden=true};
  $('pwForm').onsubmit=async function(e){
    e.preventDefault();
    var me=signedInUser();if(!me){$('pwModal').hidden=true;return}
    var cur=$('pwCur').value,pw=$('pwNew').value,pw2=$('pwNew2').value,err='';
    if(!cur)err='Enter your current password.';
    else if(pw.length<8)err='The new password must be at least 8 characters.';
    else if(pw!==pw2)err='The two new passwords do not match.';
    else if(pw===cur)err='Choose a password different from the current one.';
    $('pwErr').textContent=err;$('pwMsg').textContent='';
    if(err)return;
    var btn=$('pwSave');btn.disabled=true;
    try{
      var users=usersMap(),u=users[me.email];
      var check=await hash(cur,u.salt);
      if(check.hash!==u.hash){$('pwErr').textContent='The current password is incorrect.';return}
      var h=await hash(pw);u.salt=h.salt;u.hash=h.hash;write(USERS_KEY,users);
      $('pwCur').value='';$('pwNew').value='';$('pwNew2').value='';
      $('pwMsg').textContent='Password changed. Use the new password the next time you sign in.';
      $('pwSave').hidden=true;$('pwCancel').textContent='Close';
    }finally{btn.disabled=false}
  };

  window.ncUsersOpen=function(){renderUsers();renderRoles();umsg('usMsg','');umsg('usRoleMsg','')};

  /* Every page load starts at Log in: a session left from an earlier visit or a refresh is ended here. */
  drop(SESSION_KEY);
  /* Every 30 seconds: a signed-in user whose allowed hours have ended is signed out. */
  setInterval(function(){
    var s2=read(SESSION_KEY);if(!s2||!s2.email)return;
    var u2=usersMap()[s2.email];if(!u2||u2.active===false||inAccessHours(u2))return;
    var hr=roleHours(u2);drop(SESSION_KEY);$('umenu').hidden=true;showAuth();
    say("Your allowed hours have ended. Sign in again between "+hr.from+" and "+hr.to+".","error");
  },30000);
})();
