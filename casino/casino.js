"use strict";

import { supabase } from "../supabase-client.js";

const $ = id => document.getElementById(id);
const SUITS=["♠","♥","♦","♣"];
const SYMBOLS=["✦","☾","◆","☀","♜","♢","✿","⬡","✺","✧"];
const SUIT_NAMES={"♠":"spades","♥":"hearts","♦":"diamonds","♣":"clubs"};

/* RULES (the database applies the same ones when SB is staked) */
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
function cardRank(card){return card.rank===1?14:card.rank;}
function cardLabel(card){return card.rank===1?"A":card.rank===11?"J":card.rank===12?"Q":card.rank===13?"K":String(card.rank);}
function isRed(card){return card.suit==="♥"||card.suit==="♦";}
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

/* WHAT EACH TABLE SAYS ABOUT ITSELF */
const GAMES={
  twentyone:{title:"SMUS 21",goal:"Get closer to 21 than the dealer without going over.",
    steps:["You and the dealer get two cards each. One dealer card stays face down.",
      "Press Hit to take another card, or Stand to stop. Going over 21 loses straight away.",
      "Number cards count as shown and J, Q and K count as 10. An ace counts as 1 or 11.",
      "House rule: a seven counts as 1 or 7, whichever helps the hand more.",
      "The dealer then draws until reaching 17, and also draws on a soft 17.",
      "An ace with a 10, J, Q or K as your first two cards is a natural, the best hand there is."],
    pays:"A win pays 1:1, a natural pays 3:2 and a tie returns your bet."},
  dice:{title:"Five Dice: Flux",goal:"Roll five dice and make the best pattern you can in three rolls.",
    steps:["After your first roll, tap the dice you want to keep.",
      "Roll the others again. You get up to two more rolls.",
      "Stop whenever you like. The third roll is scored automatically.",
      "Each round has a bonus number. Three or more dice showing it improve your score."],
    pays:"You get back your bet multiplied by the number next to your pattern. A bonus of 0.5× is added to a paying pattern with three or more bonus numbers."},
  memory:{title:"Pair Panic",goal:"Flip two cards at a time and find every matching pair.",
    steps:["Cards that match stay face up. Cards that don't will turn back over.",
      "The clock starts with your first flip.",
      "Try to clear the board in as few moves as possible. Your best is kept for each board size."],
    pays:"This is a skill puzzle, so it takes no bets."},
  baccarat:{title:"Baccarat",goal:"Pick which hand will finish closer to 9: Player or Banker. Or call a tie.",
    steps:["Choose a side, then deal. All cards are drawn automatically.",
      "Aces count as 1, cards 2 to 9 as shown, and 10, J, Q and K as 0.",
      "Only the last digit of a total counts, so 7 and 8 make 5.",
      "An 8 or 9 from the first two cards ends the round. Otherwise a third card may be drawn using the standard Punto Banco rules.",
      "Player and Banker are just the names of the two hands. You can pick either."],
    pays:"Player pays 1:1, Banker pays 0.95:1 and Tie pays 8:1. A tie returns Player and Banker bets."},
  poker:{title:"Five-Card Draw",goal:"Finish with a better poker hand than the dealer.",
    steps:["You get five cards. Tap the ones you want to keep.",
      "The rest are swapped for new cards, once.",
      "The dealer swaps too, then both hands are compared.",
      "Best to worst: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, one pair, high card."],
    pays:"A win pays 0.95:1 and a tie returns your bet."},
  craps:{title:"Craps",goal:"Win on your first roll, or set a target number and roll it again before a 7.",
    steps:["On the first roll, 7 or 11 wins, 2 or 3 loses and 12 is a tie.",
      "Any other total becomes your target.",
      "Keep rolling until you hit the target (you win) or a 7 (you lose).",
      "The number strip on the table always shows what each total will do on your next roll."],
    pays:"A win pays 0.95:1 and a 12 on the first roll returns your bet. Your bet is placed with the first roll."}
};
const DICE_PAYS=[["Five of a kind",100,5],["Large straight",75,2],["Four of a kind",60,1.5],["Full house",45,1],["Small straight",35,0.5],["Three of a kind",25,0],["Two pairs",18,0],["One pair",10,0],["Chance",null,0]];
const DICE_EXAMPLES={"Five of a kind":"all five match","Large straight":"five in a row","Four of a kind":"four match","Full house":"three and a pair","Small straight":"four in a row","Three of a kind":"three match","Two pairs":"two pairs","One pair":"two match","Chance":"anything else"};
const CHALLENGES=[
  {game:"twentyone",text:"get a natural 21 (an ace and a ten-value card) in SMUS 21."},
  {game:"dice",text:"finish a Flux Dice round with a straight."},
  {game:"memory",text:"clear the 20-card board in Pair Panic."},
  {game:"baccarat",text:"deal a Baccarat hand that ends on a natural 8 or 9."},
  {game:"poker",text:"finish Five-Card Draw with two pair or better."},
  {game:"craps",text:"set a target in Craps and hit it."}
];

