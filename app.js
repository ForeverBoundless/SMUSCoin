import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cfg = window.SMUS_SUPABASE_CONFIG || {};
const configured = Boolean(cfg.url && cfg.anonKey && !cfg.url.includes("YOUR_") && !cfg.anonKey.includes("YOUR_"));
let sb = null;
let configError = null;
if (configured) {
  try {
    const projectUrl = new URL(cfg.url);
    if (projectUrl.protocol !== "https:" || !projectUrl.hostname.endsWith(".supabase.co")) {
      throw new Error("Use the HTTPS URL from your Supabase project's API settings.");
    }
    sb = createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  } catch (error) {
    configError = error;
  }
}
const $ = id => document.getElementById(id);
const n = (v,d=2) => Number(v||0).toLocaleString("en-CA",{minimumFractionDigits:d,maximumFractionDigits:d});
const money = v => "SB " + n(v,2);
const state = { user:null, profile:null, market:null, ticks:[], trades:[], leaders:[], side:"buy", loading:false };

function toast(msg) {
  const el=$("toast"); el.textContent=msg; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2600);
}
function status(msg,kind="") {
  const el=$("connectionStatus"); el.className="connection-status "+kind; el.innerHTML="<span></span> "+msg;
}
function authMsg(msg,err=false) { $("authMessage").textContent=msg||""; $("authMessage").classList.toggle("error",err); }
function tradeMsg(msg,err=false) { $("tradeMessage").textContent=msg||""; $("tradeMessage").classList.toggle("error",err); }
function showAuth(show) { $("authOverlay").classList.toggle("hidden",!show); }
function setAuthMode(mode) {
  const create=mode==="create";
  $("createMode").classList.toggle("active",create); $("loginMode").classList.toggle("active",!create);
  $("handleField").classList.toggle("hidden",!create); $("handleInput").required=create;
  $("authTitle").textContent=create?"Join the imaginary economy.":"Welcome back, trader.";
  $("authSubtitle").textContent=create?"Create an account and receive 10,000 fictional SMUS Bucks.":"Sign in to access your paper portfolio.";
  $("authSubmit").textContent=create?"Create paper account":"Sign in";
  $("passwordInput").autocomplete=create?"new-password":"current-password";
  $("authForm").dataset.mode=mode; authMsg("");
}
function updateAccount() {
  const logged=Boolean(state.user&&state.profile);
  $("accountButton").classList.toggle("hidden",!logged);
  $("signOutButton").classList.toggle("hidden",!logged);
  $("signInButton").classList.toggle("hidden",logged);
  $("accountHandle").textContent=state.profile?.handle||"Account";
  $("accountInitial").textContent=(state.profile?.handle||"?").slice(0,1).toUpperCase();
  $("availableBalance").textContent=logged?money(state.side==="buy"?state.profile.cash_balance:state.profile.smus_balance):"Sign in to trade";
  $("availableLabel").textContent=state.side==="buy"?"Available SMUS Bucks":"Available SMUS";
  $("yourSmusMini").textContent=logged?n(state.profile.smus_balance,4):"—";
  $("yourCashMini").textContent=logged?money(state.profile.cash_balance):"—";
  $("cashBalance").textContent=logged?money(state.profile.cash_balance):"—";
  $("tokenBalance").textContent=logged?n(state.profile.smus_balance,4)+" SMUS":"—";
  $("tradeSubmit").disabled=!logged||state.loading;
  $("tradeSubmit").textContent=!logged?"Sign in to start trading":state.loading?"Processing…":state.side==="buy"?"Buy SMUS":"Sell SMUS";
  if(logged&&state.market){
    const value=Number(state.profile.cash_balance)+Number(state.profile.smus_balance)*Number(state.market.price_sb);
    $("portfolioValue").textContent=money(value);
    $("portfolioPnl").textContent="Initial allowance: SB 10,000 · "+(value>=10000?"+":"")+money(value-10000)+" vs. start";
  }else{$("portfolioValue").textContent="Sign in to view";$("portfolioPnl").textContent="Your imaginary fortune awaits.";}
  quote();
}
function quote() {
  const amount=Number($("tradeAmount").value);
  if(!Number.isFinite(amount)||amount<=0||!state.market){$("quoteReceive").textContent="—";$("priceImpact").textContent="—";return;}
  const x=Number(state.market.pool_sb), y=Number(state.market.pool_smus), f=.005;
  if(state.side==="buy"){
    const out=y*(amount*(1-f))/(x+amount*(1-f));
    $("quoteReceive").textContent=n(out,4)+" SMUS";
    $("priceImpact").textContent=n((amount/Math.max(x,1))*100,2)+"% approx.";
  }else{
    const gross=x*amount/(y+amount), out=gross*(1-f);
    $("quoteReceive").textContent=money(out);
    $("priceImpact").textContent=n((amount/Math.max(y,1))*100,2)+"% approx.";
  }
}
function setSide(side) {
  state.side=side; const buy=side==="buy";
  $("buyTab").classList.toggle("active",buy); $("buyTab").classList.toggle("buy",buy);
  $("sellTab").classList.toggle("active",!buy); $("sellTab").classList.toggle("sell",!buy);
  $("buyTab").setAttribute("aria-selected",String(buy)); $("sellTab").setAttribute("aria-selected",String(!buy));
  $("amountLabel").textContent=buy?"You pay":"You sell"; $("amountUnit").textContent=buy?"SB":"SMUS";
  $("availableLabel").textContent=buy?"Available SMUS Bucks":"Available SMUS";
  $("tradeAmount").value=""; $("tradeAmount").max=state.profile?String(buy?state.profile.cash_balance:state.profile.smus_balance):"";
  tradeMsg(""); updateAccount();
}
async function loadProfile() {
  if(!state.user){state.profile=null;updateAccount();return;}
  const {data,error}=await sb.from("profiles").select("id,handle,cash_balance,smus_balance,created_at").eq("id",state.user.id).single();
  if(error)throw error; state.profile=data; updateAccount();
}
function esc(s) { return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function loadMarket() {
  const results=await Promise.all([
    sb.from("market_state").select("pool_sb,pool_smus,total_supply,updated_at").eq("id",1).single(),
    sb.from("market_ticks").select("price_sb,created_at").order("created_at",{ascending:false}).limit(500),
    sb.from("trades").select("id,trader_handle,side,smus_amount,sb_amount,price_sb,created_at").order("created_at",{ascending:false}).limit(12),
    sb.from("profiles").select("id,handle,cash_balance,smus_balance").limit(100),
    sb.from("trades").select("sb_amount,created_at").gte("created_at",new Date(Date.now()-86400000).toISOString())
  ]);
  for(const r of results)if(r.error)throw r.error;
  const m=results[0].data, price=Number(m.pool_sb)/Number(m.pool_smus);
  state.market={...m,price_sb:price}; state.ticks=(results[1].data||[]).reverse();
  state.trades=results[2].data||[];
  state.leaders=(results[3].data||[]).map(p=>({...p,value:Number(p.cash_balance)+Number(p.smus_balance)*price})).sort((a,b)=>b.value-a.value).slice(0,10);
  const volume=(results[4].data||[]).reduce((s,t)=>s+Number(t.sb_amount||0),0);
  $("currentPrice").textContent="SB "+n(price,4); $("priceCaption").textContent=n(price,4)+" SB"; $("poolPrice").textContent=n(price,4)+" SB";
  $("marketCap").textContent=money(price*Number(m.total_supply)); $("volume24h").textContent=money(volume);
  $("totalSupply").textContent=Number(m.total_supply).toLocaleString("en-CA"); $("poolLiquidity").textContent=money(m.pool_sb);
  const recentTicks=state.ticks.filter(t=>new Date(t.created_at).getTime()>Date.now()-86400000);
  const baseline=recentTicks.length?Number(recentTicks[0].price_sb):price;
  const change=baseline?((price/baseline)-1)*100:0, changeEl=$("priceChange");
  changeEl.className="price-change "+(change>.0001?"positive":change<-.0001?"negative":"neutral");
  changeEl.innerHTML=(change>0?"+":"")+n(change,2)+"% <small>24H</small>";
  $("chartRange").textContent=state.ticks.length?"ALL AVAILABLE HISTORY":"AWAITING FIRST TRADE";
  $("chartEmpty").classList.toggle("hidden",state.ticks.length>0);
  drawChart(); drawTrades(); drawLeaders(); updateAccount();
}
function drawTrades() {
  const body=$("recentTrades");
  if(!state.trades.length){body.innerHTML='<tr><td colspan="5" class="empty-row">No trades yet. Be the first imaginary market participant.</td></tr>';return;}
  body.innerHTML=state.trades.map(t=>'<tr><td>@'+esc(t.trader_handle)+'</td><td class="'+(t.side==="buy"?"buy-side":"sell-side")+'">'+t.side.toUpperCase()+'</td><td>'+n(t.smus_amount,4)+'</td><td>SB '+n(t.price_sb,4)+'</td><td>'+new Date(t.created_at).toLocaleString()+'</td></tr>').join("");
}
function drawLeaders() {
  const root=$("leaderboardRows");
  if(!state.leaders.length){root.innerHTML='<div class="empty-row">No traders yet. Make history, statistically speaking.</div>';return;}
  root.innerHTML=state.leaders.map((p,i)=>'<div class="leader-row"><div class="leader-left"><span class="rank">#'+(i+1)+'</span><span class="trader-avatar">'+esc(p.handle.slice(0,1).toUpperCase())+'</span><span class="leader-handle">@'+esc(p.handle)+(state.user?.id===p.id?" <small>(you)</small>":"")+'</span></div><b class="leader-value">'+money(p.value)+'</b></div>').join("");
}
function drawChart() {
  const canvas=$("priceChart"), rect=canvas.getBoundingClientRect(); if(!rect.width||!rect.height)return;
  const ratio=Math.max(1,window.devicePixelRatio||1),ctx=canvas.getContext("2d");
  canvas.width=Math.round(rect.width*ratio);canvas.height=Math.round(rect.height*ratio);ctx.scale(ratio,ratio);
  const w=rect.width,h=rect.height;ctx.clearRect(0,0,w,h);
  const vals=state.ticks.map(t=>Number(t.price_sb)).filter(v=>Number.isFinite(v)&&v>0);
  if(!vals.length)vals.push(Number(state.market?.price_sb||.1));
  const lo=Math.min(...vals),hi=Math.max(...vals),pad=Math.max((hi-lo)*.18,hi*.001,.00001),low=lo-pad,high=hi+pad;
  $("chartHigh").textContent=n(high,4);$("chartMid").textContent=n((high+low)/2,4);$("chartLow").textContent=n(low,4);
  const left=44,right=10,top=12,bottom=14,pw=Math.max(1,w-left-right),ph=Math.max(1,h-top-bottom);
  ctx.strokeStyle="rgba(220,230,200,.10)";ctx.lineWidth=1;
  for(let i=0;i<4;i++){const y=top+(ph/3)*i;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(w-right,y);ctx.stroke();}
  const pts=vals.map((v,i)=>({x:left+(vals.length===1?pw/2:i/(vals.length-1)*pw),y:top+(high-v)/(high-low)*ph}));
  if(!pts.length)return;
  const grad=ctx.createLinearGradient(0,top,0,h);grad.addColorStop(0,"rgba(223,243,106,.22)");grad.addColorStop(1,"rgba(223,243,106,0)");
  ctx.beginPath();ctx.moveTo(pts[0].x,h-bottom);pts.forEach(p=>ctx.lineTo(p.x,p.y));ctx.lineTo(pts[pts.length-1].x,h-bottom);ctx.closePath();ctx.fillStyle=grad;ctx.fill();
  ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.strokeStyle="#dff36a";ctx.lineWidth=2;ctx.lineJoin="round";ctx.stroke();
  const last=pts[pts.length-1];ctx.beginPath();ctx.arc(last.x,last.y,3.5,0,Math.PI*2);ctx.fillStyle="#dff36a";ctx.fill();
}
async function trade(e) {
  e.preventDefault();if(!state.user||state.loading)return;
  const amount=Number($("tradeAmount").value);
  if(!Number.isFinite(amount)||amount<=0){tradeMsg("Enter an amount greater than zero.",true);return;}
  state.loading=true;updateAccount();tradeMsg("");
  const {data,error}=await sb.rpc("place_smus_trade",{p_side:state.side,p_amount:amount});
  state.loading=false;
  if(error){updateAccount();tradeMsg(error.message||"Trade could not be completed.",true);return;}
  try{await loadProfile();await loadMarket();$("tradeAmount").value="";toast((state.side==="buy"?"Bought ":"Sold ")+n(data.smus_amount,4)+" SMUS");tradeMsg("Trade complete. "+(state.side==="buy"?"You received ":"You sold ")+n(data.smus_amount,4)+" SMUS.");}
  catch(err){tradeMsg("Trade submitted, but refreshing the display failed: "+err.message,true);}
}
async function authSubmit(e) {
  e.preventDefault();if(!sb)return;
  const mode=$("authForm").dataset.mode||"create",email=$("emailInput").value.trim(),password=$("passwordInput").value,handle=$("handleInput").value.trim();
  $("authSubmit").disabled=true;authMsg(mode==="create"?"Creating your paper account…":"Signing in…");
  try{
    if(mode==="create"){
      if(!/^[A-Za-z0-9_]{3,20}$/.test(handle))throw new Error("Trader names must be 3–20 letters, numbers, or underscores.");
      const {data,error}=await sb.auth.signUp({email,password,options:{data:{handle}}});if(error)throw error;
      if(data.session)toast("Welcome to the imaginary economy.");else authMsg("Check your email to confirm the account, then sign in here.");
    }else{
      const {error}=await sb.auth.signInWithPassword({email,password});if(error)throw error;
    }
  }catch(err){
    const rateLimited = err.code === "over_email_send_rate_limit" || /email rate limit exceeded/i.test(err.message || "");
    authMsg(rateLimited
      ? "Supabase's built-in email sender allows only 2 emails per hour across this project. Configure custom SMTP in Supabase, or temporarily turn off Confirm email while testing."
      : (err.message || "Authentication failed."), true);
  }
  finally{$("authSubmit").disabled=false;}
}
async function sessionChanged(session) {
  state.user=session?.user||null;state.profile=null;
  if(state.user){
    try{await loadProfile();showAuth(false);status("Connected","connected");}
    catch(err){status("Account error","error");showAuth(true);authMsg("Could not load your paper profile: "+err.message,true);}
  }else{showAuth(true);updateAccount();if(configured)status("Sign in required","");}
}
async function init() {
  $("createMode").addEventListener("click",()=>setAuthMode("create"));
  $("loginMode").addEventListener("click",()=>setAuthMode("login"));
  $("authForm").addEventListener("submit",authSubmit);
  $("tradeForm").addEventListener("submit",trade);
  $("buyTab").addEventListener("click",()=>setSide("buy"));
  $("sellTab").addEventListener("click",()=>setSide("sell"));
  $("tradeAmount").addEventListener("input",quote);
  $("signInButton").addEventListener("click",()=>{setAuthMode("login");showAuth(true);});
  $("signOutButton").addEventListener("click",async()=>{await sb.auth.signOut();toast("Signed out.");});
  $("accountButton").addEventListener("click",()=>$("portfolio").scrollIntoView({behavior:"smooth"}));
  $("guestButton").addEventListener("click",()=>showAuth(false));
  window.addEventListener("resize",drawChart);
  if(!sb){
    status(configError ? "Configuration error" : "Backend setup required","error");
    $("backendNotice").classList.remove("hidden");
    $("authSubmit").disabled=true;
    $("authSubmit").textContent="Supabase setup required";
    $("authMessage").textContent=configError
      ? "Invalid Supabase configuration: "+configError.message
      : "Configure supabase-config.js after creating the project and running the database setup script.";
    $("tradeSubmit").textContent="Backend setup required";
    $("chartEmpty").classList.remove("hidden");
    drawChart();
    return;
  }
  status("Connecting","");
  try{
    const {data:{session}}=await sb.auth.getSession();
    await sessionChanged(session);await loadMarket();
    sb.auth.onAuthStateChange((_event,s)=>{queueMicrotask(()=>sessionChanged(s));});
    window.setInterval(async()=>{try{await loadMarket();if(state.user)await loadProfile();}catch(err){console.warn("Market refresh failed",err);}},15000);
  }catch(err){status("Connection error","error");$("backendNotice").classList.remove("hidden");authMsg(err.message||"Could not connect to Supabase.",true);}
}
init();
