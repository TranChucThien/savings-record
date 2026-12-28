import { firebaseConfig } from './firebase-config.js'

// Firebase chỉ được tải khi cần (đăng nhập / đang có session cloud),
// chế độ "trên máy" chạy được cả khi không load được Firebase.
const V = '12.3.0'
let fbPromise, fbReady
function fb() {
  fbPromise ??= Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
  ]).then(([appMod, authMod, fsMod]) => {
    const app = appMod.initializeApp(firebaseConfig)
    return (fbReady = { auth: authMod.getAuth(app), db: fsMod.getFirestore(app), A: authMod, F: fsMod })
  })
  return fbPromise
}
// Tải sẵn Firebase để lúc bấm "Đăng nhập" mở popup ngay trong cú click
// (nếu phải chờ tải SDK, trình duyệt coi popup không do người dùng mở).
export const preloadAuth = () => fb().catch(() => {})

// Trình duyệt nhúng trong app (Zalo, Facebook, Messenger, Instagram, Line...) không hỗ trợ
// popup đăng nhập Google → lỗi "missing initial state". Cần mở bằng Safari/Chrome.
export const isInAppBrowser = () => /Zalo|FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|MicroMessenger|; wv\)/i.test(navigator.userAgent)

// Mỗi lần ghi nhận = 1 document, id là ngày (YYYY-MM-DD):
// users/{uid}/savingSnapshots/{date}
const COL = 'savingSnapshots'

export async function signIn() {
  const { auth, A } = fbReady || await fb()
  return A.signInWithPopup(auth, new A.GoogleAuthProvider())
}
export async function signOut() {
  const { auth, A } = await fb()
  return A.signOut(auth)
}
export async function onUser(cb) {
  const { auth, A } = await fb()
  return A.onAuthStateChanged(auth, cb)
}

// ---------- Local (không đăng nhập): localStorage trên máy ----------
const LOCAL_KEY = 'sr-snapshots'
const sortByDate = (arr) => arr.sort((a, b) => a.date.localeCompare(b.date))

export function localList() {
  try { return sortByDate(JSON.parse(localStorage.getItem(LOCAL_KEY)) || []) } catch (e) { return [] }
}
function localWrite(arr) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(sortByDate(arr)))
}
export const localClear = () => localStorage.removeItem(LOCAL_KEY)

// ---------- API chung: uid = null → lưu local, có uid → Firestore ----------
export async function listSnapshots(uid) {
  if (!uid) return localList()
  const { db, F } = await fb()
  const snap = await F.getDocs(F.collection(db, 'users', uid, COL))
  return sortByDate(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
}

export async function saveSnapshot(uid, s) {
  if (!uid) return localWrite(localList().filter((x) => x.date !== s.date).concat({ ...s, updatedAt: Date.now() }))
  const { db, F } = await fb()
  return F.setDoc(F.doc(db, 'users', uid, COL, s.date), { ...s, updatedAt: F.serverTimestamp() })
}

export async function deleteSnapshot(uid, date) {
  if (!uid) return localWrite(localList().filter((x) => x.date !== date))
  const { db, F } = await fb()
  return F.deleteDoc(F.doc(db, 'users', uid, COL, date))
}

// ---------- Cài đặt (mục tiêu…): users/{uid}/savingSettings/main ----------
const SETTINGS_KEY = 'sr-settings'
export function localSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {} } catch (e) { return {} }
}

export async function getSettings(uid) {
  if (!uid) return localSettings()
  const { db, F } = await fb()
  const snap = await F.getDoc(F.doc(db, 'users', uid, 'savingSettings', 'main'))
  return snap.exists() ? snap.data() : {}
}

export async function saveSettings(uid, data) {
  if (!uid) return localStorage.setItem(SETTINGS_KEY, JSON.stringify(data))
  const { db, F } = await fb()
  return F.setDoc(F.doc(db, 'users', uid, 'savingSettings', 'main'), data)
}
