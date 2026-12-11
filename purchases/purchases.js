import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.SMUS_SUPABASE_CONFIG || {};
const configured = Boolean(config.url && config.anonKey);
let supabase = null;
let clientError = null;
try {
  if (!configured) throw new Error("Supabase has not been configured for this site.");
  const parsedUrl = new URL(config.url);
  if (parsedUrl.protocol !== "https:") throw new Error("The Supabase project URL must use HTTPS.");
  supabase = createClient(config.url, config.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
} catch (error) {
  clientError = error;
}

const $ = id => document.getElementById(id);
const PAGE_SIZE = 24;
const SIGNED_URL_SECONDS = 300;
const PRODUCT_COLUMNS = [
  "id", "slug", "name", "short_description", "description", "category", "tags",
  "image_url", "image_alt", "gallery_images", "price_sb", "popularity_score",
  "buyer_count", "is_featured", "sort_order", "allow_repeat_purchase",
  "published_at", "created_at"
].join(",");

const state = {
  user: null,
  profile: null,
  products: [],
  categories: [],
  purchases: [],
  deliverables: [],
  selectedProduct: null,
  offset: 0,
  total: 0,
  loadingProducts: false,
  loadingPurchase: false,
  currentView: "discover",
  requestKeys: new Map()
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function sb(value, decimals = 2) {
  return "SB " + Number(value || 0).toLocaleString("en-CA", {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals
  });
}

function status(message, kind = "") {
  const el = $("storeConnectionStatus");
  el.className = "connection-status " + kind;
  el.innerHTML = "<span></span> " + escapeHtml(message);
}

function setMessage(id, message, isError = false) {
  const el = $(id);
  el.textContent = message || "";
  el.classList.toggle("error", Boolean(isError));
}

function showToast(message) {
  const toast = $("storeToast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function safeImageUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(String(value), window.location.origin);
    if (url.protocol !== "https:" && url.origin !== window.location.origin) return "";
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.href;
  } catch {
    return "";
  }
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function setAccountUi() {
  const signedIn = Boolean(state.user);
  $("storeSignInButton").classList.toggle("hidden", signedIn);
  $("storeSignOutButton").classList.toggle("hidden", !signedIn);
  $("storeAccountButton").classList.toggle("hidden", !signedIn);
  $("storeAccountHandle").textContent = state.profile?.handle || state.user?.email?.split("@")[0] || "Account";
  $("storeAccountInitial").textContent = ($("storeAccountHandle").textContent || "?").slice(0, 1).toUpperCase();
  $("storeWalletBalance").textContent = state.profile ? sb(state.profile.cash_balance) : (signedIn ? "—" : "Sign in");
  $("storeWalletLabel").textContent = state.profile
    ? "Available SMUS Bucks"
    : signedIn ? "Your account balance could not be loaded" : "Sign in to view your balance";
}

async function loadProfile() {
  if (!state.user) {
    state.profile = null;
    setAccountUi();
    return;
  }
  const { data, error } = await supabase
    .from("profiles")
    .select("id,handle,cash_balance")
    .eq("id", state.user.id)
    .maybeSingle();
  if (error) throw error;
  state.profile = data;
  setAccountUi();
}

function renderEmptyState(message) {
  $("catalogEmpty").classList.remove("hidden");
  $("productGrid").innerHTML = "";
  if (message) {
    $("catalogEmpty").querySelector("h3").textContent = message.title;
    $("catalogEmpty").querySelector("p").textContent = message.body;
  } else {
    $("catalogEmpty").querySelector("h3").textContent = "No products listed yet.";
    $("catalogEmpty").querySelector("p").textContent = "The storefront is ready. Digital products will appear here when they are added to the catalogue.";
  }
}

function selectedSort() {
  switch ($("sortFilter").value) {
    case "popular": return [["popularity_score", false], ["buyer_count", false], ["published_at", false]];
    case "newest": return [["published_at", false], ["created_at", false]];
    case "price_asc": return [["price_sb", true], ["name", true]];
    case "price_desc": return [["price_sb", false], ["name", true]];
    default: return [["is_featured", false], ["sort_order", true], ["popularity_score", false], ["buyer_count", false]];
  }
}

function sanitizeSearch(value) {
  return String(value || "").replace(/[^A-Za-z0-9_-]/g, " ").replace(/ +/g, " ").trim().slice(0, 80);
}

async function loadProducts(reset = false) {
  if (!supabase || state.loadingProducts) return;
  if (reset) {
    state.offset = 0;
    state.products = [];
  }
  state.loadingProducts = true;
  $("loadMoreButton").disabled = true;
  $("loadMoreButton").textContent = "Loading…";
  setMessage("catalogMessage", "");

  try {
    let query = supabase.from("products").select(PRODUCT_COLUMNS, { count: "exact" }).eq("status", "published");
    const search = sanitizeSearch($("productSearch").value);
    const category = $("categoryFilter").value;
    if (search) query = query.or(`name.ilike.%${search}%,short_description.ilike.%${search}%,description.ilike.%${search}%`);
    if (category) query = query.eq("category", category);
    for (const [column, ascending] of selectedSort()) query = query.order(column, { ascending });
    const { data, error, count } = await query.range(state.offset, state.offset + PAGE_SIZE - 1);
    if (error) throw error;
    state.products.push(...(data || []));
    state.total = count ?? state.products.length;
    state.offset += (data || []).length;
    populateCategories();
    renderProducts();
    $("catalogCount").textContent = state.total === 1 ? "1 LISTING" : state.total.toLocaleString("en-CA") + " LISTINGS";
    $("loadMoreButton").classList.toggle("hidden", state.offset >= state.total || !state.total);
    $("loadMoreButton").disabled = false;
    $("loadMoreButton").textContent = "Load more";
  } catch (error) {
    renderEmptyState({
      title: "The catalogue is not connected yet.",
      body: "The storefront page is ready, but its Supabase purchases migration must be applied before products can load."
    });
    $("catalogCount").textContent = "CATALOGUE UNAVAILABLE";
    setMessage("catalogMessage", error.message || "Could not load the catalogue.", true);
    $("loadMoreButton").classList.add("hidden");
  } finally {
    state.loadingProducts = false;
  }
}

function populateCategories() {
  const select = $("categoryFilter");
  const current = select.value;
  const categories = [...new Set([
    ...state.categories,
    ...state.products.map(product => product.category).filter(Boolean)
  ])].sort((a, b) => a.localeCompare(b));
  select.innerHTML = '<option value="">All categories</option>' + categories.map(category =>
    '<option value="' + escapeHtml(category) + '">' + escapeHtml(category) + "</option>"
  ).join("");
  select.value = categories.includes(current) ? current : "";
}

async function loadCategories() {
  const { data, error } = await supabase
    .from("products")
    .select("category")
    .eq("status", "published")
    .not("category", "is", null)
    .order("category", { ascending: true })
    .limit(1000);
  if (error) throw error;
  state.categories = [...new Set((data || []).map(row => row.category).filter(Boolean))];
  populateCategories();
}

function productImageMarkup(product, dialog = false) {
  const image = safeImageUrl(product.image_url);
  if (image) {
    return '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(product.image_alt || product.name || "Digital product") + '" loading="lazy">';
  }
  return '<div class="product-image-placeholder"><b>SB</b><span>DIGITAL ITEM</span></div>';
}

function productGalleryMarkup(product) {
  const source = Array.isArray(product.gallery_images) ? product.gallery_images : [];
  const candidates = [
    ...(product.image_url ? [{ url: product.image_url, alt: product.image_alt || product.name }] : []),
    ...source.map(item => typeof item === "string" ? { url: item, alt: product.name } : item)
  ];
  const seen = new Set();
  const images = candidates.map(item => ({
    url: safeImageUrl(item?.url),
    alt: String(item?.alt || product.name || "Product image")
  })).filter(item => {
    if (!item.url || seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  }).slice(0, 8);
  if (images.length < 2) return "";
  return '<div class="product-dialog-gallery">' + images.map(item =>
    '<img src="' + escapeHtml(item.url) + '" alt="' + escapeHtml(item.alt) + '" loading="lazy">'
  ).join("") + "</div>";
}

function renderProductCard(product) {
  const featured = Boolean(product.is_featured);
  const popular = Number(product.popularity_score || 0) >= 100;
  const buyers = Number(product.buyer_count || 0);
  const alreadyOwned = state.purchases.some(p => p.product_id === product.id && p.status === "completed");
  return `
    <article class="product-card">
      <div class="product-card-media">
        ${productImageMarkup(product)}
        <div class="product-flags">
          ${featured ? '<span class="product-flag">FEATURED</span>' : ""}
          ${popular ? '<span class="product-flag">POPULAR</span>' : ""}
        </div>
      </div>
      <div class="product-card-content">
        <div class="product-card-category">${escapeHtml(product.category || "Digital good")}</div>
        <h3>${escapeHtml(product.name)}</h3>
        <p class="product-card-description">${escapeHtml(product.short_description || product.description || "")}</p>
        <div class="product-card-meta">
          <span>${buyers.toLocaleString("en-CA")} ${buyers === 1 ? "buyer" : "buyers"}</span>
          <span>${alreadyOwned ? "IN YOUR LIBRARY" : "DIGITAL DELIVERY"}</span>
        </div>
        <div class="product-card-bottom">
          <b class="product-price">${sb(product.price_sb)}</b>
          <button class="button button-trade" type="button" data-open-product="${escapeHtml(product.id)}">${alreadyOwned ? "View item" : "View details"}</button>
        </div>
      </div>
    </article>
  `;
}

function renderProducts() {
  $("productGrid").innerHTML = state.products.map(renderProductCard).join("");
  const isEmpty = state.products.length === 0;
  $("catalogEmpty").classList.toggle("hidden", !isEmpty);
  if (isEmpty && !sanitizeSearch($("productSearch").value) && !$("categoryFilter").value) {
    renderEmptyState();
  } else if (isEmpty) {
    renderEmptyState({
      title: "No matching products.",
      body: "Try another search or choose a different category."
    });
  }
}

function openProduct(productId) {
  const product = state.products.find(item => item.id === productId);
  if (!product) return;
  state.selectedProduct = product;
  const owned = state.purchases.some(p => p.product_id === product.id && p.status === "completed");
  const repeatAllowed = Boolean(product.allow_repeat_purchase);
  $("productDialogContent").innerHTML = `
    <div class="product-dialog-media">${productImageMarkup(product, true)}</div>
    ${productGalleryMarkup(product)}
    <div class="product-dialog-category">${escapeHtml(product.category || "Digital good")}</div>
    <h2>${escapeHtml(product.name)}</h2>
    <p class="product-dialog-description">${escapeHtml(product.description || product.short_description || "Digital item delivered to your SMUSCoin library.")}</p>
    <div class="product-dialog-tags">${(product.tags || []).map(tag => "<span>" + escapeHtml(tag) + "</span>").join("")}</div>
    <div class="product-card-meta">
      <span>${Number(product.buyer_count || 0).toLocaleString("en-CA")} buyers</span>
      <span>${product.is_featured ? "FEATURED" : "DIGITAL ITEM"}</span>
    </div>
    <div class="product-dialog-buyrow">
      <b>${sb(product.price_sb)}</b>
      <button id="productBuyButton" class="button button-trade" type="button">${owned && !repeatAllowed ? "Open my library" : "Buy with SB"}</button>
    </div>
  `;
  $("productBuyButton").addEventListener("click", () => {
    $("productDialog").close();
    if (owned && !repeatAllowed) {
      switchView("library");
      return;
    }
    beginCheckout(product);
  });
  $("productDialog").showModal();
}

function beginCheckout(product) {
  if (!state.user) {
    window.location.href = "../?auth=login";
    return;
  }
  if (!state.profile) {
    showToast("Your account balance is unavailable. Try refreshing the page.");
    return;
  }
  if (!product.allow_repeat_purchase && state.purchases.some(p => p.product_id === product.id && p.status === "completed")) {
    switchView("library");
    return;
  }
  state.selectedProduct = product;
  const price = Number(product.price_sb);
  $("checkoutProductName").textContent = product.name;
  $("checkoutPrice").textContent = sb(price);
  $("checkoutBalance").textContent = sb(state.profile.cash_balance);
  $("checkoutBalanceAfter").textContent = sb(Number(state.profile.cash_balance) - price);
  const canAfford = Number(state.profile.cash_balance) >= price;
  $("confirmPurchaseButton").disabled = !canAfford;
  $("confirmPurchaseButton").textContent = canAfford ? "Confirm purchase" : "Not enough SB";
  setMessage("checkoutMessage", canAfford ? "" : "You do not have enough SMUS Bucks for this item.", !canAfford);
  $("checkoutDialog").showModal();
}

async function confirmPurchase() {
  const product = state.selectedProduct;
  if (!product || !state.user || state.loadingPurchase) return;
  const price = Number(product.price_sb);
  if (!state.profile || Number(state.profile.cash_balance) < price) {
    setMessage("checkoutMessage", "You do not have enough SMUS Bucks for this item.", true);
    return;
  }
  if (!state.requestKeys.has(product.id)) {
    if (!crypto.randomUUID) {
      setMessage("checkoutMessage", "This browser cannot create a safe purchase request. Update your browser and try again.", true);
      return;
    }
    const storageKey = "smuscoin.purchase-request." + product.id;
    let requestKey = "";
    try { requestKey = sessionStorage.getItem(storageKey) || ""; } catch {}
    if (!requestKey) {
      requestKey = crypto.randomUUID();
      try { sessionStorage.setItem(storageKey, requestKey); } catch {}
    }
    state.requestKeys.set(product.id, requestKey);
  }

  state.loadingPurchase = true;
  $("confirmPurchaseButton").disabled = true;
  $("confirmPurchaseButton").textContent = "Processing…";
  setMessage("checkoutMessage", "Confirming your purchase…");

  try {
    const { data, error } = await supabase.rpc("purchase_smus_product", {
      p_product_id: product.id,
      p_idempotency_key: state.requestKeys.get(product.id)
    });
    if (error) throw error;
    state.requestKeys.delete(product.id);
    try { sessionStorage.removeItem("smuscoin.purchase-request." + product.id); } catch {}
    await loadProfile();
    await loadProducts(true);
    await loadLibrary();
    $("checkoutDialog").close();
    showToast(data?.already_processed ? "Purchase already recorded." : "Added to your library.");
    switchView("library");
  } catch (error) {
    setMessage("checkoutMessage", error.message || "The purchase could not be completed.", true);
  } finally {
    state.loadingPurchase = false;
    $("confirmPurchaseButton").disabled = false;
    $("confirmPurchaseButton").textContent = "Confirm purchase";
  }
}

function switchView(view) {
  state.currentView = view;
  const discover = view === "discover";
  $("discoverTab").classList.toggle("active", discover);
  $("libraryTab").classList.toggle("active", !discover);
  $("discoverTab").setAttribute("aria-selected", String(discover));
  $("libraryTab").setAttribute("aria-selected", String(!discover));
  $("discoverPanel").classList.toggle("hidden", !discover);
  $("libraryPanel").classList.toggle("hidden", discover);
  if (!discover) loadLibrary();
}

function renderLibrary() {
  const owned = state.purchases.filter(purchase => purchase.status === "completed");
  $("libraryCount").textContent = String(owned.length);
  if (!state.user) {
    $("librarySignIn").classList.remove("hidden");
    $("libraryEmpty").classList.add("hidden");
    $("libraryItems").innerHTML = "";
    return;
  }
  $("librarySignIn").classList.add("hidden");
  if (!owned.length) {
    $("libraryEmpty").classList.remove("hidden");
    $("libraryItems").innerHTML = "";
    return;
  }
  $("libraryEmpty").classList.add("hidden");
  const cards = owned.map(purchase => {
    const snapshot = purchase.product_snapshot || {};
    const items = state.deliverables.filter(item => item.product_id === purchase.product_id);
    const img = safeImageUrl(snapshot.image_url);
    const deliverablesMarkup = items.map(item => {
      const description = item.description ? '<small>' + escapeHtml(item.description) + '</small>' : "";
      let action = "";
      if (item.delivery_type === "file") {
        action = '<button type="button" data-deliverable-id="' + escapeHtml(item.id) + '">Download</button>';
      } else if (item.delivery_type === "link") {
        const url = safeHttpsUrl(item.external_url);
        action = url ? '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">Open link ↗</a>' : '<span class="library-card-meta">Link unavailable</span>';
      }
      const instructions = item.instructions ? '<div class="library-instructions">' + escapeHtml(item.instructions) + '</div>' : "";
      return '<div class="library-deliverable"><div class="library-deliverable-copy"><b>' + escapeHtml(item.title || "Digital resource") + '</b>' + description + '</div><div class="library-deliverable-actions">' + action + '</div></div>' + instructions;
    }).join("");
    return `
      <article class="library-card">
        <div class="library-card-head">
          ${img ? '<img class="library-card-thumb" src="' + escapeHtml(img) + '" alt="">' : '<div class="library-card-thumb product-image-placeholder">SB</div>'}
          <div>
            <h3>${escapeHtml(snapshot.name || snapshot.slug || "Digital purchase")}</h3>
            <div class="library-card-meta">Purchased ${new Date(purchase.created_at).toLocaleDateString()} · ${sb(purchase.amount_sb)}</div>
          </div>
        </div>
        <div class="library-deliverables">
          ${deliverablesMarkup || '<div class="library-card-meta">Delivery is being prepared. Check back here later.</div>'}
        </div>
      </article>
    `;
  }).join("");
  $("libraryItems").innerHTML = cards;
}

async function loadLibrary() {
  if (!supabase) return;
  if (!state.user) {
    state.purchases = [];
    state.deliverables = [];
    renderLibrary();
    return;
  }
  setMessage("libraryMessage", "Loading your purchases…");
  try {
    const { data, error } = await supabase
      .from("purchases")
      .select("id,product_id,amount_sb,product_snapshot,status,created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    state.purchases = data || [];
    const productIds = [...new Set(state.purchases.filter(p => p.status === "completed").map(p => p.product_id))];
    if (productIds.length) {
      const { data: deliveries, error: deliveryError } = await supabase
        .from("product_deliverables")
        .select("id,product_id,delivery_type,title,description,storage_bucket,storage_path,file_name,external_url,instructions,sort_order")
        .in("product_id", productIds)
        .order("sort_order", { ascending: true });
      if (deliveryError) throw deliveryError;
      state.deliverables = deliveries || [];
    } else {
      state.deliverables = [];
    }
    setMessage("libraryMessage", "");
    renderLibrary();
  } catch (error) {
    setMessage("libraryMessage", error.message || "Could not load your library.", true);
    state.deliverables = [];
    renderLibrary();
  }
}

async function handleDeliverableClick(event) {
  const button = event.target.closest("[data-deliverable-id]");
  if (!button) return;
  const item = state.deliverables.find(deliverable => deliverable.id === button.dataset.deliverableId);
  if (!item || item.delivery_type !== "file") return;
  button.disabled = true;
  button.textContent = "Preparing…";
  try {
    const { data, error } = await supabase.storage
      .from(item.storage_bucket || "smuscoin-deliverables")
      .createSignedUrl(item.storage_path, SIGNED_URL_SECONDS, { download: true });
    if (error) throw error;
    if (!data?.signedUrl) throw new Error("Storage did not return a download link.");
    window.location.assign(data.signedUrl);
  } catch (error) {
    showToast(error.message || "Could not prepare the download.");
    button.disabled = false;
    button.textContent = "Download";
  }
}

function bindEvents() {
  $("discoverTab").addEventListener("click", () => switchView("discover"));
  $("libraryTab").addEventListener("click", () => switchView("library"));
  $("backToDiscoverButton").addEventListener("click", () => switchView("discover"));
  $("productSearch").addEventListener("input", debounce(() => loadProducts(true), 250));
  $("categoryFilter").addEventListener("change", () => loadProducts(true));
  $("sortFilter").addEventListener("change", () => loadProducts(true));
  $("loadMoreButton").addEventListener("click", () => loadProducts(false));
  $("productGrid").addEventListener("click", event => {
    const button = event.target.closest("[data-open-product]");
    if (button) openProduct(button.dataset.openProduct);
  });
  $("libraryItems").addEventListener("click", handleDeliverableClick);
  $("cancelCheckoutButton").addEventListener("click", () => $("checkoutDialog").close());
  $("confirmPurchaseButton").addEventListener("click", confirmPurchase);
  $("storeSignOutButton").addEventListener("click", async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) showToast(error.message);
    else showToast("Signed out.");
  });
}

function debounce(callback, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(...args), delay);
  };
}

async function handleSession(session) {
  const nextUser = session?.user || null;
  const changed = state.user?.id !== nextUser?.id;
  state.user = nextUser;
  if (changed) {
    state.profile = null;
    state.purchases = [];
    state.deliverables = [];
  }
  try {
    await loadProfile();
    status(nextUser ? "Connected" : "Browse only", nextUser ? "connected" : "");
  } catch (error) {
    state.profile = null;
    setAccountUi();
    status(nextUser ? "Account issue" : "Browse only", nextUser ? "error" : "");
    setMessage("catalogMessage", "Your account is signed in, but the wallet could not be loaded: " + error.message, true);
  }
  await loadLibrary();
  renderProducts();
}

async function init() {
  bindEvents();
  if (!supabase) {
    status("Backend unavailable", "error");
    setMessage("catalogMessage", clientError?.message || "Supabase is not configured.", true);
    renderEmptyState({ title: "Storefront unavailable.", body: "Connect the SMUSCoin Supabase project to load digital products." });
    $("catalogCount").textContent = "OFFLINE";
    return;
  }
  status("Connecting");
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    await handleSession(data.session);
    supabase.auth.onAuthStateChange((_event, session) => {
      queueMicrotask(() => handleSession(session));
    });
    try { await loadCategories(); } catch { state.categories = []; }
    await loadProducts(true);
    if (state.currentView === "library") await loadLibrary();
  } catch (error) {
    status("Connection error", "error");
    setMessage("catalogMessage", error.message || "Could not connect to the SMUSCoin backend.", true);
  }
}

init();
