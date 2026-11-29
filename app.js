// Qalta — вход, данные пользователя и связь с родителем через Firebase
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, onSnapshot, arrayUnion }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD8z6wV3NisG4_1xHwRZwJVJ1_-HJbmIWM",
  authDomain: "qalta-8591e.firebaseapp.com",
  projectId: "qalta-8591e",
  storageBucket: "qalta-8591e.firebasestorage.app",
  messagingSenderId: "253593556087",
  appId: "1:253593556087:web:a143ee7cd6d44833cea272"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ---------- тексты экрана входа ----------
const G = {
  ru: { tag: "Финансы для подростков и их родителей", google: "Войти через Google", loading: "Загрузка…",
    who: "Кто ты?", whoSub: "Это можно выбрать только один раз.", name: "Как тебя зовут?",
    teen: "Я подросток", parent: "Я родитель", codeT: "Код от ребёнка", codeSub: "Попросите ребёнка открыть меню аккаунта → «Пригласить родителя» и назвать код.",
    join: "Подключиться", bad: "Код не найден. Проверьте и попробуйте ещё раз.", needName: "Напиши имя",
    invite: "Пригласить родителя", inviteSub: "Продиктуй этот код родителю. Он введёт его после входа в Qalta.",
    out: "Выйти", close: "Закрыть", err: "Что-то пошло не так. Проверь интернет и попробуй ещё раз.", saveErr: "Не удалось сохранить",
    teenAcc: "Аккаунт подростка", parentAcc: "Аккаунт родителя" },
  kz: { tag: "Жасөспірімдер мен ата-аналарға арналған қаржы", google: "Google арқылы кіру", loading: "Жүктелуде…",
    who: "Сен кімсің?", whoSub: "Мұны бір рет қана таңдауға болады.", name: "Атың кім?",
    teen: "Мен жасөспірімін", parent: "Мен ата-анамын", codeT: "Баладан алынған код", codeSub: "Балаңыздан аккаунт мәзірі → «Ата-ананы шақыру» бөлімін ашып, кодты айтуын сұраңыз.",
    join: "Қосылу", bad: "Код табылмады. Тексеріп, қайталап көріңіз.", needName: "Атыңды жаз",
    invite: "Ата-ананы шақыру", inviteSub: "Бұл кодты ата-анаңа айт. Ол Qalta-ға кіргеннен кейін енгізеді.",
    out: "Шығу", close: "Жабу", err: "Бірдеңе дұрыс болмады. Интернетті тексеріп, қайталап көр.", saveErr: "Сақтау мүмкін болмады",
    teenAcc: "Жасөспірім аккаунты", parentAcc: "Ата-ана аккаунты" }
};
const t = () => G[window.Qalta?.lang?.() === "kz" ? "kz" : "ru"];
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let me = null, profile = null, kidId = null, role = "c";
let main = {}, ex = [], unsubMain = null, unsubPriv = null;

// ---------- экран входа ----------
function gate(view, extra = "") {
  const L = t(), g = $("gbox");
  $("gate").hidden = false;
  const head = `<img src="logo.png" alt=""><h1>Qalta</h1>`;
  if (view === "loading") g.innerHTML = `${head}<p>${L.loading}</p>`;
  if (view === "login") {
    g.innerHTML = `${head}<p>${L.tag}</p><button class="btn" id="gLogin">${L.google}</button><div class="gerr">${esc(extra)}</div>`;
    $("gLogin").onclick = login;
  }
  if (view === "role") {
    g.innerHTML = `${head}<p><b>${L.who}</b><br>${L.whoSub}</p>
      <input id="gName" placeholder="${L.name}" value="${esc((me.displayName || "").split(" ")[0])}" autocomplete="given-name">
      <button class="btn" id="gTeen">${L.teen}</button><button class="ghost" id="gParent">${L.parent}</button><div class="gerr" id="gErr"></div>`;
    $("gTeen").onclick = () => chooseRole("c");
    $("gParent").onclick = () => chooseRole("p");
  }
  if (view === "code") {
    g.innerHTML = `${head}<p><b>${L.codeT}</b><br>${L.codeSub}</p>
      <input id="gCode" placeholder="ABCD2345" maxlength="8" autocapitalize="characters" autocomplete="off">
      <button class="btn" id="gJoin">${L.join}</button><button class="ghost" id="gOut">${L.out}</button><div class="gerr" id="gErr">${esc(extra)}</div>`;
    $("gJoin").onclick = joinByCode;
    $("gOut").onclick = () => signOut(auth);
  }
}

async function login() {
  const p = new GoogleAuthProvider();
  try { await signInWithPopup(auth, p); }
  catch (e) {
    if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, p);
    } else if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
      gate("login", t().err);
    }
  }
}

async function chooseRole(r) {
  const name = $("gName").value.trim();
  if (!name) { $("gErr").textContent = t().needName; return; }
  try {
    if (r === "c") {
      await setDoc(doc(db, "kids", me.uid), {
        name, budget: 15000, goals: [], req: [], msgs: [], priv: "all", done: [],
        parents: [], catsWeek: {}, spentWeek: 0, sample: false
      });
      await setDoc(doc(db, "kids", me.uid, "private", "data"), { ex: [] });
      await setDoc(doc(db, "users", me.uid), { role: "c", name });
    } else {
      await setDoc(doc(db, "users", me.uid), { role: "p", name, kids: [] });
    }
    await boot();
  } catch (e) { $("gErr").textContent = t().err; }
}

