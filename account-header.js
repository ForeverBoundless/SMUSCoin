import { supabase, supabaseError } from "./supabase-client.js";

const statusEl = document.querySelector("[data-auth-status]");
const signInEl = document.querySelector("[data-auth-sign-in]");
const signOutEl = document.querySelector("[data-auth-sign-out]");
const accountEl = document.querySelector("[data-auth-user]");
const handleEl = document.querySelector("[data-auth-handle]");
const initialEl = document.querySelector("[data-auth-initial]");

let activeUserId = null;
let renderVersion = 0;

function setVisible(element, visible) {
  if (element) element.classList.toggle("hidden", !visible);
}
function setAuthStatus(label, kind = "") {
  if (!statusEl) return;
  statusEl.textContent = label;
  statusEl.classList.toggle("is-signed-in", kind === "signed-in");
  statusEl.classList.toggle("is-signed-out", kind === "signed-out");
  statusEl.classList.toggle("is-error", kind === "error");
}
function fallbackHandle(user) {
  return user?.user_metadata?.handle ||
    user?.user_metadata?.username ||
    user?.email?.split("@")[0] ||
    "Account";
}
function showSession(session) {
  const version = ++renderVersion;
  const user = session?.user || null;
  const signedIn = Boolean(user);
  activeUserId = user?.id || null;

  setVisible(signInEl, !signedIn);
  setVisible(signOutEl, signedIn);
  setVisible(accountEl, signedIn);

  if (!signedIn) {
    if (handleEl) handleEl.textContent = "Account";
    if (initialEl) initialEl.textContent = "?";
    setAuthStatus("SIGNED OUT", "signed-out");
    return;
  }

  const fallback = fallbackHandle(user);
  if (handleEl) handleEl.textContent = fallback;
  if (initialEl) initialEl.textContent = fallback.slice(0, 1).toUpperCase();
  setAuthStatus("SIGNED IN", "signed-in");

  // Authentication state comes from the persisted Supabase session. Profile
  // lookup only improves the visible name and never determines sign-in state.
  supabase.from("profiles").select("handle").eq("id", user.id).maybeSingle()
    .then(({ data, error }) => {
      if (error) throw error;
      if (version !== renderVersion || activeUserId !== user.id) return;
      const handle = data?.handle || fallback;
      if (handleEl) handleEl.textContent = handle;
      if (initialEl) initialEl.textContent = handle.slice(0, 1).toUpperCase();
    })
    .catch(error => {
      console.warn("Account header profile lookup failed; using the signed-in identity:", error);
    });
}

if (!supabase) {
  setVisible(signInEl, true);
  setVisible(signOutEl, false);
  setVisible(accountEl, false);
  setAuthStatus(supabaseError ? "SESSION UNAVAILABLE" : "BACKEND UNAVAILABLE", "error");
} else {
  let authEvents = 0;
  supabase.auth.onAuthStateChange((_event, session) => {
    authEvents += 1;
    queueMicrotask(() => showSession(session));
  });

  const initialEventCount = authEvents;
  supabase.auth.getSession().then(({ data, error }) => {
    if (error) throw error;
    // An auth event may arrive while the initial read is in flight.
    if (authEvents === initialEventCount) showSession(data.session);
  }).catch(error => {
    console.error("Could not check the SMUSCoin sign-in session:", error);
    setAuthStatus("SESSION CHECK FAILED", "error");
  });
}

if (signOutEl?.hasAttribute("data-shared-sign-out")) {
  signOutEl.addEventListener("click", async () => {
    if (!supabase || signOutEl.disabled) return;
    signOutEl.disabled = true;
    setAuthStatus("SIGNING OUT");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error) {
      setAuthStatus("SIGN-OUT FAILED", "error");
      console.error("Could not sign out of SMUSCoin:", error);
    } finally {
      signOutEl.disabled = false;
    }
  });
}
