import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.SMUS_SUPABASE_CONFIG || {};
let supabase = null;
try {
  if (!config.url || !config.anonKey) throw new Error("Supabase has not been configured.");
  const projectUrl = new URL(config.url);
  if (projectUrl.protocol !== "https:") throw new Error("The Supabase URL must use HTTPS.");
  supabase = createClient(config.url, config.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
} catch (error) {
  console.error("Marketplace setup:", error);
}

const $ = id => document.getElementById(id);
const PAGE_SIZE = 24;
const SIGNED_URL_SECONDS = 300;
const FILE_BUCKET = "smuscoin-marketplace-files";
const IMAGE_BUCKET = "smuscoin-marketplace-images";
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
  purchaseKey: null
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
  $("marketAccountHandle").textContent = state.profile?.handle || "Account";
  $("marketAccountInitial").textContent = (state.profile?.handle || "?").slice(0,1).toUpperCase();
  $("marketWallet").textContent = state.profile ? money(state.profile.cash_balance) : (signedIn ? "—" : "Sign in");
  $("createListingButton").disabled = !signedIn;
}
async function loadProfile() {
  if (!state.user) { state.profile = null; updateAccount(); return; }
  const {data,error} = await supabase.from("profiles").select("id,handle,cash_balance").eq("id",state.user.id).maybeSingle();
  if (error) throw error;
  state.profile = data;
  updateAccount();
}
function setTab(tab) {
  state.activeTab = tab;
  const names = ["browse","myListings","myItems","offers"];
  names.forEach(name => {
    const btn = document.querySelector('[data-tab="' + name + '"]');
    const panel = $(name === "browse" ? "browsePanel" : name === "myListings" ? "myListingsPanel" : name === "myItems" ? "myItemsPanel" : "offersPanel");
    btn.classList.toggle("active",name===tab);
    btn.setAttribute("aria-selected",String(name===tab));
    panel.classList.toggle("hidden",name!==tab);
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
  if (!supabase || state.loadingListings) return;
  if (reset) { state.offset=0; state.listings=[]; }
  state.loadingListings=true;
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
    query=querySort(query).range(state.offset,state.offset+PAGE_SIZE-1);
    const {data,error,count}=await query;
    if(error) throw error;
    state.listings.push(...(data||[]));
    state.offset+=(data||[]).length;
    state.total=count||0;
    renderListings();
    populateCategories();
    $("loadMoreListings").classList.toggle("hidden",state.offset>=state.total || state.total===0);
    $("loadMoreListings").disabled=false;
    $("loadMoreListings").textContent="Load more";
  } catch(error) {
    setMessage("browseMessage",error.message||"Could not load the marketplace.",true);
    $("browseEmpty").classList.remove("hidden");
  } finally { state.loadingListings=false; }
}
function populateCategories() {
  const select=$("listingCategory"), current=select.value;
  const categories=[...new Set(state.listings.map(x=>x.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  select.innerHTML='<option value="">All categories</option>'+categories.map(c=>'<option value="'+escapeHtml(c)+'">'+escapeHtml(c)+'</option>').join("");
  select.value=categories.includes(current)?current:"";
}
function imageMarkup(listing) {
  const image=safeImage(listing.image_url);
  return image
    ? '<div class="market-listing-image"><img loading="lazy" src="'+escapeHtml(image)+'" alt="'+escapeHtml(listing.image_alt||listing.title)+'"></div>'
    : '<div class="market-listing-image"><div class="market-listing-image-placeholder">DIGITAL ITEM</div></div>';
}
function listingCard(listing, owner=false) {
  const status=listing.status;
  const statusLabel=status==="offer_only"?"OFFERS ONLY":status.toUpperCase();
  const action=owner
    ? (["active","offer_only"].includes(status)
      ? '<button class="button button-quiet" type="button" data-edit-listing="'+escapeHtml(listing.id)+'">Edit</button><button class="button button-quiet" type="button" data-toggle-listing="'+escapeHtml(listing.id)+'" data-next-status="withdrawn">Withdraw</button>'
      : status==="withdrawn"
        ? '<button class="button button-trade" type="button" data-toggle-listing="'+escapeHtml(listing.id)+'" data-next-status="active">Relist</button>'
        : '<span class="market-status">'+escapeHtml(statusLabel)+'</span>')
    : '<button class="button button-trade" type="button" data-open-listing="'+escapeHtml(listing.id)+'">View item</button>';
  return '<article class="market-listing-card">'+imageMarkup(listing)+'<div class="market-listing-body">'+
    '<div class="market-listing-category">'+escapeHtml(listing.category||"Other")+'</div>'+
    '<h3>'+escapeHtml(listing.title)+'</h3>'+
    '<p class="market-listing-desc">'+escapeHtml(listing.description||"Digital file listing.")+'</p>'+
    '<div class="market-listing-meta"><span>@'+escapeHtml(listing.seller_handle)+'</span><span>'+Number(listing.file_count||0)+' '+(Number(listing.file_count||0)===1?"FILE":"FILES")+'</span></div>'+
    '<div class="market-listing-bottom"><b class="market-listing-price">'+money(listing.price_sb)+'</b><div class="market-card-actions">'+action+'</div></div>'+
    '</div></article>';
}
function renderListings() {
  $("listingGrid").innerHTML=state.listings.map(x=>listingCard(x,false)).join("");
  $("browseEmpty").classList.toggle("hidden",state.listings.length>0);
}
async function loadMyData() {
  if(!state.user) {
    state.myListings=[];state.assets=[];state.assetFiles=[];
    $("myListingCount").textContent="0";$("myAssetCount").textContent="0";
    return;
  }
  const [listingsResult,assetsResult]=await Promise.all([
    supabase.from("marketplace_listings").select("*").eq("seller_id",state.user.id).order("created_at",{ascending:false}).limit(200),
    supabase.from("marketplace_assets").select("id,display_name,created_at").eq("owner_id",state.user.id).order("created_at",{ascending:false}).limit(200)
  ]);
  if(listingsResult.error) throw listingsResult.error;
  if(assetsResult.error) throw assetsResult.error;
  state.myListings=listingsResult.data||[];
  state.assets=assetsResult.data||[];
  if(state.assets.length) {
    const {data,error}=await supabase.from("marketplace_asset_files")
      .select("id,asset_id,file_name,storage_path,content_type,size_bytes,created_at")
      .in("asset_id",state.assets.map(x=>x.id)).order("created_at",{ascending:true});
    if(error) throw error;
    state.assetFiles=data||[];
  } else state.assetFiles=[];
  $("myListingCount").textContent=String(state.myListings.filter(x=>["active","offer_only"].includes(x.status)).length);
  $("myAssetCount").textContent=String(state.assets.length);
  renderMyListings();renderAssets();
}
function renderMyListings() {
  $("myListingsGrid").innerHTML=state.myListings.map(x=>listingCard(x,true)).join("");
  $("myListingsEmpty").classList.toggle("hidden",state.myListings.length>0);
}
function renderAssets() {
  const openAssetIds=new Set(state.myListings.filter(x=>["active","offer_only"].includes(x.status)).map(x=>x.asset_id));
  $("myAssetsGrid").innerHTML=state.assets.map(asset=>{
    const files=state.assetFiles.filter(f=>f.asset_id===asset.id);
    const fileRows=files.map(f=>'<div class="owned-file-row"><span>'+escapeHtml(f.file_name)+'</span><button type="button" data-download-file="'+escapeHtml(f.id)+'">Download</button></div>').join("");
    const button=openAssetIds.has(asset.id)
      ? '<span class="market-status">Already listed</span>'
      : '<button type="button" data-list-asset="'+escapeHtml(asset.id)+'">Create listing</button>';
    return '<article class="owned-asset-card"><div class="owned-asset-top"><div><h3>'+escapeHtml(asset.display_name)+'</h3><small>'+files.length+' digital '+(files.length===1?"file":"files")+' · Added '+new Date(asset.created_at).toLocaleDateString()+'</small></div>'+button+'</div><div class="owned-asset-files">'+(fileRows||'<small>No files attached.</small>')+'</div></article>';
  }).join("");
  $("myAssetsEmpty").classList.toggle("hidden",state.assets.length>0);
}
async function loadOffers() {
  if(!state.user) { state.offers=[]; renderOffers(); return; }
  const {data,error}=await supabase.from("marketplace_offers")
    .select("id,listing_id,proposer_id,recipient_id,offered_asset_id,listing_title,offered_asset_title,proposer_handle,recipient_handle,cash_offer_sb,message,status,created_at,updated_at")
    .or("proposer_id.eq."+state.user.id+",recipient_id.eq."+state.user.id)
    .order("created_at",{ascending:false}).limit(200);
  if(error) throw error;
  state.offers=data||[];
  $("offerCount").textContent=String(state.offers.filter(o=>o.recipient_id===state.user.id&&o.status==="pending").length);
  renderOffers();
}
function renderOffers() {
  const cards=state.offers.map(o=>{
    const incoming=o.recipient_id===state.user?.id;
    const statusClass=o.status==="accepted"?"positive":o.status==="pending"?"pending":"";
    const actions=o.status==="pending" && incoming
      ? '<button type="button" data-respond-offer="'+escapeHtml(o.id)+'" data-accept="true">Accept</button><button type="button" data-respond-offer="'+escapeHtml(o.id)+'" data-accept="false">Decline</button>'
      : o.status==="pending" && !incoming
        ? '<button type="button" data-cancel-offer="'+escapeHtml(o.id)+'">Cancel offer</button>'
        : "";
    return '<article class="offer-card"><div class="offer-card-head"><div><h3>'+escapeHtml(incoming?"Offer received":"Offer sent")+' · '+escapeHtml(o.listing_title)+'</h3><small>'+escapeHtml(incoming?"From":"To")+' '+(incoming?"@"+escapeHtml(o.proposer_handle):"@"+escapeHtml(o.recipient_handle))+' · '+new Date(o.created_at).toLocaleString()+'</small></div><span class="market-status '+statusClass+'">'+escapeHtml(o.status.toUpperCase())+'</span></div><p class="offer-description">Offered: <b>'+escapeHtml(o.offered_asset_title)+'</b>'+(Number(o.cash_offer_sb)>0?' + '+money(o.cash_offer_sb):'')+'</p>'+(o.message?'<p class="offer-message">'+escapeHtml(o.message)+'</p>':'')+'<div class="offer-actions">'+actions+'</div></article>';
  }).join("");
  $("offersGrid").innerHTML=cards;
  $("offersEmpty").classList.toggle("hidden",state.offers.length>0);
}
async function refreshAccountData() {
  await loadProfile();
  await loadMyData();
  await loadOffers();
}
async function openListing(listingId) {
  const listing=state.listings.find(x=>x.id===listingId)||state.myListings.find(x=>x.id===listingId);
  if(!listing) return;
  state.selectedListing=listing;
  const isOwner=listing.seller_id===state.user?.id;
  const isTradeable=listing.allow_trade&&listing.status!=="offer_only" ? true : listing.allow_trade;
  const statusText=listing.status==="offer_only"?"Offers only":"Available to buy";
  $("listingDialogContent").innerHTML=
    '<div class="listing-dialog-image">'+(safeImage(listing.image_url)?'<img src="'+escapeHtml(safeImage(listing.image_url))+'" alt="'+escapeHtml(listing.image_alt||listing.title)+'">':'<div class="market-listing-image-placeholder">DIGITAL ITEM</div>')+'</div>'+
    '<div class="market-listing-category">'+escapeHtml(listing.category)+'</div>'+
    '<h2>'+escapeHtml(listing.title)+'</h2>'+
    '<p class="listing-dialog-description">'+escapeHtml(listing.description)+'</p>'+
    '<div class="listing-dialog-details"><span>Seller</span><b>@'+escapeHtml(listing.seller_handle)+'</b><span>Files included</span><b>'+Number(listing.file_count)+' files</b><span>Listing status</span><b>'+escapeHtml(statusText)+'</b><span>Tags</span><b>'+escapeHtml((listing.tags||[]).join(", ")||"—")+'</b></div>'+
    '<div class="listing-dialog-footer"><b>'+money(listing.price_sb)+'</b><div>'+(isOwner?'<button class="button button-quiet" id="dialogEditListing" type="button">Edit listing</button>':(listing.status==="active"?'<button class="button button-trade" id="dialogBuyListing" type="button">Buy with SB</button>':''))+
    (!isOwner&&isTradeable?'<button class="button button-quiet" id="dialogOfferListing" type="button">Make barter offer</button>':'')+'</div></div>';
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
  state.selectedListing=listing;
  $("purchaseListingTitle").textContent=listing.title;
  $("purchaseListingPrice").textContent=money(listing.price_sb);
  $("purchaseWalletBalance").textContent=money(state.profile.cash_balance);
  $("purchaseBalanceAfter").textContent=money(Number(state.profile.cash_balance)-Number(listing.price_sb));
  const enough=Number(state.profile.cash_balance)>=Number(listing.price_sb);
  $("confirmMarketPurchase").disabled=!enough;
  $("confirmMarketPurchase").textContent=enough?"Confirm purchase":"Not enough SB";
  setMessage("purchaseMessage",enough?"":"You do not have enough SMUS Bucks for this listing.",!enough);
  $("purchaseDialog").showModal();
}
async function confirmPurchase() {
  if(!state.selectedListing||!state.user||state.loadingPurchase) return;
  if(!state.purchaseKey) {
    const keyName="smuscoin.market.purchase."+state.selectedListing.id;
    let key="";
    try{key=sessionStorage.getItem(keyName)||"";}catch{}
    if(!key) {
      if(!crypto.randomUUID){setMessage("purchaseMessage","Your browser cannot create a safe purchase request.",true);return;}
      key=crypto.randomUUID();
      try{sessionStorage.setItem(keyName,key);}catch{}
    }
    state.purchaseKey={value:key,keyName};
  }
  state.loadingPurchase=true;
  $("confirmMarketPurchase").disabled=true;
  $("confirmMarketPurchase").textContent="Processing…";
  setMessage("purchaseMessage","Completing the SB transfer and changing ownership…");
  try {
    const {data,error}=await supabase.rpc("purchase_marketplace_listing",{
      p_listing_id:state.selectedListing.id,
      p_idempotency_key:state.purchaseKey.value
    });
    if(error) throw error;
    try{sessionStorage.removeItem(state.purchaseKey.keyName);}catch{}
    state.purchaseKey=null;
    $("purchaseDialog").close();
    toast(data?.already_processed?"Purchase already recorded.":"Digital item purchased.");
    await refreshAccountData();
    await loadListings(true);
    setTab("myItems");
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
  $("offerListingTitle").textContent="Offering an item for: "+listing.title;
  $("offerAssetSelect").innerHTML='<option value="">Choose an item you own</option>'+assets.map(a=>'<option value="'+escapeHtml(a.id)+'">'+escapeHtml(a.display_name)+'</option>').join("");
  $("offerCash").value="0";
  $("offerNote").value="";
  $("submitOfferButton").disabled=assets.length===0;
  setMessage("offerFormMessage",assets.length?"":"You need to own another digital item before you can make a barter offer.",!assets.length);
  state.selectedListing=listing;
  $("offerDialog").showModal();
}
async function submitOffer(event) {
  event.preventDefault();
  if(!state.user||!state.selectedListing||state.loadingOffer) return;
  const assetId=$("offerAssetSelect").value;
  const cash=Number($("offerCash").value);
  if(!assetId){setMessage("offerFormMessage","Choose one of your digital items.",true);return;}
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
    toast("Barter offer sent.");
    await loadOffers();
  } catch(error) {
    setMessage("offerFormMessage",error.message||"Could not send this offer.",true);
  } finally {
    state.loadingOffer=false;
    $("submitOfferButton").disabled=false;
    $("submitOfferButton").textContent="Send offer";
  }
}
async function respondOffer(offerId, accept) {
  try {
    const {error}=await supabase.rpc("respond_marketplace_offer",{p_offer_id:offerId,p_accept:accept});
    if(error) throw error;
    toast(accept?"Barter completed. Digital ownership transferred.":"Offer declined.");
    await refreshAccountData();
    await loadListings(true);
  } catch(error) { toast(error.message||"Could not respond to this offer."); }
}
async function cancelOffer(offerId) {
  try {
    const {error}=await supabase.rpc("cancel_marketplace_offer",{p_offer_id:offerId});
    if(error) throw error;
    toast("Offer cancelled.");await loadOffers();
  } catch(error){toast(error.message||"Could not cancel the offer.");}
}
function openListingForm(listing=null,assetId=null) {
  if(!state.user){window.location.href="../?auth=login";return;}
  state.editingListing=listing;
  state.formAssetId=listing?.asset_id||assetId||null;
  $("listingForm").reset();
  $("existingFiles").innerHTML="";
  $("listingFormTitle").textContent=listing?"Edit listing":"Create a listing";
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
  if(state.formAssetId) {
    const files=state.assetFiles.filter(f=>f.asset_id===state.formAssetId);
    const openListing=state.myListings.find(listing=>listing.asset_id===state.formAssetId&&["active","offer_only"].includes(listing.status));
    $("existingFiles").innerHTML=files.length
      ? '<b>Attached files</b>'+files.map(f=>{
          const blockLast=openListing&&files.length===1;
          return '<div class="existing-file-row"><span>'+escapeHtml(f.file_name)+' · '+(f.size_bytes/1024/1024).toFixed(2)+' MB</span><button type="button" data-remove-file="'+escapeHtml(f.id)+'" '+(blockLast?'disabled title="Withdraw the listing before removing its last file."':'')+'>Remove</button></div>';
        }).join("")
      : '<small>No files attached yet. Upload at least one before publishing.</small>';
  } else {
    $("existingFiles").innerHTML="<small>Upload one or more files to create this digital item.</small>";
  }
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
  if(!state.formAssetId&&newFiles.length===0){setMessage("listingFormMessage","A listing must include at least one digital file.",true);return;}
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
    const {error:assetError}=await supabase.from("marketplace_assets")
      .update({display_name:title}).eq("id",assetId);
    if(assetError) throw assetError;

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
    toast(state.editingListing?"Listing updated.":"Your digital item is now listed.");
    state.editingListing=null;state.formAssetId=null;
    await refreshAccountData();await loadListings(true);
    setTab("myListings");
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
    setMessage("listingFormMessage","Withdraw this listing before removing its last digital file.",true);
    return;
  }
  try {
    const {error:removeError}=await supabase.storage.from(FILE_BUCKET).remove([file.storage_path]);
    if(removeError) throw removeError;
    const {error}=await supabase.from("marketplace_asset_files").delete().eq("id",fileId);
    if(error) throw error;
    toast("File removed.");
    await refreshAccountData();
    if(state.formAssetId) openListingForm(state.editingListing,state.formAssetId);
  } catch(error) {
    setMessage("listingFormMessage",error.message||"Could not remove this file. Withdraw the listing before removing its last file.",true);
  }
}
async function toggleListing(listingId,nextStatus) {
  const listing=state.myListings.find(x=>x.id===listingId);
  if(!listing) return;
  try {
    const {error}=await supabase.from("marketplace_listings").update({status:nextStatus}).eq("id",listingId);
    if(error) throw error;
    toast(nextStatus==="withdrawn"?"Listing withdrawn.":"Listing is live again.");
    await refreshAccountData();await loadListings(true);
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
  document.querySelectorAll("[data-tab]").forEach(btn=>btn.addEventListener("click",()=>setTab(btn.dataset.tab)));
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
    const {error}=await supabase.auth.signOut();
    if(error) toast(error.message); else toast("Signed out.");
  });
}
function debounce(fn,delay){let timer;return(...args)=>{clearTimeout(timer);timer=setTimeout(()=>fn(...args),delay);};}
async function handleSession(session) {
  const user=session?.user||null;
  const changed=state.user?.id!==user?.id;
  state.user=user;
  if(changed){state.profile=null;state.myListings=[];state.assets=[];state.assetFiles=[];state.offers=[];}
  try {
    await loadProfile();
    if(user) await refreshAccountData();
    else {renderMyListings();renderAssets();renderOffers();}
    setStatus(user?"Connected":"Browse only",user?"connected":"");
  } catch(error) {
    state.profile=null;updateAccount();
    setStatus(user?"Account issue":"Browse only",user?"error":"");
    setMessage("browseMessage",error.message||"Could not load your account.",true);
  }
}
async function init() {
  bindEvents();
  if(!supabase){setStatus("Backend unavailable","error");setMessage("browseMessage","Supabase is not configured. Check supabase-config.js.",true);return;}
  setStatus("Connecting");
  try {
    const {data,error}=await supabase.auth.getSession();
    if(error) throw error;
    await handleSession(data.session);
    supabase.auth.onAuthStateChange((_event,session)=>queueMicrotask(()=>handleSession(session)));
    await loadListings(true);
  } catch(error) {
    setStatus("Connection error","error");setMessage("browseMessage",error.message||"Could not connect.",true);
  }
}
init();
