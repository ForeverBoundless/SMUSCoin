import { supabase as sb, supabaseError as configError, supabaseConfigured as configured } from "./supabase-client.js";
import "./account-header.js";

const $ = id => document.getElementById(id);
const n = (v,d=2) => Number(v||0).toLocaleString("en-CA",{minimumFractionDigits:d,maximumFractionDigits:d});
const money = v => "SB " + n(v,2);
const state = { user:null, profile:null, profileError:null, market:null, ticks:[], trades:[], history:[], leaders:[], side:"buy", loading:false, range:"24h", minimumReceiveRaw:null, historyLoading:false, leaderboardError:null, marketError:null, ticksError:null, tradesError:null, historyError:null, marketStatsError:null, chartPoints:[], chartHoverIndex:-1 };
let authGeneration=0;
let marketLoadGeneration=0;
let profileLoadPromise=null;
let profileLoadUser=null;
let profileLoadGeneration=-1;
const when = v => new Date(v).toLocaleString("en-CA",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const signed = v => (v>0.004?"+":v<-0.004?"−":"")+money(Math.abs(v));
const toneOf = v => v>0.004?"positive":v<-0.004?"negative":"";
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
  $("authTitle").textContent=create?"Create your free account":"Welcome back";
  $("authSubtitle").textContent=create?"You start with 10,000 SMUSBucks of play money.":"Sign in to trade and see your portfolio.";
  $("authSubmit").textContent=create?"Create account":"Sign in";
  $("passwordInput").autocomplete=create?"new-password":"current-password";
  $("authForm").dataset.mode=mode; authMsg("");
}
function openAuth(mode) { setAuthMode(mode); showAuth(true); $(mode==="create"?"handleInput":"emailInput").focus(); }
function updateAccount() {
  const authenticated=Boolean(state.user);
  const ready=Boolean(state.user&&state.profile);
  $("accountButton").classList.toggle("hidden",!authenticated);
  $("signOutButton").classList.toggle("hidden",!authenticated);
  $("signInButton").classList.toggle("hidden",authenticated);
  $("accountHandle").textContent=state.profile?.handle||(authenticated?"Loading…":"Account");
  $("accountInitial").textContent=(state.profile?.handle||state.user?.email||"?").slice(0,1).toUpperCase();
  $("totalBlock").classList.toggle("hidden",!authenticated);
  $("heroSignUp").classList.toggle("hidden",authenticated||!sb);
  $("portfolioSignedOut").classList.toggle("hidden",authenticated);
  $("portfolioStats").classList.toggle("hidden",!authenticated);
  const waiting=state.profileError?"Unavailable":"…";
  $("yourCashMini").textContent=ready?money(state.profile.cash_balance):authenticated?waiting:"—";
  $("yourSmusMini").textContent=ready?n(state.profile.smus_balance,4):authenticated?waiting:"—";
  $("cashBalance").textContent=ready?money(state.profile.cash_balance):waiting;
  $("tokenBalance").textContent=ready?n(state.profile.smus_balance,4):waiting;
  $("tokenWorth").textContent=ready&&state.market?"Worth "+money(Number(state.profile.smus_balance)*Number(state.market.price_sb))+" now":"";
  const available=state.side==="buy"?state.profile?.cash_balance:state.profile?.smus_balance;
  // Signed-out visitors can press the button: it opens the sign-in card.
  $("tradeSubmit").disabled=authenticated&&(!ready||state.loading);
  $("maxTradeButton").disabled=!ready||state.loading||Number(available)<=0;
  $("tradeAmount").max=ready?String(available):"";
  $("tradeSubmit").textContent=!authenticated?"Sign in to trade":!ready?(state.profileError?"Account unavailable":"Loading account…"):state.loading?"Processing…":state.side==="buy"?"Buy SMUS":"Sell SMUS";
  if(ready&&state.market){
    const value=Number(state.profile.cash_balance)+Number(state.profile.smus_balance)*Number(state.market.price_sb);
    $("portfolioValue").textContent=money(value);
    $("portfolioPnl").textContent=signed(value-10000)+" since you started";
    $("portfolioPnl").className=toneOf(value-10000);
  }else{
    $("portfolioValue").textContent=waiting;
    $("portfolioPnl").textContent=state.profileError?"Your account couldn’t be loaded.":"";
    $("portfolioPnl").className="";
  }
  quote();
}
function quote() {
  const amount=Number($("tradeAmount").value);
  const clear=()=>{state.minimumReceiveRaw=null;["quoteReceive","minimumReceive","quoteFee","priceImpact"].forEach(id=>$(id).textContent="—");$("priceImpact").classList.remove("impact-high");$("impactWarning").classList.add("hidden");};
  if(!Number.isFinite(amount)||amount<=0||!state.market){clear();$("amountWarning").classList.add("hidden");return;}
  const available=Number(state.side==="buy"?state.profile?.cash_balance:state.profile?.smus_balance);
  if(state.profile&&amount>available+1e-8){
    clear();
    $("amountWarning").textContent="That’s more than you have. You can "+(state.side==="buy"?"spend up to "+money(available):"sell up to "+n(available,4)+" SMUS")+".";
    $("amountWarning").classList.remove("hidden");return;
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
  }else{
    const gross=x*amount/(y+amount);
    fee=gross*f;out=gross-fee;
    impact=(1-(out/amount)/Math.max(x/y,1e-12))*100;
    $("quoteReceive").textContent="SB "+n(out,4);
    $("minimumReceive").textContent="SB "+n(out*(1-tolerance),4);
  }
  $("quoteFee").textContent="SB "+n(fee,4);
  state.minimumReceiveRaw=out*(1-tolerance);
  $("priceImpact").textContent=n(impact,2)+"%";
  $("priceImpact").classList.toggle("impact-high",impact>=5);
  $("impactWarning").classList.toggle("hidden",impact<5);
}
function setSide(side) {
  state.side=side; const buy=side==="buy";
  $("buyTab").classList.toggle("active",buy); $("sellTab").classList.toggle("active",!buy);
  $("buyTab").setAttribute("aria-selected",String(buy)); $("sellTab").setAttribute("aria-selected",String(!buy));
  $("amountLabel").textContent=buy?"SMUSBucks to spend":"SMUS to sell"; $("amountUnit").textContent=buy?"SB":"SMUS";
  $("tradeAmount").value="";
  tradeMsg(""); updateAccount();
}
function setTab(tab) {
  document.querySelectorAll(".mx-tabs [data-tab]").forEach(button=>{
    const on=button.dataset.tab===tab;
    button.classList.toggle("active",on);
    button.setAttribute("aria-selected",String(on));
    button.tabIndex=on?0:-1;
    $(button.dataset.tab).classList.toggle("hidden",!on);
  });
}
// Header links such as #history open the matching tab before scrolling to it.
function showSection(hash) {
  const id=String(hash||"").slice(1);
  if(["leaderboard","activity","history"].includes(id)){setTab(id);$(id).parentElement.scrollIntoView({block:"start"});}
  else if(id==="portfolio")$("portfolio").scrollIntoView({block:"start"});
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
      if(!data)throw new Error("You’re signed in, but your account has no profile yet. Run the account reliability migration in the Supabase SQL Editor.");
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
    $("marketDataStatus").textContent="Couldn’t load the market: "+(marketResult.error.message||"database request failed");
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
  if(generation!==marketLoadGeneration||(state.user?.id||null)!==userId)return;
  state.ticksError=tasks[0].error;
  state.tradesError=tasks[1].error;
  state.historyError=tasks[3].error;
  if(!tasks[0].error)state.ticks=(tasks[0].data||[]).reverse();
  if(!tasks[1].error)state.trades=tasks[1].data||[];
  if(!tasks[3].error)state.history=tasks[3].data||[];
  state.historyLoading=false;
  if(!userId)state.historyError=null;

  await loadLeaderboard(price,generation);
  if(generation!==marketLoadGeneration||(state.user?.id||null)!==userId)return;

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
  if(generation!==marketLoadGeneration||(state.user?.id||null)!==userId)return;

  $("currentPrice").textContent="SB "+n(price,4);
  $("marketCap").textContent=money(price*Number(m.total_supply));
  $("volume24h").textContent=money(volume);
  $("dayHigh").textContent="SB "+n(high,4);
  $("dayLow").textContent="SB "+n(low,4);
  $("tradeCount24h").textContent=tradeCount.toLocaleString("en-CA");
  $("totalSupply").textContent=Number(m.total_supply).toLocaleString("en-CA");
  $("poolLiquidity").textContent=money(m.pool_sb);

  // Compare with the price 24 hours ago: the last tick before then, or the first one since.
  const dayStart=Date.now()-86400000;
  const before=state.ticks.filter(t=>new Date(t.created_at).getTime()<=dayStart).pop();
  const baseline=Number((before||state.ticks[0])?.price_sb)||price;
  const change=((price/baseline)-1)*100;
  const changeEl=$("priceChange");
  changeEl.className="mx-change "+(change>.005?"positive":change<-.005?"negative":"");
  changeEl.textContent=(change>.005?"▲ ":change<-.005?"▼ ":"")+n(Math.abs(change),2)+"% in 24h";
  $("chartEmpty").textContent=state.ticksError?"The price history couldn’t be loaded.":"No trades yet.";
  $("chartEmpty").classList.toggle("hidden",state.ticks.length>0);
  const partialFailure=Boolean(state.ticksError||state.tradesError||state.historyError||state.leaderboardError||state.marketStatsError);
  $("marketDataStatus").textContent=(partialFailure?"Some sections couldn’t load. ":"")+"Updated "+new Date().toLocaleTimeString("en-CA",{hour:"numeric",minute:"2-digit"});
  $("marketDataStatus").classList.toggle("error",partialFailure);
  drawChart();drawTrades();drawLeaders();drawHistory();updatePerformance();updateAccount();
}
function emptyRow(text) { return '<tr><td colspan="5" class="mx-empty">'+text+'</td></tr>'; }
function sideCell(side) { return '<td class="c-side '+(side==="buy"?"buy-side":"sell-side")+'">'+(side==="buy"?"Bought":"Sold")+'</td>'; }
function drawTrades() {
  const body=$("recentTrades");
  if(state.tradesError){body.innerHTML=emptyRow("Recent trades couldn’t be loaded: "+esc(state.tradesError.message||"database request failed"));return;}
  if(!state.trades.length){body.innerHTML=emptyRow("No trades yet. Be the first.");return;}
  body.innerHTML=state.trades.map(t=>'<tr><td class="c-main">@'+esc(t.trader_handle)+'</td>'+sideCell(t.side)+'<td class="c-qty">'+n(t.smus_amount,4)+'<i> SMUS</i></td><td class="c-end">SB '+n(t.price_sb,4)+'<i> each</i></td><td class="c-sub">'+when(t.created_at)+'</td></tr>').join("");
}
function drawHistory() {
  const body=$("accountHistory");
  if(!state.user){body.innerHTML=emptyRow("Sign in to see your trades.");return;}
  if(!state.profile){body.innerHTML=emptyRow(state.profileError?"Your account couldn’t be loaded.":"Loading your trades…");return;}
  if(state.historyError){body.innerHTML=emptyRow("Your trades couldn’t be loaded: "+esc(state.historyError.message||"database request failed"));return;}
  if(state.historyLoading){body.innerHTML=emptyRow("Loading your trades…");return;}
  if(!state.history.length){body.innerHTML=emptyRow("You haven’t traded yet.");return;}
  body.innerHTML=state.history.map(t=>'<tr><td class="c-sub">'+when(t.created_at)+'</td>'+sideCell(t.side)+'<td class="c-qty">'+n(t.smus_amount,4)+'<i> SMUS</i></td><td class="c-main">'+money(t.sb_amount)+'</td><td class="c-end">SB '+n(t.price_sb,4)+'<i> each</i></td></tr>').join("");
}
function updatePerformance() {
  if(!state.user||!state.profile||!state.market){
    ["realizedPnl","unrealizedPnl"].forEach(id=>{$(id).textContent="…";$(id).className="";});$("averageEntry").textContent="—";return;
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
  realizedEl.textContent=signed(realized);unrealizedEl.textContent=signed(unrealized);
  realizedEl.className=toneOf(realized);unrealizedEl.className=toneOf(unrealized);
  $("averageEntry").textContent=units>0?"SB "+n(average,4):"—";
}
function drawLeaders() {
  const root=$("leaderboardRows");
  if(!state.leaders.length){
    root.innerHTML='<div class="mx-empty">'+(state.leaderboardError
      ?"The leaderboard couldn’t be loaded: "+esc(state.leaderboardError.message||"database request failed")
      :"No traders yet. Create an account to be the first.")+'</div>';
    return;
  }
  root.innerHTML='<ol class="mx-leaders">'+state.leaders.map((p,i)=>'<li'+(state.user?.id===p.id?' class="you"':'')+'><span class="rank">'+(p.rank||i+1)+'</span><span class="who">@'+esc(p.handle)+(state.user?.id===p.id?" <small>You</small>":"")+'</span><b>'+money(p.value)+'</b></li>').join("")+'</ol>';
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

  const digits=high-low<.0005?6:high-low<.005?5:4;
  ctx.font='11px "DM Mono",monospace';
  const left=Math.ceil(ctx.measureText(n(high,digits)).width)+10,right=8,top=10,bottom=24;
  const pw=Math.max(1,w-left-right),ph=Math.max(1,h-top-bottom);
  ctx.lineWidth=1;ctx.textBaseline="middle";
  for(let i=0;i<4;i++){
    const y=top+(ph/3)*i;
    ctx.strokeStyle="rgba(160,190,225,.13)";
    ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(w-right,y);ctx.stroke();
    ctx.fillStyle="#8c99ae";ctx.textAlign="left";ctx.fillText(n(high-(high-low)*i/3,digits),0,y);
  }
  // Points are spaced by trade, so only the first and last times are labelled.
  if(visible.length>1){
    ctx.fillStyle="#8c99ae";
    ctx.textAlign="left";ctx.fillText(when(visible[0].created_at),left,h-8);
    ctx.textAlign="right";ctx.fillText(when(visible[visible.length-1].created_at),w-right,h-8);
  }
  const pts=visible.map((point,i)=>({
    ...point,
    x:left+(visible.length===1?pw:i/(visible.length-1)*pw),
    y:top+(high-point.price)/(high-low)*ph
  }));
  state.chartPoints=pts;
  if(state.chartHoverIndex>=pts.length)state.chartHoverIndex=-1;

  // A single price is drawn as a flat line across the chart.
  const line=pts.length===1?[{x:left,y:pts[0].y},{x:left+pw,y:pts[0].y}]:pts;
  const grad=ctx.createLinearGradient(0,top,0,top+ph);
  grad.addColorStop(0,"rgba(134,223,232,.22)");
  grad.addColorStop(1,"rgba(134,223,232,0)");
  ctx.beginPath();ctx.moveTo(line[0].x,top+ph);
  line.forEach(p=>ctx.lineTo(p.x,p.y));
  ctx.lineTo(line[line.length-1].x,top+ph);ctx.closePath();ctx.fillStyle=grad;ctx.fill();

  ctx.beginPath();
  line.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.strokeStyle="#86dfe8";ctx.lineWidth=2.25;ctx.lineJoin="round";ctx.stroke();

  const last=pts[pts.length-1];
  ctx.beginPath();ctx.arc(last.x,last.y,4,0,Math.PI*2);ctx.fillStyle="#dff36a";ctx.fill();
  if(state.chartHoverIndex>=0){
    const p=pts[state.chartHoverIndex];
    ctx.save();
    ctx.strokeStyle="rgba(223,243,106,.42)";ctx.setLineDash([4,5]);ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(p.x,top);ctx.lineTo(p.x,top+ph);ctx.stroke();
    ctx.setLineDash([]);ctx.fillStyle="#dff36a";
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
  tip.textContent="SB "+n(point.price,6)+"\n"+date.toLocaleString("en-CA",{dateStyle:"medium",timeStyle:"short"});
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
  if(amount>available+1e-8){tradeMsg("That’s more "+(side==="buy"?"SMUSBucks":"SMUS")+" than you have.",true);return;}
  const minimum=Number(state.minimumReceiveRaw);
  if(!Number.isFinite(minimum)||minimum<=0){tradeMsg("The price couldn’t be worked out. Refresh and try again.",true);return;}
  state.loading=true;updateAccount();tradeMsg("");
  let result;
  try{
    result=await sb.rpc("place_smus_trade",{p_side:side,p_amount:amount,p_min_receive:minimum});
  }catch(error){
    state.loading=false;updateAccount();tradeMsg(error.message||"Trade request failed. Check your connection and try again.",true);return;
  }
  state.loading=false;
  const {data,error}=result;
  if(error){
    updateAccount();
    if(/slippage/i.test(error.message||"")){
      tradeMsg("The price moved past your limit, so nothing was traded. Check the new amount and try again.",true);
      loadMarket().catch(err=>console.warn("Market refresh after a cancelled trade failed:",err));
    }else tradeMsg(error.message||"Trade could not be completed.",true);
    return;
  }
  $("tradeAmount").value="";quote();
  const done=(side==="buy"?"Bought ":"Sold ")+n(data.smus_amount,4)+" SMUS";
  try{await loadProfile();await loadMarket();toast(done);tradeMsg(done+" for "+money(data.sb_amount)+".");}
  catch(err){tradeMsg(done+", but the page couldn’t refresh: "+err.message,true);}
}
async function authSubmit(e) {
  e.preventDefault();if(!sb)return;
  const mode=$("authForm").dataset.mode||"create",email=$("emailInput").value.trim(),password=$("passwordInput").value,handle=$("handleInput").value.trim();
  $("authSubmit").disabled=true;
  authMsg(mode==="create"?"Creating your account…":"Signing in…");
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
    authMsg("Signed in. Loading your account…");
    await sessionChanged(session);
    if(state.user){
      authMsg(state.profile?"":"Signed in, but account data needs attention.",!state.profile);
      $("passwordInput").value="";
      toast(mode==="create"?"Welcome to SMUSCoin.":"Signed in.");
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
  $("tradeSubmit").addEventListener("click",event=>{if(sb&&!state.user){event.preventDefault();openAuth("login");}});
  $("maxTradeButton").addEventListener("click",()=>{
    if(!state.profile||state.loading)return;
    const value=Number(state.side==="buy"?state.profile.cash_balance:state.profile.smus_balance);
    if(!Number.isFinite(value)||value<=0){tradeMsg("There is no available balance to use.",true);return;}
    $("tradeAmount").value=value.toFixed(8).replace(/\.?0+$/,"");
    quote();tradeMsg("");
  });
  $("priceChart").addEventListener("pointermove",moveChartTooltip);
  $("priceChart").addEventListener("pointerleave",hideChartTooltip);
  $("priceChart").addEventListener("focus",()=>{if(state.chartPoints.length){state.chartHoverIndex=state.chartPoints.length-1;drawChart();}});
  $("priceChart").addEventListener("blur",hideChartTooltip);
  $("slippageSelect").addEventListener("change",quote);
  document.querySelectorAll(".mx-ranges button").forEach(button=>button.addEventListener("click",()=>{
    state.range=button.dataset.range;
    state.chartHoverIndex=-1;$("chartTooltip").classList.add("hidden");
    document.querySelectorAll(".mx-ranges button").forEach(item=>{item.classList.toggle("active",item===button);item.setAttribute("aria-pressed",String(item===button));});
    drawChart();
  }));
  $("signInButton").addEventListener("click",()=>openAuth("login"));
  $("portfolioSignIn").addEventListener("click",()=>openAuth("login"));
  $("heroSignUp").addEventListener("click",()=>openAuth("create"));
  $("howButton").addEventListener("click",()=>{
    const hidden=$("howItWorks").classList.toggle("hidden");
    $("howButton").setAttribute("aria-expanded",String(!hidden));
    $("howButton").textContent=hidden?"How it works":"Hide how it works";
  });
  const tabs=[...document.querySelectorAll(".mx-tabs [data-tab]")];
  tabs.forEach((button,i)=>{
    button.addEventListener("click",()=>setTab(button.dataset.tab));
    button.addEventListener("keydown",event=>{
      const step=event.key==="ArrowRight"?1:event.key==="ArrowLeft"?-1:0;
      if(!step)return;
      event.preventDefault();
      const next=tabs[(i+step+tabs.length)%tabs.length];
      next.focus();setTab(next.dataset.tab);
    });
  });
  document.querySelectorAll('.main-nav a[href^="#"]').forEach(link=>link.addEventListener("click",event=>{
    const hash=link.getAttribute("href");
    if(hash==="#market")return;
    event.preventDefault();history.replaceState(null,"",hash);showSection(hash);
  }));
  window.addEventListener("hashchange",()=>showSection(location.hash));
  document.addEventListener("keydown",event=>{if(event.key==="Escape")showAuth(false);});
  showSection(location.hash);
  $("signOutButton").addEventListener("click",async()=>{try{const {error}=await sb.auth.signOut();if(error)throw error;toast("Signed out.");}catch(err){toast("Could not sign out: "+err.message);}});
  $("accountButton").addEventListener("click",()=>$("portfolio").scrollIntoView({behavior:"smooth"}));
  $("guestButton").addEventListener("click",()=>showAuth(false));
  window.addEventListener("resize",drawChart);
  if(!sb){
    status(configError ? "Configuration error" : "Backend setup required","error");
    $("backendNotice").classList.remove("hidden");
    $("authSubmit").disabled=true;
    $("authSubmit").textContent="Supabase setup required";
    $("heroSignUp").classList.add("hidden");
    $("authMessage").textContent=configError
      ? "Invalid Supabase configuration: "+configError.message
      : "Configure supabase-config.js after creating the project and running the database setup script.";
    $("marketDataStatus").textContent=configError?"Supabase configuration error":"Supabase setup required";
    $("marketDataStatus").classList.add("error");
    $("tradeSubmit").textContent="Backend setup required";
    $("tradeSubmit").disabled=true;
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
