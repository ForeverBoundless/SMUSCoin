"use strict";

import { supabase } from "../supabase-client.js";

const $ = id => document.getElementById(id);
const SUITS=["♠","♥","♦","♣"];
const SYMBOLS=["✦","☾","◆","☀","♜","♢","✿","⬡","✺","✧"];
const DIE_GLYPHS=["","⚀","⚁","⚂","⚃","⚄","⚅"];
const GAME_META={
  twentyone:{title:"SMUS 21",subtitle:"Blackjack-style play with flexible aces, the house seven rule and a dealer that hits soft 17.",code:"TABLE 01"},
  dice:{title:"Five Dice: Flux",subtitle:"A five-dice hand builder. Lock dice, use three rolls and score the strongest pattern.",code:"TABLE 02"},
  memory:{title:"Pair Panic",subtitle:"A timed matching-card puzzle with three board sizes, move tracking and personal bests.",code:"TABLE 03"},
  baccarat:{title:"Baccarat",subtitle:"A complete Punto Banco round with the standard Player and Banker third-card rules.",code:"TABLE 04"},
  poker:{title:"Five-Card Draw",subtitle:"Choose your holds, draw replacements and compare complete poker hands against the dealer.",code:"TABLE 05"},
  craps:{title:"Craps",subtitle:"A full pass-line rules simulation: come-out rolls, point establishment and seven-outs, staked on the pass line.",code:"TABLE 06"}
};
function freshStats(){
  return {
    twentyone:{wins:0,losses:0,ties:0,hands:0},
    dice:{points:0,rounds:0,best:0},
    memory:{completed:0,best:{easy:null,standard:null,expert:null}},
    baccarat:{player:0,banker:0,ties:0,rounds:0},
    poker:{wins:0,losses:0,ties:0,hands:0},
    craps:{wins:0,losses:0,pushes:0,rounds:0}
  };
}
const state={
  game:"twentyone",
  stats:freshStats(),
  twentyone:null,dice:null,memory:null,baccarat:null,poker:null,craps:null,
  challenge:null
};
let memoryClock=null;