/* STATE */
function freshStats(){
  return {
    twentyone:{wins:0,losses:0,ties:0},
    dice:{points:0,rounds:0},
    memory:{completed:0,best:{easy:null,standard:null,expert:null}},
    baccarat:{right:0,wrong:0,returned:0},
    poker:{wins:0,losses:0,ties:0},
    craps:{wins:0,losses:0,pushes:0}
  };
}
function freshTable(game){
  if(game==="twentyone")return {phase:"ready",player:[],dealer:[],deck:[]};
  if(game==="dice")return {values:[0,0,0,0,0],held:[false,false,false,false,false],rolls:0,wildFace:0,result:null};
  if(game==="baccarat")return {player:[],banker:[],outcome:null,pick:null};
  if(game==="poker")return {phase:"ready",player:[],dealer:[],deck:[],held:[]};
  if(game==="craps")return {phase:"comeout",point:null,die1:null,die2:null,lastTotal:null,rolls:0,history:[],result:null};
  return null;
}
const state={game:"twentyone",stats:freshStats(),tables:{},size:"standard",error:""};
// The database deals, rolls and pays (supabase/migrations/20261212_casino_betting.sql).
const bet={mode:"free",amount:"10",side:"player",userId:null,balance:null,ready:false,busy:false,rounds:{},problem:""};
let betLoad=0;
let memoryClock=null;
let focusKey=null;
let actions={};

const table=()=>state.tables[state.game]||(state.tables[state.game]=freshTable(state.game));
const sbMode=()=>bet.mode==="sb"&&state.game!=="memory";
const openRound=(game=state.game)=>bet.rounds[game]||null;
const formatSb=v=>"SB "+Number(v||0).toLocaleString("en-CA",{minimumFractionDigits:Number(v)%1?2:0,maximumFractionDigits:2});
const plural=(n,word,many=word+"s")=>n+" "+(n===1?word:many);
const stakeValid=()=>{const a=Number(bet.amount);return a>=1&&a<=1000&&Math.abs(a*100-Math.round(a*100))<1e-6;};

