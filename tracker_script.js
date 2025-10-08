/* tracker_script.js - lightweight local tracker */
const STORAGE_KEY = 'verified_visitors_v1';
const MAX_STORE = 1000;
function nowISO(){ return new Date().toISOString(); }
function getUA(){ return navigator.userAgent || 'unknown'; }
function saveRecord(r){
  try{
    const raw = localStorage.getItem(STORAGE_KEY) || '[]';
    const arr = JSON.parse(raw);
    arr.push(r);
    if(arr.length>MAX_STORE) arr.splice(0, arr.length - MAX_STORE);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
    return true;
  }catch(e){ return false; }
}
function readRecords(){ try{ return JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]'); }catch(e){ return []; } }
function updateCounter(){ const c = readRecords().length; const el = document.getElementById('localCount'); if(el) el.textContent = c; }
async function fetchIPInfo(){
  try{
    const res = await fetch('https://ipapi.co/json/');
    if(!res.ok) return null;
    const data = await res.json();
    return {ip: data.ip, country: data.country_name, org: data.org || '', proxy: data.proxy || false};
  }catch(e){ return null; }
}
window.addEventListener('message', async function(e){
  try{
    if(!e.data || e.data.type!=='verified') return;
    const ipinfo = await fetchIPInfo();
    const record = { ts: nowISO(), ua: getUA(), ip: ipinfo?ipinfo.ip:'', country: ipinfo?ipinfo.country:'', org: ipinfo?ipinfo.org:'', proxy: ipinfo?ipinfo.proxy:false, canvasHash: e.data.canvasHash||'' };
    saveRecord(record);
    updateCounter();
  }catch(e){}
}, false);
updateCounter();