function shuffle(items){
  const array=items.slice();
  for(let i=array.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [array[i],array[j]]=[array[j],array[i]];
  }
  return array;
}
function makeDeck(){
  const cards=[];
  SUITS.forEach(suit=>{for(let rank=1;rank<=13;rank++)cards.push({suit,rank});});
  return shuffle(cards);
}
function randInt(max){return Math.floor(Math.random()*max);}
function escapeHtml(value){
  return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function cardRank(card){return card.rank===1?14:card.rank;}
function cardLabel(card){return card.rank===1?"A":card.rank===11?"J":card.rank===12?"Q":card.rank===13?"K":String(card.rank);}
function isRed(card){return card.suit==="♥"||card.suit==="♦";}
function cardFace(card,hidden=false,extraClass=""){
  if(hidden){
    return '<div class="playing-card hidden-card '+extraClass+'" aria-label="Face-down card"><span class="card-back-mark">✦</span><small>SMUS</small></div>';
  }
  return '<div class="playing-card '+(isRed(card)?"red":"black")+' '+extraClass+'">'+
    '<span class="card-corner">'+cardLabel(card)+'<small>'+card.suit+'</small></span>'+
    '<span class="card-center">'+card.suit+'</span>'+
    '<span class="card-bottom">'+cardLabel(card)+card.suit+'</span></div>';
}
function status(message,error=false){
  const el=$("gameStatus");
  if(!el)return;
  el.textContent=message||"";
  el.classList.toggle("error",Boolean(error));
}
function updateRecord(){
  const game=state.game,s=state.stats[game];
  let line="";
  if(game==="twentyone"||game==="poker")line=s.wins+" W · "+s.losses+" L · "+s.ties+" T";
  if(game==="dice")line=s.points+" PTS · "+s.rounds+" ROUNDS";
  if(game==="memory"){
    const best=s.best[state.memory?.difficulty||"standard"];
    line=s.completed+" CLEARED · BEST "+(best===null?"—":best+" MOVES");
  }
  if(game==="baccarat")line="PLAYER "+s.player+" · BANKER "+s.banker+" · TIES "+s.ties;
  if(game==="craps")line=s.wins+" W · "+s.losses+" L · "+s.pushes+" PUSH · "+s.rounds+" ROUNDS";
  $("sessionScore").textContent=line;
}
function updateGameHeader(game){
  const meta=GAME_META[game];
  $("activeGameTitle").textContent=meta.title;
  $("activeGameSubtitle").textContent=meta.subtitle;
  $("activeGameCode").textContent=meta.code;
  updateRecord();
}
function clearMemoryClock(){
  if(memoryClock!==null){clearInterval(memoryClock);memoryClock=null;}
}
function activateGame(game,scroll=true){
  if(!GAME_META[game])return;
  clearMemoryClock();
  state.game=game;
  document.querySelectorAll(".arcade-card").forEach(card=>{
    const active=card.dataset.gameCard===game;
    card.classList.toggle("is-active",active);
    const button=card.querySelector("[data-open-game]");
    if(button)button.setAttribute("aria-pressed",String(active));
  });
  updateGameHeader(game);
  if(game==="twentyone")initTwentyOne();
  if(game==="dice")initDice();
  if(game==="memory")startMemory();
  if(game==="baccarat")initBaccarat();
  if(game==="poker")initPoker();
  if(game==="craps")initCraps();
  if(sbMode()){
    if(openRound())showRound(openRound());
    else status("Set your bet, then start the round.");
  }
  renderBetBar();
  if(scroll)$("gameRoom").scrollIntoView({behavior:"smooth",block:"start"});
}

function handTotals(cards){
  let totals=[0];
  cards.forEach(card=>{
    const options=card.rank===1?[1,11]:card.rank===7?[1,7]:[card.rank>=10?10:card.rank];
    const next=[];
    totals.forEach(total=>options.forEach(value=>next.push(total+value)));
    totals=[...new Set(next)];
  });
  return totals;
}
function bestTwentyOne(cards){
  const totals=handTotals(cards);
  const safe=totals.filter(total=>total<=21);
  const total=safe.length?Math.max(...safe):Math.min(...totals);
  return {total,soft:safe.length>0&&total===17&&safe.some(v=>v<17),bust:total>21};
}
function initTwentyOne(){
  state.twentyone={deck:makeDeck(),player:[],dealer:[],phase:"ready",result:null,natural:false};
  renderTwentyOne();
  status("The table is ready. Deal a hand to begin.");
}
function dealTwentyOne(){
  if(sbMode())return serverMove(()=>placeBet("twentyone"));
  const deck=makeDeck();
  const player=[deck.pop(),deck.pop()];
  const dealer=[deck.pop(),deck.pop()];
  state.twentyone={deck,player,dealer,phase:"player",result:null,natural:false};
  const p=bestTwentyOne(player),d=bestTwentyOne(dealer);
  const playerNatural=p.total===21&&player.length===2;
  const dealerNatural=d.total===21&&dealer.length===2;
  if(playerNatural||dealerNatural){
    if(playerNatural&&dealerNatural)finishTwentyOne("ties","Both sides have a natural 21.");
    else if(playerNatural)finishTwentyOne("wins","Natural 21. You take the hand.");
    else finishTwentyOne("losses","The dealer opened with a natural 21.");
  }else{
    renderTwentyOne();
    status("Your move. Hit to draw another card or stand to end your hand.");
  }
}
function finishTwentyOne(result,message){
  const game=state.twentyone;
  if(!game||game.phase==="done")return;
  game.phase="done";game.result=result;
  state.stats.twentyone[result]++;state.stats.twentyone.hands++;
  renderTwentyOne();
  status(message+" Final totals: you "+bestTwentyOne(game.player).total+", dealer "+bestTwentyOne(game.dealer).total+".");
  updateRecord();
}
function hitTwentyOne(){
  const game=state.twentyone;
  if(!game||game.phase!=="player")return;
  if(sbMode())return serverMove(()=>makeMove("hit"));
  game.player.push(game.deck.pop());
  const total=bestTwentyOne(game.player).total;
  if(total>21){finishTwentyOne("losses","You went over 21.");return;}
  if(total===21){standTwentyOne();return;}
  renderTwentyOne();status("You have "+total+". Hit again or stand.");
}
function standTwentyOne(){
  const game=state.twentyone;
  if(!game||game.phase!=="player")return;
  if(sbMode())return serverMove(()=>makeMove("stand"));
  game.phase="dealer";
  while(bestTwentyOne(game.dealer).total<17||bestTwentyOne(game.dealer).soft){
    if(!game.deck.length)break;
    game.dealer.push(game.deck.pop());
  }
  const p=bestTwentyOne(game.player).total,d=bestTwentyOne(game.dealer).total;
  if(d>21)finishTwentyOne("wins","The dealer went over 21. You win.");
  else if(p>d)finishTwentyOne("wins","Your hand beats the dealer.");
  else if(p<d)finishTwentyOne("losses","The dealer has the higher total.");
  else finishTwentyOne("ties","The hands are tied.");
}
function renderTwentyOne(){
  const g=state.twentyone,active=g.phase==="player",hide=g.phase==="player";
  const dealerScore=hide?(g.dealer.length?cardLabel(g.dealer[0])+" showing":"—"):bestTwentyOne(g.dealer).total;
  $("gameMount").innerHTML=
    '<div class="table-shell blackjack-table">'+
      '<div class="table-topline"><span>SMUS 21 <i>·</i> TABLE 01</span><span>DEALER HITS SOFT 17</span><span class="table-open-label">● OPEN</span></div>'+
      '<div class="blackjack-seat dealer-seat"><div class="seat-heading"><div><small>HOUSE</small><h3>Dealer</h3></div><b class="seat-total">'+dealerScore+'</b></div>'+
        '<div class="card-row dealer-cards">'+(g.dealer.length?g.dealer.map((c,i)=>cardFace(c,hide&&i===1)).join(""):'<div class="empty-card-slot">Waiting for the deal</div>')+'</div>'+
        '<div class="seat-caption">'+(hide?"One card is hidden":g.dealer.length?"Final dealer hand":"Dealer hand")+'</div></div>'+
      '<div class="table-divider"><span>✦</span><small>YOUR TURN</small><span>✦</span></div>'+
      '<div class="blackjack-seat player-seat"><div class="seat-heading"><div><small>PLAYER</small><h3>Your hand</h3></div><b class="seat-total">'+(g.player.length?bestTwentyOne(g.player).total:"—")+'</b></div>'+
        '<div class="card-row player-cards">'+(g.player.length?g.player.map(c=>cardFace(c)).join(""):'<div class="empty-card-slot">Your cards appear here</div>')+'</div>'+
        '<div class="seat-caption">'+(active?"Choose your next move":g.phase==="done"?"Round complete": "Ready when you are")+'</div></div>'+
      '<div class="table-bottomline"><span>ACE 1 / 11</span><span>SEVEN 1 / 7</span><span>FACE CARDS 10</span></div>'+
    '</div>'+
    '<div class="game-control-deck"><div class="control-context"><small>HAND CONTROLS</small><b>'+(active?"Your decision":"Start a fresh hand")+'</b></div>'+
      '<div class="game-actions">'+
        '<button id="dealCardsButton" class="button button-trade" type="button" '+(sbMode()&&active?"disabled":"")+'>'+(g.phase==="ready"||g.phase==="done"?"Deal new hand":"New hand")+'</button>'+
        '<button id="hitCardButton" class="button button-quiet" type="button" '+(active?"":"disabled")+'>Hit</button>'+
        '<button id="standCardButton" class="button button-quiet" type="button" '+(active?"":"disabled")+'>Stand</button>'+
      '</div></div>'+
    '<div class="game-rule-strip"><b>HOUSE RULE</b><span>Sevens are flexible and count as 1 or 7. The dealer draws on soft 17. A natural 21 is a two-card 21.</span></div>';
  $("dealCardsButton").addEventListener("click",dealTwentyOne);
  $("hitCardButton").addEventListener("click",hitTwentyOne);
  $("standCardButton").addEventListener("click",standTwentyOne);
  updateRecord();
}

/* FIVE DICE: FLUX */
function rollDie(){return 1+randInt(6);}
function initDice(){
  if(sbMode()){
    state.dice={values:[0,0,0,0,0],held:[false,false,false,false,false],rolls:0,wildFace:0,result:null};
    renderDice();status("Set your bet, then start the round.");return;
  }
  state.dice={values:Array.from({length:5},rollDie),held:[false,false,false,false,false],rolls:1,wildFace:rollDie(),result:null};
  renderDice();
  status("Roll one complete. Select dice to hold, then reroll the rest.");
}
function diceHandScore(values,wildFace){
  const counts={};
  values.forEach(v=>counts[v]=(counts[v]||0)+1);
  const groups=Object.entries(counts).map(([rank,count])=>({rank:Number(rank),count})).sort((a,b)=>b.count-a.count||b.rank-a.rank);
  const unique=[...new Set(values)].sort((a,b)=>a-b);
  const joined=unique.join(",");
  const large=joined==="1,2,3,4,5"||joined==="2,3,4,5,6";
  const small=["1,2,3,4","2,3,4,5","3,4,5,6"].some(seq=>seq.split(",").every(x=>unique.includes(Number(x))));
  let label="Chance",base=values.reduce((sum,n)=>sum+n,0);
  if(groups[0].count===5){label="Five of a kind";base=100;}
  else if(large){label="Large straight";base=75;}
  else if(groups[0].count===4){label="Four of a kind";base=60;}
  else if(groups[0].count===3&&groups[1]?.count===2){label="Full house";base=45;}
  else if(small){label="Small straight";base=35;}
  else if(groups[0].count===3){label="Three of a kind";base=25;}
  else if(groups[0].count===2&&groups[1]?.count===2){label="Two pairs";base=18;}
  else if(groups[0].count===2){label="One pair";base=10;}
  const wildCount=values.filter(v=>v===wildFace).length;
  const bonus=wildCount>=3?15:0;
  return {label,base,bonus,wildCount,points:base+bonus};
}
function finishDice(){
  const g=state.dice;
  if(!g||g.result)return;
  if(sbMode())return serverMove(()=>makeMove("score"));
  g.result=diceHandScore(g.values,g.wildFace);
  state.stats.dice.points+=g.result.points;
  state.stats.dice.rounds++;
  state.stats.dice.best=Math.max(state.stats.dice.best,g.result.points);
  renderDice();
  status(g.result.label+" scored "+g.result.points+" points"+(g.result.bonus?" including the +15 Flux bonus.":"."));
}
function rerollDice(){
  const g=state.dice;
  if(!g||g.result||g.rolls>=3)return;
  if(sbMode())return serverMove(()=>makeMove("reroll",g.held.flatMap((held,i)=>held?[i]:[])));
  g.values=g.values.map((v,i)=>g.held[i]?v:rollDie());
  g.rolls++;
  renderDice();
  if(g.rolls>=3)status("Final roll complete. Score this hand or start a new round.");
  else status("Roll "+g.rolls+" of 3. Hold any dice before the next roll.");
}
function renderDice(){
  const g=state.dice;
  const labels=["Five of a kind · 100","Large straight · 75","Four of a kind · 60","Full house · 45","Small straight · 35","Three of a kind · 25","Two pairs · 18","One pair · 10","Chance · sum"];
  $("gameMount").innerHTML=
    '<div class="table-shell dice-table">'+
      '<div class="table-topline"><span>FIVE DICE: FLUX <i>·</i> TABLE 02</span><span>ROLL '+g.rolls+' / 3</span><span class="table-open-label">● OPEN</span></div>'+
      '<div class="dice-table-info"><div><small>FLUX FACE</small><b class="flux-number">'+(DIE_GLYPHS[g.wildFace]||"?")+'</b><span>3+ matching dice add 15 points</span></div>'+
        '<div><small>THIS ROUND</small><b>'+(g.result?g.result.points:"—")+'</b><span>'+(g.result?escapeHtml(g.result.label):"Score still open")+'</span></div></div>'+
      '<div class="dice-tray">'+g.values.map((v,i)=>'<button type="button" class="die-button '+(g.held[i]?"held":"")+'" data-die="'+i+'" aria-pressed="'+String(g.held[i])+'" '+(g.result||!g.rolls?"disabled":"")+'><span>'+(DIE_GLYPHS[v]||"?")+'</span><small>'+(g.held[i]?"LOCKED":"HOLD")+'</small></button>').join("")+'</div>'+
      '<div class="dice-hold-hint">'+(g.result?"Round scored. Start a new round to play again.":"Tap a die to lock or unlock it before rerolling.")+'</div>'+
      '<div class="dice-scoreboard"><div class="scoreboard-heading"><b>HAND SCORING</b><span>BEST MATCH TAKES PRIORITY</span></div><div class="scoreboard-grid">'+labels.map((x,i)=>'<span class="'+(g.result&&g.result.label===x.split(" · ")[0]?"score-current":"")+'">'+x+'</span>').join("")+'</div></div>'+
    '</div>'+
    '<div class="game-control-deck"><div class="control-context"><small>ROUND CONTROLS</small><b>'+(g.result?"Hand complete":g.rolls===3?"Last roll used":"Rerolls remaining: "+(3-g.rolls))+'</b></div>'+
      '<div class="game-actions"><button id="rollDiceButton" class="button button-trade" type="button" '+(g.result||!g.rolls||g.rolls>=3?"disabled":"")+'>'+(g.rolls<=1?"Roll unheld dice":"Reroll unheld dice")+'</button>'+
      '<button id="scoreDiceButton" class="button button-quiet" type="button" '+(g.result||!g.rolls?"disabled":"")+'>Score this hand</button>'+
      '<button id="newDiceRoundButton" class="button '+(sbMode()&&!g.rolls?"button-trade":"button-quiet")+'" type="button" '+(sbMode()&&g.rolls&&!g.result?"disabled":"")+'>'+(sbMode()?"Bet &amp; roll":"New round")+'</button></div></div>'+
    '<div class="game-rule-strip"><b>FLUX BONUS</b><span>Each round chooses one wild face at random. Three or more matching dice of that face add 15 points to the hand total.</span></div>';
  $("gameMount").querySelectorAll("[data-die]").forEach(button=>button.addEventListener("click",()=>{
    const i=Number(button.dataset.die);
    if(!state.dice.result&&state.dice.rolls<3){state.dice.held[i]=!state.dice.held[i];renderDice();status(state.dice.held[i]?"Die locked.":"Die released.");}
  }));
  $("rollDiceButton").addEventListener("click",rerollDice);
  $("scoreDiceButton").addEventListener("click",finishDice);
  $("newDiceRoundButton").addEventListener("click",()=>sbMode()?serverMove(()=>placeBet("dice")):initDice());
  updateRecord();
}

/* PAIR PANIC */
const MEMORY_LAYOUTS={
  easy:{pairs:6,cols:4,rows:3,label:"Easy · 12 cards"},
  standard:{pairs:8,cols:4,rows:4,label:"Standard · 16 cards"},
  expert:{pairs:10,cols:5,rows:4,label:"Expert · 20 cards"}
};
function elapsedMemory(g){
  if(!g.startedAt)return 0;
  return Math.max(0,Math.floor(((g.finishedAt||Date.now())-g.startedAt)/1000));
}
function memoryTime(seconds){
  const min=Math.floor(seconds/60),sec=seconds%60;
  return String(min).padStart(2,"0")+":"+String(sec).padStart(2,"0");
}
function startMemory(){
  clearMemoryClock();
  const difficulty=state.memory?.difficulty||"standard";
  const layout=MEMORY_LAYOUTS[difficulty];
  const symbols=shuffle(SYMBOLS).slice(0,layout.pairs);
  const cards=shuffle(symbols.concat(symbols).map((symbol,index)=>({symbol,id:index,flipped:false,matched:false})));
  state.memory={difficulty,cards,flipped:[],moves:0,locked:false,done:false,startedAt:0,finishedAt:0};
  renderMemory();
  status("Find all "+layout.pairs+" matching pairs. The clock starts on your first flip.");
}
function startMemoryClock(g){
  if(g.startedAt)return;
  g.startedAt=Date.now();
  memoryClock=setInterval(()=>{
    if(state.game!=="memory"||state.memory!==g){clearMemoryClock();return;}
    const el=$("memoryTimer");
    if(el)el.textContent=memoryTime(elapsedMemory(g));
  },250);
}
function finishMemory(g){
  g.done=true;g.finishedAt=Date.now();clearMemoryClock();
  const stat=state.stats.memory;
  stat.completed++;
  const previous=stat.best[g.difficulty];
  if(previous===null||g.moves<previous)stat.best[g.difficulty]=g.moves;
  renderMemory();
  status("Board cleared in "+g.moves+" moves and "+memoryTime(elapsedMemory(g))+". Your "+g.difficulty+" best is updated.");
  updateRecord();
}
function renderMemory(){
  const g=state.memory,layout=MEMORY_LAYOUTS[g.difficulty];
  const pairs=g.cards.filter(c=>c.matched).length/2;
  const best=state.stats.memory.best[g.difficulty];
  $("gameMount").innerHTML=
    '<div class="table-shell memory-table">'+
      '<div class="table-topline"><span>PAIR PANIC <i>·</i> TABLE 03</span><span>'+layout.label.toUpperCase()+'</span><span class="table-open-label">● OPEN</span></div>'+
      '<div class="memory-dashboard"><div><small>MOVES</small><b>'+g.moves+'</b></div><div><small>PAIRS FOUND</small><b>'+pairs+' / '+layout.pairs+'</b></div><div><small>TIME</small><b id="memoryTimer">'+memoryTime(elapsedMemory(g))+'</b></div><div><small>PERSONAL BEST</small><b>'+(best===null?"—":best+" MOVES")+'</b></div></div>'+
      '<div class="memory-grid memory-grid-'+g.difficulty+'" style="--memory-cols:'+layout.cols+'">'+g.cards.map((card,i)=>{
        const visible=card.flipped||card.matched;
        const label=card.matched?"Matched "+card.symbol:visible?"Revealed "+card.symbol:"Face-down card "+(i+1);
        return '<button type="button" class="memory-card '+(card.matched?"matched":visible?"flipped":"")+'" data-memory="'+i+'" aria-label="'+escapeHtml(label)+'" aria-pressed="'+String(visible)+'" '+(visible||g.locked||g.done?"disabled":"")+'>'+(visible?'<span>'+card.symbol+'</span>':'<span class="memory-card-back">✦</span><small>'+(i+1).toString().padStart(2,"0")+'</small>')+'</button>';
      }).join("")+'</div>'+
      (g.done?'<div class="memory-complete"><b>BOARD CLEARED</b><span>'+g.moves+' moves · '+memoryTime(elapsedMemory(g))+'</span></div>':'')+
    '</div>'+
    '<div class="game-control-deck"><div class="control-context"><small>PUZZLE SETTINGS</small><b>Choose a board size</b></div>'+
      '<div class="game-actions"><label class="memory-difficulty-label" for="memoryDifficulty">DIFFICULTY</label><select id="memoryDifficulty" class="game-select"><option value="easy" '+(g.difficulty==="easy"?"selected":"")+'>Easy · 12 cards</option><option value="standard" '+(g.difficulty==="standard"?"selected":"")+'>Standard · 16 cards</option><option value="expert" '+(g.difficulty==="expert"?"selected":"")+'>Expert · 20 cards</option></select>'+
      '<button id="newMemoryButton" class="button button-trade" type="button">'+(g.done?"Play again":"New board")+'</button></div></div>'+
    '<div class="game-rule-strip"><b>SCORING</b><span>Clear every pair. Fewer moves is better; your best is tracked separately for each difficulty for this session.</span></div>';
  $("gameMount").querySelectorAll("[data-memory]").forEach(button=>button.addEventListener("click",()=>flipMemory(Number(button.dataset.memory))));
  $("newMemoryButton").addEventListener("click",()=>{
    const difficulty=$("memoryDifficulty").value;
    state.memory.difficulty=difficulty;
    startMemory();
  });
  $("memoryDifficulty").addEventListener("change",()=>{
    state.memory.difficulty=$("memoryDifficulty").value;startMemory();
  });
  updateRecord();
}
function flipMemory(index){
  const g=state.memory;
  if(!g||g.locked||g.done)return;
  const card=g.cards[index];
  if(!card||card.flipped||card.matched)return;
  startMemoryClock(g);
  card.flipped=true;g.flipped.push(index);
  if(g.flipped.length===2){
    g.moves++;
    const [a,b]=g.flipped.map(i=>g.cards[i]);
    if(a.symbol===b.symbol){
      a.matched=true;b.matched=true;g.flipped=[];
      if(g.cards.every(c=>c.matched)){finishMemory(g);return;}
      renderMemory();status("Pair found. "+(g.cards.filter(c=>c.matched).length/2)+" of "+MEMORY_LAYOUTS[g.difficulty].pairs+" pairs found.");return;
    }
    g.locked=true;renderMemory();status("Not a match. Remember the positions.");
    setTimeout(()=>{
      if(state.game!=="memory"||state.memory!==g)return;
      a.flipped=false;b.flipped=false;g.flipped=[];g.locked=false;
      renderMemory();status("Cards reset. Try another pair.");
    },850);
    return;
  }
  renderMemory();status("One card revealed. Choose a second card.");
}

/* BACCARAT — standard Punto Banco drawing rules. */
function baccaratValue(card){
  if(card.rank===1)return 1;
  if(card.rank>=10)return 0;
  return card.rank;
}
function baccaratTotal(cards){return cards.reduce((sum,c)=>sum+baccaratValue(c),0)%10;}
function baccaratBankerDraws(bankerTotal,playerThird){
  if(playerThird===null)return bankerTotal<=5;
  if(bankerTotal<=2)return true;
  if(bankerTotal===3)return playerThird!==8;
  if(bankerTotal===4)return playerThird>=2&&playerThird<=7;
  if(bankerTotal===5)return playerThird>=4&&playerThird<=7;
  if(bankerTotal===6)return playerThird===6||playerThird===7;
  return false;
}
function initBaccarat(){
  state.baccarat={deck:makeDeck(),player:[],banker:[],outcome:null,playerThird:null,bankerThird:null,natural:false};
  renderBaccarat();status("Deal a new coup. The table applies all drawing rules automatically.");
}
function dealBaccarat(){
  if(sbMode())return serverMove(()=>placeBet("baccarat"));
  const deck=makeDeck(),player=[deck.pop(),deck.pop()],banker=[deck.pop(),deck.pop()];
  const playerInitial=baccaratTotal(player),bankerInitial=baccaratTotal(banker);
  let playerThird=null,bankerThird=null,natural=playerInitial>=8||bankerInitial>=8;
  if(!natural){
    if(playerInitial<=5){playerThird=deck.pop();player.push(playerThird);}
    const playerAfter=baccaratTotal(player);
    if(baccaratBankerDraws(bankerInitial,playerThird)){
      bankerThird=deck.pop();banker.push(bankerThird);
    }
    void playerAfter;
  }
  const p=baccaratTotal(player),b=baccaratTotal(banker);
  const outcome=p>b?"player":b>p?"banker":"ties";
  state.baccarat={deck,player,banker,outcome,playerThird:playerThird?baccaratValue(playerThird):null,bankerThird:bankerThird?baccaratValue(bankerThird):null,natural};
  state.stats.baccarat[outcome]++;state.stats.baccarat.rounds++;
  renderBaccarat();
  status((outcome==="ties"?"Tie":outcome==="player"?"Player wins":"Banker wins")+" · final totals Player "+p+", Banker "+b+". "+(natural?"A natural 8 or 9 stopped the draw.":"Third-card rules applied automatically."));
}
function renderBaccarat(){
  const g=state.baccarat;
  const ready=!g.outcome;
  const p=baccaratTotal(g.player),b=baccaratTotal(g.banker);
  const playerResult=g.outcome==="player"?"WIN":g.outcome==="ties"?"TIE":g.outcome?"LOSS":"PLAYER";
  const bankerResult=g.outcome==="banker"?"WIN":g.outcome==="ties"?"TIE":g.outcome?"LOSS":"BANKER";
  $("gameMount").innerHTML=
    '<div class="table-shell baccarat-table">'+
      '<div class="table-topline"><span>PUNTO BANCO <i>·</i> TABLE 04</span><span>DRAW RULES AUTOMATED</span><span class="table-open-label">● OPEN</span></div>'+
      '<div class="baccarat-center-label">'+(g.outcome?'<b class="result-chip">'+(g.outcome==="ties"?"TIE GAME":g.outcome==="player"?"PLAYER TAKES IT":"BANKER TAKES IT")+'</b>':'<span>THE NEXT COUP</span>')+'</div>'+
      '<div class="baccarat-hands">'+
        '<section class="baccarat-seat player-baccarat"><div class="baccarat-seat-head"><div><small>BLUE SIDE</small><h3>Player</h3></div><b>'+p+'</b></div><div class="card-row">'+(g.player.length?g.player.map(c=>cardFace(c)).join(""):'<div class="empty-card-slot">Awaiting cards</div>')+'</div><div class="baccarat-seat-foot"><span>'+g.player.length+' CARDS</span><b>'+playerResult+'</b></div></section>'+
        '<div class="baccarat-vs">VS</div>'+
        '<section class="baccarat-seat banker-baccarat"><div class="baccarat-seat-head"><div><small>RED SIDE</small><h3>Banker</h3></div><b>'+b+'</b></div><div class="card-row">'+(g.banker.length?g.banker.map(c=>cardFace(c)).join(""):'<div class="empty-card-slot">Awaiting cards</div>')+'</div><div class="baccarat-seat-foot"><span>'+g.banker.length+' CARDS</span><b>'+bankerResult+'</b></div></section>'+
      '</div>'+
      '<div class="baccarat-round-info"><span>'+ (g.natural?"NATURAL STOP":g.playerThird!==null?"PLAYER DREW THIRD CARD":"PLAYER STOOD")+'</span><span>'+(g.bankerThird!==null?"BANKER DREW ON "+g.bankerThird:"BANKER STOOD")+'</span></div>'+
    '</div>'+
    '<div class="game-control-deck"><div class="control-context"><small>ROUND CONTROLS</small><b>'+(ready?"Ready for a new coup":"Coup completed")+'</b></div><div class="game-actions"><button id="dealBaccaratButton" class="button button-trade" type="button">Deal new coup</button></div></div>'+
    '<div class="game-rule-strip"><b>PUNTO BANCO</b><span>Aces = 1, 2–9 = face value, 10/J/Q/K = 0. Totals use the final digit. Player draws on 0–5. Banker follows the standard third-card table.</span></div>';
  $("dealBaccaratButton").addEventListener("click",dealBaccarat);
  updateRecord();
}

/* FIVE-CARD DRAW POKER */
function straightHigh(ranks){
  const unique=[...new Set(ranks)].sort((a,b)=>b-a);
  if(unique.includes(14))unique.push(1);
  for(let i=0;i<=unique.length-5;i++){
    if(unique[i]-unique[i+4]===4)return unique[i];
  }
  return 0;
}
function evaluatePokerHand(cards){
  const ranks=cards.map(cardRank).sort((a,b)=>b-a);
  const counts={};
  ranks.forEach(rank=>counts[rank]=(counts[rank]||0)+1);
  const groups=Object.entries(counts).map(([rank,count])=>({rank:Number(rank),count}))
    .sort((a,b)=>b.count-a.count||b.rank-a.rank);
  const flush=cards.every(c=>c.suit===cards[0].suit);
  const straight=straightHigh(ranks);
  let category=0,label="High card",kickers=ranks;
  if(flush&&straight){category=8;label=straight===14?"Royal flush":"Straight flush";kickers=[straight];}
  else if(groups[0].count===4){category=7;label="Four of a kind";kickers=[groups[0].rank,groups[1].rank];}
  else if(groups[0].count===3&&groups[1].count===2){category=6;label="Full house";kickers=[groups[0].rank,groups[1].rank];}
  else if(flush){category=5;label="Flush";kickers=ranks;}
  else if(straight){category=4;label="Straight";kickers=[straight];}
  else if(groups[0].count===3){category=3;label="Three of a kind";kickers=[groups[0].rank,...groups.slice(1).map(g=>g.rank).sort((a,b)=>b-a)];}
  else if(groups[0].count===2&&groups[1].count===2){category=2;label="Two pair";kickers=[Math.max(groups[0].rank,groups[1].rank),Math.min(groups[0].rank,groups[1].rank),groups[2].rank];}
  else if(groups[0].count===2){category=1;label="One pair";kickers=[groups[0].rank,...groups.slice(1).map(g=>g.rank).sort((a,b)=>b-a)];}
  return {category,label,kickers};
}
function comparePokerHands(a,b){
  if(a.category!==b.category)return a.category>b.category?1:-1;
  const length=Math.max(a.kickers.length,b.kickers.length);
  for(let i=0;i<length;i++){
    const av=a.kickers[i]||0,bv=b.kickers[i]||0;
    if(av!==bv)return av>bv?1:-1;
  }
  return 0;
}
function dealerPokerHolds(cards){
  const hand=evaluatePokerHand(cards);
  if(hand.category>=4)return cards.map((_,i)=>i);
  const rankCounts={};
  cards.forEach((c,i)=>{
    const r=cardRank(c);
    if(!rankCounts[r])rankCounts[r]=[];
    rankCounts[r].push(i);
  });
  const groups=Object.entries(rankCounts).map(([rank,indices])=>({rank:Number(rank),indices}))
    .sort((a,b)=>b.indices.length-a.indices.length||b.rank-a.rank);
  if(groups[0].indices.length>=2)return groups.filter(g=>g.indices.length>=2).flatMap(g=>g.indices);
  const suits={};
  cards.forEach((c,i)=>{(suits[c.suit]||(suits[c.suit]=[])).push(i);});
  const flushDraw=Object.values(suits).find(list=>list.length===4);
  if(flushDraw)return flushDraw;
  const high=cards.map((c,i)=>({rank:cardRank(c),i})).filter(c=>c.rank>=12).sort((a,b)=>b.rank-a.rank);
  return high.length?[high[0].i]:[];
}
function initPoker(){
  state.poker={deck:makeDeck(),player:[],dealer:[],held:[],dealerHeld:[],phase:"ready",playerEval:null,dealerEval:null,result:null};
  renderPoker();status("Deal five cards. Select the cards you want to hold before drawing.");
}
function dealPoker(){
  if(sbMode())return serverMove(()=>placeBet("poker"));
  const deck=makeDeck();
  const player=Array.from({length:5},()=>deck.pop());
  const dealer=Array.from({length:5},()=>deck.pop());
  state.poker={deck,player,dealer,held:[],dealerHeld:dealerPokerHolds(dealer),phase:"draw",playerEval:evaluatePokerHand(player),dealerEval:null,result:null};
  renderPoker();status("Choose your holds. The dealer has five cards face down.");
}
function drawPoker(){
  const g=state.poker;
  if(!g||g.phase!=="draw")return;
  if(sbMode())return serverMove(()=>makeMove("draw",g.held.slice()));
  g.player=g.player.map((card,i)=>g.held.includes(i)?card:g.deck.pop());
  g.dealer=g.dealer.map((card,i)=>g.dealerHeld.includes(i)?card:g.deck.pop());
  g.playerEval=evaluatePokerHand(g.player);
  g.dealerEval=evaluatePokerHand(g.dealer);
  const compare=comparePokerHands(g.playerEval,g.dealerEval);
  g.result=compare>0?"wins":compare<0?"losses":"ties";
  g.phase="done";
  state.stats.poker[g.result]++;state.stats.poker.hands++;
  renderPoker();
  status((g.result==="wins"?"You win the showdown. ":g.result==="losses"?"Dealer wins the showdown. ":"The hands are tied. ")+
    "Your "+g.playerEval.label+" vs dealer "+g.dealerEval.label+".");
}
function renderPoker(){
  const g=state.poker,selecting=g.phase==="draw";
  $("gameMount").innerHTML=
    '<div class="table-shell poker-table">'+
      '<div class="table-topline"><span>FIVE-CARD DRAW <i>·</i> TABLE 05</span><span>ONE DRAW · 52-CARD DECK</span><span class="table-open-label">● OPEN</span></div>'+
      '<section class="poker-dealer"><div class="poker-seat-heading"><div><small>HOUSE</small><h3>Dealer hand</h3></div><b>'+(g.dealerEval?escapeHtml(g.dealerEval.label):"HIDDEN")+'</b></div>'+
        '<div class="card-row poker-dealer-cards">'+(g.dealer.length?g.dealer.map(c=>cardFace(c,g.phase!=="done")).join(""):'<div class="empty-card-slot">Dealer cards appear here</div>')+'</div></section>'+
      '<div class="poker-separator"><span>DRAW PHASE</span><small>'+(selecting?g.held.length+" / 5 HELD":g.phase==="done"?"SHOWDOWN":"AWAITING DEAL")+'</small></div>'+
      '<section class="poker-player"><div class="poker-seat-heading"><div><small>PLAYER</small><h3>Your hand</h3></div><b>'+(g.playerEval?escapeHtml(g.playerEval.label):"—")+'</b></div>'+
        '<div class="card-row poker-player-cards">'+(g.player.length?g.player.map((c,i)=>'<button type="button" class="poker-hold-card '+(g.held.includes(i)?"is-held":"")+'" data-poker-hold="'+i+'" aria-pressed="'+String(g.held.includes(i))+'" '+(selecting?"":"disabled")+'>'+cardFace(c,false)+'</button>').join(""):'<div class="empty-card-slot">Your five cards appear here</div>')+'</div>'+
        '<div class="poker-instruction">'+(selecting?"Select cards to keep. Cards not selected are discarded and replaced.":g.phase==="done"?"Final hands are revealed.":"Deal to start your hand.")+'</div></section>'+
      (g.phase==="done"?'<div class="poker-showdown '+(g.result==="wins"?"player-takes":g.result==="losses"?"dealer-takes":"")+'"><b>'+(g.result==="wins"?"YOU WIN":g.result==="losses"?"DEALER WINS":"TIE")+'</b><span>'+escapeHtml(g.playerEval.label)+' vs '+escapeHtml(g.dealerEval.label)+'</span></div>':'')+
    '</div>'+
    '<div class="game-control-deck"><div class="control-context"><small>DRAW CONTROLS</small><b>'+(selecting?"Choose cards to hold":g.phase==="done"?"Showdown complete":"Ready to deal")+'</b></div>'+
      '<div class="game-actions"><button id="dealPokerButton" class="button button-trade" type="button" '+(sbMode()&&selecting?"disabled":"")+'>'+(g.phase==="ready"||g.phase==="done"?"Deal new hand":"New hand")+'</button>'+
      '<button id="drawPokerButton" class="button button-quiet" type="button" '+(selecting?"":"disabled")+'>Draw replacements</button></div></div>'+
    '<div class="game-rule-strip"><b>HAND RANKS</b><span>High card → Pair → Two pair → Three of a kind → Straight → Flush → Full house → Four of a kind → Straight flush. Aces can be high or low in a straight.</span></div>';
  $("gameMount").querySelectorAll("[data-poker-hold]").forEach(button=>button.addEventListener("click",()=>{
    const index=Number(button.dataset.pokerHold),held=state.poker.held;
    if(state.poker.phase!=="draw")return;
    state.poker.held=held.includes(index)?held.filter(i=>i!==index):held.concat(index);
    renderPoker();status(state.poker.held.length+" card"+(state.poker.held.length===1?"":"s")+" held. Draw when you're ready.");
  }));
  $("dealPokerButton").addEventListener("click",dealPoker);
  $("drawPokerButton").addEventListener("click",drawPoker);
  updateRecord();
}

/* CRAPS — pass-line result rules. */
function initCraps(){
  state.craps={phase:"comeout",point:null,die1:null,die2:null,lastTotal:null,rolls:0,history:[],result:null};
  renderCraps();status("Shooter is ready. Roll the come-out roll.");
}
function rollCraps(){
  const g=state.craps;
  if(!g||g.phase==="done")return;
  if(sbMode())return serverMove(async()=>{
    // The first roll places the bet.
    if(!openRound()){const view=await placeBet("craps");if(view.status==="done")return;}
    await makeMove("roll");
  });
  const die1=rollDie(),die2=rollDie(),total=die1+die2;
  g.die1=die1;g.die2=die2;g.lastTotal=total;g.rolls++;
  g.history.unshift({die1,die2,total,phase:g.phase});
  g.history=g.history.slice(0,8);
  if(g.phase==="comeout"){
    if(total===7||total===11)finishCraps("wins","Natural "+total+". The come-out roll wins.");
    else if(total===2||total===3)finishCraps("losses",total+" on the come-out. The pass-line round loses.");
    else if(total===12)finishCraps("pushes","12 on the come-out. The pass-line result is a push.");
    else{
      g.point=total;g.phase="point";
      renderCraps();status("Point is "+total+". Keep rolling until you hit "+total+" or roll a 7.");
    }
  }else if(total===g.point)finishCraps("wins","You hit the point of "+g.point+" before a 7.");
  else if(total===7)finishCraps("losses","Seven-out. The 7 arrived before the point.");
  else{renderCraps();status(total+" rolled. The point is still "+g.point+". Keep going.");}
}
function finishCraps(result,message){
  const g=state.craps;
  if(g.result)return;
  g.phase="done";g.result=result;
  state.stats.craps[result]++;state.stats.craps.rounds++;
  renderCraps();status(message);
}
function renderCraps(){
  const g=state.craps,complete=g.phase==="done";
  $("gameMount").innerHTML=
    '<div class="table-shell craps-table">'+
      '<div class="table-topline"><span>CRAPS <i>·</i> TABLE 06</span><span>PASS-LINE OUTCOME RULES</span><span class="table-open-label">● OPEN</span></div>'+
      '<div class="craps-dashboard"><div><small>ROUND PHASE</small><b>'+(g.phase==="comeout"?"COME-OUT":g.phase==="point"?"POINT PHASE":"ROUND OVER")+'</b></div><div><small>POINT</small><b>'+(g.point===null?"—":g.point)+'</b></div><div><small>ROLLS THIS ROUND</small><b>'+g.rolls+'</b></div></div>'+
      '<div class="craps-felt"><div class="craps-dice-pair">'+
        '<div class="craps-die '+(g.die1?"rolled":"")+'">'+(g.die1?DIE_GLYPHS[g.die1]:"—")+'</div>'+
        '<div class="craps-die '+(g.die2?"rolled":"")+'">'+(g.die2?DIE_GLYPHS[g.die2]:"—")+'</div></div>'+
        '<div class="craps-total">'+(g.lastTotal===null?"READY TO ROLL":String(g.lastTotal))+'</div>'+
        '<div class="craps-result-label">'+(g.result?(g.result==="wins"?"ROUND WON":g.result==="pushes"?"PUSH":"ROUND LOST"):g.phase==="point"?"POINT "+g.point+" · ROLL AGAIN":"COME-OUT ROLL")+'</div>'+
      '</div>'+
      '<div class="craps-history"><div class="scoreboard-heading"><b>ROLL HISTORY</b><span>THIS SHOOTER</span></div>'+
        (g.history.length?'<div class="craps-history-row">'+g.history.map((r,i)=>'<div><small>#'+(g.rolls-i)+'</small><b>'+DIE_GLYPHS[r.die1]+' '+DIE_GLYPHS[r.die2]+'</b><strong>'+r.total+'</strong><em>'+(r.phase==="comeout"?"COME-OUT":"POINT")+'</em></div>').join("")+'</div>':'<p>No rolls yet. Your results will appear here.</p>')+
      '</div>'+
    '</div>'+
    '<div class="game-control-deck"><div class="control-context"><small>SHOOTER CONTROLS</small><b>'+(complete?"Shooter round complete":g.phase==="point"?"Point is "+g.point:"Come-out roll")+'</b></div>'+
      '<div class="game-actions">'+(complete?'<button id="newCrapsButton" class="button button-trade" type="button">New shooter</button>':'<button id="rollCrapsButton" class="button button-trade" type="button">Roll dice <span>→</span></button><button id="newCrapsButton" class="button button-quiet" type="button" '+(sbMode()&&openRound("craps")?"disabled":"")+'>New shooter</button>')+'</div></div>'+
    '<div class="game-rule-strip"><b>PASS-LINE RULES</b><span>Come-out 7/11 wins; 2/3 loses; 12 pushes. Otherwise that total becomes the point. Hit the point before a 7 to win.</span></div>';
  const roll=$("rollCrapsButton");
  if(roll)roll.addEventListener("click",rollCraps);
  $("newCrapsButton").addEventListener("click",initCraps);
  updateRecord();
}

/* SMUSBUCKS BETTING
   The database deals, rolls and pays (supabase/migrations/20261212_casino_betting.sql).
   This code only sends bets and moves, then shows what came back. */
const PAYOUTS={
  twentyone:"Win pays 1:1 · natural 21 pays 3:2 · tie returns your bet",
  dice:"Returns per SB bet: five of a kind 5× · large straight 2× · four of a kind 1.5× · full house 1× · small straight 0.5× · anything lower 0 · 3+ Flux faces add 0.5× to a paying hand",
  baccarat:"Player pays 1:1 · Banker pays 0.95:1 · Tie pays 8:1 · a tie returns Player and Banker bets",
  poker:"Win pays 0.95:1 · tie returns your bet",
  craps:"Win pays 0.95:1 · 12 on the come-out returns your bet",
  memory:"Pair Panic is a skill puzzle and takes no bets."
};
const bet={mode:"free",amount:10,side:"player",userId:null,balance:null,ready:false,busy:false,rounds:{},error:""};
let betLoad=0;

function sbMode(){return bet.mode==="sb"&&state.game!=="memory";}
function openRound(game=state.game){return bet.rounds[game]||null;}
function formatSb(value){return "SB "+Number(value||0).toLocaleString("en-CA",{minimumFractionDigits:2,maximumFractionDigits:2});}

function renderBetBar(){
  const usable=bet.ready&&state.game!=="memory";
  const live=sbMode(),round=openRound();
  $("betFreeMode").setAttribute("aria-pressed",String(!live));
  $("betSbMode").setAttribute("aria-pressed",String(live));
  $("betFreeMode").disabled=bet.busy;
  $("betSbMode").disabled=bet.busy||!usable;
  $("betBalance").textContent=bet.ready?formatSb(bet.balance):"—";
  $("betAmountField").classList.toggle("hidden",!live);
  $("betSideField").classList.toggle("hidden",!live||state.game!=="baccarat");
  $("betAmount").disabled=bet.busy||Boolean(round);
  $("betSide").disabled=bet.busy;
  let note=bet.error;
  if(!note){
    if(state.game==="memory")note=PAYOUTS.memory;
    else if(!bet.userId)note="Sign in to bet SMUSBucks. Practice play is open to everyone.";
    else if(!bet.ready)note="Checking your balance…";
    else if(!live)note="Practice round: nothing is staked. Switch to Bet SB to play for SMUSBucks.";
    else if(round)note=formatSb(round.stake)+" is on the table. Finish this round to settle it.";
    else note=PAYOUTS[state.game];
  }
  $("betNote").textContent=note;
}

async function refreshBetting(session){
  const load=++betLoad;
  const userId=session?.user?.id||null;
  const changed=userId!==bet.userId;
  if(changed){
    bet.userId=userId;bet.ready=false;bet.balance=null;bet.rounds={};bet.error="";
    if(!userId&&bet.mode==="sb"){bet.mode="free";activateGame(state.game,false);}
  }
  renderBetBar();
  if(!userId||(!changed&&bet.ready))return;
  const {data,error}=await supabase.rpc("smus_casino_state");
  if(load!==betLoad)return;
  if(error){
    const missing=error.code==="PGRST202"||error.code==="42883";
    bet.error=missing?"Betting isn't switched on yet: the casino database update hasn't been applied.":"Could not load your balance: "+error.message;
    bet.userId=null;renderBetBar();return;
  }
  bet.ready=true;bet.error="";bet.balance=data.balance;
  bet.rounds=Object.fromEntries(data.rounds.map(r=>[r.game,r]));
  bet.mode="sb";
  activateGame(state.game,false);
}

function setBetMode(mode){
  if(bet.busy||mode===bet.mode||(mode==="sb"&&!bet.ready))return;
  bet.mode=mode;bet.error="";
  activateGame(state.game,false);
}

function setBusy(busy){
  bet.busy=busy;
  $("gameMount").inert=busy;
  renderBetBar();
}

/* Run one or more server calls as a single player move. */
async function serverMove(work){
  if(bet.busy)return;
  bet.error="";setBusy(true);
  try{await work();}
  catch(error){
    status(error.message||"That move did not go through.",true);
    // The server may have applied it even if the reply was lost.
    const {data}=await supabase.rpc("smus_casino_state");
    if(data){
      bet.balance=data.balance;
      bet.rounds=Object.fromEntries(data.rounds.map(r=>[r.game,r]));
    }
  }finally{setBusy(false);}
}
async function rpc(name,args){
  const {data,error}=await supabase.rpc(name,args);
  if(error)throw new Error(error.message);
  return data;
}
async function placeBet(game){
  const amount=Number($("betAmount").value);
  if(!(amount>=1&&amount<=1000)||Math.abs(amount*100-Math.round(amount*100))>1e-6){
    throw new Error("Bet between SB 1 and SB 1,000, with at most two decimals.");
  }
  bet.amount=amount;
  const view=await rpc("smus_casino_start",{p_game:game,p_bet:amount,p_choice:game==="baccarat"?bet.side:null});
  receiveRound(view);
  return view;
}
async function makeMove(action,holds=[]){
  const round=openRound();
  if(!round)return;
  receiveRound(await rpc("smus_casino_action",{p_round:round.id,p_action:action,p_holds:holds}));
}

function settlementText(view){
  const net=Number(view.payout)-Number(view.stake);
  return net>0?"You won "+formatSb(net)+".":net<0?"You lost "+formatSb(-net)+".":"Your "+formatSb(view.stake)+" bet was returned.";
}

/* Copy a server round into the table's state and redraw it. */
function receiveRound(view){
  const done=view.status==="done";
  bet.balance=view.balance;
  if(done)delete bet.rounds[view.game];
  else bet.rounds[view.game]=view;
  renderBetBar();
  if(view.game!==state.game||bet.mode!=="sb")return;
  showRound(view);
}
function showRound(view){
  const d=view.data,done=view.status==="done",stats=state.stats[view.game];
  if(view.game==="twentyone"){
    const hidden={rank:1,suit:"♠"};
    state.twentyone={deck:[],player:d.player,dealer:done?d.dealer:[d.dealer[0],hidden],phase:done?"done":"player",result:view.outcome,natural:false};
    if(done){stats[view.outcome]++;stats.hands++;}
    renderTwentyOne();
    status(done?"Final totals: you "+bestTwentyOne(d.player).total+", dealer "+bestTwentyOne(d.dealer).total+". "+settlementText(view)
      :"You have "+bestTwentyOne(d.player).total+". Hit or stand.");
  }
  if(view.game==="dice"){
    const result=done?diceHandScore(d.values,d.wild):null;
    state.dice={values:d.values,held:d.held.slice(),rolls:d.rolls,wildFace:d.wild,result};
    if(done){stats.points+=result.points;stats.rounds++;stats.best=Math.max(stats.best,result.points);}
    renderDice();
    status(done?result.label+". "+settlementText(view):"Roll "+d.rolls+" of 3. Hold dice, then reroll or score.");
  }
  if(view.game==="baccarat"){
    state.baccarat={deck:[],player:d.player,banker:d.banker,outcome:view.outcome,playerThird:d.playerThird,bankerThird:d.bankerThird,natural:d.natural};
    stats[view.outcome]++;stats.rounds++;
    renderBaccarat();
    status((view.outcome==="ties"?"Tie":view.outcome==="player"?"Player wins":"Banker wins")+". "+settlementText(view));
  }
  if(view.game==="poker"){
    state.poker={deck:[],player:d.player,dealer:done?d.dealer:Array.from({length:5},()=>({rank:1,suit:"♠"})),held:[],dealerHeld:[],
      phase:done?"done":"draw",playerEval:evaluatePokerHand(d.player),dealerEval:done?evaluatePokerHand(d.dealer):null,result:view.outcome};
    if(done){stats[view.outcome]++;stats.hands++;}
    renderPoker();
    status(done?"Your "+state.poker.playerEval.label+" vs dealer "+state.poker.dealerEval.label+". "+settlementText(view)
      :"Choose your holds, then draw.");
  }
  if(view.game==="craps"){
    state.craps={phase:done?"done":d.point===null?"comeout":"point",point:d.point,die1:d.die1,die2:d.die2,lastTotal:d.total,rolls:d.rolls,history:d.history,result:view.outcome};
    if(done){stats[view.outcome]++;stats.rounds++;}
    renderCraps();
    status(done?d.total+" rolled. "+settlementText(view):d.point===null?"Roll the come-out.":"Point is "+d.point+". Roll again.");
  }
  updateRecord();
}

/* DAILY CHALLENGE AND PAGE CONTROLS */
function challenges(){
  return [
    {game:"twentyone",title:"Build a natural 21",description:"Deal a two-card 21 in SMUS 21.",label:"SMUS 21"},
    {game:"dice",title:"Find a straight",description:"Score a small or large straight in one Five Dice: Flux round.",label:"FIVE DICE: FLUX"},
    {game:"memory",title:"Clear an expert board",description:"Match all ten pairs on the 20-card expert board.",label:"PAIR PANIC"},
    {game:"baccarat",title:"See a natural hand",description:"Deal a Baccarat coup that ends on a natural 8 or 9.",label:"BACCARAT"},
    {game:"poker",title:"Make two pair or better",description:"Finish a Five-Card Draw hand with two pair or a stronger hand.",label:"FIVE-CARD DRAW"},
    {game:"craps",title:"Hit the point",description:"Win a craps round by rolling the point before a seven-out.",label:"CRAPS"}
  ];
}
function loadDailyChallenge(){
  const all=challenges();
  const day=Math.floor(Date.now()/86400000);
  state.challenge=all[day%all.length];
  $("dailyChallengeTitle").textContent=state.challenge.title;
  $("dailyChallengeDescription").textContent=state.challenge.description+" No bonus payout for the challenge itself.";
  $("dailyChallengeGame").textContent=state.challenge.label;
}
function resetSessionStats(){
  if(!window.confirm("Reset all six game records for this browser session?"))return;
  state.stats=freshStats();
  updateRecord();
  if(state.game==="memory")renderMemory();
  status("Session records reset. Game boards are unchanged.");
}
document.querySelectorAll("[data-open-game]").forEach(button=>{
  button.addEventListener("click",()=>activateGame(button.dataset.openGame));
});
$("playDailyChallenge").addEventListener("click",()=>{
  if(state.challenge.game==="memory")state.memory={difficulty:"expert"};
  activateGame(state.challenge.game);
});
$("resetSessionButton").addEventListener("click",resetSessionStats);
$("betFreeMode").addEventListener("click",()=>setBetMode("free"));
$("betSbMode").addEventListener("click",()=>setBetMode("sb"));
$("betSide").addEventListener("change",()=>{bet.side=$("betSide").value;});
loadDailyChallenge();
activateGame("twentyone",false);
if(supabase){
  // Deferred: calling Supabase inside the auth callback can deadlock the client.
  supabase.auth.onAuthStateChange((_event,session)=>setTimeout(()=>refreshBetting(session),0));
}