/* SMALL PIECES OF MARKUP */
function cardName(card){
  return ({1:"Ace",11:"Jack",12:"Queen",13:"King"}[card.rank]||card.rank)+" of "+SUIT_NAMES[card.suit];
}
function cardHtml(card,{hidden=false,fresh=false}={}){
  const enter=fresh?" enter":"";
  if(!card)return '<span class="card slot" aria-hidden="true"></span>';
  if(hidden)return '<span class="card back'+enter+'" role="img" aria-label="Face-down card"><i>✦</i></span>';
  return '<span class="card'+(isRed(card)?" red":"")+enter+'" role="img" aria-label="'+cardName(card)+'">'+
    '<b>'+cardLabel(card)+'</b><i>'+card.suit+'</i></span>';
}
const PIPS={1:[5],2:[1,9],3:[1,5,9],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
function dieFace(value){
  return '<span class="pips" aria-hidden="true">'+(PIPS[value]||[]).map(p=>'<i class="p'+p+'"></i>').join("")+'</span>';
}
function seat(label,total,cards,extra=""){
  return '<div class="seat '+extra+'"><div class="seat-label"><h3>'+label+'</h3>'+(total?'<span class="total">'+total+'</span>':"")+'</div><div class="cards">'+cards+'</div></div>';
}

/* RESULT WORDING */
function resultTitle(g,outcome){
  if(g.stake!=null){
    const net=Number(g.payout)-Number(g.stake);
    return {title:net>0?"You win "+formatSb(net):net<0?"You lose "+formatSb(-net):"Your "+formatSb(g.stake)+" bet is returned",
      tone:net>0?"win":net<0?"loss":"tie"};
  }
  const won=outcome==="wins",lost=outcome==="losses";
  return {title:won?"You win":lost?"You lose":"It's a tie",tone:won?"win":lost?"loss":"tie"};
}

/* SMUS 21 */
function record(game,key){state.stats[game][key]++;}
function dealTwentyOne(){
  const deck=makeDeck();
  const player=[deck.pop(),deck.pop()];
  const dealer=[deck.pop(),deck.pop()];
  state.tables.twentyone={deck,player,dealer,phase:"player",fresh:true};
  const playerNatural=bestTwentyOne(player).total===21,dealerNatural=bestTwentyOne(dealer).total===21;
  if(playerNatural||dealerNatural)finishTwentyOne(playerNatural&&dealerNatural?"ties":playerNatural?"wins":"losses");
}
function finishTwentyOne(result){
  const g=state.tables.twentyone;
  g.phase="done";g.result=result;record("twentyone",result);
}
function hitTwentyOne(){
  const g=table();
  g.player.push(g.deck.pop());
  const total=bestTwentyOne(g.player).total;
  if(total>21)finishTwentyOne("losses");
  else if(total===21)standTwentyOne();
}
function standTwentyOne(){
  const g=table();
  while(bestTwentyOne(g.dealer).total<17||bestTwentyOne(g.dealer).soft){
    if(!g.deck.length)break;
    g.dealer.push(g.deck.pop());
  }
  const p=bestTwentyOne(g.player).total,d=bestTwentyOne(g.dealer).total;
  finishTwentyOne(d>21||p>d?"wins":p<d?"losses":"ties");
}
function twentyOneReason(g){
  const p=bestTwentyOne(g.player).total,d=bestTwentyOne(g.dealer).total;
  const natural=hand=>hand.length===2&&bestTwentyOne(hand).total===21;
  if(natural(g.player)&&natural(g.dealer))return "You and the dealer both have a natural 21.";
  if(natural(g.player))return "A natural 21 with your first two cards.";
  if(natural(g.dealer))return "The dealer had a natural 21.";
  if(p>21)return "You went over 21 with "+p+".";
  if(d>21)return "The dealer went over 21 with "+d+".";
  if(p===d)return "You both have "+p+".";
  return p>d?"Your "+p+" beats the dealer's "+d+".":"The dealer's "+d+" beats your "+p+".";
}
function viewTwentyOne(g){
  const playing=g.phase==="player",done=g.phase==="done";
  const best=g.player.length?bestTwentyOne(g.player).total:null;
  // Lower totals an ace or seven could also make, for players learning the count.
  const others=playing?handTotals(g.player).filter(t=>t<best).sort((a,b)=>a-b):[];
  const dealerTotal=!g.dealer.length?"":playing?"Showing "+cardLabel(g.dealer[0]):String(bestTwentyOne(g.dealer).total);
  const view={felt:
    seat("Dealer",dealerTotal,g.dealer.length?g.dealer.map((c,i)=>cardHtml(c,{hidden:playing&&i===1,fresh:g.fresh})).join(""):cardHtml()+cardHtml())+
    seat("You",best===null?"":String(best),g.player.length?g.player.map(c=>cardHtml(c,{fresh:g.fresh})).join(""):cardHtml()+cardHtml())};
  if(playing){
    view.title="You have "+best+". Hit or stand?";
    view.text=others.length?"An ace or seven can count low, so your hand could also count as "+others.join(" or ")+".":"Get as close to 21 as you can without going over.";
    view.buttons=[{key:"hit",label:"Hit",hint:"Take another card",primary:true,run:()=>move("hit",hitTwentyOne)},
      {key:"stand",label:"Stand",hint:"Stop at "+best,run:()=>move("stand",standTwentyOne)}];
  }else{
    if(done){Object.assign(view,resultTitle(g,g.result));view.text=twentyOneReason(g);}
    else{view.title="Ready to deal";view.text="Get closer to 21 than the dealer.";}
    view.deal={verb:"deal",practice:done?"Deal again":"Deal cards",run:()=>start("twentyone",dealTwentyOne)};
  }
  return view;
}

/* FIVE DICE: FLUX */
const rollDie=()=>1+randInt(6);
function startDice(){
  state.tables.dice={values:Array.from({length:5},rollDie),held:[false,false,false,false,false],rolls:1,wildFace:rollDie(),result:null,fresh:true};
}
function finishDice(){
  const g=table();
  g.result=diceHandScore(g.values,g.wildFace);
  state.stats.dice.points+=g.result.points;state.stats.dice.rounds++;
}
function rerollDice(){
  const g=table();
  g.values=g.values.map((v,i)=>g.held[i]?v:rollDie());
  g.rolls++;g.fresh=true;
  if(g.rolls>=3)finishDice();
}
const diceMultiplier=(label,wildCount)=>{
  const base=DICE_PAYS.find(row=>row[0]===label)[2];
  return base>0&&wildCount>=3?base+0.5:base;
};
function viewDice(g){
  const rolled=g.rolls>0,done=Boolean(g.result),choosing=rolled&&!done,betting=sbMode();
  const now=rolled?diceHandScore(g.values,g.wildFace):null;
  const kept=g.held.filter(Boolean).length;
  const dice=g.values.map((v,i)=>{
    const held=choosing&&g.held[i];
    return '<button type="button" class="die'+(held?" held":"")+(g.fresh&&!g.held[i]?" enter":"")+(rolled?"":" blank")+'" data-hold="'+i+'" data-key="die'+i+'" aria-pressed="'+held+'" aria-label="'+(rolled?"Die showing "+v+(held?", kept":""):"Die not rolled yet")+'" '+(choosing?"":"disabled")+'>'+
      dieFace(v)+'<small>'+(held?"Keeping":choosing?"Keep":"")+'</small></button>';
  }).join("");
  const paytable=DICE_PAYS.map(([label,points,mult])=>
    '<li class="'+(now&&now.label===label?"current":"")+'"><span>'+label+'<small>'+DICE_EXAMPLES[label]+'</small></span><b>'+
    (betting?mult+"×":points===null?"sum":points+" pts")+'</b></li>').join("");
  const bonus=rolled?'<p class="bonus"><span class="mini-die" role="img" aria-label="'+g.wildFace+'">'+dieFace(g.wildFace)+'</span>Bonus number this round is '+g.wildFace+'. Get three or more for '+(betting?"an extra 0.5× on a paying pattern":"15 extra points")+'.</p>'
    :'<p class="bonus">A bonus number is picked with your first roll.</p>';
  const view={felt:'<div class="dice-row">'+dice+'</div>'+bonus,
    reference:'<h3>'+(betting?"What each pattern pays":"What each pattern scores")+'</h3><ol class="paytable">'+paytable+'</ol>'};
  if(choosing){
    const left=3-g.rolls;
    const worth=betting?diceMultiplier(now.label,now.wildCount):null;
    view.title=now.label+(betting?worth>0?", worth "+formatSb(g.stake*worth):", pays nothing yet":", worth "+now.points+" points");
    view.text="Tap the dice you want to keep, then roll the rest. "+plural(left,"roll")+" left.";
    view.buttons=[{key:"roll",label:kept===5?"All dice kept":kept?"Roll the other "+(5-kept):"Roll all 5 again",primary:kept<5,disabled:kept===5,run:()=>move("reroll",rerollDice)},
      {key:"score",label:"Stop here",hint:betting?worth>0?"Take "+formatSb(g.stake*worth):"Ends the round with no payout":"Score "+now.points+" points",primary:kept===5,run:()=>move("score",finishDice)}];
  }else{
    if(done){
      const r=g.result;
      if(betting&&g.stake!=null){Object.assign(view,resultTitle(g));view.text=r.label+(Number(g.payout)?", "+diceMultiplier(r.label,r.wildCount)+"× your "+formatSb(g.stake)+" bet.":" doesn't pay.");}
      else{view.title=r.label+": "+r.points+" points";view.tone="tie";view.text=r.bonus?"Includes the 15 point bonus.":"Roll again to try for more.";}
    }else{view.title="Ready to roll";view.text="You get three rolls to build a pattern.";}
    view.deal={verb:"roll",practice:done?"Roll again":"Roll the dice",run:()=>start("dice",startDice)};
  }
  return view;
}

/* PAIR PANIC */
function clearMemoryClock(){
  if(memoryClock!==null){clearInterval(memoryClock);memoryClock=null;}
}
function startMemory(){
  clearMemoryClock();
  const layout=MEMORY_LAYOUTS[state.size];
  const symbols=shuffle(SYMBOLS).slice(0,layout.pairs);
  const cards=shuffle(symbols.concat(symbols).map(symbol=>({symbol,flipped:false,matched:false})));
  state.tables.memory={difficulty:state.size,cards,flipped:[],moves:0,locked:false,done:false,startedAt:0,finishedAt:0};
}
function startMemoryClock(g){
  if(g.startedAt)return;
  g.startedAt=Date.now();
  memoryClock=setInterval(()=>{
    if(state.game!=="memory"||state.tables.memory!==g){clearMemoryClock();return;}
    const el=$("memoryTimer");
    if(el)el.textContent=memoryTime(elapsedMemory(g));
  },250);
}
function flipMemory(index){
  const g=table();
  if(g.locked||g.done)return;
  const card=g.cards[index];
  if(!card||card.flipped||card.matched)return;
  startMemoryClock(g);
  card.flipped=true;g.flipped.push(index);g.last=index;g.missed=false;
  if(g.flipped.length===2){
    g.moves++;
    const [a,b]=g.flipped.map(i=>g.cards[i]);
    if(a.symbol===b.symbol){
      a.matched=true;b.matched=true;g.flipped=[];
      if(g.cards.every(c=>c.matched)){
        g.done=true;g.finishedAt=Date.now();clearMemoryClock();
        const stat=state.stats.memory,previous=stat.best[g.difficulty];
        stat.completed++;
        if(previous===null||g.moves<previous)stat.best[g.difficulty]=g.moves;
      }
    }else{
      g.locked=true;g.missed=true;
      setTimeout(()=>{
        if(state.tables.memory!==g)return;
        a.flipped=false;b.flipped=false;g.flipped=[];g.locked=false;g.missed=false;
        if(state.game==="memory")render();
      },850);
    }
  }
  render();
}
function viewMemory(g){
  const layout=MEMORY_LAYOUTS[g.difficulty];
  const pairs=g.cards.filter(c=>c.matched).length/2;
  const best=state.stats.memory.best[g.difficulty];
  const cards=g.cards.map((card,i)=>{
    const up=card.flipped||card.matched;
    return '<button type="button" class="pair'+(card.matched?" matched":up?" up":"")+'" data-flip="'+i+'" data-key="pair'+i+'" aria-label="'+(up?(card.matched?"Matched ":"Showing ")+card.symbol:"Hidden card "+(i+1))+'" aria-disabled="'+(up||g.locked||g.done)+'"><span aria-hidden="true">'+(up?card.symbol:"✦")+'</span></button>';
  }).join("");
  const view={felt:
    '<dl class="meters"><div><dt>Moves</dt><dd>'+g.moves+'</dd></div><div><dt>Pairs found</dt><dd>'+pairs+' of '+layout.pairs+'</dd></div><div><dt>Time</dt><dd id="memoryTimer">'+memoryTime(elapsedMemory(g))+'</dd></div><div><dt>Best</dt><dd>'+(best===null?"None yet":plural(best,"move"))+'</dd></div></dl>'+
    '<div class="pair-grid" style="--cols:'+layout.cols+'">'+cards+'</div>'};
  if(g.done){view.title="Board cleared";view.tone="win";view.text=plural(g.moves,"move")+" in "+memoryTime(elapsedMemory(g))+".";}
  else if(g.missed){view.title="Not a match";view.text="Remember where those two are.";}
  else if(g.flipped.length===1){view.title="Now find its partner";view.text="Flip one more card.";}
  else{view.title=g.moves?"Flip two more cards":"Flip any card to start";view.text="Find two with the same symbol.";}
  view.sizes=true;
  view.buttons=[{key:"new",label:g.done?"Play again":"New board",primary:g.done,run:()=>{startMemory();render();}}];
  return view;
}

/* BACCARAT */
const SIDE_NAMES={player:"Player",banker:"Banker",ties:"Tie"};
function dealBaccarat(){
  const deck=makeDeck(),player=[deck.pop(),deck.pop()],banker=[deck.pop(),deck.pop()];
  const playerInitial=baccaratTotal(player),bankerInitial=baccaratTotal(banker);
  if(!(playerInitial>=8||bankerInitial>=8)){
    let playerThird=null;
    if(playerInitial<=5){const card=deck.pop();player.push(card);playerThird=baccaratValue(card);}
    if(baccaratBankerDraws(bankerInitial,playerThird))banker.push(deck.pop());
  }
  const p=baccaratTotal(player),b=baccaratTotal(banker);
  const outcome=p>b?"player":b>p?"banker":"ties";
  state.tables.baccarat={player,banker,outcome,pick:bet.side,fresh:true};
  recordBaccarat(outcome,bet.side);
}
function recordBaccarat(outcome,pick){
  record("baccarat",outcome===pick?"right":outcome==="ties"?"returned":"wrong");
}
function viewBaccarat(g){
  const done=Boolean(g.outcome);
  const hand=(side,cards)=>seat(SIDE_NAMES[side]+(g.pick===side?' <em>your pick</em>':""),done?String(baccaratTotal(cards)):"",
    done?cards.map(c=>cardHtml(c,{fresh:g.fresh})).join(""):cardHtml()+cardHtml(),done&&(g.outcome===side||g.outcome==="ties")?"winner":"");
  const view={felt:'<div class="duel">'+hand("player",g.player)+hand("banker",g.banker)+'</div>'};
  if(done){
    const picked=g.outcome===g.pick?"wins":g.outcome==="ties"?"ties":"losses";
    Object.assign(view,resultTitle(g,picked));
    if(g.stake==null)view.title=g.outcome===g.pick?"You called it":g.outcome==="ties"?"It's a tie":"Not this time";
    const p=baccaratTotal(g.player),b=baccaratTotal(g.banker);
    view.text=g.outcome==="ties"?"Both hands finished on "+p+".":SIDE_NAMES[g.outcome]+" wins, "+Math.max(p,b)+" to "+Math.min(p,b)+".";
  }else{view.title="Who will finish closer to 9?";view.text="Choose below, then deal. The cards play themselves.";}
  view.sides=true;
  view.deal={verb:"deal",practice:done?"Deal again":"Deal cards",run:()=>start("baccarat",dealBaccarat)};
  return view;
}

/* FIVE-CARD DRAW */
function dealPoker(){
  const deck=makeDeck();
  const player=Array.from({length:5},()=>deck.pop());
  const dealer=Array.from({length:5},()=>deck.pop());
  state.tables.poker={deck,player,dealer,held:[],phase:"draw",fresh:true};
}
function drawPoker(){
  const g=table();
  const dealerHeld=dealerPokerHolds(g.dealer);
  g.player=g.player.map((card,i)=>g.held.includes(i)?card:g.deck.pop());
  g.dealer=g.dealer.map((card,i)=>dealerHeld.includes(i)?card:g.deck.pop());
  const compare=comparePokerHands(evaluatePokerHand(g.player),evaluatePokerHand(g.dealer));
  g.result=compare>0?"wins":compare<0?"losses":"ties";
  g.phase="done";record("poker",g.result);
}
function viewPoker(g){
  const choosing=g.phase==="draw",done=g.phase==="done";
  const mine=g.player.length?evaluatePokerHand(g.player).label:"";
  const theirs=done?evaluatePokerHand(g.dealer).label:"";
  const five=fn=>Array.from({length:5},(_,i)=>fn(i)).join("");
  const dealerCards=g.phase==="ready"?five(()=>cardHtml()):g.dealer.map(c=>cardHtml(c,{hidden:choosing,fresh:g.fresh})).join("");
  const playerCards=g.phase==="ready"?five(()=>cardHtml()):g.player.map((c,i)=>{
    if(!choosing)return cardHtml(c);
    const held=g.held.includes(i);
    return '<button type="button" class="keep'+(held?" held":"")+'" data-keep="'+i+'" data-key="keep'+i+'" aria-pressed="'+held+'" aria-label="Keep the '+cardName(c)+'">'+cardHtml(c,{fresh:g.fresh})+'<small>'+(held?"Keeping":"Keep")+'</small></button>';
  }).join("");
  const view={felt:seat("Dealer",theirs,dealerCards)+seat("You",mine,playerCards)};
  if(choosing){
    const swap=5-g.held.length;
    view.title="Tap the cards you want to keep";
    view.text="Your hand so far: "+mine.toLowerCase()+". The other cards get swapped, once.";
    view.buttons=[{key:"draw",label:swap===0?"Keep all 5":swap===5?"Swap all 5 cards":"Swap "+plural(swap,"card"),primary:true,run:()=>move("draw",drawPoker)}];
  }else{
    if(done){
      Object.assign(view,resultTitle(g,g.result));
      const a=mine.toLowerCase(),b=theirs.toLowerCase();
      view.text=a!==b?"Your "+a+" against the dealer's "+b+".":g.result==="ties"?"You both have "+a+" of equal value.":"You both have "+a+", and "+(g.result==="wins"?"yours":"the dealer's")+" is higher.";
    }else{view.title="Ready to deal";view.text="Beat the dealer's five cards.";}
    view.deal={verb:"deal",practice:done?"Deal again":"Deal cards",run:()=>start("poker",dealPoker)};
  }
  return view;
}

/* CRAPS */
function rollCraps(){
  const g=table();
  const die1=rollDie(),die2=rollDie(),total=die1+die2;
  Object.assign(g,{die1,die2,lastTotal:total,rolls:g.rolls+1,fresh:true});
  g.history=[{die1,die2,total,phase:g.phase},...g.history].slice(0,8);
  let result=null;
  if(g.phase==="comeout"){
    if(total===7||total===11)result="wins";
    else if(total===2||total===3)result="losses";
    else if(total===12)result="pushes";
    else{g.point=total;g.phase="point";}
  }else if(total===g.point)result="wins";
  else if(total===7)result="losses";
  if(result){g.phase="done";g.result=result;record("craps",result);}
}
function viewCraps(g){
  const done=g.phase==="done",pointPhase=g.phase==="point";
  // Once a round ends, keep showing the strip as it stood for the deciding roll.
  const usedPoint=pointPhase||(done&&g.history[0]?.phase==="point");
  const meaning=n=>{
    if(usedPoint)return n===g.point?["win","Win"]:n===7?["loss","Lose"]:["","Roll on"];
    if(n===7||n===11)return ["win","Win"];
    if(n===2||n===3)return ["loss","Lose"];
    if(n===12)return ["tie","Tie"];
    return ["target","Target"];
  };
  const strip=Array.from({length:11},(_,i)=>i+2).map(n=>{
    const [tone,word]=meaning(n);
    return '<li class="'+tone+(g.lastTotal===n?" rolled":"")+'"><b>'+n+'</b><span>'+word+'</span></li>';
  }).join("");
  const die=v=>'<span class="die static'+(v?"":" blank")+(g.fresh?" enter":"")+'" role="img" aria-label="'+(v?"Die showing "+v:"Die not rolled yet")+'">'+dieFace(v)+'</span>';
  const view={felt:'<div class="craps-roll">'+die(g.die1)+die(g.die2)+'<strong>'+(g.lastTotal??"")+'</strong></div>'+
    '<p class="strip-label">'+(done?"How that roll was judged":"What your next roll can do")+'</p><ul class="strip">'+strip+'</ul>'+
    (g.history.length>1?'<p class="history">Your rolls, newest first: '+g.history.map(r=>r.total).join(", ")+(g.rolls>g.history.length?" and earlier":"")+'</p>':"")};
  const betting=sbMode();
  if(pointPhase){
    view.title="Roll a "+g.point+" to win";
    view.text="A 7 loses. Anything else and you roll again.";
    view.buttons=[{key:"roll",label:"Roll again",primary:true,run:()=>move("roll",rollCraps)}];
  }else if(betting&&openRound()){
    view.title="Your bet is down";view.text="Make your first roll.";
    view.buttons=[{key:"roll",label:"Roll the dice",primary:true,run:()=>move("roll",rollCraps)}];
  }else{
    if(done){
      Object.assign(view,resultTitle(g,g.result==="pushes"?"ties":g.result));
      const t=g.lastTotal;
      view.text=usedPoint?(g.result==="wins"?"You hit your target of "+g.point+".":"A 7 arrived before your "+g.point+"."):
        g.result==="wins"?t+" wins on the first roll.":g.result==="losses"?t+" loses on the first roll.":"12 on the first roll is a tie.";
    }else{view.title="Make your first roll";view.text="7 or 11 wins right away. 2 or 3 loses.";}
    view.deal={verb:"roll",practice:done?"Roll a new round":"Roll the dice",run:()=>startCraps()};
  }
  return view;
}
function startCraps(){
  if(sbMode())return serverMove(async()=>{
    // The first roll places the bet.
    const view=await placeBet("craps");
    if(view.status!=="done")await makeMove("roll");
  });
  state.tables.craps=freshTable("craps");
  rollCraps();render();
}

/* PRACTICE OR BET */
function start(game,practice){
  if(sbMode())return serverMove(()=>placeBet(game));
  practice();render();
}
function move(action,practice){
  if(sbMode()){
    const holds=action==="reroll"?table().held.flatMap((h,i)=>h?[i]:[]):action==="draw"?table().held.slice():[];
    return serverMove(()=>makeMove(action,holds));
  }
  practice();render();
}

/* BETTING THROUGH SUPABASE */
function setBusy(busy){
  if(busy)rememberFocus();
  bet.busy=busy;
  $("table").inert=busy;
  $("table").classList.toggle("busy",busy);
  document.querySelectorAll(".game-tile").forEach(tile=>tile.disabled=busy);
}
async function serverMove(work){
  if(bet.busy)return;
  state.error="";setBusy(true);
  try{await work();}
  catch(error){
    state.error=error.message||"That move did not go through.";
    // The database may have applied the move even if the reply was lost.
    const {data}=await supabase.rpc("smus_casino_state");
    if(data){
      bet.balance=data.balance;
      bet.rounds=Object.fromEntries(data.rounds.map(r=>[r.game,r]));
      const g=state.game;
      if(openRound(g))loadRound(openRound(g));
      else if(isMidRound(table()))state.tables[g]=freshTable(g);
    }
  }finally{setBusy(false);render();}
}
const isMidRound=g=>g.phase==="player"||g.phase==="draw"||g.phase==="point"||(g.rolls>0&&g.result===null&&state.game==="dice");
async function rpc(name,args){
  const {data,error}=await supabase.rpc(name,args);
  if(error)throw new Error(error.message);
  return data;
}
async function placeBet(game){
  if(!stakeValid())throw new Error("Enter a bet from SB 1 to SB 1,000, with at most two decimals.");
  if(Number(bet.amount)>Number(bet.balance))throw new Error("You only have "+formatSb(bet.balance)+". Lower your bet.");
  const view=await rpc("smus_casino_start",{p_game:game,p_bet:Number(bet.amount),p_choice:game==="baccarat"?bet.side:null});
  receiveRound(view);
  return view;
}
async function makeMove(action,holds=[]){
  const round=openRound();
  if(!round)return;
  receiveRound(await rpc("smus_casino_action",{p_round:round.id,p_action:action,p_holds:holds}));
}
function receiveRound(view){
  bet.balance=view.balance;
  if(view.status==="done")delete bet.rounds[view.game];
  else bet.rounds[view.game]=view;
  if(bet.mode==="sb")loadRound(view);
}
/* Copy a database round into the table's state. */
function loadRound(view){
  const d=view.data,done=view.status==="done",game=view.game;
  const money={stake:Number(view.stake),payout:Number(view.payout),fresh:true};
  if(game==="twentyone"){
    const hidden={rank:1,suit:"♠"};
    state.tables[game]={...money,deck:[],player:d.player,dealer:done?d.dealer:[d.dealer[0],hidden],phase:done?"done":"player",result:view.outcome};
    if(done)record(game,view.outcome);
  }
  if(game==="dice"){
    const result=done?diceHandScore(d.values,d.wild):null;
    state.tables[game]={...money,values:d.values,held:d.held.slice(),rolls:d.rolls,wildFace:d.wild,result};
    if(done){state.stats.dice.points+=result.points;state.stats.dice.rounds++;}
  }
  if(game==="baccarat"){
    state.tables[game]={...money,player:d.player,banker:d.banker,outcome:view.outcome,pick:d.choice};
    recordBaccarat(view.outcome,d.choice);
  }
  if(game==="poker"){
    state.tables[game]={...money,deck:[],player:d.player,dealer:done?d.dealer:Array.from({length:5},()=>({rank:1,suit:"♠"})),held:[],phase:done?"done":"draw",result:view.outcome};
    if(done)record(game,view.outcome);
  }
  if(game==="craps"){
    state.tables[game]={...money,phase:done?"done":d.point===null?"comeout":"point",point:d.point,die1:d.die1,die2:d.die2,lastTotal:d.total,rolls:d.rolls,history:d.history,result:view.outcome};
    if(done)record(game,view.outcome);
  }
}
function resetTables(){
  clearMemoryClock();state.tables={};state.error="";
  if(bet.mode==="sb")Object.values(bet.rounds).forEach(loadRound);
  if(state.game==="memory")startMemory();
}
async function refreshBetting(session){
  const load=++betLoad;
  const userId=session?.user?.id||null;
  if(userId===bet.userId&&(bet.ready||!userId)){render();return;}
  bet.userId=userId;bet.ready=false;bet.balance=null;bet.rounds={};bet.problem="";
  if(bet.mode==="sb"){bet.mode="free";resetTables();}
  render();
  if(!userId)return;
  const {data,error}=await supabase.rpc("smus_casino_state");
  if(load!==betLoad)return;
  if(error){
    const missing=error.code==="PGRST202"||error.code==="42883";
    bet.problem=missing?"Betting isn't switched on yet: the casino database update hasn't been applied.":"Couldn't load your balance, so this is practice only. Reload to try again. ("+error.message+")";
    bet.userId=null;render();return;
  }
  bet.ready=true;bet.balance=data.balance;
  bet.rounds=Object.fromEntries(data.rounds.map(r=>[r.game,r]));
  bet.mode="sb";
  resetTables();render();
}
function setMode(mode){
  if(bet.busy||mode===bet.mode||(mode==="sb"&&!bet.ready))return;
  bet.mode=mode;
  resetTables();render();
}

/* DRAWING THE PAGE */
const VIEWS={twentyone:viewTwentyOne,dice:viewDice,memory:viewMemory,baccarat:viewBaccarat,poker:viewPoker,craps:viewCraps};
function rememberFocus(){
  const el=document.activeElement;
  if(el&&$("table").contains(el)&&el.dataset.key)focusKey=el.dataset.key;
}
const dealLabel=deal=>sbMode()?(stakeValid()?"Bet "+formatSb(bet.amount):"Bet")+" and "+deal.verb:deal.practice;
function buttonHtml(b){
  return '<button type="button" class="btn'+(b.primary?" primary":"")+'" data-act="'+b.key+'" data-key="'+b.key+'" '+(b.disabled?"disabled":"")+'><span>'+b.label+'</span>'+(b.hint?'<small>'+b.hint+'</small>':"")+'</button>';
}
function choices(label,attr,current,options){
  return '<div class="choices" role="group" aria-label="'+label+'">'+options.map(([value,name,hint])=>
    '<button type="button" data-'+attr+'="'+value+'" data-key="'+attr+value+'" aria-pressed="'+(value===current)+'"><span>'+name+'</span>'+(hint?'<small>'+hint+'</small>':"")+'</button>').join("")+'</div>';
}
function controlsHtml(view){
  let html="";
  if(view.sides)html+=choices("Which hand will win?","side",bet.side,[
    ["player","Player",sbMode()?"Pays 1:1":""],["ties","Tie",sbMode()?"Pays 8:1":""],["banker","Banker",sbMode()?"Pays 0.95:1":""]]);
  if(view.sizes)html+=choices("Board size","size",state.size,[["easy","12 cards"],["standard","16 cards"],["expert","20 cards"]]);
  if(view.deal&&sbMode()){
    html+='<div class="stake"><label for="stake">Your bet (SB)</label><input id="stake" data-key="stake" type="number" min="1" max="1000" step="1" inputmode="decimal" value="'+String(bet.amount).replace(/[^0-9.]/g,"")+'">'+
      '<span class="chips">'+[10,50,100,500].map(v=>'<button type="button" class="chip" data-chip="'+v+'" data-key="chip'+v+'" aria-pressed="'+(Number(bet.amount)===v)+'">'+v+'</button>').join("")+'</span></div>';
  }
  const buttons=view.deal?[{key:"deal",label:dealLabel(view.deal),primary:true}]:view.buttons;
  return html+'<div class="buttons">'+buttons.map(buttonHtml).join("")+'</div>';
}
function recordLine(){
  const s=state.stats[state.game];
  if(state.game==="dice")return s.rounds?plural(s.rounds,"round")+", "+plural(s.points,"point")+" this visit":"";
  if(state.game==="memory")return s.completed?plural(s.completed,"board")+" cleared this visit":"";
  if(state.game==="baccarat")return s.right+s.wrong+s.returned?"This visit: "+s.right+" right, "+s.wrong+" wrong"+(s.returned?", "+plural(s.returned,"tie"):""):"";
  const ties=s.ties??s.pushes;
  return s.wins+s.losses+ties?"This visit: "+plural(s.wins,"win")+", "+plural(s.losses,"loss","losses")+(ties?", "+plural(ties,"tie"):""):"";
}
function noteHtml(){
  const round=openRound();
  if(state.game==="memory")return "Just for fun. Nothing to bet here.";
  if(bet.problem)return bet.problem;
  if(!bet.userId)return 'Practice mode, nothing at stake. <a href="../?auth=login">Sign in</a> to bet SMUSBucks.';
  if(!bet.ready)return "Loading your balance…";
  if(!sbMode())return "Practice mode, nothing at stake.";
  return round?formatSb(round.stake)+" is on the table until this round ends.":"";
}
function render(){
  rememberFocus();
  const game=state.game,meta=GAMES[game];
  if(game==="memory"&&!state.tables.memory)startMemory();
  const g=table();
  const view=VIEWS[game](g);
  actions={};
  (view.buttons||[]).forEach(b=>actions[b.key]=b.run);
  if(view.deal)actions.deal=view.deal.run;

  document.querySelectorAll(".game-tile").forEach(tile=>{
    const current=tile.dataset.game===game;
    tile.setAttribute("aria-current",String(current));
    tile.querySelector(".tile-flag").hidden=!(bet.ready&&openRound(tile.dataset.game));
  });
  $("table").dataset.game=game;
  $("gameTitle").textContent=meta.title;
  $("gameGoal").textContent=meta.goal;
  $("help").innerHTML='<ol>'+meta.steps.map(s=>'<li>'+s+'</li>').join("")+'</ol><p><b>Betting:</b> '+meta.pays+'</p>';
  $("money").hidden=!bet.ready;
  $("balance").textContent=formatSb(bet.balance);
  $("modes").hidden=!bet.ready||game==="memory";
  $("modes").querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===bet.mode)));

  $("felt").innerHTML=view.felt;
  const message=state.error?'<strong>Something went wrong</strong><span></span>':'<strong>'+view.title+'</strong><span>'+view.text+'</span>';
  if($("prompt").innerHTML!==message)$("prompt").innerHTML=message;
  if(state.error)$("prompt").querySelector("span").textContent=state.error;
  $("prompt").className="prompt "+(state.error?"loss":view.tone||"");
  $("controls").innerHTML=controlsHtml(view);
  $("reference").innerHTML=view.reference||"";
  $("note").innerHTML=noteHtml();
  const line=recordLine();
  $("record").hidden=!line;
  $("recordText").textContent=line;
  g.fresh=false;

  // Redrawing replaces the buttons, so put keyboard focus back where it was.
  if(focusKey&&!bet.busy){
    const target=$("table").querySelector('[data-key="'+focusKey+'"]:not(:disabled)')||$("controls").querySelector(".btn.primary");
    if(target&&(document.activeElement===document.body||!document.activeElement))target.focus({preventScroll:true});
    focusKey=null;
  }
}
function selectGame(game){
  if(!GAMES[game]||bet.busy)return;
  clearMemoryClock();
  state.game=game;state.error="";focusKey=null;
  $("help").hidden=true;$("helpButton").setAttribute("aria-expanded","false");
  if(game==="memory")startMemory();
  render();
}

