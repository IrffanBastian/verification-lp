// script_upgrade.js - anti-bot upgraded client-side script
// Behavioral checks, canvas fingerprint, timezone/language, IP check via ipapi (client-side fallback)
// Calls openSmartlink or notify server as integrated
const SMARTLINKS = [
  "https://www.revenuecpmgate.com/pfr8ij4m?key=2148e733191265577b1066d25d456b92",
  "https://www.revenuecpmgate.com/epd4q1m4tw?key=3f32fb70192a732120f1dfe544cc59df",
  "https://www.revenuecpmgate.com/c2dfm33y?key=3083f40f932efe5b236cffdf455069bf"
];

const IPAPI_URL = "https://ipapi.co/json/"; // free endpoint
const MIN_ACTIVE_MS = 2000;
const MAX_NO_INTERACT_MS = 8000;

const statusText = document.getElementById('statusText');
const bar = document.getElementById('bar');
const verifyBtn = document.getElementById('verifyBtn');
const laterBtn = document.getElementById('laterBtn');
const closeBtn = document.getElementById('closeBtn');

let signals = {
  mousemove:false,
  touch:false,
  scroll:false,
  keydown:false,
  webdriver:false,
  plugins:(navigator.plugins && navigator.plugins.length)?navigator.plugins.length:0,
  languages:(navigator.languages && navigator.languages.length)?navigator.languages.length:(navigator.language?1:0),
  tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
  ua: navigator.userAgent || '',
  canvasHash: null
};

try{ signals.webdriver = !!navigator.webdriver; }catch(e){ signals.webdriver=false; }

function setStatus(s){ if(statusText) statusText.textContent = "Status: "+s; }

function getCanvasHash(){ try{
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.textBaseline = "top";
  ctx.font = "14px 'Arial'";
  ctx.fillStyle = "#f60";
  ctx.fillRect(125,1,62,20);
  ctx.fillStyle = "#069";
  ctx.fillText("Cwm fjordbank glyphs vext quiz", 2, 15);
  const data = c.toDataURL();
  let hash=0; for(let i=0;i<data.length;i++){ hash = ((hash<<5)-hash)+data.charCodeAt(i); hash |= 0; }
  return ''+Math.abs(hash);
}catch(e){ return null; } }

signals.canvasHash = getCanvasHash();

function orgLooksLikeHosting(org){
  if(!org) return false;
  const s = org.toLowerCase();
  const hosts = ['amazon','google','microsoft','digitalocean','linode','ovh','vultr','hetzner','aws','azure','cloudflare','oracle'];
  return hosts.some(h=> s.indexOf(h)!==-1);
}

function clientQuickBotCheck(){
  if(signals.webdriver) return true;
  if(signals.languages===0 && signals.plugins===0) return true;
  const ua = signals.ua.toLowerCase();
  if(ua.includes('headless')||ua.includes('phantom')||ua.includes('puppeteer')||ua.includes('selenium')) return true;
  return false;
}

function playDing(){ try{ const ctx = new (window.AudioContext||window.webkitAudioContext)(); const o = ctx.createOscillator(); const g = ctx.createGain(); o.type='sine';o.frequency.value=880; g.gain.value=0.02; o.connect(g); g.connect(ctx.destination); o.start(); setTimeout(()=>{ o.stop(); ctx.close().catch(()=>{}); }, 120); }catch(e){} }
function vibrate(){ if(navigator.vibrate) navigator.vibrate(40); }

let interacted=false;
let redirecting=false;

function openSmartlink(idx){
  if(idx>=SMARTLINKS.length) return;
  try{
    const w = window.open(SMARTLINKS[idx], '_blank');
    if(!w) window.location.href = SMARTLINKS[idx];
  }catch(e){
    openSmartlink(idx+1);
  }
}

function startProgressThenOpen(){
  if(redirecting) return;
  redirecting=true;
  setStatus('verifying...');
  const start = Date.now();
  const tick = setInterval(()=>{
    const elapsed = Date.now()-start;
    const pct = Math.min(100, Math.round((elapsed/MIN_ACTIVE_MS)*100));
    if(bar) bar.style.width = pct+'%';
    if(elapsed>=MIN_ACTIVE_MS){ clearInterval(tick); setStatus('redirecting...'); playDing(); vibrate(); setTimeout(()=>{ 
      // call server-side verify if available
      if(typeof window.askServerThenOpen === 'function'){
        // collect signals to send
        const s = {
          webdriver: signals.webdriver,
          hasMouse: signals.mousemove,
          hasTouch: signals.touch,
          hasScroll: signals.scroll,
          ua: signals.ua,
          canvasHash: signals.canvasHash,
          durationMs: Date.now()-start
        };
        window.askServerThenOpen(s);
      } else {
        openSmartlink(0);
      }
    }, 180); }
  }, 40);
}

function fetchIPAndDecide(softAllow=true){
  fetch(IPAPI_URL).then(r=>r.json()).then(data=>{
    const info = {ip:data.ip, org:data.org||'', country:data.country_name, proxy:(data.proxy||false), hosting:(data.org?orgLooksLikeHosting(data.org):false)};
    // if proxy or hosting -> block
    if(info.proxy||info.hosting){
      setStatus('suspicious IP detected');
      setTimeout(()=> { window.location.href = 'dummy.html'; }, 600);
    } else {
      startProgressThenOpen();
    }
  }).catch(err=>{
    if(softAllow) startProgressThenOpen(); else { setStatus('ip-check failed'); window.location.href='dummy.html'; }
  });
}

function onInteraction(e){
  if(interacted) return;
  interacted = true;
  signals.mousemove = signals.mousemove || (e.type==='mousemove');
  signals.touch = signals.touch || (e.type==='touchstart' || e.type==='touchend');
  signals.scroll = signals.scroll || (e.type==='scroll');
  signals.keydown = signals.keydown || (e.type==='keydown');
  setStatus('interaction detected');
  if(clientQuickBotCheck()){
    fetchIPAndDecide(false);
  } else {
    fetchIPAndDecide(true);
  }
}

document.addEventListener('mousemove', ()=> signals.mousemove=true, {passive:true});
document.addEventListener('touchstart', ()=> signals.touch=true, {passive:true});
document.addEventListener('scroll', ()=> signals.scroll=true, {passive:true});
document.addEventListener('keydown', ()=> signals.keydown=true, {passive:true});
document.addEventListener('click', function(e){ if(e.target===laterBtn) return; onInteraction(e); }, {passive:true});
window.addEventListener('scroll', function(){ if(!interacted){ onInteraction({type:'scroll'}); } }, {passive:true});
verifyBtn.addEventListener('click', function(e){ e.preventDefault(); onInteraction(e); });
laterBtn.addEventListener('click', function(e){ e.preventDefault(); setStatus('maybe later — you can verify anytime'); });
closeBtn.addEventListener('click', function(e){ e.preventDefault(); onInteraction(e); });
// no interaction -> block
setTimeout(()=>{ if(!interacted){ setStatus('no interaction — blocking'); window.location.href='dummy.html'; } }, MAX_NO_INTERACT_MS);
// initial webdriver check
if(navigator.webdriver){ setStatus('automation detected'); window.location.href='dummy.html'; }
