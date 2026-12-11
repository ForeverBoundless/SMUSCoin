const $ = id => document.getElementById(id);
const state = {
  game:"twentyone",
  score:{wins:0,losses:0,ties:0,dice:0,memoryBest:null},
  twentyone:null,
  dice:null,
  memory:null,
  challenge:null
};
const SUITS=["♠","♥","♦","♣"];
const SYMBOLS=["✦","☾","◆","☀","♜","♢","✿","⬡"];

function shuffle(items) {
  const array=items.slice();
  for(let i=array.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [array[i],array[j]]=[array[j],array[i]];
  }
  return array;
}
function scoreText(){return state.score.wins+" W · "+state.score.losses+" L · "+state.score.ties+" T";}
function setGameStatus(message,error=false) {
  const el=$("gameStatus");
  if(!el) return;
  el.textContent=message||"";
  el.classList.toggle("error",Boolean(error));
}
function cardValue(card){return card.rank===1?11:card.rank>=10?10:card.rank;}
function cardLabel(card){return card.rank===1?"A":card.rank===11?"J":card.rank===12?"Q":card.rank===13?"K":String(card.rank);}
function calculateTwentyOne(cards) {
  let totals=[0];
  cards.forEach(card=>{
    const options=card.rank===1?[1,11]:card.rank===7?[1,7]:[card.rank>=10?10:card.rank];
    const next=[];
    totals.forEach(total=>options.forEach(value=>next.push(total+value)));
    totals=[...new Set(next)];
  });
  const safe=totals.filter(total=>total<=21);
  return safe.length?Math.max(...safe):Math.min(...totals);
}
function makeDeck() {
  const cards=[];
  SUITS.forEach(suit=>{for(let rank=1;rank<=13;rank++)cards.push({suit,rank});});
  return shuffle(cards);
}
function cardMarkup(card,hidden=false) {
  if(hidden) return '<div class="playing-card hidden-card">✦<small>SMOO</small></div>';
  const red=card.suit==="♥"||card.suit==="♦";
  return '<div class="playing-card '+(red?"red":"")+'">'+cardLabel(card)+'<small>'+card.suit+(card.rank===7?" · FLEX":"")+'</small></div>';
}
function initTwentyOne() {
  state.twentyone={deck:makeDeck(),player:[],dealer:[],phase:"ready",result:""};
  renderTwentyOne();
  setGameStatus("Deal a new hand when you're ready.");
}
function dealTwentyOne() {
  const deck=makeDeck();
  const player=[deck.pop(),deck.pop()];
  const dealer=[deck.pop(),deck.pop()];
  state.twentyone={deck,player,dealer,phase:"player",result:""};
  const playerTotal=calculateTwentyOne(player);
  const dealerTotal=calculateTwentyOne(dealer);
  if(playerTotal===21||dealerTotal===21) {
    if(playerTotal===21&&dealerTotal===21) finishTwentyOne("tie","Both sides opened on 21.");
    else if(playerTotal===21) finishTwentyOne("win","You opened with 21.");
    else finishTwentyOne("loss","The dealer opened with 21.");
  } else renderTwentyOne();
}
function finishTwentyOne(result,message) {
  state.twentyone.phase="done";
  state.twentyone.result=result;
  state.score[result==="win"?"wins":result==="loss"?"losses":"ties"]++;
  renderTwentyOne();
  setGameStatus(message+" Your total: "+calculateTwentyOne(state.twentyone.player)+". Dealer: "+calculateTwentyOne(state.twentyone.dealer)+".");
  $("sessionScore").textContent=scoreText();
}
function hitTwentyOne() {
  if(!state.twentyone||state.twentyone.phase!=="player")return;
  state.twentyone.player.push(state.twentyone.deck.pop());
  const total=calculateTwentyOne(state.twentyone.player);
  if(total>21)finishTwentyOne("loss","You went over 21.");
  else if(total===21)standTwentyOne();
  else {renderTwentyOne();setGameStatus("You have "+total+". Hit again or stand.");}
}
function standTwentyOne() {
  if(!state.twentyone||state.twentyone.phase!=="player")return;
  state.twentyone.phase="dealer";
  while(calculateTwentyOne(state.twentyone.dealer)<17)state.twentyone.dealer.push(state.twentyone.deck.pop());
  const p=calculateTwentyOne(state.twentyone.player);
  const d=calculateTwentyOne(state.twentyone.dealer);
  if(d>21)finishTwentyOne("win","The dealer went over 21. You win the round.");
  else if(p>d)finishTwentyOne("win","Your hand beats the dealer.");
  else if(p<d)finishTwentyOne("loss","The dealer has the higher hand.");
  else finishTwentyOne("tie","The hands are tied.");
}
function renderTwentyOne() {
  const game=state.twentyone;
  const ready=!game||game.phase==="ready"||game.phase==="done";
  const hideDealer=game&&game.phase==="player";
  const player=game?.player||[];
  const dealer=game?.dealer||[];
  $("gameMount").innerHTML=
    '<div class="game-table"><div class="game-hand-wrap">'+
    '<div class="game-hand"><h3>DEALER</h3><div class="playing-cards">'+dealer.map((c,i)=>cardMarkup(c,hideDealer&&i===1)).join("")+'</div><div class="hand-total">'+(hideDealer?"Showing one card":dealer.length?calculateTwentyOne(dealer)+" points":"Waiting for deal")+'</div></div>'+
    '<div class="game-hand"><h3>YOU</h3><div class="playing-cards">'+player.map(c=>cardMarkup(c)).join("")+'</div><div class="hand-total">'+(player.length?calculateTwentyOne(player)+" points":"Waiting for deal")+'</div></div></div></div>'+
    '<div class="game-actions"><button id="dealCardsButton" class="button button-trade" type="button">'+(ready?"Deal new hand":"New hand")+'</button>'+
    '<button id="hitCardButton" class="button button-quiet" type="button" '+(game?.phase==="player"?"":"disabled")+'>Hit</button>'+
    '<button id="standCardButton" class="button button-quiet" type="button" '+(game?.phase==="player"?"":"disabled")+'>Stand</button></div>'+
    '<div id="gameStatus" class="game-status" role="status"></div>'+
    '<p class="game-footnote">Smoo rule: sevens are flexible and can count as 1 or 7. This changes the card total only; no currency is involved.</p>';
  $("dealCardsButton").addEventListener("click",dealTwentyOne);
  $("hitCardButton").addEventListener("click",hitTwentyOne);
  $("standCardButton").addEventListener("click",standTwentyOne);
  $("sessionScore").textContent=scoreText();
}
function rollDie(){return 1+Math.floor(Math.random()*6);}
function initDice() {
  const wildFace=rollDie();
  state.dice={values:Array.from({length:5},rollDie),held:[false,false,false,false,false],rolls:1,wildFace,result:null};
  renderDice();
  setGameStatus("Choose dice to hold, then roll again. You have three rolls total.");
}
function diceHandScore(values,wildFace) {
  const counts={};
  values.forEach(v=>counts[v]=(counts[v]||0)+1);
  const groups=Object.values(counts).sort((a,b)=>b-a);
  const sorted=[...values].sort((a,b)=>a-b);
  const unique=[...new Set(sorted)];
  const large=unique.join(",")==="1,2,3,4,5"||unique.join(",")==="2,3,4,5,6";
  const small=["1,2,3,4","2,3,4,5","3,4,5,6"].some(seq=>seq.split(",").every(x=>unique.includes(Number(x))));
  let label="Chance",points=values.reduce((sum,n)=>sum+n,0);
  if(groups[0]===5){label="Five of a kind";points=50;}
  else if(large){label="Large straight";points=40;}
  else if(groups[0]===4){label="Four of a kind";points=35;}
  else if(groups[0]===3&&groups[1]===2){label="Full house";points=25;}
  else if(small){label="Small straight";points=30;}
  else if(groups[0]===3){label="Three of a kind";points=20;}
  const wildCount=values.filter(v=>v===wildFace).length;
  const bonus=wildCount>=3?15:0;
  return {label,points:points+bonus,base:points,bonus,wildCount};
}
function renderDice() {
  const game=state.dice;
  const values=game?.values||[];
  $("gameMount").innerHTML=
    '<div class="dice-meta"><span>ROLL '+(game?.rolls||0)+' / 3</span><span>FLUX FACE: '+(game?.wildFace||"—")+'</span><span>FLUX TRIPLE BONUS: +15</span></div>'+
    '<div class="dice-row">'+values.map((v,i)=>'<button type="button" class="die-button '+(game.held[i]?"held":"")+'" data-die="'+i+'" '+(game.result?"disabled":"")+'>'+["","⚀","⚁","⚂","⚃","⚄","⚅"][v]+'<small>'+(game.held[i]?"HELD":"HOLD?")+'</small></button>').join("")+'</div>'+
    (game.result?'<div class="dice-result">'+escapeDice(game.result.label)+' · '+game.result.points+' points'+(game.result.bonus?' (includes +15 Flux bonus)':'')+'</div>':'')+
    '<div class="game-actions"><button id="rollDiceButton" class="button button-trade" type="button" '+(game.result||game.rolls>=3?"disabled":"")+'>'+(game.rolls===1?"Roll again": "Reroll unheld dice")+'</button><button id="newDiceRoundButton" class="button button-quiet" type="button">New round</button></div>'+
    '<div id="gameStatus" class="game-status" role="status"></div>';
  $("gameMount").querySelectorAll("[data-die]").forEach(button=>button.addEventListener("click",()=>{
    const i=Number(button.dataset.die);
    if(!state.dice.result&&state.dice.rolls<3){state.dice.held[i]=!state.dice.held[i];renderDice();setGameStatus("Locked dice stay. Reroll the others.");}
  }));
  $("rollDiceButton").addEventListener("click",rerollDice);
  $("newDiceRoundButton").addEventListener("click",initDice);
  $("sessionScore").textContent="DICE "+state.score.dice;
}
function escapeDice(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function rerollDice() {
  const game=state.dice;
  if(!game||game.result||game.rolls>=3)return;
  game.values=game.values.map((v,i)=>game.held[i]?v:rollDie());
  game.rolls++;
  if(game.rolls>=3) {
    game.result=diceHandScore(game.values,game.wildFace);
    state.score.dice+=game.result.points;
    renderDice();
    setGameStatus("Round complete. You scored "+game.result.points+" points.");
  } else {
    renderDice();
    setGameStatus("Roll "+game.rolls+" of 3. Hold any dice before your final roll.");
  }
}
function startMemory() {
  const deck=shuffle(SYMBOLS.concat(SYMBOLS).map((symbol,index)=>({symbol,id:index,flipped:false,matched:false})));
  state.memory={cards:deck,flipped:[],moves:0,locked:false,done:false};
  renderMemory();
  setGameStatus("Find all eight pairs.");
}
function renderMemory() {
  const game=state.memory;
  $("gameMount").innerHTML=
    '<div class="memory-meta"><span>MOVES: '+game.moves+'</span><span>PAIRS: '+game.cards.filter(x=>x.matched).length/2+' / 8</span></div>'+
    '<div class="memory-grid">'+game.cards.map((card,i)=>{
      const visible=card.flipped||card.matched;
      return '<button type="button" class="memory-card '+(card.matched?"matched":visible?"flipped":"")+'" data-memory="'+i+'" '+(visible||game.locked?"disabled":"")+'>'+ (visible?card.symbol:"?")+'</button>';
    }).join("")+'</div>'+
    '<div class="game-actions"><button id="newMemoryButton" class="button button-trade" type="button">New board</button></div>'+
    '<div id="gameStatus" class="game-status" role="status"></div>';
  $("gameMount").querySelectorAll("[data-memory]").forEach(button=>button.addEventListener("click",()=>flipMemory(Number(button.dataset.memory))));
  $("newMemoryButton").addEventListener("click",startMemory);
  $("sessionScore").textContent="PAIRS "+(state.score.memoryBest===null?"—":state.score.memoryBest+" MOVES");
}
function flipMemory(index) {
  const game=state.memory;
  if(!game||game.locked||game.done)return;
  const card=game.cards[index];
  if(card.flipped||card.matched)return;
  card.flipped=true;game.flipped.push(index);
  if(game.flipped.length===2) {
    game.moves++;
    const [a,b]=game.flipped.map(i=>game.cards[i]);
    if(a.symbol===b.symbol) {
      a.matched=true;b.matched=true;game.flipped=[];
      if(game.cards.every(c=>c.matched)) {
        game.done=true;
        if(state.score.memoryBest===null||game.moves<state.score.memoryBest)state.score.memoryBest=game.moves;
        setTimeout(()=>{if(state.game!=="memory"||state.memory!==game)return;renderMemory();setGameStatus("Board cleared in "+game.moves+" moves.");},100);
      } else {renderMemory();setGameStatus("Pair found. Keep going.");}
      return;
    }
    game.locked=true;
    renderMemory();
    setTimeout(()=>{
      if(state.game!=="memory"||state.memory!==game)return;
      a.flipped=false;b.flipped=false;game.flipped=[];game.locked=false;
      renderMemory();setGameStatus("No match. Try to remember those positions.");
    },750);
    return;
  }
  renderMemory();
}
function challenges() {
  return [
    {game:"twentyone",title:"Land exactly on 21",description:"Play Smoo 21 and finish a round with a total of exactly 21."},
    {game:"dice",title:"Make a straight",description:"In Five Dice: Flux, score a small or large straight in one round."},
    {game:"memory",title:"Clear the board in 14 moves",description:"Match all eight pairs in Pair Panic using 14 moves or fewer."},
    {game:"dice",title:"Find the Flux triple",description:"Roll three or more dice showing the highlighted Flux face."},
    {game:"twentyone",title:"Beat the dealer without a face card",description:"Win a Smoo 21 round without drawing a jack, queen or king."}
  ];
}
function loadDailyChallenge() {
  const all=challenges();
  const day=Math.floor(Date.now()/86400000);
  state.challenge=all[day%all.length];
  $("dailyChallengeTitle").textContent=state.challenge.title;
  $("dailyChallengeDescription").textContent=state.challenge.description+" No SB or items are involved.";
  $("dailyChallengeGame").textContent=state.challenge.game==="twentyone"?"SMOO 21":state.challenge.game==="dice"?"FIVE DICE: FLUX":"PAIR PANIC";
}
function activateGame(game,scroll=true) {
  state.game=game;
  document.querySelectorAll(".arcade-card").forEach(card=>{
    const button=card.querySelector("[data-open-game]");
    const active=button?.dataset.openGame===game;
    card.classList.toggle("is-active",active);
    if(button)button.setAttribute("aria-pressed",String(active));
  });
  const titles={twentyone:"Smoo 21",dice:"Five Dice: Flux",memory:"Pair Panic"};
  const subtitles={
    twentyone:"A classic 21-style card game with flexible sevens. No wagers.",
    dice:"A five-dice score challenge with a rotating Flux face. No stakes.",
    memory:"A matching-card puzzle scored by moves, not currency."
  };
  $("activeGameTitle").textContent=titles[game];
  $("activeGameSubtitle").textContent=subtitles[game];
  if(game==="twentyone")initTwentyOne();
  if(game==="dice")initDice();
  if(game==="memory")startMemory();
  if(scroll) $("gameRoom").scrollIntoView({behavior:"smooth",block:"start"});
}
document.querySelectorAll("[data-open-game]").forEach(button=>button.addEventListener("click",()=>activateGame(button.dataset.openGame)));
$("playDailyChallenge").addEventListener("click",()=>activateGame(state.challenge.game));
loadDailyChallenge();
activateGame("twentyone",false);