/* EVENTS */
document.querySelectorAll(".game-tile").forEach(tile=>tile.addEventListener("click",()=>{
  selectGame(tile.dataset.game);
  history.replaceState(null,"","#"+tile.dataset.game);
  // On a phone the picker fills most of the screen, so bring the game into view.
  if(matchMedia("(max-width:620px)").matches)$("table").scrollIntoView({block:"start"});
}));
$("table").addEventListener("click",event=>{
  const button=event.target.closest("button");
  if(!button||button.disabled||bet.busy)return;
  const d=button.dataset;
  if(d.act){state.error="";actions[d.act]?.();}
  else if(d.mode)setMode(d.mode);
  else if(d.hold!==undefined){const g=table();g.held[d.hold]=!g.held[d.hold];render();}
  else if(d.keep!==undefined){
    const g=table(),i=Number(d.keep);
    g.held=g.held.includes(i)?g.held.filter(x=>x!==i):g.held.concat(i);render();
  }
  else if(d.flip!==undefined)flipMemory(Number(d.flip));
  else if(d.side){bet.side=d.side;render();}
  else if(d.size){state.size=d.size;startMemory();render();}
  else if(d.chip){bet.amount=d.chip;state.error="";render();}
});
$("table").addEventListener("input",event=>{
  if(event.target.id!=="stake")return;
  // Update labels in place so typing is never interrupted.
  bet.amount=event.target.value;
  const deal=VIEWS[state.game](table()).deal;
  if(deal)$("controls").querySelector('[data-act="deal"] span').textContent=dealLabel(deal);
  $("controls").querySelectorAll("[data-chip]").forEach(c=>c.setAttribute("aria-pressed",String(Number(bet.amount)===Number(c.dataset.chip))));
});
$("table").addEventListener("keydown",event=>{
  if(event.target.id==="stake"&&event.key==="Enter"){event.preventDefault();actions.deal?.();}
});
$("helpButton").addEventListener("click",()=>{
  const open=$("help").hidden;
  $("help").hidden=!open;$("helpButton").setAttribute("aria-expanded",String(open));
});
$("resetRecord").addEventListener("click",()=>{
  state.stats=freshStats();render();
});

const challenge=CHALLENGES[Math.floor(Date.now()/86400000)%CHALLENGES.length];
$("challengeText").textContent="Today's challenge: "+challenge.text;
$("challengeButton").addEventListener("click",()=>{
  if(challenge.game==="memory")state.size="expert";
  selectGame(challenge.game);
  $("table").scrollIntoView({behavior:"smooth",block:"start"});
});

selectGame(GAMES[location.hash.slice(1)]?location.hash.slice(1):"twentyone");
if(supabase){
  // Deferred: calling Supabase inside the auth callback can deadlock the client.
  supabase.auth.onAuthStateChange((_event,session)=>setTimeout(()=>refreshBetting(session),0));
}
