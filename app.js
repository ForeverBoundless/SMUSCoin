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
const state = { user:null, profile:null, profileError:null, market:null, ticks:[], trades:[], history:[], leaders:[], side:"buy", loading:false, range:"24h", minimumReceiveRaw:null, historyLoading:false, leaderboardError:null, marketError:null, ticksError:null, tradesError:null, historyError:null, marketStatsError:null, chartPoints:[], chartHoverIndex:-1 };
let authGeneration=0;
let marketLoadGeneration=0;
let profileLoadPromise=null;
let profileLoadUser=null;
let profileLoadGeneration=-1;
const RANGE_MS = { "1h":3600000, "24h":86400000, "7d":604800000, "30d":2592000000, all:Infinity };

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
  $("authSubtitle").textContent=create?"Create an account and receive 10,000 fictional SMUSBucks.":"Sign in to access your paper portfolio.";
  $("authSubmit").textContent=create?"Create paper account":"Sign in";
  $("passwordInput").autocomplete=create?"new-password":"current-password";
  $("authForm").dataset.mode=mode; authMsg("");
}
function updateAccount() {
  const authenticated=Boolean(state.user);
  const ready=Boolean(state.user&&state.profile);
  $("accountButton").classList.toggle("hidden",!authenticated);
  $("signOutButton").classList.toggle("hidden",!authenticated);
  $("signInButton").classList.toggle("hidden",authenticated);
  $("accountHandle").textContent=state.profile?.handle||(authenticated?"Loading…":"Account");
  $("accountInitial").textContent=(state.profile?.handle||state.user?.email||"?").slice(0,1).toUpperCase();
  const loadingLabel=state.profileError?"Account unavailable":"Loading account…";
  $("availableBalance").textContent=ready?money(state.side==="buy"?state.profile.cash_balance:state.profile.smus_balance):authenticated?loadingLabel:"Sign in to trade";
  $("availableLabel").textContent=state.side==="buy"?"Available SMUSBucks":"Available SMUS";
  $("yourSmusMini").textContent=ready?n(state.profile.smus_balance,4):authenticated?"Loading…":"—";
  $("yourCashMini").textContent=ready?money(state.profile.cash_balance):authenticated?"Loading…":"—";
  $("cashBalance").textContent=ready?money(state.profile.cash_balance):authenticated?loadingLabel:"—";
  $("tokenBalance").textContent=ready?n(state.profile.smus_balance,4)+" SMUS":authenticated?loadingLabel:"—";
  $("tradeSubmit").disabled=!ready||state.loading;
  $("maxTradeButton").disabled=!ready||state.loading||Number(state.side==="buy"?state.profile?.cash_balance:state.profile?.smus_balance)<=0;
  const available=state.side==="buy"?state.profile?.cash_balance:state.profile?.smus_balance;
  $("tradeAmount").max=ready?String(available):"";
  $("tradeSubmit").textContent=!authenticated?"Sign in to start trading":!ready?loadingLabel:state.loading?"Processing…":state.side==="buy"?"Buy SMUS":"Sell SMUS";
  if(ready&&state.market){
    const value=Number(state.profile.cash_balance)+Number(state.profile.smus_balance)*Number(state.market.price_sb);
    $("portfolioValue").textContent=money(value);
    $("portfolioPnl").textContent="Initial allowance: SB 10,000 · "+(value>=10000?"+":"")+money(value-10000)+" vs. start";
  }else{
    $("portfolioValue").textContent=authenticated?loadingLabel:"Sign in to view";
    $("portfolioPnl").textContent=authenticated?(state.profileError?"Your sign-in is active, but your paper profile could not be loaded.":"Loading your paper portfolio…"):"Your imaginary fortune awaits.";
  }
  quote();
}
function quote() {
  const amount=Number($("tradeAmount").value);
  if(!Number.isFinite(amount)||amount<=0||!state.market){
    state.minimumReceiveRaw=null;
    $("quoteReceive").textContent="—";$("minimumReceive").textContent="—";$("quoteFee").textContent="—";$("priceImpact").textContent="—";$("impactWarning").classList.add("hidden");$("amountWarning").classList.add("hidden");return;
  }
  const available=Number(state.side==="buy"?state.profile?.cash_balance:state.profile?.smus_balance);
  if(state.profile&&amount>available+1e-8){
    state.minimumReceiveRaw=null;
    $("quoteReceive").textContent="Exceeds available balance";$("minimumReceive").textContent="—";$("quoteFee").textContent="—";$("priceImpact").textContent="—";
    $("amountWarning").textContent="That amount is greater than your available "+(state.side==="buy"?"SMUSBucks":"SMUS")+" balance.";
    $("amountWarning").classList.remove("hidden");$("impactWarning").classList.add("hidden");return;
  }
  $("amountWarning").classList.add("hidden");
  const x=Number(state.market.pool_sb), y=Number(state.market.pool_smus), f=.005;
  const tolerance=Number($("slippageSelect").value||.01);
  let out,fee,impact;
  if(state.side==="buy"){
    fee=amount*f;
    out=y*(amount-fee)/(x+amount-fee);
    impact=((amount/out)/Math.max(x/y,1e-12)-1)*100;
    $("quoteReceive").textContent=n(out,4)+" SMUS";
    $("minimumReceive").textContent=n(out*(1-tolerance),4)+" SMUS";
    $("quoteFee").textContent=n(fee,4)+" SB";
  }else{
    const gross=x*amount/(y+amount);
    fee=gross*f;out=gross-fee;
    impact=(1-(out/amount)/Math.max(x/y,1e-12))*100;
    $("quoteReceive").textContent=n(out,4)+" SB";
    $("minimumReceive").textContent=n(out*(1-tolerance),8)+" SB";
    $("quoteFee").textContent=money(fee);
  }
  state.minimumReceiveRaw=out*(1-tolerance);
  $("priceImpact").textContent=n(impact,2)+"% approx.";
  $("priceImpact").classList.toggle("impact-high",impact>=5);
  $("impactWarning").classList.toggle("hidden",impact<5);
}
function setSide(side) {
  state.side=side; const buy=side==="buy";
  $("buyTab").classList.toggle("active",buy); $("buyTab").classList.toggle("buy",buy);
  $("sellTab").classList.toggle("active",!buy); $("sellTab").classList.toggle("sell",!buy);
  $("buyTab").setAttribute("aria-selected",String(buy)); $("sellTab").setAttribute("aria-selected",String(!buy));
  $("amountLabel").textContent=buy?"You pay":"You sell"; $("amountUnit").textContent=buy?"SB":"SMUS";
  $("availableLabel").textContent=buy?"Available SMUSBucks":"Available SMUS";
  $("tradeAmount").value=""; $("tradeAmount").max=state.profile?String(buy?state.profile.cash_balance:state.profile.smus_balance):"";
  $("amountWarning").classList.add("hidden");
  tradeMsg(""); updateAccount();
}
async function loadProfile(userId=state.user?.id,generation=authGeneration) {
  if(!userId){state.profile=null;state.profileError=null;updateAccount();return null;}
  if(profileLoadPromise&&profileLoadUser===userId&&profileLoadGeneration===generation)return profileLoadPromise;
  profileLoadUser=userId;
  profileLoadGeneration=generation;
  profileLoadPromise=(async()=>{
    let {data,error}=await sb.from("profiles").select("id,handle,cash_balance,smus_balance,created_at").eq("id",userId).maybeSingle();
    if(error)throw error;
    if(!data){
      const repaired=await sb.rpc("ensure_smus_profile");
      if(repaired.error)throw repaired.error;
      data=repaired.data;
      if(Array.isArray(data))data=data[0]||null;
      if(!data)throw new Error("Your sign-in is active, but no paper profile exists yet. Run the account reliability migration in Supabase SQL Editor.");
    }
    if(state.user?.id!==userId||generation!==authGeneration)return null;
    state.profile=data;state.profileError=null;updateAccount();drawHistory();updatePerformance();
    return data;
  })();
  try{return await profileLoadPromise;}
  finally{if(profileLoadUser===userId&&profileLoadGeneration===generation){profileLoadPromise=null;profileLoadUser=null;profileLoadGeneration=-1;}}
}
function esc(s) { return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function optionalRead(promise,label) {
  try {
    const result=await promise;
    if(Array.isArray(result))return {data:result,error:null};
    if(result.error)throw result.error;
    return {data:result.data,error:null};
  } catch(error) {
    console.warn(label+" failed:",error);
    return {data:null,error};
  }
}
async function readAllPages(buildQuery,pageSize=500) {
  const rows=[];
  for(let offset=0;;offset+=pageSize){
    const {data,error}=await buildQuery().range(offset,offset+pageSize-1);
    if(error)throw error;
    rows.push(...(data||[]));
    if(!data||data.length<pageSize)break;
  }
  return rows;
}
async function loadAllProfiles() {
  return readAllPages(()=>sb.from("profiles")
    .select("id,handle,cash_balance,smus_balance,created_at")
    .order("created_at",{ascending:true})
    .order("id",{ascending:true}));
}
async function loadAllUserTrades(userId) {
  return readAllPages(()=>sb.from("trades")
    .select("id,side,smus_amount,sb_amount,price_sb,fee_sb,created_at")
    .eq("user_id",userId)
    .order("created_at",{ascending:true})
    .order("id",{ascending:true})).then(rows=>rows.reverse());
}
async function loadLeaderboard(price,generation=marketLoadGeneration) {
  const ranked=await optionalRead(sb.rpc("get_smus_leaderboard",{p_limit:10}),"Ranked leaderboard");
  if(generation!==marketLoadGeneration)return;
  if(!ranked.error&&Array.isArray(ranked.data)){
    state.leaders=ranked.data.map(p=>({
      id:p.id,handle:p.handle,value:Number(p.portfolio_value),rank:Number(p.rank)
    }));
    state.leaderboardError=null;
    return;
  }
  // Compatibility path while the leaderboard function has not been installed.
  try{
    const profiles=await loadAllProfiles();
    if(generation!==marketLoadGeneration)return;
    state.leaders=profiles
      .map(p=>({...p,value:Number(p.cash_balance)+Number(p.smus_balance)*price}))
      .sort((a,b)=>b.value-a.value||String(a.created_at).localeCompare(String(b.created_at))||a.handle.localeCompare(b.handle))
      .slice(0,10)
      .map((p,i)=>({...p,rank:i+1}));
    state.leaderboardError=null;
  }catch(error){
    console.error("Leaderboard fallback failed:",error);
    state.leaders=[];state.leaderboardError=error;
  }
}
async function loadMarket() {
  const generation=++marketLoadGeneration;
  const userId=state.user?.id||null;
  const marketResult=await optionalRead(
    sb.from("market_state").select("pool_sb,pool_smus,total_supply,updated_at").eq("id",1).single(),
    "Market state"
  );
  if(generation!==marketLoadGeneration)return;
  if(marketResult.error){
    state.marketError=marketResult.error;
    state.leaderboardError=marketResult.error;
    state.historyError=userId?marketResult.error:null;
    state.historyLoading=false;
    $("marketDataStatus").textContent="Market data unavailable: "+(marketResult.error.message||"database request failed");
    $("marketDataStatus").classList.add("error");
    drawLeaders();drawHistory();updatePerformance();
    return;
  }
  const m=marketResult.data;
  const poolSb=Number(m.pool_sb),poolSmus=Number(m.pool_smus),price=poolSb/poolSmus;
  if(!Number.isFinite(price)||price<=0||!Number.isFinite(Number(m.total_supply))){
    state.marketError=new Error("The market returned invalid reserve or supply values.");
    state.leaderboardError=state.marketError;
    $("marketDataStatus").textContent="Market data is invalid. Check the market_state row.";
    $("marketDataStatus").classList.add("error");
    state.historyError=userId?state.marketError:null;state.historyLoading=false;
    drawLeaders();drawHistory();updatePerformance();
    return;
  }
  state.market={...m,price_sb:price};state.marketError=null;

  // Optional panels run independently. One failed endpoint cannot suppress
  // otherwise valid market data or authenticated account information.
  const since=new Date(Date.now()-86400000).toISOString();
  const tasks=await Promise.all([
    optionalRead(sb.from("market_ticks").select("price_sb,created_at").order("created_at",{ascending:false}).limit(2000),"Price history"),
    optionalRead(sb.from("trades").select("id,trader_handle,side,smus_amount,sb_amount,price_sb,created_at").order("created_at",{ascending:false}).limit(15),"Recent trade tape"),
    optionalRead(sb.rpc("get_smus_market_24h_stats"),"24-hour market statistics"),
    userId?optionalRead(loadAllUserTrades(userId),"Account trade history"):Promise.resolve({data:[],error:null})
  ]);
  if(generation!==marketLoadGeneration||state.user?.id!==userId)return;
  state.ticksError=tasks[0].error;
  state.tradesError=tasks[1].error;
  state.historyError=tasks[3].error;
  if(!tasks[0].error)state.ticks=(tasks[0].data||[]).reverse();
  if(!tasks[1].error)state.trades=tasks[1].data||[];
  if(!tasks[3].error)state.history=tasks[3].data||[];
  state.historyLoading=false;
  if(!userId)state.historyError=null;

  await loadLeaderboard(price,generation);
  if(generation!==marketLoadGeneration||state.user?.id!==userId)return;

  let volume=0,tradeCount=0,high=price,low=price;
  if(!tasks[2].error&&tasks[2].data){
    const stats=Array.isArray(tasks[2].data)?tasks[2].data[0]:tasks[2].data;
    if(stats){
      volume=Number(stats.volume_sb||0);
      tradeCount=Number(stats.trade_count||0);
      high=Number(stats.high_price||price);
      low=Number(stats.low_price||price);
      state.marketStatsError=null;
    }
  }else{
    try{
      const dayRows=await readAllPages(()=>sb.from("trades").select("sb_amount,price_sb").gte("created_at",since).order("created_at",{ascending:true}).order("id",{ascending:true}));
      volume=dayRows.reduce((sum,t)=>sum+Number(t.sb_amount||0),0);
      tradeCount=dayRows.length;
      if(dayRows.length){
        high=Math.max(...dayRows.map(t=>Number(t.price_sb||price)));
        low=Math.min(...dayRows.map(t=>Number(t.price_sb||price)));
      }
      state.marketStatsError=null;
    }catch(error){
      state.marketStatsError=error;
      console.warn("24-hour market stats fallback failed:",error);
    }
  }
  if(generation!==marketLoadGeneration||state.user?.id!==userId)return;

  $("currentPrice").textContent="SB "+n(price,4);
  $("priceCaption").textContent=n(price,4)+" SB";
  $("poolPrice").textContent=n(price,4)+" SB";
  $("marketCap").textContent=money(price*Number(m.total_supply));
  $("volume24h").textContent=money(volume);
  $("dayHigh").textContent=money(high);
  $("dayLow").textContent=money(low);
  $("tradeCount24h").textContent=tradeCount.toLocaleString("en-CA");
  $("totalSupply").textContent=Number(m.total_supply).toLocaleString("en-CA");
  $("poolLiquidity").textContent=money(m.pool_sb);

  const dayTicks=state.ticks.filter(t=>new Date(t.created_at).getTime()>Date.now()-86400000).map(t=>Number(t.price_sb));
  const baseline=dayTicks.length?dayTicks[0]:price;
  const change=baseline?((price/baseline)-1)*100:0;
  const changeEl=$("priceChange");
  changeEl.className="price-change "+(change>.0001?"positive":change<-.0001?"negative":"neutral");
  changeEl.innerHTML=(change>0?"+":"")+n(change,2)+"% <small>24H</small>";
  $("chartRange").textContent=state.ticks.length?state.range.toUpperCase()+" PRICE HISTORY":"AWAITING FIRST TRADE";
  $("chartEmpty").textContent=state.ticksError
    ?"Price history unavailable. Current market pricing is still available."
    :"No trades yet. The market is waiting for its first imaginary investor.";
  $("chartEmpty").classList.toggle("hidden",state.ticks.length>0);
  const partialFailure=Boolean(state.ticksError||state.tradesError||state.historyError||state.leaderboardError||state.marketStatsError);
  $("marketDataStatus").textContent=(partialFailure?"Market connected · some panels unavailable":"Market data live")+" · "+new Date().toLocaleTimeString();
  $("marketDataStatus").classList.toggle("error",partialFailure);
  drawChart();drawTrades();drawLeaders();drawHistory();updatePerformance();updateAccount();
}
function drawTrades() {
  const body=$("recentTrades");
  if(state.tradesError){body.innerHTML='<tr><td colspan="5" class="empty-row">Trade tape unavailable: '+esc(state.tradesError.message||"database request failed")+'</td></tr>';return;}
  if(!state.trades.length){body.innerHTML='<tr><td colspan="5" class="empty-row">No trades yet. Be the first imaginary market participant.</td></tr>';return;}
  body.innerHTML=state.trades.map(t=>'<tr><td>@'+esc(t.trader_handle)+'</td><td class="'+(t.side==="buy"?"buy-side":"sell-side")+'">'+t.side.toUpperCase()+'</td><td>'+n(t.smus_amount,4)+'</td><td>SB '+n(t.price_sb,4)+'</td><td>'+new Date(t.created_at).toLocaleString()+'</td></tr>').join("");
}
function drawHistory() {
  const body=$("accountHistory");
  if(!state.user){body.innerHTML='<tr><td colspan="5" class="empty-row">Sign in to see your paper trade history.</td></tr>';return;}
  if(!state.profile){body.innerHTML='<tr><td colspan="5" class="empty-row">'+(state.profileError?'Your sign-in is active, but your paper profile is unavailable.':'Loading your account history…')+'</td></tr>';return;}
  if(state.historyError){body.innerHTML='<tr><td colspan="5" class="empty-row">Trade history unavailable: '+esc(state.historyError.message||"database request failed")+'</td></tr>';return;}
  if(state.historyLoading){body.innerHTML='<tr><td colspan="5" class="empty-row">Loading account history…</td></tr>';return;}
  if(!state.history.length){body.innerHTML='<tr><td colspan="5" class="empty-row">No paper trades yet. Your completed trades will appear here.</td></tr>';return;}
  body.innerHTML=state.history.map(t=>'<tr><td>'+new Date(t.created_at).toLocaleString()+'</td><td class="'+(t.side==="buy"?"buy-side":"sell-side")+'">'+t.side.toUpperCase()+'</td><td>'+n(t.smus_amount,4)+'</td><td>'+money(t.sb_amount)+'</td><td>'+n(t.price_sb,5)+' SB</td></tr>').join("");
}
function updatePerformance() {
  if(!state.user||!state.profile||!state.market){
    const message=!state.user?"Sign in to view":"Loading account data…";
    $("realizedPnl").textContent=message;$("unrealizedPnl").textContent=message;$("averageEntry").textContent="—";return;
  }
  if(state.historyError){
    $("realizedPnl").textContent="Unavailable";$("unrealizedPnl").textContent="Unavailable";$("averageEntry").textContent="—";return;
  }
  let units=0,cost=0,realized=0;
  const chronological=[...state.history].reverse();
  for(const t of chronological){
    const qty=Number(t.smus_amount),cash=Number(t.sb_amount),fee=Number(t.fee_sb||0);
    if(t.side==="buy"){units+=qty;cost+=cash;}
    else if(units>0){
      const average=cost/units,closed=Math.min(qty,units);
      realized+=cash-average*closed;
      cost-=average*closed;units-=closed;
    }
  }
  const average=units>0?cost/units:0;
  const unrealized=Number(state.profile.smus_balance)*Number(state.market.price_sb)-cost;
  const realizedEl=$("realizedPnl"),unrealizedEl=$("unrealizedPnl");
  realizedEl.textContent=(realized>=0?"+":"")+money(realized);unrealizedEl.textContent=(unrealized>=0?"+":"")+money(unrealized);
  realizedEl.className=realized>=0?"positive":"negative";unrealizedEl.className=unrealized>=0?"positive":"negative";
  $("averageEntry").textContent=units>0?n(average,5)+" SB":"—";
}
function drawLeaders() {
  const root=$("leaderboardRows");
  if(!state.leaders.length){
    root.innerHTML=state.leaderboardError
      ?'<div class="empty-row">Leaderboard unavailable: '+esc(state.leaderboardError.message||"database request failed")+'</div>'
      :'<div class="empty-row">No traders yet. Create an account to start the market.</div>';
    return;
  }
  root.innerHTML=state.leaders.map((p,i)=>'<div class="leader-row"><div class="leader-left"><span class="rank">#'+(p.rank||i+1)+'</span><span class="trader-avatar">'+esc(p.handle.slice(0,1).toUpperCase())+'</span><span class="leader-handle">@'+esc(p.handle)+(state.user?.id===p.id?" <small>(you)</small>":"")+'</span></div><b class="leader-value">'+money(p.value)+'</b></div>').join("");
}
function drawChart() {
  const canvas=$("priceChart"),rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const ratio=Math.max(1,window.devicePixelRatio||1),ctx=canvas.getContext("2d");
  canvas.width=Math.round(rect.width*ratio);canvas.height=Math.round(rect.height*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  const w=rect.width,h=rect.height;
  ctx.clearRect(0,0,w,h);

  const cutoff=RANGE_MS[state.range]===Infinity?0:Date.now()-RANGE_MS[state.range];
  let visible=state.ticks
    .map(t=>({price:Number(t.price_sb),created_at:t.created_at,time:new Date(t.created_at).getTime()}))
    .filter(t=>t.time>=cutoff&&Number.isFinite(t.price)&&t.price>0)
    .sort((a,b)=>a.time-b.time);
  if(!visible.length&&state.market){
    visible=[{price:Number(state.market.price_sb),created_at:state.market.updated_at||new Date().toISOString(),time:new Date(state.market.updated_at||Date.now()).getTime()}];
  }
  const vals=visible.map(t=>t.price);
  if(!vals.length){
    state.chartPoints=[];state.chartHoverIndex=-1;
    $("chartTooltip").classList.add("hidden");
    return;
  }
  const lo=Math.min(...vals),hi=Math.max(...vals);
  const pad=Math.max((hi-lo)*.18,hi*.001,.00001),low=lo-pad,high=hi+pad;
  $("chartHigh").textContent=n(high,4);$("chartMid").textContent=n((high+low)/2,4);$("chartLow").textContent=n(low,4);

  const left=48,right=14,top=16,bottom=18,pw=Math.max(1,w-left-right),ph=Math.max(1,h-top-bottom);
  ctx.strokeStyle="rgba(170,210,230,.12)";ctx.lineWidth=1;
  for(let i=0;i<4;i++){
    const y=top+(ph/3)*i;
    ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(w-right,y);ctx.stroke();
  }
  const pts=visible.map((point,i)=>({
    ...point,
    x:left+(visible.length===1?pw/2:i/(visible.length-1)*pw),
    y:top+(high-point.price)/(high-low)*ph
  }));
  state.chartPoints=pts;
  if(state.chartHoverIndex>=pts.length)state.chartHoverIndex=-1;

  const grad=ctx.createLinearGradient(0,top,0,h);
  grad.addColorStop(0,"rgba(104,225,238,.23)");
  grad.addColorStop(1,"rgba(104,225,238,0)");
  ctx.beginPath();ctx.moveTo(pts[0].x,h-bottom);
  pts.forEach(p=>ctx.lineTo(p.x,p.y));
  ctx.lineTo(pts[pts.length-1].x,h-bottom);ctx.closePath();ctx.fillStyle=grad;ctx.fill();

  ctx.beginPath();
  pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.strokeStyle="#74e8ef";ctx.lineWidth=2.25;ctx.lineJoin="round";ctx.stroke();

  const last=pts[pts.length-1];
  ctx.beginPath();ctx.arc(last.x,last.y,4,0,Math.PI*2);ctx.fillStyle="#dff36a";ctx.fill();
  if(state.chartHoverIndex>=0){
    const p=pts[state.chartHoverIndex];
    ctx.save();
    ctx.strokeStyle="rgba(223,243,106,.42)";ctx.setLineDash([4,5]);ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(p.x,top);ctx.lineTo(p.x,h-bottom);ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowColor="#dff36a";ctx.shadowBlur=16;ctx.fillStyle="#dff36a";
    ctx.beginPath();ctx.arc(p.x,p.y,5.5,0,Math.PI*2);ctx.fill();ctx.restore();
  }
}
function moveChartTooltip(event) {
  const canvas=$("priceChart"),wrap=canvas.parentElement,tip=$("chartTooltip");
  if(!state.chartPoints.length){tip.classList.add("hidden");return;}
  const rect=canvas.getBoundingClientRect(),wrapRect=wrap.getBoundingClientRect();
  const x=event.clientX-rect.left;
  const first=state.chartPoints[0],last=state.chartPoints[state.chartPoints.length-1];
  if(x<first.x-12||x>last.x+12){state.chartHoverIndex=-1;tip.classList.add("hidden");drawChart();return;}
  let nearest=0,distance=Infinity;
  state.chartPoints.forEach((p,i)=>{
    const d=Math.abs(p.x-x);
    if(d<distance){distance=d;nearest=i;}
  });
  state.chartHoverIndex=nearest;
  const point=state.chartPoints[nearest];
  const date=new Date(point.created_at);
  tip.textContent=date.toLocaleString("en-CA",{dateStyle:"medium",timeStyle:"medium"})+" · "+n(point.price,6)+" SB / SMUS";
  tip.classList.remove("hidden");
  const localX=rect.left-wrapRect.left+point.x;
  const localY=rect.top-wrapRect.top+point.y;
  const tipWidth=tip.offsetWidth||210,tipHeight=tip.offsetHeight||42;
  tip.style.left=Math.max(8,Math.min(wrapRect.width-tipWidth-8,localX+14))+"px";
  tip.style.top=Math.max(6,Math.min(wrapRect.height-tipHeight-6,localY-tipHeight-12))+"px";
  drawChart();
}
function hideChartTooltip() {
  state.chartHoverIndex=-1;
  $("chartTooltip").classList.add("hidden");
  drawChart();
}
async function trade(e) {
  e.preventDefault();if(!state.user||!state.profile||state.loading)return;
  const side=state.side;
  const amount=Number($("tradeAmount").value);
  const available=Number(side==="buy"?state.profile.cash_balance:state.profile.smus_balance);
  if(!Number.isFinite(amount)||amount<=0){tradeMsg("Enter an amount greater than zero.",true);return;}
  if(amount>available+1e-8){tradeMsg("That amount is greater than your available "+(side==="buy"?"SMUSBucks":"SMUS")+" balance.",true);return;}
  const minimum=Number(state.minimumReceiveRaw);
  if(!Number.isFinite(minimum)||minimum<=0){tradeMsg("Could not calculate a safe minimum received amount. Refresh and try again.",true);return;}
  state.loading=true;updateAccount();tradeMsg("");
  let result;
  try{
    result=await sb.rpc("place_smus_trade",{p_side:side,p_amount:amount,p_min_receive:minimum});
  }catch(error){
    state.loading=false;updateAccount();tradeMsg(error.message||"Trade request failed. Check your connection and try again.",true);return;
  }
  state.loading=false;
  const {data,error}=result;
  if(error){updateAccount();tradeMsg(error.message||"Trade could not be completed.",true);return;}
  try{await loadProfile();await loadMarket();$("tradeAmount").value="";toast((side==="buy"?"Bought ":"Sold ")+n(data.smus_amount,4)+" SMUS");tradeMsg("Trade complete. "+(side==="buy"?"You received ":"You sold ")+n(data.smus_amount,4)+" SMUS. Execution price: "+n(data.execution_price,4)+" SB.");}
  catch(err){tradeMsg("Trade submitted, but refreshing the display failed: "+err.message,true);}
}
async function authSubmit(e) {
  e.preventDefault();if(!sb)return;
  const mode=$("authForm").dataset.mode||"create",email=$("emailInput").value.trim(),password=$("passwordInput").value,handle=$("handleInput").value.trim();
  $("authSubmit").disabled=true;
  authMsg(mode==="create"?"Creating your paper account…":"Signing in…");
  try{
    let session=null;
    if(mode==="create"){
      if(!/^[A-Za-z0-9_]{3,20}$/.test(handle))throw new Error("Trader names must be 3–20 letters, numbers, or underscores.");
      const {data,error}=await sb.auth.signUp({email,password,options:{data:{handle}}});
      if(error)throw error;
      session=data.session||null;
      if(!session){
        authMsg("Check your email to confirm the account, then return here to sign in.");
        return;
      }
    }else{
      const {data,error}=await sb.auth.signInWithPassword({email,password});
      if(error)throw error;
      session=data.session||null;
      if(!session)throw new Error("Supabase did not return a sign-in session. Check your email confirmation settings and try again.");
    }

    // Do not rely solely on onAuthStateChange to close the sign-in screen.
    // Process the session returned by Supabase directly as well.
    authMsg("Signed in. Loading your paper account…");
    await sessionChanged(session);
    if(state.user){
      authMsg(state.profile?"":"Signed in, but account data needs attention.",!state.profile);
      $("passwordInput").value="";
      toast(mode==="create"?"Welcome to the imaginary economy.":"Signed in successfully.");
    }
  }catch(err){
    const rateLimited = err.code === "over_email_send_rate_limit" || /email rate limit exceeded/i.test(err.message || "");
    authMsg(rateLimited
      ? "Supabase's built-in email sender allows only 2 emails per hour across this project. Configure custom SMTP in Supabase, or temporarily turn off Confirm email while testing."
      : (err.message || "Authentication failed."), true);
  }finally{
    $("authSubmit").disabled=false;
  }
}
async function sessionChanged(session) {
  const nextUser=session?.user||null;
  const nextId=nextUser?.id||null;
  const previousId=state.user?.id||null;
  const userChanged=nextId!==previousId;
  if(userChanged){
    authGeneration++;
    state.profile=null;state.profileError=null;state.history=[];state.historyError=null;state.historyLoading=Boolean(nextId);
    state.leaders=[];state.leaderboardError=null;
    updateAccount();drawHistory();updatePerformance();
  }
  state.user=nextUser;
  if(!nextUser){
    state.profile=null;state.profileError=null;
    showAuth(true);updateAccount();drawHistory();updatePerformance();
    if(configured)status("Sign in required","");
    return;
  }
  // Authentication is valid even if a profile request fails.
  showAuth(false);status("Connected","connected");updateAccount();
  const generation=authGeneration;
  try{
    await loadProfile(nextId,generation);
    if(generation===authGeneration&&state.user?.id===nextId){
      showAuth(false);status("Connected","connected");drawHistory();updatePerformance();
      if(userChanged&&state.market){
        loadMarket().catch(err=>console.warn("Market refresh after account change failed:",err));
      }
    }
  }catch(err){
    if(generation!==authGeneration||state.user?.id!==nextId)return;
    state.profile=null;state.profileError=err;showAuth(false);
    status("Account data issue","error");updateAccount();drawHistory();updatePerformance();
    console.error("Account profile load failed:",err);
  }
}
async function init() {
  $("createMode").addEventListener("click",()=>setAuthMode("create"));
  $("loginMode").addEventListener("click",()=>setAuthMode("login"));
  if(new URLSearchParams(window.location.search).get("auth")==="login") setAuthMode("login");
  $("authForm").addEventListener("submit",authSubmit);
  $("tradeForm").addEventListener("submit",trade);
  $("buyTab").addEventListener("click",()=>setSide("buy"));
  $("sellTab").addEventListener("click",()=>setSide("sell"));
  $("tradeAmount").addEventListener("input",quote);
  $("maxTradeButton").addEventListener("click",()=>{
    if(!state.profile||state.loading)return;
    const value=Number(state.side==="buy"?state.profile.cash_balance:state.profile.smus_balance);
    if(!Number.isFinite(value)||value<=0){tradeMsg("There is no available balance to use.",true);return;}
    $("tradeAmount").value=value.toFixed(8).replace(/\.?0+$/,"");
    quote();tradeMsg("Maximum available amount filled.");
  });
  $("priceChart").addEventListener("pointermove",moveChartTooltip);
  $("priceChart").addEventListener("pointerleave",hideChartTooltip);
  $("priceChart").addEventListener("focus",()=>{if(state.chartPoints.length){state.chartHoverIndex=state.chartPoints.length-1;drawChart();}});
  $("priceChart").addEventListener("blur",hideChartTooltip);
  $("slippageSelect").addEventListener("change",quote);
  document.querySelectorAll(".chart-ranges button").forEach(button=>button.addEventListener("click",()=>{
    state.range=button.dataset.range;
    state.chartHoverIndex=-1;$("chartTooltip").classList.add("hidden");
    document.querySelectorAll(".chart-ranges button").forEach(item=>item.classList.toggle("active",item===button));
    $("chartRange").textContent=state.range.toUpperCase()+" PRICE HISTORY";drawChart();
  }));
  $("signInButton").addEventListener("click",()=>{setAuthMode("login");showAuth(true);});
  $("signOutButton").addEventListener("click",async()=>{try{const {error}=await sb.auth.signOut();if(error)throw error;toast("Signed out.");}catch(err){toast("Could not sign out: "+err.message);}});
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
    $("marketDataStatus").textContent=configError?"Supabase configuration error":"Supabase setup required";
    $("marketDataStatus").classList.add("error");
    $("tradeSubmit").textContent="Backend setup required";
    $("chartEmpty").classList.remove("hidden");
    drawChart();
    return;
  }
  status("Connecting","");
  // Subscribe before fetching the initial session or market data. A market-query
  // failure must never prevent authentication events from being handled.
  sb.auth.onAuthStateChange((_event,session)=>{
    queueMicrotask(()=>sessionChanged(session));
  });

  try{
    const {data:{session},error}=await sb.auth.getSession();
    if(error)throw error;
    await sessionChanged(session);
  }catch(err){
    status("Authentication connection error","error");
    authMsg("Could not check your sign-in session: "+(err.message||"Unknown error"),true);
  }

  // Market data is independent of login. Keep the auth UI working even when
  // market tables are unavailable or temporarily unreachable.
  try{
    await loadMarket();
  }catch(err){
    console.warn("Initial market load failed",err);
    $("marketDataStatus").textContent="Market data unavailable: "+(err.message||"database request failed");
    $("marketDataStatus").classList.add("error");
  }

  window.setInterval(async()=>{
    if(state.user&&!state.profile){
      try{await loadProfile(state.user.id,authGeneration);}
      catch(err){
        if(state.user){state.profileError=err;updateAccount();drawHistory();console.warn("Account profile retry failed:",err);}
      }
    }
    try{await loadMarket();}
    catch(err){
      console.warn("Market refresh failed:",err);
      $("marketDataStatus").textContent="Market refresh failed: "+(err.message||"unknown error");
      $("marketDataStatus").classList.add("error");
    }
  },15000);
}
init();
