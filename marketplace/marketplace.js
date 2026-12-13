import { supabase } from "../supabase-client.js";
import "../account-header.js";

const $ = id => document.getElementById(id);
const PAGE_SIZE = 24;
const SIGNED_URL_SECONDS = 300;
const FILE_BUCKET = "smuscoin-marketplace-files";
const IMAGE_BUCKET = "smuscoin-marketplace-images";
const LISTING_STATUS = {active:"On sale",offer_only:"Swap only",sold:"Sold",traded:"Swapped",withdrawn:"Off sale"};
const OFFER_STATUS = {pending:"Waiting",accepted:"Accepted",declined:"Declined",cancelled:"Cancelled",expired:"No longer available"};
const FILE_ART = '<svg viewBox="0 0 64 76" aria-hidden="true"><path d="M8 4h32l16 16v48a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z" fill="#ffffff0d" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M40 4v16h16M17 40h26M17 50h26M17 60h16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const state = {
  user: null,
  profile: null,
  listings: [],
  myListings: [],
  assets: [],
  assetFiles: [],
  offers: [],
  selectedListing: null,
  editingListing: null,
  formAssetId: null,
  offset: 0,
  total: 0,
  loadingListings: false,
  loadingSave: false,
  loadingPurchase: false,
  loadingOffer: false,
  activeTab: "browse",
  categories: new Set(),
  purchaseKey: null,
  authGeneration: 0,
  listingGeneration: 0
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
}
function money(value) {
  return "SB " + Number(value || 0).toLocaleString("en-CA",{minimumFractionDigits:2,maximumFractionDigits:2});
}
function setMessage(id, message, error = false) {
  const el = $(id); el.textContent = message || ""; el.classList.toggle("error", Boolean(error));
}
function isMissingMarketplaceTable(error) {
  const message=String(error?.message||"");
  return error?.code==="PGRST205" ||
    /Could not find the table ['"]?public\.marketplace_listings['"]? in the schema cache/i.test(message);
}
function showMarketplaceLoadError(error) {
  const setup=$("marketSchemaSetup");
  if(isMissingMarketplaceTable(error)) {
    setup.classList.remove("hidden");
    setMessage("browseMessage","");
    $("browseEmpty").classList.add("hidden");
    $("loadMoreListings").classList.add("hidden");
    setStatus("Database setup needed","error");
    return;
  }
  setup.classList.add("hidden");
  setMessage("browseMessage",error?.message||"Could not load the marketplace.",true);
  $("browseEmpty").classList.add("hidden");
}
function toast(message) {
  const el = $("marketToast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2800);
}
function setStatus(message, kind = "") {
  const el = $("marketConnectionStatus");
  el.className = "connection-status " + kind;
  el.innerHTML = "<span></span> " + escapeHtml(message);
}
function safeImage(value) {
  if (!value) return "";
  try {
    const u = new URL(String(value), window.location.origin);
    if (u.protocol !== "https:" && u.origin !== window.location.origin) return "";
    if (!["https:","http:"].includes(u.protocol)) return "";
    return u.href;
  } catch { return ""; }
}
function safeFilename(name) {
  const clean = String(name || "digital-file").normalize("NFKD")
    .replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
  return clean || "digital-file";
}
function sanitizeSearch(value) {
  return String(value || "").replace(/[^A-Za-z0-9_-]/g," ").replace(/ +/g," ").trim().slice(0,80);
}
function updateAccount() {
  const signedIn = Boolean(state.user);
  $("marketSignInButton").classList.toggle("hidden",signedIn);
  $("marketSignOutButton").classList.toggle("hidden",!signedIn);
  $("marketAccountButton").classList.toggle("hidden",!signedIn);
  const handle = state.profile?.handle || state.user?.user_metadata?.handle || state.user?.email?.split("@")[0] || "Account";
  $("marketAccountHandle").textContent = handle;
  $("marketAccountInitial").textContent = handle.slice(0,1).toUpperCase();
  $("walletBlock").classList.toggle("hidden",!signedIn);
  $("marketWallet").textContent = state.profile ? money(state.profile.cash_balance) : "…";
  $("createListingButton").textContent = signedIn ? "Sell a file" : "Sign in to sell";
  $("createListingButton").disabled = signedIn && !state.profile;
}
async function loadProfile(user=state.user,generation=state.authGeneration) {
  if (!user) {
    if(generation===state.authGeneration){state.profile=null;updateAccount();}
    return null;
  }
  let {data,error} = await supabase.from("profiles")
    .select("id,handle,cash_balance,smus_balance,created_at")
    .eq("id",user.id).maybeSingle();
  if(error) throw error;
  if(!data) {
    const repaired=await supabase.rpc("ensure_smus_profile");
    if(repaired.error) throw new Error("Your sign-in is active, but your SMUSCoin profile is missing. The account-reliability database migration may not be installed: "+repaired.error.message);
    data=Array.isArray(repaired.data)?repaired.data[0]||null:repaired.data;
  }
  if(generation!==state.authGeneration||state.user?.id!==user.id)return null;
  if(!data) throw new Error("Your account profile could not be created. Please refresh and try again.");
  state.profile=data;
  updateAccount();
  return data;
}
function setTab(tab) {
  state.activeTab = tab;
  const panels = {browse:"browsePanel",myListings:"myListingsPanel",myItems:"myItemsPanel",offers:"offersPanel"};
  Object.entries(panels).forEach(([name,panel]) => {
    const btn = $("tab-" + name);
    btn.classList.toggle("active",name===tab);
    btn.setAttribute("aria-selected",String(name===tab));
    btn.tabIndex = name===tab ? 0 : -1;
    $(panel).classList.toggle("hidden",name!==tab);
  });
  if (tab==="myListings") renderMyListings();
  if (tab==="myItems") renderAssets();
  if (tab==="offers") renderOffers();
}
function querySort(query) {
  const sort = $("listingSort").value;
  if (sort==="price_asc") return query.order("price_sb",{ascending:true});
  if (sort==="price_desc") return query.order("price_sb",{ascending:false});
  return query.order("created_at",{ascending:false});
}
async function loadListings(reset = false) {
  if (!supabase || (!reset && state.loadingListings)) return;
  if (reset) {
    state.listingGeneration++;
    state.offset=0;state.listings=[];
  }
  const generation=state.listingGeneration;
  const offset=state.offset;
  state.loadingListings=true;
  if(reset){
    renderListings();
    $("loadMoreListings").classList.add("hidden");
  }
  $("loadMoreListings").disabled=true;
  $("loadMoreListings").textContent="Loading…";
  setMessage("browseMessage","");
  try {
    let query = supabase.from("marketplace_listings")
      .select("id,asset_id,seller_id,seller_handle,title,description,category,tags,image_url,image_alt,price_sb,allow_trade,file_count,status,created_at,updated_at",{count:"exact"})
      .in("status",["active","offer_only"]);
    const search=sanitizeSearch($("listingSearch").value);
    const category=$("listingCategory").value;
    if(search) query=query.or("title.ilike.%"+search+"%,description.ilike.%"+search+"%,category.ilike.%"+search+"%");
    if(category) query=query.eq("category",category);
    query=querySort(query).range(offset,offset+PAGE_SIZE-1);
    const {data,error,count}=await query;
    if(generation!==state.listingGeneration)return;
    if(error) throw error;
    $("marketSchemaSetup").classList.add("hidden");
    state.listings=reset?(data||[]):state.listings.concat(data||[]);
    state.offset=offset+(data||[]).length;
    state.total=count||0;
    state.loadingListings=false;
    renderListings();
    populateCategories();
    $("loadMoreListings").classList.toggle("hidden",state.offset>=state.total || state.total===0);
    $("loadMoreListings").disabled=false;
    $("loadMoreListings").textContent="Load more";
  } catch(error) {
    if(generation!==state.listingGeneration)return;
    showMarketplaceLoadError(error);
    $("loadMoreListings").classList.add("hidden");
  } finally {
    if(generation===state.listingGeneration){
      state.loadingListings=false;
      $("browseLoading").classList.add("hidden");
      $("loadMoreListings").disabled=false;
      if($("loadMoreListings").textContent==="Loading…")$("loadMoreListings").textContent="Load more";
    }
  }
}
function populateCategories() {
  const select=$("listingCategory"), current=select.value;
  // Keep every category seen so far, so picking one doesn't hide the others.
  state.listings.forEach(x=>{if(x.category)state.categories.add(x.category);});
  const categories=[...state.categories].sort((a,b)=>a.localeCompare(b));
  select.innerHTML='<option value="">All categories</option>'+categories.map(c=>'<option value="'+escapeHtml(c)+'">'+escapeHtml(c)+'</option>').join("");
  select.value=categories.includes(current)?current:"";
  $("categoryOptions").innerHTML=categories.map(c=>'<option value="'+escapeHtml(c)+'"></option>').join("");
}
function fileCountLabel(count) {
  const n=Number(count||0);
  return n+(n===1?" file":" files");
}
function imageMarkup(listing) {
  const image=safeImage(listing.image_url);
  return image
    ? '<div class="mk-thumb"><img loading="lazy" src="'+escapeHtml(image)+'" alt="'+escapeHtml(listing.image_alt||listing.title)+'"></div>'
    : '<div class="mk-thumb">'+FILE_ART+'</div>';
}
function listingCard(listing, owner=false) {
  const status=listing.status;
  const open=["active","offer_only"].includes(status);
  const id=escapeHtml(listing.id);
  const flag=(text,kind="")=>'<span class="mk-flag '+kind+'">'+text+'</span>';
  let flags="",action="",meta="";
  if(owner) {
    flags=flag(escapeHtml(LISTING_STATUS[status]||status),open?"good":"");
    meta=fileCountLabel(listing.file_count);
    action=open
      ? '<button class="mk-btn small" type="button" data-edit-listing="'+id+'">Edit</button><button class="mk-btn small" type="button" data-toggle-listing="'+id+'" data-next-status="withdrawn">Take off sale</button>'
      : status==="withdrawn"
        ? '<button class="mk-btn small primary" type="button" data-toggle-listing="'+id+'" data-next-status="active">Put back on sale</button>'
        : "";
  } else {
    const mine=Boolean(state.user)&&listing.seller_id===state.user.id;
    if(mine) flags+=flag("Yours","good");
    if(status==="offer_only") flags+=flag("Swap only");
    else if(listing.allow_trade) flags+=flag("Swaps OK");
    meta='by @'+escapeHtml(listing.seller_handle)+'</span><span>'+fileCountLabel(listing.file_count);
    action='<button class="mk-btn small mk-view" type="button" data-open-listing="'+id+'" aria-label="View '+escapeHtml(listing.title)+'">View</button>';
  }
  return '<article class="mk-card'+(owner?"":" clickable")+'">'+imageMarkup(listing)+'<div class="mk-card-body">'+
    '<h3>'+escapeHtml(listing.title)+'</h3>'+
    '<p class="mk-meta"><span>'+meta+'</span></p>'+
    (owner?"":'<p class="mk-desc">'+escapeHtml(listing.description||"No description.")+'</p>')+
    (flags?'<p class="mk-flags">'+flags+'</p>':"")+
    '<div class="mk-card-foot"><b class="mk-price">'+money(listing.price_sb)+'</b><div class="mk-card-actions">'+action+'</div></div>'+
    '</div></article>';
}
function renderListings() {
  const empty=state.listings.length===0;
  const filtered=Boolean(sanitizeSearch($("listingSearch").value)||$("listingCategory").value);
  $("listingGrid").innerHTML=state.listings.map(x=>listingCard(x,false)).join("");
  $("browseLoading").classList.toggle("hidden",!(empty&&state.loadingListings));
  $("browseEmpty").classList.toggle("hidden",!empty||state.loadingListings);
  $("browseEmptyTitle").textContent=filtered?"Nothing matches your search":"Nothing is for sale yet";
  $("browseEmptyText").textContent=filtered?"Try a different word or category.":"Be the first to put something up for sale.";
  $("clearFilters").classList.toggle("hidden",!filtered);
}
async function loadMyData(user=state.user,generation=state.authGeneration) {
  if(!user) {
    if(generation===state.authGeneration){
      state.myListings=[];state.assets=[];state.assetFiles=[];
      renderMyListings();renderAssets();
    }
    return;
  }
  const [listingsResult,assetsResult]=await Promise.all([
    supabase.from("marketplace_listings").select("*").eq("seller_id",user.id).order("created_at",{ascending:false}).limit(200),
    supabase.from("marketplace_assets").select("id,display_name,created_at").eq("owner_id",user.id).order("created_at",{ascending:false}).limit(200)
  ]);
  if(listingsResult.error) throw listingsResult.error;
  if(assetsResult.error) throw assetsResult.error;
  const myListings=listingsResult.data||[],assets=assetsResult.data||[];
  let assetFiles=[];
  if(assets.length) {
    const {data,error}=await supabase.from("marketplace_asset_files")
      .select("id,asset_id,file_name,storage_path,content_type,size_bytes,created_at")
      .in("asset_id",assets.map(x=>x.id)).order("created_at",{ascending:true});
    if(error) throw error;
    assetFiles=data||[];
  }
  if(generation!==state.authGeneration||state.user?.id!==user.id)return;
  state.myListings=myListings;state.assets=assets;state.assetFiles=assetFiles;
  renderMyListings();renderAssets();
}
function setCount(id,n) {
  $(id).textContent=String(n);
  $(id).classList.toggle("hidden",!n);
}
function showEmpty(id,visible,title,text,action="") {
  const el=$(id);
  el.classList.toggle("hidden",!visible);
  if(!state.user) {
    title="Sign in to see this";
    text="This part of the marketplace is tied to your account.";
    action='<a class="mk-btn primary" href="../?auth=login">Sign in</a>';
  }
  el.innerHTML='<h2>'+title+'</h2><p>'+text+'</p>'+action;
}
function renderMyListings() {
  const order=x=>["active","offer_only"].includes(x.status)?0:x.status==="withdrawn"?1:2;
  const sorted=[...state.myListings].sort((a,b)=>order(a)-order(b));
  $("myListingsGrid").innerHTML=sorted.map(x=>listingCard(x,true)).join("");
  setCount("myListingCount",state.myListings.filter(x=>order(x)===0).length);
  showEmpty("myListingsEmpty",sorted.length===0,"You aren’t selling anything","Upload a file, set a price and it appears in Browse.",
    '<button class="mk-btn primary" type="button" data-new-listing>Sell a file</button>');
}
function fileSize(bytes) {
  const n=Number(bytes||0);
  if(n<1024) return n+" B";
  if(n<1048576) return Math.round(n/1024)+" KB";
  return (n/1048576).toFixed(1)+" MB";
}
function renderAssets() {
  const openAssetIds=new Set(state.myListings.filter(x=>["active","offer_only"].includes(x.status)).map(x=>x.asset_id));
  $("myAssetsGrid").innerHTML=state.assets.map(asset=>{
    const files=state.assetFiles.filter(f=>f.asset_id===asset.id);
    const fileRows=files.map(f=>'<li><span>'+escapeHtml(f.file_name)+'<small>'+fileSize(f.size_bytes)+'</small></span><button class="mk-btn small" type="button" data-download-file="'+escapeHtml(f.id)+'" aria-label="Download '+escapeHtml(f.file_name)+'">Download</button></li>').join("");
    const button=openAssetIds.has(asset.id)
      ? '<span class="mk-flag good">On sale</span>'
      : '<button class="mk-btn small primary" type="button" data-list-asset="'+escapeHtml(asset.id)+'">Sell this</button>';
    return '<article class="mk-item"><div class="mk-item-head"><div><h3>'+escapeHtml(asset.display_name)+'</h3><p class="mk-meta"><span>'+fileCountLabel(files.length)+'</span><span>added '+new Date(asset.created_at).toLocaleDateString()+'</span></p></div>'+button+'</div>'+(fileRows?'<ul>'+fileRows+'</ul>':'<p class="mk-meta">No files attached.</p>')+'</article>';
  }).join("");
  setCount("myAssetCount",state.assets.length);
  showEmpty("myAssetsEmpty",state.assets.length===0,"No files yet","Files you buy, swap for or upload show up here to download.",
    '<button class="mk-btn primary" type="button" data-go-browse>Browse files</button>');
}
async function loadOffers(user=state.user,generation=state.authGeneration) {
  if(!user) {
    if(generation===state.authGeneration){state.offers=[];renderOffers();}
    return;
  }
  const {data,error}=await supabase.from("marketplace_offers")
    .select("id,listing_id,proposer_id,recipient_id,offered_asset_id,listing_title,offered_asset_title,proposer_handle,recipient_handle,cash_offer_sb,message,status,created_at,updated_at")
    .or("proposer_id.eq."+user.id+",recipient_id.eq."+user.id)
    .order("created_at",{ascending:false}).limit(200);
  if(error) throw error;
  if(generation!==state.authGeneration||state.user?.id!==user.id)return;
  state.offers=data||[];
  renderOffers();
}
function offerCard(o) {
  const incoming=o.recipient_id===state.user?.id;
  const pending=o.status==="pending";
  const id=escapeHtml(o.id);
  const title="“"+escapeHtml(o.listing_title)+"”";
  const given=escapeHtml(o.offered_asset_title)+(Number(o.cash_offer_sb)>0?" and "+money(o.cash_offer_sb):"");
  const headline=incoming?"@"+escapeHtml(o.proposer_handle)+" wants your "+title:"You asked @"+escapeHtml(o.recipient_handle)+" for "+title;
  const actions=!pending ? "" : incoming
    ? '<p class="mk-note">Accepting swaps the files straight away. This can’t be undone.</p><div class="mk-actions"><button class="mk-btn" type="button" data-respond-offer="'+id+'" data-accept="false">Decline</button><button class="mk-btn primary" type="button" data-respond-offer="'+id+'" data-accept="true">Accept swap</button></div>'
    : '<div class="mk-actions"><button class="mk-btn" type="button" data-cancel-offer="'+id+'">Cancel offer</button></div>';
  return '<article class="mk-item"><div class="mk-item-head"><div><h3>'+headline+'</h3><p class="mk-meta"><span>'+new Date(o.created_at).toLocaleDateString()+'</span></p></div>'+
    '<span class="mk-flag '+(o.status==="accepted"?"good":pending?"warm":"")+'">'+escapeHtml(OFFER_STATUS[o.status]||o.status)+'</span></div>'+
    '<p class="mk-offer">'+(incoming?"In return you’d get":"In return you’re giving")+': <b>'+given+'</b></p>'+
    (o.message?'<p class="mk-message-text">'+escapeHtml(o.message)+'</p>':"")+actions+'</article>';
}
function renderOffers() {
  const section=(title,list)=>list.length?'<h2 class="mk-section">'+title+'</h2><div class="mk-list">'+list.map(offerCard).join("")+'</div>':"";
  const me=state.user?.id;
  const incoming=state.offers.filter(o=>o.recipient_id===me);
  $("offersGrid").innerHTML=section("Offers to you",incoming)+section("Offers you sent",state.offers.filter(o=>o.recipient_id!==me));
  setCount("offerCount",incoming.filter(o=>o.status==="pending").length);
  showEmpty("offersEmpty",state.offers.length===0,"No swap offers","To make one, open an item marked “Swaps OK” and press “Offer a swap”.",
    '<button class="mk-btn primary" type="button" data-go-browse>Browse files</button>');
}
async function refreshAccountData(user=state.user,generation=state.authGeneration) {
  if(!user){await loadProfile(null,generation);await loadMyData(null,generation);await loadOffers(null,generation);return;}
  const results=await Promise.allSettled([
    loadProfile(user,generation),
    loadMyData(user,generation),
    loadOffers(user,generation)
  ]);
  if(generation!==state.authGeneration||state.user?.id!==user.id)return;
  const failures=results.filter(x=>x.status==="rejected").map(x=>x.reason?.message||"An account panel could not be loaded.");
  if(failures.length)throw new Error(failures.join(" · "));
}
function openListing(listingId) {
  const listing=state.listings.find(x=>x.id===listingId)||state.myListings.find(x=>x.id===listingId);
  if(!listing) return;
  state.selectedListing=listing;
  const isOwner=Boolean(state.user)&&listing.seller_id===state.user.id;
  const canSwap=!isOwner&&Boolean(listing.allow_trade);
  const canBuy=!isOwner&&listing.status==="active";
  const image=safeImage(listing.image_url);
  const tags=(listing.tags||[]).join(", ");
  const actions=isOwner
    ? '<button class="mk-btn primary" id="dialogEditListing" type="button">Edit listing</button>'
    : (canSwap?'<button class="mk-btn'+(canBuy?"":" primary")+'" id="dialogOfferListing" type="button">Offer a swap</button>':'')+
      (canBuy?'<button class="mk-btn primary" id="dialogBuyListing" type="button">'+(state.user?"Buy for "+money(listing.price_sb):"Sign in to buy")+'</button>':'');
  $("listingDialogContent").innerHTML=
    (image?'<div class="mk-dialog-image"><img src="'+escapeHtml(image)+'" alt="'+escapeHtml(listing.image_alt||listing.title)+'"></div>':'')+
    '<h2>'+escapeHtml(listing.title)+'</h2>'+
    '<p class="mk-meta"><span>by @'+escapeHtml(listing.seller_handle)+'</span><span>'+fileCountLabel(listing.file_count)+'</span></p>'+
    '<p class="mk-dialog-desc">'+escapeHtml(listing.description)+'</p>'+
    '<dl class="mk-details"><div><dt>Price</dt><dd class="mk-price">'+money(listing.price_sb)+'</dd></div>'+
    '<div><dt>Category</dt><dd>'+escapeHtml(listing.category||"Other")+'</dd></div>'+
    (tags?'<div><dt>Tags</dt><dd>'+escapeHtml(tags)+'</dd></div>':'')+
    '<div><dt>Swaps</dt><dd>'+(listing.status==="offer_only"?"This item can only be swapped for":listing.allow_trade?"Seller accepts swap offers":"Not accepted")+'</dd></div></dl>'+
    '<div class="mk-actions">'+actions+'</div>';
  const edit=$("dialogEditListing");
  if(edit) edit.addEventListener("click",()=>{ $("listingDialog").close();openListingForm(listing,null); });
  const buy=$("dialogBuyListing");
  if(buy) buy.addEventListener("click",()=>{ $("listingDialog").close();beginPurchase(listing); });
  const offer=$("dialogOfferListing");
  if(offer) offer.addEventListener("click",()=>{ $("listingDialog").close();openOfferForm(listing); });
  $("listingDialog").showModal();
}
async function beginPurchase(listing) {
  if(!state.user) { window.location.href="../?auth=login"; return; }
  if(!state.profile) { toast("Your SB balance could not be loaded."); return; }
  state.purchaseKey=null;
  state.selectedListing=listing;
  $("purchaseListingTitle").textContent=listing.title+", sold by @"+listing.seller_handle;
  $("purchaseListingPrice").textContent=money(listing.price_sb);
  $("purchaseWalletBalance").textContent=money(state.profile.cash_balance);
  const enough=Number(state.profile.cash_balance)>=Number(listing.price_sb);
  $("purchaseBalanceAfter").textContent=enough?money(Number(state.profile.cash_balance)-Number(listing.price_sb)):"—";
  $("confirmMarketPurchase").disabled=!enough;
  $("confirmMarketPurchase").textContent=enough?"Confirm purchase":"Not enough SB";
  setMessage("purchaseMessage",enough?"":"You don’t have enough SB for this. Sell a file or earn more SB first.",!enough);
  $("purchaseDialog").showModal();
}
async function confirmPurchase() {
  if(!state.selectedListing||!state.user||state.loadingPurchase) return;
  if(!state.purchaseKey) {
    const keyName="smuscoin.market.purchase."+state.selectedListing.id;
    let key="";
    try{key=sessionStorage.getItem(keyName)||"";}catch{}
    if(!key) {
      if(!window.crypto?.randomUUID){setMessage("purchaseMessage","Your browser cannot create a safe purchase request.",true);return;}
      key=window.crypto.randomUUID();
      try{sessionStorage.setItem(keyName,key);}catch{}
    }
    state.purchaseKey={value:key,keyName};
  }
  const buyerId=state.user.id,generation=state.authGeneration;
  state.loadingPurchase=true;
  $("confirmMarketPurchase").disabled=true;
  $("confirmMarketPurchase").textContent="Processing…";
  setMessage("purchaseMessage","Paying and moving the files to you…");
  try {
    const {data,error}=await supabase.rpc("purchase_marketplace_listing",{
      p_listing_id:state.selectedListing.id,
      p_idempotency_key:state.purchaseKey.value
    });
    if(error) throw error;
    try{sessionStorage.removeItem(state.purchaseKey.keyName);}catch{}
    state.purchaseKey=null;
    $("purchaseDialog").close();
    toast(data?.already_processed?"You already bought this.":"Bought. Download it from My files.");
    setTab("myItems");
    try{
      if(state.user?.id===buyerId&&generation===state.authGeneration){
        await refreshAccountData(state.user,generation);
      }
      await loadListings(true);
    }catch(refreshError){
      toast("Purchase completed. Some account panels could not refresh; reload the page to sync them.");
      console.warn("Post-purchase refresh failed:",refreshError);
    }
  } catch(error) {
    setMessage("purchaseMessage",error.message||"Purchase failed.",true);
  } finally {
    state.loadingPurchase=false;
    $("confirmMarketPurchase").disabled=false;
    $("confirmMarketPurchase").textContent="Confirm purchase";
  }
}
function openOfferForm(listing) {
  if(!state.user){window.location.href="../?auth=login";return;}
  const assets=state.assets.filter(a=>a.id!==listing.asset_id&&state.assetFiles.some(f=>f.asset_id===a.id));
  $("offerListingTitle").textContent="You’re asking @"+listing.seller_handle+" for “"+listing.title+"”.";
  $("offerAssetSelect").innerHTML='<option value="">Choose one of your files</option>'+assets.map(a=>'<option value="'+escapeHtml(a.id)+'">'+escapeHtml(a.display_name)+'</option>').join("");
  $("offerCash").value="0";
  $("offerNote").value="";
  $("submitOfferButton").disabled=assets.length===0;
  setMessage("offerFormMessage",assets.length?"":"You need a file of your own to swap. Press “Sell a file” to upload one first.",!assets.length);
  state.selectedListing=listing;
  $("offerDialog").showModal();
}
async function submitOffer(event) {
  event.preventDefault();
  if(!state.user||!state.selectedListing||state.loadingOffer) return;
  const assetId=$("offerAssetSelect").value;
  const cash=Number($("offerCash").value);
  if(!assetId){setMessage("offerFormMessage","Choose one of your files.",true);return;}
  if(!Number.isFinite(cash)||cash<0){setMessage("offerFormMessage","Enter a valid additional SB amount.",true);return;}
  state.loadingOffer=true;
  $("submitOfferButton").disabled=true;
  $("submitOfferButton").textContent="Sending…";
  try {
    const {error}=await supabase.rpc("make_marketplace_offer",{
      p_listing_id:state.selectedListing.id,
      p_offered_asset_id:assetId,
      p_cash_offer_sb:cash,
      p_message:$("offerNote").value.trim()
    });
    if(error) throw error;
    $("offerDialog").close();
    toast("Offer sent.");
    try{await loadOffers(state.user,state.authGeneration);}
    catch(refreshError){toast("Offer sent. Refresh the page to update your offer list.");console.warn("Post-offer refresh failed:",refreshError);}
  } catch(error) {
    setMessage("offerFormMessage",error.message||"Could not send this offer.",true);
  } finally {
    state.loadingOffer=false;
    $("submitOfferButton").disabled=false;
    $("submitOfferButton").textContent="Send offer";
  }
}
async function respondOffer(offerId, accept) {
  const user=state.user,generation=state.authGeneration;
  if(!user)return;
  try {
    const {error}=await supabase.rpc("respond_marketplace_offer",{p_offer_id:offerId,p_accept:accept});
    if(error) throw error;
    toast(accept?"Swap done. Your new file is in My files.":"Offer declined.");
    try{
      if(state.user?.id===user.id&&generation===state.authGeneration)await refreshAccountData(user,generation);
      await loadListings(true);
    }catch(refreshError){toast("Done. Reload the page to see the update.");console.warn("Post-barter refresh failed:",refreshError);}
  } catch(error) { toast(error.message||"Could not respond to this offer."); }
}
async function cancelOffer(offerId) {
  try {
    const {error}=await supabase.rpc("cancel_marketplace_offer",{p_offer_id:offerId});
    if(error) throw error;
    toast("Offer cancelled.");
    try{await loadOffers(state.user,state.authGeneration);}
    catch(refreshError){toast("Offer cancelled. Reload to sync your offers.");console.warn("Post-cancellation refresh failed:",refreshError);}
  } catch(error){toast(error.message||"Could not cancel the offer.");}
}
function renderExistingFiles() {
  const files=state.formAssetId?state.assetFiles.filter(f=>f.asset_id===state.formAssetId):[];
  const onSale=state.myListings.some(listing=>listing.asset_id===state.formAssetId&&["active","offer_only"].includes(listing.status));
  const keepLast=onSale&&files.length===1;
  $("formFilesLabel").textContent=files.length?"Add more files (optional)":"Files to sell";
  $("existingFiles").innerHTML=files.length
    ? '<b>Files in this item</b><ul>'+files.map(f=>'<li><span>'+escapeHtml(f.file_name)+'<small>'+fileSize(f.size_bytes)+'</small></span><button class="mk-btn small" type="button" data-remove-file="'+escapeHtml(f.id)+'" aria-label="Remove '+escapeHtml(f.file_name)+'"'+(keepLast?' disabled':'')+'>Remove</button></li>').join("")+'</ul>'+
      (keepLast?'<small>An item on sale needs at least one file. Add another before removing this one.</small>':'')
    : "";
}
function openListingForm(listing=null,assetId=null) {
  if(!state.user){window.location.href="../?auth=login";return;}
  state.editingListing=listing;
  state.formAssetId=listing?.asset_id||assetId||null;
  $("listingForm").reset();
  $("formMore").open=false;
  $("listingFormTitle").textContent=listing?"Edit listing":"Sell a file";
  $("saveListingButton").textContent=listing?"Save changes":"Publish listing";
  if(listing) {
    $("formTitle").value=listing.title||"";
    $("formDescription").value=listing.description||"";
    $("formCategory").value=listing.category||"Other";
    $("formPrice").value=listing.price_sb;
    $("formTags").value=(listing.tags||[]).join(", ");
    $("formImageUrl").value=listing.image_url||"";
    $("formAllowTrade").checked=Boolean(listing.allow_trade);
  } else if(assetId) {
    const asset=state.assets.find(a=>a.id===assetId);
    $("formTitle").value=asset?.display_name||"";
    $("formCategory").value="Other";
    $("formPrice").value="50";
  }
  renderExistingFiles();
  setMessage("listingFormMessage","");
  $("listingFormDialog").showModal();
}
async function uploadFiles(assetId, files) {
  const uploaded=[];
  try {
    for(const file of files) {
      if(file.size<=0||file.size>52428800) throw new Error(file.name+" exceeds the 50 MB file limit.");
      const path=assetId+"/"+crypto.randomUUID()+"-"+safeFilename(file.name);
      const {error:uploadError}=await supabase.storage.from(FILE_BUCKET).upload(path,file,{
        contentType:file.type||"application/octet-stream",
        upsert:false
      });
      if(uploadError) throw uploadError;
      uploaded.push({asset_id:assetId,file_name:file.name,storage_path:path,content_type:file.type||"application/octet-stream",size_bytes:file.size});
    }
    if(uploaded.length) {
      const {error}=await supabase.from("marketplace_asset_files").insert(uploaded);
      if(error) throw error;
    }
    return uploaded.length;
  } catch(error) {
    if(uploaded.length) {
      await supabase.storage.from(FILE_BUCKET).remove(uploaded.map(x=>x.storage_path)).catch(()=>{});
    }
    throw error;
  }
}
async function uploadImage(assetId,file) {
  if(!file) return null;
  if(!file.type.startsWith("image/")) throw new Error("The listing image must be an image file.");
  if(file.size>10485760) throw new Error("Listing images must be 10 MB or smaller.");
  const path=state.user.id+"/"+assetId+"/"+crypto.randomUUID()+"-"+safeFilename(file.name);
  const {error}=await supabase.storage.from(IMAGE_BUCKET).upload(path,file,{contentType:file.type,upsert:false});
  if(error) throw error;
  return supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}
async function saveListing(event) {
  event.preventDefault();
  if(!state.user||state.loadingSave) return;
  const title=$("formTitle").value.trim();
  const description=$("formDescription").value.trim();
  const category=$("formCategory").value.trim()||"Other";
  const price=Number($("formPrice").value);
  if(title.length<1||!description){setMessage("listingFormMessage","Add a title and description.",true);return;}
  if(!Number.isFinite(price)||price<=0){setMessage("listingFormMessage","Enter a valid price in SB.",true);return;}
  const newFiles=[...$("formFiles").files];
  if(!state.formAssetId&&newFiles.length===0){setMessage("listingFormMessage","Choose at least one file to sell.",true);return;}
  state.loadingSave=true;
  $("saveListingButton").disabled=true;
  $("saveListingButton").textContent="Saving…";
  let assetId=state.formAssetId;
  try {
    if(!assetId) {
      const {data,error}=await supabase.from("marketplace_assets")
        .insert({owner_id:state.user.id,display_name:title})
        .select("id").single();
      if(error) throw error;
      assetId=data.id;
    }
    if(newFiles.length) await uploadFiles(assetId,newFiles);
    let imageUrl=$("formImageUrl").value.trim()||null;
    const imageFile=$("formImageFile").files[0];
    if(imageFile) imageUrl=await uploadImage(assetId,imageFile);
    if(imageUrl && !safeImage(imageUrl)) throw new Error("Use an HTTPS image URL or upload an image.");
    // A new item already has this name, so only rename an existing one that changed.
    const current=state.assets.find(a=>a.id===assetId);
    if(current && current.display_name!==title) {
      const {error:assetError}=await supabase.from("marketplace_assets")
        .update({display_name:title}).eq("id",assetId);
      // 42501: the rename permission is missing (see 20261213_marketplace_rename.sql).
      // The listing can still be saved under its new title.
      if(assetError?.code==="42501") console.warn("Item not renamed:",assetError.message);
      else if(assetError) throw assetError;
    }

    const tags=$("formTags").value.split(",").map(s=>s.trim()).filter(Boolean).slice(0,12);
    const payload={
      asset_id:assetId,
      seller_id:state.user.id,
      seller_handle:state.profile?.handle||"trader",
      title,description,category,tags,image_url:imageUrl,
      image_alt:title,
      price_sb:price,
      allow_trade:$("formAllowTrade").checked
    };
    if(state.editingListing) {
      const nextStatus=state.editingListing.status==="withdrawn"?"active":state.editingListing.status;
      const {error}=await supabase.from("marketplace_listings").update({...payload,status:nextStatus}).eq("id",state.editingListing.id);
      if(error) throw error;
    } else {
      const {error}=await supabase.from("marketplace_listings").insert({...payload,status:"active"});
      if(error) throw error;
    }
    $("listingFormDialog").close();
    toast(state.editingListing?"Changes saved.":"Listing published.");
    state.editingListing=null;state.formAssetId=null;
    setTab("myListings");
    try{await refreshAccountData(state.user,state.authGeneration);await loadListings(true);}
    catch(refreshError){toast("Listing saved. Some account panels could not refresh; reload to sync.");console.warn("Post-listing refresh failed:",refreshError);}
  } catch(error) {
    setMessage("listingFormMessage",error.message||"Could not save this listing.",true);
  } finally {
    state.loadingSave=false;
    $("saveListingButton").disabled=false;
    $("saveListingButton").textContent=state.editingListing?"Save changes":"Publish listing";
  }
}
async function removeAssetFile(fileId) {
  const file=state.assetFiles.find(x=>x.id===fileId);
  if(!file) return;
  const stillListed=state.myListings.some(listing=>listing.asset_id===file.asset_id&&["active","offer_only"].includes(listing.status));
  const attached=state.assetFiles.filter(item=>item.asset_id===file.asset_id);
  if(stillListed&&attached.length===1) {
    setMessage("listingFormMessage","Take this off sale before removing its last file.",true);
    return;
  }
  try {
    const {error}=await supabase.from("marketplace_asset_files").delete().eq("id",fileId);
    if(error) throw error;
    const {error:removeError}=await supabase.storage.from(FILE_BUCKET).remove([file.storage_path]);
    if(removeError) toast("File detached from the item, but storage cleanup failed. Contact the site maintainer.");
    else setMessage("listingFormMessage","File removed.");
    await refreshAccountData(state.user,state.authGeneration);
    renderExistingFiles();
  } catch(error) {
    setMessage("listingFormMessage",error.message||"Could not remove this file. Take the listing off sale before removing its last file.",true);
  }
}
async function toggleListing(listingId,nextStatus) {
  const listing=state.myListings.find(x=>x.id===listingId);
  if(!listing) return;
  try {
    const {data,error}=await supabase.from("marketplace_listings").update({status:nextStatus}).eq("id",listingId).select("id,status").maybeSingle();
    if(error) throw error;
    if(!data)throw new Error("The listing was not changed. It may have been sold, or the database access policy rejected the update.");
    toast(nextStatus==="withdrawn"?"Taken off sale.":"Back on sale.");
    try{await refreshAccountData(state.user,state.authGeneration);await loadListings(true);}
    catch(refreshError){toast("Listing updated. Reload the page to sync the remaining panels.");console.warn("Post-listing status refresh failed:",refreshError);}
  } catch(error) { toast(error.message||"Could not update this listing."); }
}
async function downloadAssetFile(fileId) {
  const file=state.assetFiles.find(x=>x.id===fileId);
  if(!file) return;
  try {
    const {data,error}=await supabase.storage.from(FILE_BUCKET)
      .createSignedUrl(file.storage_path,SIGNED_URL_SECONDS,{download:true});
    if(error) throw error;
    if(!data?.signedUrl) throw new Error("Could not create a download link.");
    window.location.assign(data.signedUrl);
  } catch(error) { toast(error.message||"Could not download this file."); }
}
function bindEvents() {
  const tabs=[...document.querySelectorAll("[data-tab]")];
  tabs.forEach((btn,i)=>{
    btn.addEventListener("click",()=>setTab(btn.dataset.tab));
    btn.addEventListener("keydown",event=>{
      const step=event.key==="ArrowRight"?1:event.key==="ArrowLeft"?-1:0;
      if(!step) return;
      event.preventDefault();
      const next=tabs[(i+step+tabs.length)%tabs.length];
      next.focus();setTab(next.dataset.tab);
    });
  });
  document.querySelector(".marketplace-page").addEventListener("click",event=>{
    if(event.target.closest("[data-new-listing]")) openListingForm();
    if(event.target.closest("[data-go-browse]")){setTab("browse");$("tab-browse").focus();}
  });
  $("howButton").addEventListener("click",()=>{
    const hidden=$("howItWorks").classList.toggle("hidden");
    $("howButton").setAttribute("aria-expanded",String(!hidden));
    $("howButton").textContent=hidden?"How it works":"Hide how it works";
  });
  $("clearFilters").addEventListener("click",()=>{$("listingSearch").value="";$("listingCategory").value="";loadListings(true);});
  // A bad value inside "More options" must be visible for the browser to point at it.
  $("listingForm").addEventListener("invalid",event=>{if($("formMore").contains(event.target))$("formMore").open=true;},true);
  $("createListingButton").addEventListener("click",()=>openListingForm());
  $("listingSearch").addEventListener("input",debounce(()=>loadListings(true),250));
  $("listingCategory").addEventListener("change",()=>loadListings(true));
  $("listingSort").addEventListener("change",()=>loadListings(true));
  $("loadMoreListings").addEventListener("click",()=>loadListings(false));
  $("listingGrid").addEventListener("click",event=>{
    const button=event.target.closest("[data-open-listing]");
    if(button) openListing(button.dataset.openListing);
  });
  $("myListingsGrid").addEventListener("click",event=>{
    const edit=event.target.closest("[data-edit-listing]");
    const toggle=event.target.closest("[data-toggle-listing]");
    if(edit) openListingForm(state.myListings.find(x=>x.id===edit.dataset.editListing));
    if(toggle) toggleListing(toggle.dataset.toggleListing,toggle.dataset.nextStatus);
  });
  $("myAssetsGrid").addEventListener("click",event=>{
    const list=event.target.closest("[data-list-asset]");
    const download=event.target.closest("[data-download-file]");
    if(list) openListingForm(null,list.dataset.listAsset);
    if(download) downloadAssetFile(download.dataset.downloadFile);
  });
  $("offersGrid").addEventListener("click",event=>{
    const respond=event.target.closest("[data-respond-offer]");
    const cancel=event.target.closest("[data-cancel-offer]");
    if(respond) respondOffer(respond.dataset.respondOffer,respond.dataset.accept==="true");
    if(cancel) cancelOffer(cancel.dataset.cancelOffer);
  });
  $("listingForm").addEventListener("submit",saveListing);
  $("existingFiles").addEventListener("click",event=>{
    const button=event.target.closest("[data-remove-file]");
    if(button) removeAssetFile(button.dataset.removeFile);
  });
  $("offerForm").addEventListener("submit",submitOffer);
  $("confirmMarketPurchase").addEventListener("click",confirmPurchase);
  $("cancelPurchaseButton").addEventListener("click",()=>$("purchaseDialog").close());
  $("marketSignOutButton").addEventListener("click",async()=>{
    $("marketSignOutButton").disabled=true;
    try{const {error}=await supabase.auth.signOut();if(error)throw error;toast("Signed out.");}
    catch(error){toast("Could not sign out: "+(error.message||"Unknown error"));}
    finally{$("marketSignOutButton").disabled=false;}
  });
}
function debounce(fn,delay){let timer;return(...args)=>{clearTimeout(timer);timer=setTimeout(()=>fn(...args),delay);};}
async function handleSession(session) {
  const user=session?.user||null;
  const changed=state.user?.id!==user?.id;
  if(changed){
    state.authGeneration++;
    state.profile=null;state.myListings=[];state.assets=[];state.assetFiles=[];state.offers=[];
    updateAccount();renderMyListings();renderAssets();renderOffers();
  } else if(!user) {
    updateAccount();renderMyListings();renderAssets();renderOffers();
    setStatus("Browse only","");
    return;
  } else if(state.profile) {
    setStatus("Connected","connected");
    updateAccount();
    return;
  }
  state.user=user;
  const generation=state.authGeneration;
  setMessage("accountMessage","");
  if(changed){updateAccount();if(state.listings.length)renderListings();renderMyListings();renderAssets();renderOffers();}
  try {
    if(user) await refreshAccountData(user,generation);
    else {state.profile=null;updateAccount();renderMyListings();renderAssets();renderOffers();}
    if(generation!==state.authGeneration)return;
    setStatus(user?"Connected":"Browse only",user?"connected":"");
    if(user)setMessage("browseMessage","");
  } catch(error) {
    if(generation!==state.authGeneration)return;
    if(user&&!state.profile)updateAccount();
    setStatus(user?"Account issue":"Browse only",user?"error":"");
    // A missing table is already explained by the setup notice on Browse.
    if(!isMissingMarketplaceTable(error))setMessage("accountMessage",error.message||"Could not load your account.",true);
  }
}
async function init() {
  bindEvents();
  if(!supabase){$("browseLoading").classList.add("hidden");setStatus("Backend unavailable","error");setMessage("browseMessage","Supabase is not configured. Check supabase-config.js.",true);return;}
  setStatus("Connecting");
  try {
    supabase.auth.onAuthStateChange((_event,session)=>queueMicrotask(()=>handleSession(session)));
    const {data,error}=await supabase.auth.getSession();
    if(error) throw error;
    await handleSession(data.session);
    await loadListings(true);
  } catch(error) {
    $("browseLoading").classList.add("hidden");setStatus("Connection error","error");setMessage("browseMessage",error.message||"Could not connect.",true);
  }
}
init();
