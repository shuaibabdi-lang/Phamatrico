/* js/alerts.js: Stock alerts and backup, shown at the top of the Dashboard.
   Stock alerts: items below their minimum level (sellable stock), and stock batches that have expired or will expire within a set number of days.
   Backup: download every record in this browser as one file, and restore from such a file. Backup and restore are for the Administrator only.
   Minimum levels and the expiry window are kept in nc_stock_alerts. Quantities are read from the stock ledger and never changed here. */
(function(){
  var ALERTS_KEY='nc_stock_alerts',ITEMS_KEY='nc_inventory_items',USERS_KEY='login_demo_users',SESSION_KEY='login_demo_session',THEME_KEY='phamatrico_theme',APP_ID='mada-tech-solutions';
  var $=function(id){return document.getElementById(id)};

  function read(k,def){try{var v=JSON.parse(localStorage.getItem(k));return v==null?def:v}catch(e){return def}}
  function arr(k){var v=read(k,[]);return Array.isArray(v)?v:[]}
  function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function today(){return window.ncLedger.today()}
  function items(){
    return arr(ITEMS_KEY).filter(function(i){return i&&i.code&&!i.blk}).sort(function(a,b){return String(a.desc||a.code).localeCompare(String(b.desc||b.code))});
  }
  function nameOf(code){var f=items().filter(function(i){return i.code===code})[0];return f?(f.desc||f.code):code}
  function settings(){
    var s=read(ALERTS_KEY,null);if(!s||typeof s!=='object')s={};
    if(!s.min||typeof s.min!=='object')s.min={};
    if(!(+s.days>0))s.days=90;
    return s;
  }
  function saveSettings(s){try{localStorage.setItem(ALERTS_KEY,JSON.stringify(s));return true}catch(e){return false}}
  /* quantities are kept in pieces; show them as packs and loose pieces */
  function fmt(pcs,code){
    var p=window.ncPcsPer(code,'W')||1,n=Math.floor(pcs/p),r=Math.round(pcs-n*p);
    return n+(n===1?' pack':' packs')+(r?' + '+r+(r===1?' pc':' pcs'):'');
  }
  function daysTo(iso){
    var t=today().split('-'),e=String(iso).split('-');
    return Math.round((Date.UTC(+e[0],+e[1]-1,+e[2])-Date.UTC(+t[0],+t[1]-1,+t[2]))/864e5);
  }
  function lowRows(s){
    var out=[];
    items().forEach(function(it){
      var min=Math.floor(+s.min[it.code]||0);if(min<=0)return;
      var p=window.ncPcsPer(it.code,'W')||1,have=window.ncLedger.available(it.code);
      if(have<min*p)out.push({code:it.code,name:it.desc||it.code,have:have,min:min});
    });
    return out;
  }
  function expiryRows(s){
    var out=[];
    items().forEach(function(it){
      window.ncLedger.batches(it.code).forEach(function(b){
        if(!(b.qty>0))return;
        var last=window.ncLedger.lastDay(b.expiry);if(!last)return;
        var d=daysTo(last);
        if(d<=s.days)out.push({code:it.code,name:it.desc||it.code,batch:b.batch||'-',expiry:window.ncLedger.showExpiry(b.expiry),qty:b.qty,days:d});
      });
    });
    return out.sort(function(a,b){return a.days-b.days});
  }
  function tableHtml(head,rows,empty){
    if(!rows.length)return "<p class='sa-empty'>"+esc(empty)+"</p>";
    return "<div class='tw'><table><thead><tr>"+head.map(function(h){return '<th>'+h+'</th>'}).join('')+"</tr></thead><tbody>"+rows.join('')+"</tbody></table></div>";
  }
  function msg(id,text,bad){var el=$(id);if(!el)return;el.textContent=text;el.className='sa-msg'+(bad?' sa-err':'')}
  function isAdmin(){
    var s=read(SESSION_KEY,null);if(!s||!s.email)return false;
    var u=(read(USERS_KEY,{})||{})[s.email];
    return !!u&&(u.role||'admin')==='admin'&&u.active!==false;
  }
  function hasActiveAdmin(users){
    return Object.keys(users||{}).some(function(e){var u=users[e];return !!u&&(u.role||'admin')==='admin'&&u.active!==false});
  }
  function isOurs(k){return k.indexOf('nc_')===0||k===USERS_KEY||k===THEME_KEY}

  var CARD="<section class='box sa' id='stockAlerts'><h3>Stock alerts</h3>"+
    "<div class='sa-grid'>"+
      "<div><h4>Low stock <span class='sa-count' id='saLowCount'>0</span></h4><div id='saLow'></div></div>"+
      "<div><h4>Expiring <span class='sa-count' id='saExpCount'>0</span></h4><div id='saExp'></div></div>"+
    "</div>"+
    "<form class='sa-form' id='saMinForm'>"+
      "<label>Item<select id='saItem'></select></label>"+
      "<label>Minimum level (packs)<input id='saMin' type='number' min='0' step='1' value='0'></label>"+
      "<div class='ia'><button type='submit' class='ia-g'>Save minimum</button></div>"+
    "</form>"+
    "<form class='sa-form' id='saDaysForm'>"+
      "<label>Warn about expiry within (days)<input id='saDays' type='number' min='1' max='3650' step='1' value='90'></label>"+
      "<div class='ia'><button type='submit' class='ia-b'>Save days</button></div>"+
    "</form>"+
    "<p class='sa-msg' id='saMsg' aria-live='polite'></p>"+
  "</section>";

  var BACKUP="<section class='box sa' id='backupCard' hidden><h3>Backup and restore</h3>"+
    "<p class='sa-note'>A backup holds every record, item, account and setting in this browser, including account password hashes. Keep the file private.</p>"+
    "<div class='ia'><button type='button' class='ia-g' id='bkDown'>Download backup</button></div>"+
    "<label class='sa-file'>Restore from a backup file (replaces all current data)<input type='file' id='bkFile' accept='.json,application/json'></label>"+
    "<p class='sa-msg' id='bkMsg' aria-live='polite'></p>"+
  "</section>";

  function render(){
    if($('stockAlerts'))renderStock();
    updateBackupVisibility();
  }

  function renderStock(){
    var s=settings(),low=lowRows(s),exp=expiryRows(s);
    $('saLowCount').textContent=low.length;
    $('saExpCount').textContent=exp.length;
    $('saLow').innerHTML=tableHtml(['Code','Item','Sellable now','Minimum'],low.map(function(r){
      return "<tr><td>"+esc(r.code)+"</td><td>"+esc(r.name)+"</td><td>"+esc(fmt(r.have,r.code))+"</td><td>"+r.min+(r.min===1?" pack":" packs")+"</td></tr>";
    }),'Every item with a minimum level is above it.');
    $('saExp').innerHTML=tableHtml(['Code','Item','Batch','Expires','Quantity','Status'],exp.map(function(r){
      var st=r.days<0?"<span class='sa-bad'>Expired</span>":r.days===0?'Expires today':'In '+r.days+' days';
      return "<tr><td>"+esc(r.code)+"</td><td>"+esc(r.name)+"</td><td>"+esc(r.batch)+"</td><td>"+esc(r.expiry)+"</td><td>"+esc(fmt(r.qty,r.code))+"</td><td>"+st+"</td></tr>";
    }),'No stock batch expires within '+s.days+' days.');
    var sel=$('saItem'),cur=sel.value;
    sel.innerHTML="<option value=''>Choose an item</option>"+items().map(function(i){
      return "<option value='"+esc(i.code)+"'>"+esc(i.code)+' · '+esc(i.desc||'')+"</option>";
    }).join('');
    if(cur)sel.value=cur;
    if($('saDays')&&document.activeElement!==$('saDays'))$('saDays').value=s.days;
  }

  /* only the Administrator sees the backup card; this runs on sign-in and sign-out too */
  function updateBackupVisibility(){
    var c=$('backupCard');if(!c)return;
    var want=!isAdmin();
    if(c.hidden!==want)c.hidden=want;
  }

  function onMinSubmit(e){
    e.preventDefault();
    var code=$('saItem').value,raw=$('saMin').value.trim();
    if(!code){msg('saMsg','Choose an item first.',true);return}
    var n=Number(raw);
    if(raw===''||!isFinite(n)||n<0||Math.floor(n)!==n){msg('saMsg','Enter a whole number of packs, 0 or more. Enter 0 to remove the minimum.',true);return}
    var s=settings();
    if(n===0)delete s.min[code];else s.min[code]=n;
    if(!saveSettings(s)){msg('saMsg','The browser would not save this. Nothing changed.',true);return}
    msg('saMsg',(n===0?'Minimum removed for ':'Minimum set to '+n+' packs for ')+nameOf(code)+'.',false);
    render();
  }
  function onDaysSubmit(e){
    e.preventDefault();
    var n=Number($('saDays').value);
    if(!isFinite(n)||Math.floor(n)!==n||n<1||n>3650){msg('saMsg','Enter a whole number of days from 1 to 3650.',true);return}
    var s=settings();s.days=n;
    if(!saveSettings(s)){msg('saMsg','The browser would not save this. Nothing changed.',true);return}
    msg('saMsg','Expiry warning set to '+n+' days.',false);
    render();
  }

  function download(){
    var data={};
    for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(isOurs(k))data[k]=localStorage.getItem(k)}
    var out={app:APP_ID,format:1,created:new Date().toISOString(),data:data};
    var blob=new Blob([JSON.stringify(out)],{type:'application/json'});
    var a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='mada-tech-backup-'+today()+'.json';
    document.body.appendChild(a);a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1000);
    msg('bkMsg','Backup downloaded.',false);
  }

  function checkBackup(obj){
    if(!obj||typeof obj!=='object'||obj.app!==APP_ID||!obj.data||typeof obj.data!=='object')return 'That file is not a Mada Tech Solutions backup.';
    var keys=Object.keys(obj.data);
    if(!keys.length)return 'The backup is empty.';
    for(var i=0;i<keys.length;i++){
      var k=keys[i];
      if(!isOurs(k))return 'The backup has an unexpected entry: '+k+'.';
      if(typeof obj.data[k]!=='string')return 'The backup has a damaged entry: '+k+'.';
    }
    if(obj.data[USERS_KEY]!=null){
      var users;try{users=JSON.parse(obj.data[USERS_KEY])}catch(e){return 'The accounts in the backup are damaged.'}
      if(!hasActiveAdmin(users))return 'The backup has no active Administrator account, so nobody could sign in afterwards.';
    }
    return '';
  }

  function applyBackup(obj){
    var keys=Object.keys(obj.data),snap={};
    for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(isOurs(k))snap[k]=localStorage.getItem(k)}
    try{
      Object.keys(snap).forEach(function(k){localStorage.removeItem(k)});
      keys.forEach(function(k){localStorage.setItem(k,obj.data[k])});
    }catch(err){
      keys.forEach(function(k){try{localStorage.removeItem(k)}catch(e){}});
      Object.keys(snap).forEach(function(k){try{localStorage.setItem(k,snap[k])}catch(e){}});
      msg('bkMsg','The backup is too large for this browser. Nothing was changed.',true);
      return;
    }
    msg('bkMsg','Restored. Reloading…',false);
    setTimeout(function(){location.reload()},600);
  }

  function onFile(e){
    var f=e.target.files&&e.target.files[0];
    e.target.value='';
    if(!f)return;
    var r=new FileReader();
    r.onload=function(){
      var obj;try{obj=JSON.parse(r.result)}catch(err){obj=null}
      var why=checkBackup(obj);
      if(why){msg('bkMsg',why,true);return}
      if(!window.ncConfirmDelete){msg('bkMsg','The confirmation is not available. Reload the page and try again.',true);return}
      var when=obj.created?String(obj.created).slice(0,10):'an unknown date';
      window.ncConfirmDelete('Restore the backup from '+when+'? Everything in this browser will be replaced with the backup. This cannot be undone.',function(){applyBackup(obj)},'Restore backup');
    };
    r.onerror=function(){msg('bkMsg','The file could not be read.',true)};
    r.readAsText(f);
  }

  function wrapOf(html){var w=document.createElement('div');w.className='sa-wrap';w.innerHTML=html;return w}
  /* Stock alerts go in Inventory Reports; the backup goes in Clear Posted Records (Admin & Users) */
  function mount(){
    var inv=$('v-invrep'),clr=$('v-clear');
    if(inv&&!$('stockAlerts')){
      var w1=wrapOf(CARD),ih=inv.querySelector('.ih');
      inv.insertBefore(w1,ih?ih.nextSibling:inv.firstChild);
      w1.addEventListener('submit',function(e){
        if(e.target.id==='saMinForm')onMinSubmit(e);
        else if(e.target.id==='saDaysForm')onDaysSubmit(e);
      });
    }
    if(clr&&!$('backupCard')){
      var w2=wrapOf(BACKUP),h2=clr.querySelector('h2');
      clr.insertBefore(w2,h2?h2.nextSibling:clr.firstChild);
      w2.addEventListener('click',function(e){if(e.target.id==='bkDown')download()});
      w2.addEventListener('change',function(e){if(e.target.id==='bkFile')onFile(e)});
    }
  }

  function init(){
    mount();render();
    var L=window.ncLedger;
    if(L&&typeof L.append==='function'&&!L.append.__saWrapped){
      var orig=L.append;
      L.append=function(){var ok=orig.apply(this,arguments);if(ok)render();return ok};
      L.append.__saWrapped=true;
    }
    document.addEventListener('nc-items-changed',render);
    /* sign-in and sign-out change the page's hidden and class attributes; re-check who may see the backup card */
    if(window.MutationObserver)new MutationObserver(updateBackupVisibility).observe(document.body,{attributes:true,subtree:true,attributeFilter:['hidden','class']});
    window.addEventListener('storage',render);
    document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#nav,#umenu'))setTimeout(render,0)});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