async function joinByCode() {
  const code = $("gCode").value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 8) { $("gErr").textContent = t().bad; return; }
  try {
    const c = await getDoc(doc(db, "codes", code));
    if (!c.exists()) { $("gErr").textContent = t().bad; return; }
    const kid = c.data().kid;
    await updateDoc(doc(db, "kids", kid), { parents: arrayUnion(me.uid) });
    await setDoc(doc(db, "users", me.uid), { kids: arrayUnion(kid) }, { merge: true });
    await boot();
  } catch (e) { $("gErr").textContent = t().bad; }
}

// ---------- запуск после входа ----------
async function boot() {
  gate("loading");
  const snap = await getDoc(doc(db, "users", me.uid));
  if (!snap.exists()) { gate("role"); return; }
  profile = snap.data();
  role = profile.role;
  if (role === "c") kidId = me.uid;
  else if (profile.kids && profile.kids.length) kidId = profile.kids[0];
  else { gate("code"); return; }
  listen();
  $("gate").hidden = true;
}

function push() { window.Qalta.set({ ...main, ex }, role); }

function listenPriv() {
  if (unsubPriv) return;
  unsubPriv = onSnapshot(doc(db, "kids", kidId, "private", "data"),
    (d) => { ex = (d.data() && d.data().ex) || []; push(); },
    () => { unsubPriv = null; ex = []; push(); });
}

function listen() {
  stop();
  unsubMain = onSnapshot(doc(db, "kids", kidId), (d) => {
    main = d.data() || {};
    if (role === "c" || main.priv === "all") listenPriv();
    else if (unsubPriv) { unsubPriv(); unsubPriv = null; ex = []; }
    push();
  }, () => toast(t().err));
}
function stop() {
  if (unsubMain) unsubMain(); if (unsubPriv) unsubPriv();
  unsubMain = unsubPriv = null; main = {}; ex = [];
}

// ---------- сохранение (вызывается из интерфейса) ----------
window.qaltaSave = async (S) => {
  if (!kidId) return;
  try {
    if (role === "c") {
      const w = S.ex.filter((e) => Date.now() - e.t < 7 * 864e5);
      const cats = {};
      w.forEach((e) => (cats[e.c] = (cats[e.c] || 0) + e.a));
      const { ex: list, parents, ...rest } = S;
      await setDoc(doc(db, "kids", kidId), {
        ...JSON.parse(JSON.stringify(rest)), catsWeek: cats, spentWeek: w.reduce((s, e) => s + e.a, 0)
      }, { merge: true });
      await setDoc(doc(db, "kids", kidId, "private", "data"), { ex: JSON.parse(JSON.stringify(list)) });
    } else {
      // родитель может менять только бюджет, запросы, сообщения и цели
      await updateDoc(doc(db, "kids", kidId), JSON.parse(JSON.stringify({ budget: S.budget, req: S.req, msgs: S.msgs, goals: S.goals })));
    }
  } catch (e) { toast(t().saveErr); }
};

function toast(msg) {
  const el = $("toast"); $("toastTxt").textContent = msg; $("undo").hidden = true;
  el.style.display = "flex"; setTimeout(() => { el.style.display = "none"; $("undo").hidden = false; }, 4000);
}

// ---------- меню аккаунта и код приглашения ----------
function code8() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", r = crypto.getRandomValues(new Uint32Array(8));
  return Array.from(r, (n) => a[n % a.length]).join("");
}
function menu(html) { $("sheet").innerHTML = html; $("menu").hidden = false; }
$("menu").addEventListener("click", (e) => { if (e.target.id === "menu") $("menu").hidden = true; });

$("acctBtn").addEventListener("click", () => {
  const L = t();
  menu(`<h3>${esc(profile?.name || me?.displayName || "")}</h3><p class="meta">${role === "c" ? L.teenAcc : L.parentAcc} · ${esc(me?.email || "")}</p>
    ${role === "c" ? `<button class="btn" id="mInvite">${L.invite}</button>` : ""}
    <button class="ghost" id="mOut">${L.out}</button><button class="ghost" id="mClose">${L.close}</button>`);
  $("mClose").onclick = () => ($("menu").hidden = true);
  $("mOut").onclick = async () => { $("menu").hidden = true; stop(); kidId = null; await signOut(auth); };
  const inv = $("mInvite");
  if (inv) inv.onclick = async () => {
    try {
      const c = code8();
      await setDoc(doc(db, "codes", c), { kid: me.uid });
      menu(`<h3>${L.invite}</h3><p class="meta">${L.inviteSub}</p><div class="code">${c}</div><button class="ghost" id="mClose2">${L.close}</button>`);
      $("mClose2").onclick = () => ($("menu").hidden = true);
    } catch (e) { toast(L.err); }
  };
});

onAuthStateChanged(auth, async (u) => {
  me = u;
  if (!u) { stop(); gate("login"); return; }
  try { await boot(); } catch (e) { gate("login", t().err); }
});

// ---------- установка как приложение (PWA) ----------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
