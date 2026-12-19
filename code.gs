// Google Sheet ውስጥ: Extensions > Apps Script ላይ ይህን ኮድ ይለጥፉ (የቀድሞውን ሙሉ በሙሉ ይተኩ)
// ከዚያ:  1) initSystem የሚለውን function አንድ ጊዜ Run ያድርጉ (የመጀመሪያውን Super Admin ACMS01 ይፈጥራል፤ ፈቃድም ይጠይቃል)
//        2) Deploy > Manage deployments > Edit > New version > Deploy
//        3) (ይመከራል) Triggers > Add Trigger > keepWarm > Time-driven > Every 5 minutes  (Submit/Login እንዲፈጥን)
//
// ===== ብዙ ቅርንጫፍ (Multi-branch) =====
//  * ይህ ፋይል "ማስተር" ነው፤ Users, Role Permissions, Branches, Edit Windows ሺቶች እዚህ ይቀመጣሉ።
//  * ይህ ፋይል ራሱ የመጀመሪያው ቅርንጫፍ (b1) ዳታ ይይዛል። ሌሎች ቅርንጫፎች የራሳቸው Spreadsheet ፋይል አላቸው (ሽያጭ፣ ምናሌ፣ ስቶክ፣ ደመወዝ፣ ወጪ፣ ዕቁብ)።
//  * አዲስ ቅርንጫፍ: ሲስተሙ ውስጥ Settings > ቅርንጫፎች > "አዲስ ቅርንጫፍ" (ፋይሉን ራሱ ይፈጥራል)።
//  * ከድሮው ስሪት ሲያሻሽሉ: ምንም ዳታ መቀየር አያስፈልግም — Branches ሺት እና Users ላይ "Branches" ዓምድ በራሳቸው ይፈጠራሉ።
const SALES_SHEET = "Daily Sales record";
const SALES_HEAD  = ["ሰዓት","መዝጋቢ","ወይተር","መደብ","አይነት","ብዛት","ቀን","አስተያየት","ዋጋ","ድምር","የክፍያ አይነት"];
const MENU_SHEET  = "Menu";
const MENU_COL    = 2; // B = የመደብ / የእቃ ስም
const PRICE_COL   = 3; // C = ዋጋ

// Users ሺት: A ሰዓት, B User Name, C Sex, D Role, E Email, F User ID, G Password(hash), H Must change, I መዝጋቢ, J Branches (ALL ወይም b1,b2)
const USERS_SHEET = "Users";
const USER_HEAD   = ["ሰዓት","User Name","Sex","Role","Email","User ID","Password (hashed)","Must change","መዝጋቢ","Branches"];
const USER_PREFIX = "ACMS";
const DEFAULT_PASS = "1234";
// Role Permissions ሺት: Role, Resource, View, Add, Edit, Delete (1/0)
const PERM_SHEET  = "Role Permissions";
const DEFAULT_ROLES = ["Super Admin", "Admin", "Manager", "Cashier"];
const SUPER_KEYS  = ["superadmin", "supperadmin", "ሱፐርአድሚን"];
const EMAIL_RE    = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// ፈቃድ የሚሰጥባቸው ክፍሎች እና የሚሰሩ ፈቃዶች: v=View, a=Add(መመዝገብ), e=Edit, d=Delete
const RES = {
  "sales.rec": "va", "sales.daily": "v", "sales.weekly": "v", "sales.monthly": "v",
  "stock.rec": "va", "stock.iss": "va", "stock.wst": "va", "stock.items": "vae", "stock.cur": "v", "stock.daily": "v", "stock.weekly": "v", "stock.monthly": "v", "stock.total": "v", "stock.carry": "va",
  "payroll.emp": "va", "payroll.pay": "va", "payroll.rep": "v",
  "opex.rec": "va", "opex.rep": "v",
  "equb.rec": "va", "equb.rep": "v", "equb.out": "va",
  "ext.rec": "va", "ext.daily": "v", "ext.mon": "v", "ext.rep": "v",
  "dash": "v", "menu": "vaed", "summary": "v", "records": "ved", "users": "vaed"
};
const RES_KEYS = Object.keys(RES);

// ወይተሮች ከ Payroll ሺት (የስራ ድርሻው ወይተር ከሆነ) ይወሰዳሉ።
// Payroll: A ሰዓት, B ስም, C ድርሻ, D ደመወዝ, E ፆታ, F የወይተር ኮድ, G መዝጋቢ
const EMP_COLS = 7;
const WAITER_PREFIX = "ACW";
const WAITER_WORDS = ["waiter", "waitress", "weiter", "wayter", "ወይተ", "ዋይተ", "ዌተ", "ዌይተ", "ወይት"];

// ጥሬ ዕቃ (Raw Material) ሺቶች (በራሳቸው ይፈጠራሉ): የድሮው "Stock" ሺት እንዳለ ይነበባል
const STOCK_SHEET = "Purchased Items", ISSUE_SHEET = "Items Issued", LEGACY_STOCK = "Stock";
const INV_SHEET = "Inventory Items", INV_HEAD = ["መደብ", "የእቃ ስም", "በየቀኑ (Y/N)"];
const PURCH_HEAD = ["ሰዓት", "የእቃው ስም", "መደብ", "ብዛት", "የአንዱ ዋጋ", "ጠቅላላ ዋጋ", "የተገዛበት ቀን", "መዝጋቢ", "በየቀኑ (Y/N)"];
const ISSUE_HEAD = ["ሰዓት", "የእቃው ስም", "መደብ", "ወጪ የተደረገ ብዛት", "የአንዱ ዋጋ (አማካይ)", "ጠቅላላ ዋጋ", "ወጪ የተደረገበት ቀን", "መዝጋቢ", "በየቀኑ (Y/N)"];
// የባከኑ እቃዎች (Wastage): A ሰዓት, B የእቃ ስም, C መደብ, D የባከነ ብዛት, E የአንዱ ዋጋ, F ጠቅላላ ዋጋ, G ቀን, H መዝጋቢ, I የመበላሸት ምክንያት
const WASTE_SHEET = "Wastage";
const WASTE_HEAD = ["ሰዓት", "የእቃው ስም", "መደብ", "የባከነ ብዛት", "የአንዱ ዋጋ", "ጠቅላላ ዋጋ", "የባከነበት ቀን", "መዝጋቢ", "የመበላሸት ምክንያት"];
const PAYROLL_SHEET = "Payroll";
const PAY_SHEET     = "Salary Payments";
const OPEX_SHEET    = "Operational Cost";

// ዕቁብ እና ውጫዊ ወጪ (ውጫዊ ወጪ ከየትኛውም ሪፖርት ጋር አይደመርም)
const EQUB_SHEET = "Equb", EQUB_OUT_SHEET = "Equb Payout", EXT_SHEET = "External Expense";
const EQUB_HEAD = ["ሰዓት","የዕቁብ አይነት","ብር","ስንተኛ","የወጣበት ቀን","ወጪ ያደረገው አካል","ደረሰኝ/ስክሪንሹት","ተጨማሪ ማስታወሻ","መዝጋቢ","ቆይታ (ሳምንት/ወር)"];
const EQUB_OUT_HEAD = ["ሰዓት","ብር","የወጣበት ቀን","ዓላማ","አይነት (ሁሉም/ከፊል)","መዝጋቢ"];
const EQUB_KINDS = {daily:"ዕለታዊ", weekly:"ሳምንታዊ", biweekly:"የሁለት ሳምንት", monthly:"ወርሃዊ", yearly:"ዓመታዊ"};
const RECEIPT_FOLDER = "Amana Cafe Receipts";

// ማስተካከል/መሰረዝ የሚፈቀደው ከተመዘገበ በኋላ ለዚህ ሰዓት ብቻ ነው (ነባሪ፤ Super Admin በ Settings ለየቀኑ መቀየር ይችላል። Super Admin ራሱ ሳይገደብ ይችላል)
const EDIT_WINDOW_HOURS = 24;
const EDIT_NOTE = "ቀድሞ የነበረው (Original): ";   // በተስተካከለ ሴል ላይ የሚቀመጥ ማስታወሻ መጀመሪያ
const TOKEN_HOURS  = 12;
const MAX_FAILS    = 5;
const LOCK_SECONDS = 300;
const RESET_MINUTES = 15;
const TZ           = "Africa/Addis_Ababa";

const DAILY_SHEET   = "Daily Report";
const WEEKLY_SHEET  = "Weekly Report";
const MONTHLY_SHEET = "Monthly Report";

const E_MONTHS = ["መስከረም","ጥቅምት","ኅዳር","ታኅሣሥ","ጥር","የካቲት","መጋቢት","ሚያዝያ","ግንቦት","ሰኔ","ሐምሌ","ነሐሴ","ጳጉሜ"];

/* ================== አጋዥ ================== */
const ok_  = o => Object.assign({ok: true}, o || {});
const err_ = c => ({ok: false, error: c});
const str_ = (v, max) => String(v == null ? "" : v).trim().slice(0, max || 200);
const num_ = v => (v === "" || v == null) ? NaN : Number(v);
const r2_  = n => Math.round(n * 100) / 100;
const stamp_ = () => Utilities.formatDate(new Date(), TZ, "dd/MM/yyyy HH:mm:ss");
const safe_ = v => { const s = String(v == null ? "" : v); return /^[=+\-@]/.test(s) ? "'" + s : s; };
const typeText_ = t => String(t) === "out" ? "ወጪ" : "ገቢ";
const isOut_ = s => /^(ወጪ|out)/i.test(String(s).trim());
const opexTypeText_ = t => String(t) === "temp" ? "ጊዜያዊ" : "ቋሚ";
const isTemp_ = s => /^(ጊዜያዊ|temp)/i.test(String(s).trim());
const isAcct_ = s => /^(በአካውንት|account)/i.test(String(s).trim());
const payText_ = p => p === "account" ? "በአካውንት" : "በካሽ";
const normTxt_ = s => String(s == null ? "" : s).toLowerCase().replace(/[\s._-]+/g, "");
const isWaiter_ = p => { const s = normTxt_(p); return !!s && WAITER_WORDS.some(w => s.indexOf(w) >= 0); };
const waiterCode_ = n => WAITER_PREFIX + (n < 10 ? "0" + n : String(n));
const genderKey_ = g => { const s = String(g == null ? "" : g).trim().toLowerCase(); if (/^(ሴ|f)/.test(s)) return "f"; if (/^(ወ|m)/.test(s)) return "m"; return "u"; };
const genderText_ = k => k === "f" ? "ሴት" : k === "m" ? "ወንድ" : "";
const who_ = u => safe_(u.role + " · " + u.name);
const isSuper_ = role => SUPER_KEYS.indexOf(normTxt_(role)) >= 0;
const keyOf_ = code => String(code).toLowerCase().replace(/[^a-z0-9ሀ-፿]/g, "").slice(0, 60);
function posKey_(p) {
  const s = normTxt_(p);
  if (!s) return "other";
  if (isWaiter_(p)) return "waiter";
  if (/cash|ካሸር|ካሺር|ካሽር|ካሼር/.test(s)) return "cashier";
  if (/chef|ሸፍ|ሼፍ|ማብሰያ/.test(s)) return "chef";
  if (/barista|ባሪስታ|ባሬስታ/.test(s)) return "barista";
  if (/clean|ጽዳት|ፅዳት/.test(s)) return "cleaner";
  if (/security|guard|ጥበቃ/.test(s)) return "security";
  if (/manager|ማናጀር|አስኪያጅ/.test(s)) return "manager";
  return "x:" + s;
}

// አንድ ጊዜ ብቻ እንዲሰራ (ድርብ ምዝገባን ይከላከላል) እና ሎክ ውስጥ ተደጋጋሚ ሎክ እንዳይፈጠር
let LOCK_DEPTH_ = 0;
function withLock_(fn) {
  if (LOCK_DEPTH_ > 0) return fn();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000); LOCK_DEPTH_++;
  try { return fn(); } finally { LOCK_DEPTH_--; lock.releaseLock(); }
}
function once_(d, fn) {
  if (!d.sid) return fn();
  return withLock_(() => {
    const c = CacheService.getScriptCache(), k = "sid_" + str_(d.sid, 60);
    if (c.get(k)) return ok_({dup: true});
    const r = fn();
    if (r && r.ok) c.put(k, "1", 21600);
    return r;
  });
}
function ensureHead_(sh, col, title) {
  if (sh.getMaxColumns() < col) sh.insertColumnsAfter(sh.getMaxColumns(), col - sh.getMaxColumns());
  const c = sh.getRange(1, col);
  if (!String(c.getValue()).trim()) c.setValue(title).setFontWeight("bold").setBackground("#1f5c4a").setFontColor("#ffffff");
}

/* ================== የቀን መቀየሪያ ================== */
function gregToJdn_(y, m, d) {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
function ethToJdn_(y, m, d) { return 1723856 + 365 * y + Math.floor(y / 4) + 30 * m + d - 31; }
function jdnToEth_(jdn) {
  const r = (jdn - 1723856) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  return {
    y: 4 * Math.floor((jdn - 1723856) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460),
    m: Math.floor(n / 30) + 1,
    d: (n % 30) + 1
  };
}
const daysIn_  = (m, y) => m < 13 ? 30 : (y % 4 === 3 ? 6 : 5);
const weeksIn_ = (m, y) => Math.ceil(daysIn_(m, y) / 7);
const fmtEth_  = o => o.d + " " + E_MONTHS[o.m - 1] + " " + o.y;
const ethText_ = jdn => fmtEth_(jdnToEth_(jdn));

function todayJdn_() {
  const p = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd").split("-").map(Number);
  return gregToJdn_(p[0], p[1], p[2]);
}
function parseEthDate_(text) {
  const p = String(text).trim().split(/\s+/);
  if (p.length < 3) return null;
  const d = parseInt(p[0], 10), m = E_MONTHS.indexOf(p[1]) + 1, y = parseInt(p[2], 10);
  if (!d || !m || !y) return null;
  return {y: y, m: m, d: d, jdn: ethToJdn_(y, m, d)};
}
function dateIn_(v) {
  if (v && typeof v === "object") {
    const y = +v.y, m = +v.m, d = +v.d;
    if (!(y > 1900 && y < 2200 && m >= 1 && m <= 13 && d >= 1 && d <= daysIn_(m, y))) return null;
    return {y: y, m: m, d: d, jdn: ethToJdn_(y, m, d), text: fmtEth_({y: y, m: m, d: d})};
  }
  const p = parseEthDate_(v);
  if (!p) return null;
  p.text = fmtEth_(p);
  return p;
}
function weekRange_(y, m, w) {
  const n = daysIn_(m, y), d1 = (w - 1) * 7 + 1, d2 = Math.min(w * 7, n);
  if (!(w >= 1) || d1 > n) return null;
  return {d1: d1, d2: d2, from: ethToJdn_(y, m, d1), to: ethToJdn_(y, m, d2)};
}

/* ================== ቶክን እና የይለፍ ቃል ================== */
function getSecret_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty("TOKEN_SECRET");
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty("TOKEN_SECRET", s); }
  return s;
}
function sign_(payload) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(payload, getSecret_()));
}
function makeToken_(u) {
  const payload = Utilities.base64EncodeWebSafe(
    JSON.stringify({c: u.code, e: Date.now() + TOKEN_HOURS * 3600 * 1000}), Utilities.Charset.UTF_8);
  return payload + "." + sign_(payload);
}
// ቶክኑ ትክክል ከሆነ ተጠቃሚውን ከ Users ሺት (ሚናውን ጨምሮ) አሁን ባለው መረጃ ይመልሳል
function verifyToken_(token) {
  try {
    const p = String(token || "").split(".");
    if (p.length !== 2 || sign_(p[0]) !== p[1]) return null;
    const o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p[0])).getDataAsString("UTF-8"));
    if (!o.e || o.e < Date.now()) return null;
    return userByCode_(o.c);
  } catch (e) { return null; }
}
function hash_(pass, salt) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + "|" + pass, Utilities.Charset.UTF_8)
    .map(b => ("0" + (b & 255).toString(16)).slice(-2)).join("");
}
function mkPass_(pass) { const s = Utilities.getUuid().slice(0, 8); return s + ":" + hash_(pass, s); }
function chkPass_(pass, stored) {
  const i = String(stored).indexOf(":");
  return i > 0 && hash_(pass, stored.slice(0, i)) === stored.slice(i + 1);
}

/* ================== ተጠቃሚዎች (Users ሺት) ================== */
function usersSheet_() { const sh = sheet_(USERS_SHEET, USER_HEAD); ensureHead_(sh, 10, USER_HEAD[9]); return sh; }
const usersInv_ = () => CacheService.getScriptCache().remove("users_v2");
function usersAll_() {
  const c = CacheService.getScriptCache(), h = c.get("users_v2");
  if (h) { try { return JSON.parse(h); } catch (e) {} }
  const out = readRows_(USERS_SHEET, 10).filter(o => String(o.v[5]).trim()).map(o => ({
    row: o.row, name: String(o.v[1]).trim(), sex: genderKey_(o.v[2]), role: String(o.v[3]).trim(),
    email: String(o.v[4]).trim(), code: String(o.v[5]).trim(), pass: String(o.v[6]).trim(),
    must: String(o.v[7]).trim().toUpperCase() === "Y",
    br: String(o.v[9] == null ? "" : o.v[9]).trim()      // "ALL" ወይም "b1,b2" (ባዶ = የመጀመሪያው ቅርንጫፍ)
  }));
  try { c.put("users_v2", JSON.stringify(out), 300); } catch (e) {}
  return out;
}
const userByCode_ = code => usersAll_().filter(u => u.code.toLowerCase() === String(code).trim().toLowerCase())[0] || null;
function setPass_(row, pass, must) {
  usersSheet_().getRange(row, 7, 1, 2).setNumberFormat("@").setValues([[mkPass_(pass), must ? "Y" : "N"]]);
  usersInv_();
}
function nextUserNo_(users) {
  let max = Number(PropertiesService.getScriptProperties().getProperty("USER_SEQ") || 0);
  const re = new RegExp("^" + USER_PREFIX + "(\\d+)$", "i");
  users.forEach(u => { const m = re.exec(u.code); if (m) max = Math.max(max, +m[1]); });
  return max + 1;
}
const userId_ = n => USER_PREFIX + (n < 10 ? "0" + n : String(n));

// አንድ ጊዜ ከ Apps Script editor Run ያድርጉ
function initSystem() {
  withLock_(() => {
    const sh = usersSheet_(); permSheet_(); branchesAll_(); usersInv_();
    if (usersAll_().length) { Logger.log("Users already exist. Nothing changed."); return; }
    appendRows_(sh, [[stamp_(), "Super Admin", "", "Super Admin", "", userId_(1), "", "Y", "system", ALL_TAG]]);
    setPass_(sh.getLastRow(), DEFAULT_PASS, true);
    PropertiesService.getScriptProperties().setProperty("USER_SEQ", "1");
    Logger.log("Super Admin created: ID=" + userId_(1) + "  Password=" + DEFAULT_PASS + " (must be changed at first login)");
  });
}

function meOf_(u) {
  const al = allowedBr_(u);
  return {name: u.name, role: u.role, code: u.code, must: u.must, sup: isSuper_(u.role), perms: permsOf_(u.role), version: VERSION,
    branches: al.map(id => ({id: id, name: brName_(id)}))};
}
function login_(d) {
  const code = str_(d.code, 60), pass = String(d.password || "");
  if (!code || !pass) return err_("MISSING");
  const cache = CacheService.getScriptCache(), key = "fail_" + keyOf_(code), fails = Number(cache.get(key) || 0);
  if (fails >= MAX_FAILS) return err_("LOCKED");
  const u = userByCode_(code);
  if (u && u.pass && chkPass_(pass, u.pass)) { cache.remove(key); return ok_({token: makeToken_(u), me: meOf_(u)}); }
  cache.put(key, String(fails + 1), LOCK_SECONDS);
  return err_("BAD_LOGIN");
}
function chpass_(d, user) {
  const cur = String(d.cur || ""), np = String(d.pass || "");
  if (!cur || !np) return err_("MISSING");
  if (np.length < 4 || np.length > 60) return err_("SHORT_PASS");
  if (np === cur) return err_("SAME_PASS");
  return withLock_(() => {
    usersInv_();
    const u = userByCode_(user.code);
    if (!u || !chkPass_(cur, u.pass)) return err_("BAD_CUR");
    setPass_(u.row, np, false);
    return ok_({me: meOf_(userByCode_(user.code))});
  });
}
function forgot_(d) {
  const code = str_(d.code, 40), email = str_(d.email, 120).toLowerCase();
  if (!code || !email) return err_("MISSING");
  const cache = CacheService.getScriptCache(), k = keyOf_(code);
  const n = Number(cache.get("fgt_" + k) || 0);
  if (n >= 3) return err_("TOO_MANY");
  cache.put("fgt_" + k, String(n + 1), RESET_MINUTES * 60);
  const u = userByCode_(code);
  if (u && u.email && u.email.toLowerCase() === email) {
    const rc = String(Math.floor(100000 + Math.random() * 900000));
    cache.put("rst_" + k, rc, RESET_MINUTES * 60);
    cache.remove("rsa_" + k);
    try {
      MailApp.sendEmail(u.email, "Amana Cafe - Password reset code",
        "Your password reset code: " + rc + "\n\nThis code is valid for " + RESET_MINUTES + " minutes.\nየይለፍ ቃል መቀየሪያ ኮድ: " + rc + "\n(ለ " + RESET_MINUTES + " ደቂቃ ብቻ የሚሰራ)");
    } catch (e) { console.error(e); return err_("MAIL_FAIL"); }
  }
  return ok_({});
}
function reset_(d) {
  const code = str_(d.code, 40), rc = String(d.resetCode || "").trim(), pass = String(d.password || "").trim();
  if (!code || !rc || !pass) return err_("MISSING");
  if (pass.length < 4 || pass.length > 60) return err_("SHORT_PASS");
  const cache = CacheService.getScriptCache(), k = keyOf_(code);
  const att = Number(cache.get("rsa_" + k) || 0), stored = cache.get("rst_" + k);
  if (att >= 5) { cache.remove("rst_" + k); return err_("TOO_MANY"); }
  if (!stored || stored !== rc) { cache.put("rsa_" + k, String(att + 1), RESET_MINUTES * 60); return err_("BAD_RESET"); }
  return withLock_(() => {
    usersInv_();
    const u = userByCode_(code);
    if (!u) return err_("BAD_RESET");
    setPass_(u.row, pass, false);
    cache.remove("rst_" + k); cache.remove("rsa_" + k); cache.remove("fail_" + k);
    return ok_({});
  });
}

/* ================== የ Role ፈቃዶች ================== */
function defPerm_(role) {
  const k = normTxt_(role), o = {};
  RES_KEYS.forEach(r => {
    let g = "";
    if (isSuper_(role) || k === "admin") g = RES[r];
    else if (k === "manager") g = r === "users" ? "" : RES[r];
    else if (k === "cashier") g = r === "sales.rec" ? "va" : r === "sales.daily" ? "v" : r === "dash" ? "v" : "";
    o[r] = g;
  });
  return o;
}
function savePerms_(sh, roles, map) {
  const rows = [];
  roles.forEach(r => RES_KEYS.forEach(k => {
    const g = (map[r] && map[r][k]) || "";
    rows.push([r, k, g.indexOf("v") >= 0 ? 1 : 0, g.indexOf("a") >= 0 ? 1 : 0, g.indexOf("e") >= 0 ? 1 : 0, g.indexOf("d") >= 0 ? 1 : 0]);
  }));
  const last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, 6).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, 6).setValues(rows);
  CacheService.getScriptCache().remove("perm_v1");
}
function permSheet_() {
  const ss = masterSS_();
  let sh = ss.getSheetByName(PERM_SHEET);
  if (sh) return sh;
  sh = ss.insertSheet(PERM_SHEET);
  sh.getRange(1, 1, 1, 6).setValues([["Role", "Resource", "View", "Add", "Edit", "Delete"]])
    .setFontWeight("bold").setBackground("#1f5c4a").setFontColor("#ffffff");
  sh.setFrozenRows(1);
  const map = {}; DEFAULT_ROLES.forEach(r => { map[r] = defPerm_(r); });
  savePerms_(sh, DEFAULT_ROLES, map);
  return sh;
}
function permData_() {
  const c = CacheService.getScriptCache(), h = c.get("perm_v1");
  if (h) { try { return JSON.parse(h); } catch (e) {} }
  const sh = permSheet_(), last = sh.getLastRow(), roles = [], map = {};
  if (last >= 2) sh.getRange(2, 1, last - 1, 6).getValues().forEach(v => {
    const role = String(v[0]).trim(), res = String(v[1]).trim();
    if (!role || !RES[res]) return;
    if (!map[role]) { map[role] = {}; roles.push(role); }
    map[role][res] = ["v", "a", "e", "d"].filter((b, i) => Number(v[2 + i]) === 1 && RES[res].indexOf(b) >= 0).join("");
  });
  roles.forEach(r => { const dp = defPerm_(r); RES_KEYS.forEach(k => { if (map[r][k] === undefined) map[r][k] = dp[k]; }); });
  const d = {roles: roles, map: map};
  try { c.put("perm_v1", JSON.stringify(d), 600); } catch (e) {}
  return d;
}
function permsOf_(role) {
  if (isSuper_(role)) { const f = {}; RES_KEYS.forEach(k => { f[k] = RES[k]; }); return f; }
  const d = permData_(), key = Object.keys(d.map).filter(r => r.toLowerCase() === String(role).toLowerCase())[0];
  return key ? d.map[key] : {};
}
const can_ = (user, res, bit) => ((permsOf_(user.role)[res]) || "").indexOf(bit) >= 0;
const canAny_ = (user, list) => list.some(x => can_(user, x[0], x[1]));

/* ================== ምናሌ (B = ስም, C = ዋጋ) ================== */
function menuLayout_() {
  const ssb = curSS_();
  const sh = ssb.getSheetByName(MENU_SHEET) || ssb.insertSheet(MENU_SHEET);   // አዲስ ቅርንጫፍ ባዶ ምናሌ ሺት ይፈጠርለታል
  const last = sh.getLastRow();
  const lastCol = Math.max(sh.getLastColumn(), PRICE_COL);
  const L = {sh: sh, lastCol: lastCol, cats: [], hasMerge: false};
  if (last < 1) return L;

  const catAt = {}, catCol = {}, catCol2 = {}, covered = {};
  sh.getRange(1, 1, last, lastCol).getMergedRanges().forEach(m => {
    if (m.getNumRows() * m.getNumColumns() < 2) return;
    const c1 = m.getColumn(), c2 = c1 + m.getNumColumns() - 1;
    if (MENU_COL < c1 || MENU_COL > c2) return;
    const r = m.getRow();
    catAt[r] = String(m.getValue()).trim();
    catCol[r] = c1; catCol2[r] = c2;
    for (let i = 0; i < m.getNumRows(); i++) covered[r + i] = true;
  });
  const hasMerge = Object.keys(catAt).length > 0;
  L.hasMerge = hasMerge;

  const vals = sh.getRange(1, MENU_COL, last, PRICE_COL - MENU_COL + 1).getValues();
  let cur = null;
  for (let i = 0; i < vals.length; i++) {
    const row = i + 1;
    const v = String(vals[i][0]).trim();
    const raw = vals[i][vals[i].length - 1];
    const rawS = String(raw).trim();
    const price = typeof raw === "number" ? raw : parseFloat(rawS.replace(/[^\d.]/g, ""));
    const hasPrice = rawS !== "" && isFinite(price);

    let isCat = false, isItem = false;
    if (hasMerge) {
      if (catAt[row] !== undefined) isCat = true;
      else if (!covered[row] && v) isItem = true;
    } else {
      if (!v) continue;
      if (hasPrice) isItem = true;
      else if (rawS === "") isCat = true;
    }
    if (isCat) {
      cur = {category: hasMerge ? catAt[row] : v, row: row, col: hasMerge ? catCol[row] : MENU_COL, col2: hasMerge ? catCol2[row] : MENU_COL, items: []};
      L.cats.push(cur);
    } else if (isItem && cur) {
      cur.items.push({name: v, price: hasPrice ? price : 0, row: row});
    }
  }
  L.cats = L.cats.filter(c => c.category);
  return L;
}
function getMenu_() {
  return menuLayout_().cats.map(c => ({category: c.category, items: c.items.map(i => ({name: i.name, price: i.price}))}));
}
function priceMap_(menu) {
  const m = {};
  menu.forEach(c => c.items.forEach(i => { m[c.category + "|" + i.name] = i.price; }));
  return m;
}
// ምናሌ ለ10 ደቂቃ cache ይደረጋል (ሲቀየር ይጸዳል) — Submit እንዲፈጥን
function safeMenu_() {
  const c = CacheService.getScriptCache();
  try { const h = c.get(bkey_("menu_v1")); if (h) return JSON.parse(h); } catch (e) {}
  try { const m = getMenu_(); try { c.put(bkey_("menu_v1"), JSON.stringify(m), 600); } catch (e) {} return m; }
  catch (e) { return []; }
}
const menuInv_ = r => { CacheService.getScriptCache().remove(bkey_("menu_v1")); return r; };

function debugMenu() {
  CUR_BR_ = CUR_BR_ || (activeBranches_()[0] || {}).id;
  const sh = curSS_().getSheetByName(MENU_SHEET);
  Logger.log("sheet found: " + !!sh);
  if (!sh) return;
  Logger.log("rows=" + sh.getLastRow() + " cols=" + sh.getLastColumn());
  Logger.log(JSON.stringify(getMenu_()));
}

// ሰርቨሩን "ሞቅ" ለማድረግ (Trigger: every 5 minutes)
function keepWarm() {
  usersAll_(); permData_();
  activeBranches_().forEach(b => { CUR_BR_ = b.id; try { safeMenu_(); invRead_(); } catch (e) { console.error(e); } });
  CUR_BR_ = "";
}

/* ================== Web App ================== */
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
const VERSION = "v12-branches";
function doGet() { return ContentService.createTextOutput("Amana Cafe endpoint is running " + VERSION); }

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const a = d.action;
    if (a === "login")  return json_(login_(d));
    if (a === "forgot") return json_(forgot_(d));
    if (a === "reset")  return json_(reset_(d));

    const user = verifyToken_(d.token);
    if (!user) return json_(err_("AUTH"));
    if (a === "me")     return json_(ok_({me: meOf_(user)}));
    if (a === "chpass") return json_(chpass_(d, user));
    if (user.must) return json_(err_("MUST_CHANGE"));   // መጀመሪያ የይለፍ ቃል መቀየር አለበት

    const need = (list, fn) => canAny_(user, list) ? json_(fn()) : json_(err_("FORBIDDEN"));
    const isSup = isSuper_(user.role);

    // ----- ቅርንጫፍ መወሰን (ሁልጊዜ በሰርቨር ይረጋገጣል) -----
    CUR_BR_ = ""; CUR_ALL_ = false; SS_MEM_ = {};
    ALLOWED_ = allowedBr_(user);
    if (GLOBAL_ACTS_.indexOf(a) < 0) {
      const b = str_(d.branch, 30).toLowerCase();
      if (b === "all") {
        if (ALL_OK_.indexOf(a) < 0) return json_(err_("BRANCH_REQUIRED"));   // መመዝገብ/ማስተካከል ለአንድ ቅርንጫፍ ብቻ
        if (!ALLOWED_.length) return json_(err_("BRANCH_DENIED"));
        CUR_ALL_ = true; CUR_BR_ = ALLOWED_[0];
      } else {
        const pick = ALLOWED_.filter(x => x.toLowerCase() === b)[0] || (!b && ALLOWED_.length === 1 ? ALLOWED_[0] : "");
        if (!pick) return json_(err_(b ? "BRANCH_DENIED" : "BRANCH_REQUIRED"));
        CUR_BR_ = pick;
      }
    }

    switch (a) {
      // ሽያጭ
      case "menu":      return need([["sales.rec", "a"], ["menu", "v"], ["records", "e"]], () => ok_({menu: safeMenu_()}));
      case "waiters":   return need([["sales.rec", "a"], ["records", "e"]], () => waiters_());
      case "submit":    return need([["sales.rec", "a"]], () => once_(d, () => submit_(d, user)));
      case "rep_sales": return need([[({daily: "sales.daily", weekly: "sales.weekly", monthly: "sales.monthly"})[d.mode], "v"]], () => repSales_(d));
      // ጥሬ ዕቃ
      case "inv_full":        return need([["stock.rec", "a"], ["stock.iss", "a"], ["stock.items", "v"]], () => ok_({cats: invRead_()}));
      case "stock_submit":    return need([["stock.rec", "a"]], () => once_(d, () => stockSubmit_(d, user)));
      case "inv_issue_list":  return need([["stock.iss", "a"]], () => invIssueList_());
      case "issue_submit":    return need([["stock.iss", "a"]], () => once_(d, () => issueSubmit_(d, user)));
      case "carry_list":      return need([["stock.carry", "v"]], () => carryList_(d));
      case "carry_submit":    return need([["stock.carry", "a"]], () => once_(d, () => carrySubmit_(d, user)));
      case "waste_list":      return need([["stock.wst", "a"]], () => invIssueList_());
      case "waste_submit":    return need([["stock.wst", "a"]], () => once_(d, () => wasteSubmit_(d, user)));
      case "inv_cat_add":     return need([["stock.items", "a"]], () => invCatAdd_(d));
      case "inv_item_add":    return need([["stock.items", "a"]], () => invItemAdd_(d));
      case "inv_cat_rename":  return need([["stock.items", "e"]], () => invCatRename_(d));
      case "inv_item_rename": return need([["stock.items", "e"]], () => invItemRename_(d));
      case "rep_stock":       return need([[({cur: "stock.cur", current: "stock.cur", total: "stock.total", daily: "stock.daily", weekly: "stock.weekly", monthly: "stock.monthly"})[d.mode], "v"]], () => repStock_(d));
      // ሰራተኞች
      case "emp_add":     return need([["payroll.emp", "a"]], () => once_(d, () => empAdd_(d, user)));
      case "emp_list":    return need([["payroll.pay", "a"], ["payroll.emp", "a"]], () => ok_({emps: readEmp_()}));
      case "waiter_next": return need([["payroll.emp", "a"]], () => ok_({code: nextWaiterCode_()}));
      case "pay_submit":  return need([["payroll.pay", "a"]], () => once_(d, () => paySubmit_(d, user)));
      case "rep_payroll": return need([["payroll.rep", "v"]], () => repPayroll_(d));
      // ወጪ
      case "opex_add": return need([["opex.rec", "a"]], () => once_(d, () => opexAdd_(d, user)));
      case "rep_opex": return need([["opex.rep", "v"]], () => repOpex_(d));
      case "rep_opex_month": return need([["opex.rep", "v"]], () => repOpexMonth_(d));
      case "rep_summary": return need([["summary", "v"]], () => repSummary_(d));
      case "rep_dash":    return need([["dash", "v"]], () => repDash_(d, user));
      case "alerts":      return json_(alertsFor_(user));
      // ዕቁብ
      case "equb_add":  return need([["equb.rec", "a"]], () => once_(d, () => equbAdd_(d, user)));
      case "equb_out":  return need([["equb.out", "a"]], () => once_(d, () => equbOut_(d, user)));
      case "equb_bal":  return need([["equb.out", "a"]], () => ok_({bal: equbBal_()}));
      case "rep_equb":  return need([["equb.rep", "v"]], () => repEqub_(d));
      // ውጫዊ ወጪ
      case "ext_add":   return need([["ext.rec", "a"]], () => once_(d, () => extAdd_(d, user)));
      case "rep_ext":   return need([[({daily: "ext.daily", month: "ext.mon", year: "ext.rep"})[d.mode], "v"]], () => repExt_(d));
      // ምናሌ ማስተካከያ
      case "menu_full":       return need([["menu", "v"]], () => menuFull_());
      case "menu_add":        return need([["menu", "a"]], () => menuInv_(menuAdd_(d)));
      case "menu_cat_add":    return need([["menu", "a"]], () => menuInv_(menuCatAdd_(d)));
      case "menu_update":     return need([["menu", "e"]], () => menuInv_(menuUpdate_(d)));
      case "menu_cat_rename": return need([["menu", "e"]], () => menuInv_(menuCatRename_(d)));
      case "menu_delete":     return need([["menu", "d"]], () => menuInv_(menuDelete_(d)));
      // ማስተካከያ / መሰረዝ
      case "rec_list":   return need([["records", "v"]], () => recList_(d, user));
      case "rec_update": return need([["records", "e"]], () => recUpdate_(d, user));
      case "rec_delete": return need([["records", "d"]], () => recDelete_(d, user));
      // ተጠቃሚዎች
      case "user_meta":   return need([["users", "a"], ["users", "v"], ["users", "e"]], () => userMeta_(user));
      case "users_list":  return need([["users", "v"]], () => usersList_());
      case "user_add":    return need([["users", "a"]], () => once_(d, () => userAdd_(d, user)));
      case "user_update": return need([["users", "e"]], () => userUpdate_(d, user));
      case "user_reset":  return need([["users", "e"]], () => userReset_(d, user));
      case "user_delete": return need([["users", "d"]], () => userDelete_(d, user));
      // ቅርንጫፎች (Super Admin ብቻ)
      case "branch_list":   return isSup ? json_(branchList_()) : json_(err_("FORBIDDEN"));
      case "branch_add":    return isSup ? json_(branchAdd_(d)) : json_(err_("FORBIDDEN"));
      case "branch_update": return isSup ? json_(branchUpdate_(d)) : json_(err_("FORBIDDEN"));
      // Settings (Super Admin ብቻ)
      case "ew_get":    return isSup ? json_(ewGet_(d)) : json_(err_("FORBIDDEN"));
      case "ew_set":    return isSup ? json_(ewSet_(d)) : json_(err_("FORBIDDEN"));
      case "perm_get":  return isSup ? json_(permGet_()) : json_(err_("FORBIDDEN"));
      case "perm_set":  return isSup ? json_(permSet_(d)) : json_(err_("FORBIDDEN"));
      case "role_add":  return isSup ? json_(roleAdd_(d)) : json_(err_("FORBIDDEN"));
      case "role_del":  return isSup ? json_(roleDel_(d)) : json_(err_("FORBIDDEN"));
    }
    return json_(err_("UNKNOWN"));
  } catch (err) {
    return json_(err_(typeof err === "string" ? err : String((err && err.message) || err)));
  }
}

/* ================== ቅርንጫፎች (Branches) ==================
   Branches ሺት (ማስተር ፋይል ውስጥ): A BranchID, B ስም, C Spreadsheet ID (ባዶ = ይህ ማስተር ፋይል ራሱ), D Active (Y/N)
   አንድ ጥያቄ ሲመጣ doPost ተጠቃሚው የተፈቀደለትን ቅርንጫፍ አረጋግጦ CUR_BR_ ይወስናል፤ ከዚያ በኋላ ሁሉም የዳታ ሺቶች
   (ss_ ሲጠራ) ከዚያ ቅርንጫፍ ፋይል ይነበባሉ/ይጻፋሉ። Users/Role Permissions/Branches/Edit Windows ሁልጊዜ ከማስተር ነው። */
const BRANCH_SHEET = "Branches";
const BRANCH_HEAD  = ["BranchID", "የቅርንጫፍ ስም", "Spreadsheet ID (ባዶ = ይህ ማስተር ፋይል)", "Active (Y/N)"];
const ALL_TAG = "ALL";
// ከቅርንጫፍ ምርጫ ነጻ የሆኑ (ማስተር ዳታ ብቻ የሚነኩ) እና ለ "ሁሉም ቅርንጫፍ" የተፈቀዱ ሪፖርቶች
const GLOBAL_ACTS_ = ["user_meta", "users_list", "user_add", "user_update", "user_reset", "user_delete",
  "ew_set", "perm_get", "perm_set", "role_add", "role_del", "branch_list", "branch_add", "branch_update", "alerts"];
const ALL_OK_ = ["rep_sales", "rep_stock", "rep_payroll", "rep_opex", "rep_opex_month", "rep_summary", "rep_equb", "rep_ext", "rep_dash"];
let CUR_BR_ = "", CUR_ALL_ = false, ALLOWED_ = [], SS_MEM_ = {};

const masterSS_ = () => SpreadsheetApp.getActiveSpreadsheet();
const isGlobalSheet_ = n => n === USERS_SHEET || n === PERM_SHEET || n === BRANCH_SHEET || n === EW_SHEET;
const brInv_ = () => CacheService.getScriptCache().remove("br_v1");
const bkey_ = k => k + "_" + CUR_BR_;
const waiterSeqKey_ = () => "WAITER_SEQ_" + CUR_BR_;

function branchesAll_() {
  const c = CacheService.getScriptCache(), h = c.get("br_v1");
  if (h) { try { return JSON.parse(h); } catch (e) {} }
  const ss = masterSS_();
  let sh = ss.getSheetByName(BRANCH_SHEET);
  if (!sh) {   // መጀመሪያ ሲጠራ በራሱ ይፈጠራል፤ b1 = ይህ ማስተር ፋይል
    sh = ss.insertSheet(BRANCH_SHEET);
    sh.getRange(1, 1, 1, 4).setValues([BRANCH_HEAD]).setFontWeight("bold").setBackground("#1f5c4a").setFontColor("#ffffff");
    sh.setFrozenRows(1);
    sh.getRange(2, 1, 1, 4).setNumberFormat("@").setValues([["b1", "ዋና ቅርንጫፍ", "", "Y"]]);
  }
  const last = sh.getLastRow();
  const out = last < 2 ? [] : sh.getRange(2, 1, last - 1, 4).getValues().map((v, i) => ({
    row: i + 2, id: String(v[0]).trim(), name: String(v[1]).trim(), ssid: String(v[2]).trim(),
    active: String(v[3]).trim().toUpperCase() !== "N"
  })).filter(b => b.id);
  try { c.put("br_v1", JSON.stringify(out), 600); } catch (e) {}
  return out;
}
const activeBranches_ = () => branchesAll_().filter(b => b.active);
const brName_ = id => (branchesAll_().filter(b => b.id === id)[0] || {}).name || id;

// ተጠቃሚው የሚፈቀድለት ቅርንጫፎች (ባዶ = የመጀመሪያው ንቁ ቅርንጫፍ፤ Super Admin / "ALL" = ሁሉም ንቁ)
function allowedBr_(u) {
  const act = activeBranches_().map(b => b.id), raw = String(u.br || "").trim();
  if (isSuper_(u.role) || raw.toUpperCase() === ALL_TAG) return act;
  if (!raw) return act.slice(0, 1);
  const want = raw.split(/[,\s;]+/).map(x => x.toLowerCase()).filter(Boolean);
  return act.filter(id => want.indexOf(id.toLowerCase()) >= 0);
}
function branchSS_(id) {
  if (SS_MEM_[id]) return SS_MEM_[id];
  const b = branchesAll_().filter(x => x.id === id)[0];
  if (!b) throw "BRANCH_DENIED";
  const ss = b.ssid ? SpreadsheetApp.openById(b.ssid) : masterSS_();
  SS_MEM_[id] = ss;
  return ss;
}
function curSS_() { if (!CUR_BR_) throw "BRANCH_REQUIRED"; return branchSS_(CUR_BR_); }
function ss_(name) { return isGlobalSheet_(name) ? masterSS_() : curSS_(); }

function brCtx_() { return {br: CUR_BR_, all: CUR_ALL_}; }
function brRestore_(sv) { CUR_BR_ = sv.br; CUR_ALL_ = sv.all; }
// fn ን ለእያንዳንዱ የተፈቀደ ቅርንጫፍ ያሰራና የተመለሱትን ዝርዝሮች ያጣምራል
function eachBr_(fn) {
  const sv = brCtx_(), out = [];
  try {
    CUR_ALL_ = false;
    ALLOWED_.forEach(id => { CUR_BR_ = id; fn(id).forEach(x => out.push(x)); });
  } finally { brRestore_(sv); }
  return out;
}

/* ----- ቅርንጫፍ አስተዳደር (Super Admin) ----- */
function branchList_() {
  return ok_({branches: branchesAll_().map(b => ({id: b.id, name: b.name, active: b.active, own: !!b.ssid,
    url: b.ssid ? "https://docs.google.com/spreadsheets/d/" + b.ssid : masterSS_().getUrl()}))});
}
function branchAdd_(d) {
  const name = str_(d.name, 60), src = str_(d.copyFrom, 30), ssid0 = str_(d.ssid, 120);
  if (!name) return err_("BAD_NAME");
  return withLock_(() => {
    brInv_();
    const all = branchesAll_();
    if (all.some(b => b.name.toLowerCase() === name.toLowerCase())) return err_("BRANCH_EXISTS");
    let n = 0; all.forEach(b => { const m = /^b(\d+)$/i.exec(b.id); if (m) n = Math.max(n, +m[1]); });
    const id = "b" + (n + 1);
    let ss;
    if (ssid0) ss = SpreadsheetApp.openById(ssid0);
    else {
      ss = SpreadsheetApp.create(masterSS_().getName() + " - " + name);
      try {   // ከማስተሩ ጋር በአንድ ፎልደር ያስቀምጣል
        const it = DriveApp.getFileById(masterSS_().getId()).getParents();
        if (it.hasNext()) DriveApp.getFileById(ss.getId()).moveTo(it.next());
      } catch (e) { console.error(e); }
    }
    // ምናሌ እና የጥሬ ዕቃ ዝርዝር ከሌላ ቅርንጫፍ መቅዳት (ከተፈለገ) — ከዚያ በኋላ እያንዳንዱ የራሱ ነው
    const from = src ? all.filter(b => b.id === src)[0] : null;
    if (from) {
      const sss = branchSS_(from.id);
      [MENU_SHEET, INV_SHEET].forEach(sn => {
        const sh = sss.getSheetByName(sn);
        if (sh && !ss.getSheetByName(sn)) sh.copyTo(ss).setName(sn);
      });
    }
    if (!ss.getSheetByName(MENU_SHEET)) ss.insertSheet(MENU_SHEET);
    const def = ss.getSheetByName("Sheet1");
    if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
    const msh = masterSS_().getSheetByName(BRANCH_SHEET);
    msh.getRange(msh.getLastRow() + 1, 1, 1, 4).setNumberFormat("@").setValues([[id, safe_(name), ss.getId(), "Y"]]);
    brInv_();
    return ok_({id: id, url: ss.getUrl()});
  });
}
function branchUpdate_(d) {
  const id = str_(d.id, 30), name = d.name == null ? null : str_(d.name, 60);
  return withLock_(() => {
    brInv_();
    const all = branchesAll_(), b = all.filter(x => x.id === id)[0];
    if (!b) return err_("STALE");
    const sh = masterSS_().getSheetByName(BRANCH_SHEET);
    if (name !== null) {
      if (!name) return err_("BAD_NAME");
      if (all.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return err_("BRANCH_EXISTS");
      sh.getRange(b.row, 2).setValue(safe_(name));
    }
    if (d.active !== undefined && d.active !== null) {
      const on = d.active === true || d.active === "Y";
      if (!on && all.filter(x => x.active && x.id !== id).length < 1) return err_("LAST_BRANCH");
      sh.getRange(b.row, 4).setValue(on ? "Y" : "N");
    }
    brInv_(); usersInv_();
    return ok_({});
  });
}

/* ================== ሺት አጋዥ ================== */
function sheet_(name, headers) {
  const ss = ss_(name);
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    if (sh.getMaxColumns() < headers.length) sh.insertColumnsAfter(sh.getMaxColumns(), headers.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold").setBackground("#1f5c4a").setFontColor("#ffffff");
    sh.setFrozenRows(1);
  }
  return sh;
}
function appendRows_(sh, rows) {
  const need = rows[0].length;
  if (sh.getMaxColumns() < need) sh.insertColumnsAfter(sh.getMaxColumns(), need - sh.getMaxColumns());
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, need).setValues(rows);
}
function readRows_(name, n) {
  const sh = ss_(name).getSheetByName(name);
  if (!sh) return [];
  const last = sh.getLastRow();
  if (last < 2) return [];
  if (sh.getMaxColumns() < n) sh.insertColumnsAfter(sh.getMaxColumns(), n - sh.getMaxColumns());
  return sh.getRange(2, 1, last - 1, n).getValues().map((v, i) => ({row: i + 2, v: v}));
}

/* ================== ተጠቃሚዎች: መዝገብ / ማስተካከል ================== */
function userMeta_(actor) {
  const roles = permData_().roles.filter(r => isSuper_(actor.role) || !isSuper_(r));
  const act = activeBranches_(), mine = isSuper_(actor.role) ? act.map(b => b.id) : allowedBr_(actor);
  const brs = act.filter(b => mine.indexOf(b.id) >= 0).map(b => ({id: b.id, name: b.name}));
  return ok_({roles: roles, nextId: userId_(nextUserNo_(usersAll_())), branches: brs, canAll: isSuper_(actor.role) || brs.length === act.length});
}
function usersList_() {
  return ok_({users: usersAll_().map(u => ({code: u.code, name: u.name, sex: u.sex, role: u.role, email: u.email,
    all: isSuper_(u.role) || u.br.toUpperCase() === ALL_TAG, brs: allowedBr_(u)}))});
}
// ለተጠቃሚው የሚሰጡ ቅርንጫፎች -> "ALL" ወይም "b1,b2" (null = ምንም ትክክለኛ ቅርንጫፍ አልተመረጠም)
function brValue_(list, actor, role, existingIds) {
  if (isSuper_(role)) return ALL_TAG;
  const act = activeBranches_().map(b => b.id);
  const mine = isSuper_(actor.role) ? act : allowedBr_(actor);
  let arr = (Array.isArray(list) ? list : []).map(x => str_(x, 30).toLowerCase());
  if (arr.indexOf("all") >= 0) { if (mine.length === act.length) return ALL_TAG; arr = mine.map(x => x.toLowerCase()); }
  let out = act.filter(id => arr.indexOf(id.toLowerCase()) >= 0 && mine.indexOf(id) >= 0);
  if (existingIds) out = act.filter(id => out.indexOf(id) >= 0 || (existingIds.indexOf(id) >= 0 && mine.indexOf(id) < 0));   // ተጠቃሚውን የሚያስተካክለው የማያያቸውን ቅርንጫፎች አያጠፋም
  if (!out.length) return null;
  return out.join(",");
}
function userAdd_(d, actor) {
  const name = str_(d.name, 100), role = str_(d.role, 60), email = str_(d.email, 120).toLowerCase(), g = genderKey_(d.sex);
  if (!name) return err_("BAD_NAME");
  if (g === "u") return err_("BAD_GENDER");
  if (!role) return err_("BAD_ROLE");
  if (email && !EMAIL_RE.test(email)) return err_("BAD_EMAIL");
  const res = withLock_(() => {
    usersInv_();
    const rn = permData_().roles.filter(r => r.toLowerCase() === role.toLowerCase())[0];
    if (!rn) return err_("BAD_ROLE");
    if (isSuper_(rn) && !isSuper_(actor.role)) return err_("FORBIDDEN");
    const brv = brValue_(d.branches, actor, rn);
    if (!brv) return err_("BAD_BRANCH");
    const sh = usersSheet_(), all = usersAll_(), n = nextUserNo_(all), id = userId_(n);
    PropertiesService.getScriptProperties().setProperty("USER_SEQ", String(n));
    appendRows_(sh, [[stamp_(), safe_(name), genderText_(g), rn, safe_(email), id, "", "Y", who_(actor), brv]]);
    setPass_(sh.getLastRow(), DEFAULT_PASS, true);
    return ok_({code: id});
  });
  if (res && res.ok && res.code && email) res.mailed = sendWelcome_(name, res.code, email);   // ኢሜይል ከተሰጠ እንኳን ደህና መጡ መልእክት ይላካል
  return res;
}
// አዲስ ተጠቃሚ ሲመዘገብ የኢሜይሉን ባለቤት ስም ጠቅሶ User ID እና የመጀመሪያ የይለፍ ቃል ይልካል (ላይሳካ ይችላል፤ ምዝገባውን አያበላሽም)
function sendWelcome_(name, code, email) {
  try {
    MailApp.sendEmail({
      to: email, name: "Amana Cafe",
      subject: "Amana Cafe Management System - እንኳን ደህና መጡ / Welcome",
      body: "ውድ " + name + "፣\n\n" +
        "ወደ አማና ካፌ ማኔጅመንት ሲስተም እንኳን ደህና መጡ!\n" +
        "የመግቢያ መረጃዎ ይህ ነው፦\n\n" +
        "User ID: " + code + "\n" +
        "የይለፍ ቃል (Password): " + DEFAULT_PASS + "\n\n" +
        "ለደህንነትዎ ለመጀመሪያ ጊዜ ሲገቡ የይለፍ ቃልዎን እንዲቀይሩ ይጠየቃሉ። ይህን መልእክት ለሌላ ሰው አያጋሩ።\n\n" +
        "----------------------------------------\n\n" +
        "Dear " + name + ",\n\n" +
        "Welcome to the Amana Cafe Management System!\n" +
        "Here are your sign-in details:\n\n" +
        "User ID: " + code + "\n" +
        "Password: " + DEFAULT_PASS + "\n\n" +
        "For your security you will be asked to change your password at your first sign-in. Please do not share this message."
    });
    return true;
  } catch (e) { console.error(e); return false; }
}
function userUpdate_(d, actor) {
  const code = str_(d.code, 40), name = str_(d.name, 100), role = str_(d.role, 60), email = str_(d.email, 120).toLowerCase(), g = genderKey_(d.sex);
  if (!name) return err_("BAD_NAME");
  if (g === "u") return err_("BAD_GENDER");
  if (email && !EMAIL_RE.test(email)) return err_("BAD_EMAIL");
  return withLock_(() => {
    usersInv_();
    const all = usersAll_(), u = all.filter(x => x.code.toLowerCase() === code.toLowerCase())[0];
    if (!u) return err_("NO_USER");
    const rn = permData_().roles.filter(r => r.toLowerCase() === role.toLowerCase())[0];
    if (!rn) return err_("BAD_ROLE");
    if ((isSuper_(u.role) || isSuper_(rn)) && !isSuper_(actor.role)) return err_("FORBIDDEN");
    if (isSuper_(u.role) && !isSuper_(rn) && all.filter(x => isSuper_(x.role)).length < 2) return err_("LAST_SUPER");
    const brv = brValue_(d.branches, actor, rn, allowedBr_(u));
    if (!brv) return err_("BAD_BRANCH");
    const ush = usersSheet_();
    ush.getRange(u.row, 2, 1, 4).setValues([[safe_(name), genderText_(g), rn, safe_(email)]]);
    ush.getRange(u.row, 10).setNumberFormat("@").setValue(brv);
    usersInv_();
    return ok_({});
  });
}
function userReset_(d, actor) {
  return withLock_(() => {
    usersInv_();
    const u = userByCode_(str_(d.code, 40));
    if (!u) return err_("NO_USER");
    if (isSuper_(u.role) && !isSuper_(actor.role)) return err_("FORBIDDEN");
    setPass_(u.row, DEFAULT_PASS, true);
    return ok_({});
  });
}
function userDelete_(d, actor) {
  return withLock_(() => {
    usersInv_();
    const all = usersAll_(), u = all.filter(x => x.code.toLowerCase() === str_(d.code, 40).toLowerCase())[0];
    if (!u) return err_("NO_USER");
    if (u.code.toLowerCase() === actor.code.toLowerCase()) return err_("SELF_DELETE");
    if (isSuper_(u.role)) {
      if (!isSuper_(actor.role)) return err_("FORBIDDEN");
      if (all.filter(x => isSuper_(x.role)).length < 2) return err_("LAST_SUPER");
    }
    usersSheet_().deleteRow(u.row);
    usersInv_();
    return ok_({});
  });
}

/* ================== Settings: Role ፈቃዶች (Super Admin) ================== */
function permGet_() {
  const d = permData_();
  return ok_({roles: d.roles, map: d.map, res: RES});
}
function permSet_(d) {
  const role = str_(d.role, 40), p = d.perms || {};
  if (!role || isSuper_(role)) return err_("FORBIDDEN");
  return withLock_(() => {
    CacheService.getScriptCache().remove("perm_v1");
    const pd = permData_(), key = pd.roles.filter(r => r.toLowerCase() === role.toLowerCase())[0];
    if (!key) return err_("BAD_ROLE");
    const clean = {};
    RES_KEYS.forEach(k => {
      const want = String(p[k] || "");
      clean[k] = ["v", "a", "e", "d"].filter(b => want.indexOf(b) >= 0 && RES[k].indexOf(b) >= 0).join("");
      if (clean[k] && clean[k].indexOf("v") < 0 && !/^a$/.test(clean[k])) clean[k] = "v" + clean[k];   // Edit/Delete ያለ View አይሰራም
    });
    pd.map[key] = clean;
    savePerms_(permSheet_(), pd.roles, pd.map);
    return ok_({});
  });
}
function roleAdd_(d) {
  const name = str_(d.name, 40);
  if (name.length < 2) return err_("BAD_NAME");
  return withLock_(() => {
    CacheService.getScriptCache().remove("perm_v1");
    const pd = permData_();
    if (isSuper_(name) || pd.roles.some(r => r.toLowerCase() === name.toLowerCase())) return err_("ROLE_EXISTS");
    pd.roles.push(name); pd.map[name] = defPerm_(name);
    savePerms_(permSheet_(), pd.roles, pd.map);
    return ok_({});
  });
}
function roleDel_(d) {
  const name = str_(d.name, 40);
  if (!name || isSuper_(name)) return err_("FORBIDDEN");
  return withLock_(() => {
    CacheService.getScriptCache().remove("perm_v1"); usersInv_();
    if (usersAll_().some(u => u.role.toLowerCase() === name.toLowerCase())) return err_("ROLE_IN_USE");
    const pd = permData_(), roles = pd.roles.filter(r => r.toLowerCase() !== name.toLowerCase());
    delete pd.map[pd.roles.filter(r => r.toLowerCase() === name.toLowerCase())[0]];
    savePerms_(permSheet_(), roles, pd.map);
    return ok_({});
  });
}

/* ================== ወይተሮች (ከ Payroll ሺት: የስራ ድርሻቸው ወይተር የሆኑ) ================== */
function empSheet_() {
  const sh = curSS_().getSheetByName(PAYROLL_SHEET);
  if (sh && sh.getMaxColumns() < EMP_COLS) sh.insertColumnsAfter(sh.getMaxColumns(), EMP_COLS - sh.getMaxColumns());
  if (sh && sh.getLastRow() >= 1) {
    const h = sh.getRange(1, 5, 1, 2);
    const hv = h.getValues()[0];
    if (!String(hv[0]).trim()) sh.getRange(1, 5).setValue("ፆታ");
    if (!String(hv[1]).trim()) sh.getRange(1, 6).setValue("የወይተር ኮድ");
  }
  return sh;
}
function assignWaiterCodes_(sh) {
  if (!sh || sh.getLastRow() < 2) return;
  const n = sh.getLastRow() - 1;
  const vals = sh.getRange(2, 1, n, EMP_COLS).getValues();
  const props = PropertiesService.getScriptProperties();
  let max = Number(props.getProperty(waiterSeqKey_()) || 0);
  vals.forEach(r => { const m = new RegExp("^" + WAITER_PREFIX + "(\\d+)$", "i").exec(String(r[5]).trim()); if (m) max = Math.max(max, +m[1]); });
  let changed = false;
  vals.forEach(r => {
    if (!String(r[1]).trim() || !isWaiter_(r[2]) || String(r[5]).trim()) return;
    max++; r[5] = waiterCode_(max); changed = true;
  });
  if (changed) {
    sh.getRange(2, 6, n, 1).setNumberFormat("@").setValues(vals.map(r => [r[5]]));
    props.setProperty(waiterSeqKey_(), String(max));
  }
}
function nextWaiterCode_() {
  let max = Number(PropertiesService.getScriptProperties().getProperty(waiterSeqKey_()) || 0);
  const re = new RegExp("^" + WAITER_PREFIX + "(\\d+)$", "i");
  let pending = 0;
  const emps = readEmp_();
  emps.forEach(e => { const m = re.exec(e.code); if (m) max = Math.max(max, +m[1]); });
  emps.forEach(e => { if (isWaiter_(e.position) && !e.code) pending++; });
  return waiterCode_(max + pending + 1);
}
function waiters_() {
  let list = readEmp_().filter(e => isWaiter_(e.position));
  if (list.some(e => !e.code)) {
    withLock_(() => assignWaiterCodes_(empSheet_()));
    list = readEmp_().filter(e => isWaiter_(e.position));
  }
  return ok_({waiters: list.map(e => ({name: e.name, code: e.code}))});
}

/* ================== ሽያጭ መመዝገብ ================== */
function submit_(d, user) {
  if (!d.items || !d.items.length || d.items.length > 100) return err_("NO_ITEMS");
  const dt = dateIn_(d.date);
  if (!dt) return err_("BAD_DATE");
  const pay = d.pay === "account" ? "account" : "cash";
  return withLock_(() => {
    const sheet = sheet_(SALES_SHEET, SALES_HEAD);
    const pm = priceMap_(safeMenu_()), ts = stamp_();
    const waiter = safe_(str_(d.waiter, 60) || "ያልተለየ");
    const rows = d.items.map(it => {
      const qty = Math.max(1, Math.floor(Number(it.qty) || 0));
      const price = Number(pm[d.category + "|" + it.name]) || 0;
      return [ts, who_(user), waiter, safe_(str_(d.category, 100)), safe_(str_(it.name, 100)), qty, dt.text,
              safe_(str_(d.note, 500)), price, price * qty, payText_(pay)];
    });
    appendRows_(sheet, rows);
    return ok_({count: rows.length});
  });
}

/* ================== ንባብ ================== */
// ሽያጭ A..K: F ብዛት, G ቀን, I ዋጋ, J ድምር, K የክፍያ አይነት
function readSales_(pm) {
  const out = [];
  readRows_(SALES_SHEET, 11).forEach(o => {
    const r = o.v;
    const dt = parseEthDate_(r[6]), q = Number(r[5]);
    if (!dt || !q) return;
    const cat = String(r[3]).trim(), item = String(r[4]).trim();
    let amount = r[9] === "" ? NaN : Number(r[9]);
    if (!isFinite(amount)) {
      const p = r[8] === "" ? NaN : Number(r[8]);
      amount = q * (isFinite(p) ? p : (Number(pm[cat + "|" + item]) || 0));
    }
    out.push({category: cat, item: item, qty: q, amount: amount, date: dt, pay: isAcct_(r[10]) ? "account" : "cash"});
  });
  return out;
}
// ሁሉንም የዕቃ እንቅስቃሴ ያነባል: የድሮ Stock + Purchased Items (ገቢ) + Items Issued (ወጪ)
function readStock_() { return CUR_ALL_ ? eachBr_(() => readStock1_()) : readStock1_(); }
function readStock1_() {
  const out = [];
  const add = (sheet, fixed) => readRows_(sheet, 9).forEach(o => {
    const r = o.v, name = String(r[1]).trim(), q = Number(r[3]);
    if (!name || !(q > 0)) return;
    let amount = r[5] === "" ? NaN : Number(r[5]);
    if (!isFinite(amount)) amount = q * (Number(r[4]) || 0);
    out.push({name: name, key: name.toLowerCase(), type: fixed || (isOut_(r[2]) ? "out" : "in"), qty: q, amount: amount,
      date: parseEthDate_(r[6]), daily: String(r[8]).trim().toUpperCase() === "Y"});
  });
  add(LEGACY_STOCK); add(STOCK_SHEET, "in"); add(ISSUE_SHEET, "out");
  return out;
}

/* ================== ጥሬ ዕቃ: መደብ / እቃ ዝርዝር (Inventory Items: A መደብ, B ስም, C በየቀኑ Y/N) ================== */
const invInv_ = r => { CacheService.getScriptCache().remove(bkey_("inv_v1")); return r; };
const lc_ = s => String(s).trim().toLowerCase();
function invRead_() {
  const c = CacheService.getScriptCache(), h = c.get(bkey_("inv_v1"));
  if (h) { try { return JSON.parse(h); } catch (e) {} }
  const m = {}, cats = [];
  readRows_(INV_SHEET, 3).forEach(o => {
    const cat = String(o.v[0]).trim(), nm = String(o.v[1]).trim();
    if (!cat) return;
    const k = lc_(cat);
    if (!m[k]) { m[k] = {category: cat, items: []}; cats.push(m[k]); }
    if (nm) m[k].items.push({name: nm, daily: String(o.v[2]).trim().toUpperCase() === "Y"});
  });
  try { c.put(bkey_("inv_v1"), JSON.stringify(cats), 3600); } catch (e) {}
  return cats;
}
// አሁን በስቶር ያለ ብዛት እና አማካይ የግዢ ዋጋ (በእቃ ስም)
function stockCur_() {
  const m = {};
  readStock_().forEach(r => {
    const o = m[r.key] || (m[r.key] = {qty: 0, inQ: 0, inM: 0});
    if (r.type === "in") { o.qty += r.qty; o.inQ += r.qty; o.inM += r.amount; } else o.qty -= r.qty;
  });
  readWaste_().forEach(r => {   // የባከነ እቃ ከስቶር ይቀነሳል
    const o = m[r.key] || (m[r.key] = {qty: 0, inQ: 0, inM: 0});
    o.qty -= r.qty;
  });
  Object.keys(m).forEach(k => { m[k].qty = r2_(m[k].qty); m[k].avg = m[k].inQ > 0 ? m[k].inM / m[k].inQ : 0; });
  return m;
}
// ወጪ ለማድረግ: "በየቀኑ የሚገዙ" መጀመሪያ፣ ከዚያ መደቦች (እያንዳንዱ እቃ ከአሁኑ ብዛቱ ጋር)
function invIssueList_() {
  const cur = stockCur_(), daily = [];
  const cats = invRead_().map(c => ({category: c.category, items: c.items.map(i => {
    const s = cur[i.name.toLowerCase()] || {qty: 0}, o = {name: i.name, category: c.category, qty: s.qty, avg: r2_(s.avg || 0), daily: i.daily};
    if (i.daily) daily.push(o);
    return o;
  })}));
  return ok_({daily: daily, cats: cats});
}
function stockSubmit_(d, user) {
  const cat = str_(d.category, 100), dt = dateIn_(d.date);
  if (!cat) return err_("BAD_CAT");
  if (!dt) return err_("BAD_DATE");
  if (!d.items || !d.items.length || d.items.length > 100) return err_("NO_ITEMS");
  const rows = [], flags = {}, ts = stamp_(), w = who_(user);
  for (const it of d.items) {
    const name = str_(it.name, 100), q = num_(it.qty), p = num_(it.price);
    if (!name) return err_("BAD_NAME");
    if (!(q > 0)) return err_("BAD_QTY");
    if (!(p >= 0)) return err_("BAD_AMOUNT");
    flags[lc_(name)] = it.daily ? "Y" : "N";
    rows.push([ts, safe_(name), safe_(cat), q, p, r2_(q * p), dt.text, w, flags[lc_(name)]]);
  }
  return withLock_(() => {
    appendRows_(sheet_(STOCK_SHEET, PURCH_HEAD), rows);
    const inv = curSS_().getSheetByName(INV_SHEET);
    if (inv && inv.getLastRow() >= 2) {
      const last = inv.getLastRow(), v = inv.getRange(2, 1, last - 1, 3).getValues();
      let ch = false;
      v.forEach(r => {
        if (lc_(r[0]) !== lc_(cat)) return;
        const f = flags[lc_(r[1])];
        if (f !== undefined && String(r[2]).trim().toUpperCase() !== f) { r[2] = f; ch = true; }
      });
      if (ch) { inv.getRange(2, 3, last - 1, 1).setValues(v.map(r => [r[2]])); invInv_(); }
    }
    return ok_({count: rows.length});
  });
}
function issueSubmit_(d, user) {
  const dt = dateIn_(d.date);
  if (!dt) return err_("BAD_DATE");
  if (!d.items || !d.items.length || d.items.length > 100) return err_("NO_ITEMS");
  return withLock_(() => {
    const cur = stockCur_(), dm = {}, used = {}, rows = [], ts = stamp_(), w = who_(user);
    invRead_().forEach(c => c.items.forEach(i => { dm[lc_(i.name)] = i.daily; }));
    for (const it of d.items) {
      const name = str_(it.name, 100), q = num_(it.qty), k = lc_(name);
      if (!name) return err_("BAD_NAME");
      if (!(q > 0)) return err_("BAD_QTY");
      const s = cur[k] || {qty: 0, avg: 0};
      used[k] = (used[k] || 0) + q;
      if (used[k] > s.qty + 1e-9) return err_("NOT_ENOUGH");
      rows.push([ts, safe_(name), safe_(str_(it.category, 100)), q, r2_(s.avg), r2_(q * s.avg), dt.text, w, dm[k] ? "Y" : "N"]);
    }
    appendRows_(sheet_(ISSUE_SHEET, ISSUE_HEAD), rows);
    return ok_({count: rows.length});
  });
}
function readWaste_() { return CUR_ALL_ ? eachBr_(() => readWaste1_()) : readWaste1_(); }
function readWaste1_() {
  const out = [];
  readRows_(WASTE_SHEET, 9).forEach(o => {
    const r = o.v, name = String(r[1]).trim(), q = Number(r[3]);
    if (!name || !(q > 0)) return;
    let amount = r[5] === "" ? NaN : Number(r[5]);
    if (!isFinite(amount)) amount = q * (Number(r[4]) || 0);
    out.push({name: name, key: name.toLowerCase(), qty: q, amount: amount, date: parseEthDate_(r[6])});
  });
  return out;
}
function wasteSubmit_(d, user) {
  const dt = dateIn_(d.date);
  if (!dt) return err_("BAD_DATE");
  if (!d.items || !d.items.length || d.items.length > 100) return err_("NO_ITEMS");
  return withLock_(() => {
    const cur = stockCur_(), used = {}, rows = [], ts = stamp_(), w = who_(user);
    for (const it of d.items) {
      const name = str_(it.name, 100), q = num_(it.qty), p = num_(it.price), why = str_(it.reason, 300), k = lc_(name);
      if (!name) return err_("BAD_NAME");
      if (!(q > 0)) return err_("BAD_QTY");
      if (!(p >= 0)) return err_("BAD_AMOUNT");
      if (!why) return err_("BAD_REASON");
      const s = cur[k] || {qty: 0};
      used[k] = (used[k] || 0) + q;
      if (used[k] > s.qty + 1e-9) return err_("NOT_ENOUGH");
      rows.push([ts, safe_(name), safe_(str_(it.category, 100)), q, p, r2_(q * p), dt.text, w, safe_(why)]);
    }
    appendRows_(sheet_(WASTE_SHEET, WASTE_HEAD), rows);
    return ok_({count: rows.length});
  });
}
function renameIn_(name, n, test, col, nv) {
  const sh = curSS_().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return;
  if (sh.getMaxColumns() < n) sh.insertColumnsAfter(sh.getMaxColumns(), n - sh.getMaxColumns());
  const last = sh.getLastRow(), v = sh.getRange(2, 1, last - 1, n).getValues();
  let ch = false;
  v.forEach(r => { if (test(r)) { r[col] = nv; ch = true; } });
  if (ch) sh.getRange(2, col + 1, last - 1, 1).setValues(v.map(r => [r[col]]));
}
function invCatAdd_(d) {
  const name = str_(d.name, 100);
  if (!name) return err_("BAD_NAME");
  return withLock_(() => {
    if (invRead_().some(c => lc_(c.category) === lc_(name))) return err_("CAT_EXISTS");
    appendRows_(sheet_(INV_SHEET, INV_HEAD), [[safe_(name), "", "N"]]);
    return invInv_(ok_({}));
  });
}
function invItemAdd_(d) {
  const cat = str_(d.category, 100), name = str_(d.name, 100);
  if (!name) return err_("BAD_NAME");
  return withLock_(() => {
    const all = invRead_(), c = all.filter(x => lc_(x.category) === lc_(cat))[0];
    if (!c) return err_("STALE");
    if (all.some(x => x.items.some(i => lc_(i.name) === lc_(name)))) return err_("ITEM_EXISTS");
    const sh = sheet_(INV_SHEET, INV_HEAD);
    const blank = readRows_(INV_SHEET, 3).filter(o => lc_(o.v[0]) === lc_(cat) && !String(o.v[1]).trim())[0];
    if (blank) sh.getRange(blank.row, 2, 1, 2).setValues([[safe_(name), "N"]]);
    else appendRows_(sh, [[safe_(c.category), safe_(name), "N"]]);
    return invInv_(ok_({}));
  });
}
function invCatRename_(d) {
  const old = str_(d.oldName, 100), name = str_(d.name, 100);
  if (!name) return err_("BAD_NAME");
  return withLock_(() => {
    const all = invRead_();
    if (!all.some(c => lc_(c.category) === lc_(old))) return err_("STALE");
    if (lc_(old) !== lc_(name) && all.some(c => lc_(c.category) === lc_(name))) return err_("CAT_EXISTS");
    renameIn_(INV_SHEET, 3, r => lc_(r[0]) === lc_(old), 0, safe_(name));
    [STOCK_SHEET, ISSUE_SHEET, WASTE_SHEET].forEach(sn => renameIn_(sn, 9, r => lc_(r[2]) === lc_(old), 2, safe_(name)));
    return invInv_(ok_({}));
  });
}
function invItemRename_(d) {
  const cat = str_(d.category, 100), old = str_(d.oldName, 100), name = str_(d.name, 100);
  if (!name) return err_("BAD_NAME");
  return withLock_(() => {
    const all = invRead_(), c = all.filter(x => lc_(x.category) === lc_(cat))[0];
    if (!c || !c.items.some(i => lc_(i.name) === lc_(old))) return err_("STALE");
    if (lc_(old) !== lc_(name) && all.some(x => x.items.some(i => lc_(i.name) === lc_(name)))) return err_("ITEM_EXISTS");
    renameIn_(INV_SHEET, 3, r => lc_(r[0]) === lc_(cat) && lc_(r[1]) === lc_(old), 1, safe_(name));
    [STOCK_SHEET, ISSUE_SHEET, WASTE_SHEET].forEach(sn => renameIn_(sn, 9, r => lc_(r[1]) === lc_(old), 1, safe_(name)));
    renameIn_(LEGACY_STOCK, 9, r => lc_(r[1]) === lc_(old), 1, safe_(name));
    return invInv_(ok_({}));
  });
}
function readEmp_() { return CUR_ALL_ ? eachBr_(() => readEmp1_()) : readEmp1_(); }
function readEmp1_() {
  return readRows_(PAYROLL_SHEET, EMP_COLS).filter(o => String(o.v[1]).trim())
    .map(o => ({row: o.row, name: String(o.v[1]).trim(), position: String(o.v[2]).trim(), salary: Number(o.v[3]) || 0,
      gender: genderKey_(o.v[4]), code: String(o.v[5]).trim()}));
}
function readPay_() { return CUR_ALL_ ? eachBr_(() => readPay1_()) : readPay1_(); }
function readPay1_() {
  const out = [];
  readRows_(PAY_SHEET, 8).forEach(o => {
    const r = o.v, dt = parseEthDate_(r[3]);
    if (!String(r[1]).trim() || !dt) return;
    const s = Number(r[2]) || 0, b = Number(r[4]) || 0;
    out.push({name: String(r[1]).trim(), salary: s, bonus: b, note: String(r[5]).trim(), total: r[6] === "" ? s + b : Number(r[6]) || 0, date: dt});
  });
  return out;
}
function readOpex_(sn) { return CUR_ALL_ ? eachBr_(() => readOpex1_(sn)) : readOpex1_(sn); }
function readOpex1_(sn) {
  const ext = sn === EXT_SHEET;
  const out = [];
  readRows_(sn || OPEX_SHEET, ext ? 10 : 9).forEach(o => {
    const r = o.v, dt = parseEthDate_(r[4]), a = Number(r[3]);
    if (!String(r[1]).trim() || !dt || !isFinite(a)) return;
    out.push({payer: ext ? String(r[2]).trim() : "", file: ext ? String(r[9]).trim() : "", row: o.row, reason: String(r[1]).trim(), type: isTemp_(r[2]) ? "temp" : "fixed", amount: a, date: dt,
      cause: String(r[8] == null ? "" : r[8]).trim(), receipt: String(r[7] == null ? "" : r[7]).trim(), note: String(r[6] == null ? "" : r[6]).trim()});
  });
  return out;
}

/* ================== ስሌት ================== */
const byRange_ = (rows, from, to) => rows.filter(r => r.date && r.date.jdn >= from && r.date.jdn <= to);

function rankedReport_(title, rows) {
  const map = {};
  rows.forEach(r => {
    const k = r.category + "|" + r.item;
    const o = map[k] || (map[k] = {category: r.category, item: r.item, qty: 0, amount: 0, cash: 0, account: 0});
    o.qty += r.qty; o.amount += r.amount;
    if (r.pay === "account") o.account += r.amount; else o.cash += r.amount;
  });
  const list = Object.keys(map).map(k => map[k]).sort((a, b) => b.qty - a.qty || b.amount - a.amount);
  const sum = f => list.reduce((s, x) => s + x[f], 0);
  return {title: title, rows: list, total: sum("qty"), totalMoney: sum("amount"), totalCash: sum("cash"), totalAccount: sum("account")};
}

function monthlyGrid_(rows, y) {
  const grid = [];
  for (let d = 1; d <= 30; d++) {
    const line = [];
    for (let m = 1; m <= 13; m++) line.push(d <= daysIn_(m, y) ? 0 : null);
    grid.push(line);
  }
  let cash = 0, acct = 0;
  rows.forEach(r => {
    if (r.date && r.date.y === y && r.date.m >= 1 && r.date.m <= 13 && r.date.d >= 1 && r.date.d <= 30 && grid[r.date.d - 1][r.date.m - 1] !== null) {
      grid[r.date.d - 1][r.date.m - 1] += r.amount;
      if (r.pay === "account") acct += r.amount; else cash += r.amount;
    }
  });
  const monthTotals = new Array(13).fill(0);
  const rowTotals = grid.map(line => line.reduce((s, v) => s + (v || 0), 0));
  grid.forEach(line => line.forEach((v, i) => { if (v) monthTotals[i] += v; }));
  return {year: y, grid: grid, monthTotals: monthTotals, rowTotals: rowTotals, totalMoney: monthTotals.reduce((s, x) => s + x, 0), totalCash: cash, totalAccount: acct};
}
function monthlyReport_(rows, y) {
  return Object.assign(monthlyGrid_(rows, y), {title: "የ" + y + " ዓ.ል. ሽያጭ (ብር)", months: E_MONTHS});
}
const genStamp_ = () => Utilities.formatDate(new Date(), TZ, "dd/MM/yyyy HH:mm");

function salesPer_() {
  const per = {}, sv = brCtx_();
  try {
    CUR_ALL_ = false;
    ALLOWED_.forEach(id => { CUR_BR_ = id; per[id] = readSales_(priceMap_(safeMenu_())); });
  } finally { brRestore_(sv); }
  return per;
}
function subSales_(rows, d) {
  if (d.mode === "daily") { const dt = dateIn_(d.date); return dt ? rows.filter(x => x.date.jdn === dt.jdn) : []; }
  if (d.mode === "weekly") { const wr = weekRange_(+d.y, +d.m, +d.w); return wr ? byRange_(rows, wr.from, wr.to) : []; }
  return rows.filter(x => x.date.y === +d.y);
}
function repSales_(d) {
  let rows, per = null;
  if (CUR_ALL_) { per = salesPer_(); rows = []; Object.keys(per).forEach(k => per[k].forEach(x => rows.push(x))); }   // ሁሉም ቅርንጫፍ ተደምሮ
  else rows = readSales_(priceMap_(safeMenu_()));
  let rep;
  if (d.mode === "daily") {
    const dt = dateIn_(d.date);
    if (!dt) return err_("BAD_DATE");
    rep = rankedReport_("", rows.filter(x => x.date.jdn === dt.jdn));
  } else if (d.mode === "weekly") {
    const y = +d.y, m = +d.m, w = +d.w;
    const wr = (y > 1900 && m >= 1 && m <= 13) ? weekRange_(y, m, w) : null;
    if (!wr) return err_("BAD_DATE");
    rep = rankedReport_("", byRange_(rows, wr.from, wr.to));
    rep.range = {d1: wr.d1, d2: wr.d2};
  } else if (d.mode === "monthly") {
    const y = +d.y;
    if (!(y > 1900)) return err_("BAD_DATE");
    rep = monthlyGrid_(rows, y);
  } else return err_("UNKNOWN");
  rep.generated = genStamp_();
  if (per) rep.parts = ALLOWED_.map(id => {   // በቅርንጫፍ ማጠቃለያ
    const sub = subSales_(per[id], d);
    return {id: id, name: brName_(id), qty: sub.reduce((x, r) => x + r.qty, 0), money: r2_(sub.reduce((x, r) => x + r.amount, 0))};
  });
  return ok_({report: rep});
}

/* ----- ጥሬ ዕቃ ሪፖርት ----- */
function stockRanked_(rows) {
  const map = {};
  rows.forEach(r => {
    const k = r.key + "|" + r.type;
    if (!map[k]) map[k] = {item: r.name, type: r.type, qty: 0, amount: 0};
    map[k].qty += r.qty;
    map[k].amount += r.amount;
  });
  const list = Object.keys(map).map(k => map[k]).sort((a, b) => (a.type === b.type ? 0 : a.type === "in" ? -1 : 1) || b.amount - a.amount);
  const sum = t => r2_(list.filter(x => x.type === t).reduce((s, x) => s + x.amount, 0));
  return {rows: list, inMoney: sum("in"), outMoney: sum("out")};
}
function repStock_(d) {
  const kd = String(d.kinds == null ? "ds" : d.kinds), all = readStock_();
  // d = በየቀኑ የሚገዙ, s = ወቅታዊ ግዥ (ሁለቱም ከተመረጡ ይደመራሉ)
  const rows = (d.mode === "current" || d.mode === "total") ? all : all.filter(r => r.daily ? kd.indexOf("d") >= 0 : kd.indexOf("s") >= 0);
  let rep;
  if (d.mode === "daily") {
    const dt = dateIn_(d.date);
    if (!dt) return err_("BAD_DATE");
    rep = stockRanked_(byRange_(rows, dt.jdn, dt.jdn));
  } else if (d.mode === "weekly") {
    const y = +d.y, m = +d.m, w = +d.w;
    const wr = (y > 1900 && m >= 1 && m <= 13) ? weekRange_(y, m, w) : null;
    if (!wr) return err_("BAD_DATE");
    rep = stockRanked_(byRange_(rows, wr.from, wr.to));
    rep.range = {d1: wr.d1, d2: wr.d2};
  } else if (d.mode === "monthly") {
    const y = +d.y;
    if (!(y > 1900)) return err_("BAD_DATE");
    rep = {gridIn: monthlyGrid_(rows.filter(r => r.type === "in"), y), gridOut: monthlyGrid_(rows.filter(r => r.type === "out"), y)};
  } else if (d.mode === "current") {
    const map = {};
    rows.forEach(r => {
      const o = map[r.key] || (map[r.key] = {item: r.name, inQty: 0, inMoney: 0, outQty: 0});
      if (r.type === "in") { o.inQty += r.qty; o.inMoney += r.amount; } else o.outQty += r.qty;
    });
    readWaste_().forEach(r => {
      const o = map[r.key] || (map[r.key] = {item: r.name, inQty: 0, inMoney: 0, outQty: 0});
      o.outQty += r.qty;
    });
    const list = Object.keys(map).map(k => {
      const o = map[k], qty = r2_(o.inQty - o.outQty), avg = o.inQty > 0 ? o.inMoney / o.inQty : 0;
      return {item: o.item, qty: qty, value: r2_(qty * avg)};
    }).sort((a, b) => a.item.localeCompare(b.item));
    rep = {rows: list, totalValue: r2_(list.reduce((s, x) => s + x.value, 0))};
  } else if (d.mode === "total") {
    const map = {};
    rows.filter(r => r.type === "in").forEach(r => {
      const o = map[r.key] || (map[r.key] = {item: r.name, qty: 0, amount: 0});
      o.qty += r.qty; o.amount += r.amount;
    });
    const list = Object.keys(map).map(k => ({item: map[k].item, qty: r2_(map[k].qty), amount: r2_(map[k].amount)})).sort((a, b) => b.amount - a.amount);
    rep = {rows: list, totalQty: r2_(list.reduce((s, x) => s + x.qty, 0)), totalMoney: r2_(list.reduce((s, x) => s + x.amount, 0))};
  } else return err_("UNKNOWN");
  rep.generated = genStamp_();
  return ok_({report: rep});
}

/* ----- ፔይሮል ----- */
function empAdd_(d, user) {
  const name = str_(d.name, 100), pos = str_(d.position, 100), sal = num_(d.salary);
  const g = genderKey_(d.gender);
  if (!name) return err_("BAD_NAME");
  if (!(sal >= 0)) return err_("BAD_AMOUNT");
  if (g === "u") return err_("BAD_GENDER");
  return withLock_(() => {
    if (readEmp_().some(e => e.name.toLowerCase() === name.toLowerCase())) return err_("EMP_EXISTS");
    const sh = sheet_(PAYROLL_SHEET, ["ሰዓት", "የሰራተኛው ስም", "የስራ ድርሻ", "የደመወዝ መጠን", "ፆታ", "የወይተር ኮድ", "መዝጋቢ"]);
    empSheet_(); ensureHead_(sh, 7, "መዝጋቢ");
    assignWaiterCodes_(sh);
    let code = "";
    if (isWaiter_(pos)) {
      const props = PropertiesService.getScriptProperties();
      let max = Number(props.getProperty(waiterSeqKey_()) || 0);
      const re = new RegExp("^" + WAITER_PREFIX + "(\\d+)$", "i");
      readEmp_().forEach(x => { const m = re.exec(x.code); if (m) max = Math.max(max, +m[1]); });
      max++; code = waiterCode_(max);
      props.setProperty(waiterSeqKey_(), String(max));
    }
    appendRows_(sh, [[stamp_(), safe_(name), safe_(pos), sal, genderText_(g), code, who_(user)]]);
    return ok_({code: code});
  });
}
function paySubmit_(d, user) {
  const name = str_(d.employee, 100), sal = num_(d.salary), bon = d.bonus === "" || d.bonus == null ? 0 : num_(d.bonus);
  if (!name) return err_("BAD_NAME");
  if (!(sal >= 0) || !(bon >= 0)) return err_("BAD_AMOUNT");
  const dt = dateIn_(d.date);
  if (!dt) return err_("BAD_DATE");
  return withLock_(() => {
    const emp = readEmp_().filter(e => e.name.toLowerCase() === name.toLowerCase())[0];
    if (!emp) return err_("NO_EMP");
    if (!d.force && readPay_().some(p => p.name.toLowerCase() === emp.name.toLowerCase() && p.date.y === dt.y && p.date.m === dt.m)) return err_("DUP_PAY");
    const sh = sheet_(PAY_SHEET, ["ሰዓት", "የሰራተኛው ስም", "ደመወዝ", "የተከፈለበት ቀን", "ኮሚሽን/ቦነስ", "የቦነስ ማስታወሻ", "ጠቅላላ", "መዝጋቢ"]);
    ensureHead_(sh, 8, "መዝጋቢ");
    appendRows_(sh, [[stamp_(), safe_(emp.name), sal, dt.text, bon, safe_(str_(d.bonusNote, 300)), r2_(sal + bon), who_(user)]]);
    return ok_({});
  });
}
function repPayroll_(d) {
  const y = +d.y, m = +d.m;
  if (!(y > 1900) || !(m >= 1 && m <= 13)) return err_("BAD_DATE");
  const pays = readPay_().filter(p => p.date.y === y && p.date.m === m)
    .sort((a, b) => a.date.jdn - b.date.jdn || a.name.localeCompare(b.name))
    .map(p => ({name: p.name, salary: p.salary, bonus: p.bonus, note: p.note, total: p.total, date: p.date.d + " " + E_MONTHS[p.date.m - 1] + " " + p.date.y, d: p.date.d, m: p.date.m, y: p.date.y}));
  const emps = readEmp_();
  return ok_({report: {
    pays: pays, emps: emps,
    salary: r2_(pays.reduce((s, p) => s + p.salary, 0)),
    bonus: r2_(pays.reduce((s, p) => s + p.bonus, 0)),
    total: r2_(pays.reduce((s, p) => s + p.total, 0)),
    empSalary: r2_(emps.reduce((s, e) => s + e.salary, 0)),
    generated: genStamp_()
  }});
}

/* ----- ዳሽቦርድ ----- */
function repDash_() {
  const emps = readEmp_(), map = {}, order = [];
  const tot = {m: 0, f: 0, u: 0, all: 0};
  emps.forEach(e => {
    const k = posKey_(e.position);
    if (!map[k]) { map[k] = {key: k.indexOf("x:") === 0 ? "other" : k, label: e.position || "", m: 0, f: 0, u: 0, total: 0}; order.push(k); }
    const o = map[k], g = e.gender;
    o[g]++; o.total++; tot[g]++; tot.all++;
  });
  const groups = order.map(k => map[k]).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
  return ok_({report: {groups: groups, totals: tot, generated: genStamp_()}});
}

/* ----- ኦፐሬሽናል ወጪ (sn = ሺት ስም፤ ውጫዊ ወጪም ይህንኑ ይጠቀማል) ----- */
function opexAdd_(d, user, sn) {
  const reason = str_(d.reason, 150), a = num_(d.amount);
  if (!reason) return err_("BAD_NAME");
  if (!(a >= 0)) return err_("BAD_AMOUNT");
  const dt = dateIn_(d.date);
  if (!dt) return err_("BAD_DATE");
  return withLock_(() => {
    const sh = sheet_(sn || OPEX_SHEET, ["ሰዓት", "ዝርዝር መግለጫ", "አይነት (ቋሚ/ጊዜያዊ)", "ብር", "ቀን", "መዝጋቢ", "ተጨማሪ ማስታወሻ", "ደረሰኝ", "የወጣበት ምክንያት"]);
    ensureHead_(sh, 6, "መዝጋቢ"); ensureHead_(sh, 7, "ተጨማሪ ማስታወሻ"); ensureHead_(sh, 8, "ደረሰኝ"); ensureHead_(sh, 9, "የወጣበት ምክንያት");
    appendRows_(sh, [[stamp_(), safe_(reason), opexTypeText_(d.type), a, dt.text, who_(user), safe_(str_(d.note, 300)), safe_(str_(d.receipt, 100)), safe_(str_(d.cause, 150))]]);
    return ok_({});
  });
}
function repOpex_(d, sn) {
  const y = +d.y;
  if (!(y > 1900)) return err_("BAD_DATE");
  const map = {};
  readOpex_(sn).filter(r => r.date.y === y).forEach(r => {
    const k = r.reason.toLowerCase() + "|" + r.type;
    const o = map[k] || (map[k] = {reason: r.reason, type: r.type, months: new Array(13).fill(0), total: 0});
    o.months[r.date.m - 1] += r.amount;
    o.total += r.amount;
  });
  const rows = Object.keys(map).map(k => map[k]).sort((a, b) => (a.type === b.type ? 0 : a.type === "fixed" ? -1 : 1) || b.total - a.total);
  const monthTotals = new Array(13).fill(0);
  rows.forEach(r => r.months.forEach((v, i) => { monthTotals[i] += v; }));
  return ok_({report: {year: y, m: +d.m || 0, rows: rows, monthTotals: monthTotals, total: monthTotals.reduce((s, x) => s + x, 0), generated: genStamp_()}});
}

// የአንድ ወር ዝርዝር የወጪ ሪፖርት: አይነት, ዝርዝር መግለጫ, ብር, ደረሰኝ, ተጨማሪ ማስታወሻ (በቀን ቅደም ተከተል)
function repOpexMonth_(d, sn) {
  const y = +d.y, m = +d.m;
  if (!(y > 1900) || !(m >= 1 && m <= 13)) return err_("BAD_DATE");
  const rows = readOpex_(sn).filter(r => r.date.y === y && r.date.m === m)
    .sort((a, b) => a.date.jdn - b.date.jdn || a.row - b.row)
    .map(r => ({payer: r.payer, file: r.file, type: r.type, cause: r.cause, reason: r.reason, amount: r.amount, receipt: r.receipt, note: r.note, d: r.date.d}));
  let fixed = 0, temp = 0;
  rows.forEach(r => { if (r.type === "fixed") fixed += r.amount; else temp += r.amount; });
  return ok_({report: {y: y, m: m, rows: rows, fixed: r2_(fixed), temp: r2_(temp), total: r2_(fixed + temp), generated: genStamp_()}});
}

/* ----- ዕቁብ ----- */
function readEqub_() { return CUR_ALL_ ? eachBr_(() => readEqub1_()) : readEqub1_(); }
function readEqub1_() {
  const out = [];
  readRows_(EQUB_SHEET, 10).forEach(o => {
    const r = o.v, dt = parseEthDate_(r[4]), a = Number(r[2]);
    if (!dt || !isFinite(a)) return;
    out.push({kind: String(r[1]).trim(), amount: a, no: String(r[3]).trim(), date: dt, by: String(r[5]).trim(), receipt: String(r[6]).trim(), note: String(r[7]).trim(), dur: String(r[9] || "").trim()});
  });
  return out;
}
function readEqubOut_() { return CUR_ALL_ ? eachBr_(() => readEqubOut1_()) : readEqubOut1_(); }
function readEqubOut1_() {
  const out = [];
  readRows_(EQUB_OUT_SHEET, 6).forEach(o => {
    const r = o.v, dt = parseEthDate_(r[2]), a = Number(r[1]);
    if (!dt || !isFinite(a)) return;
    out.push({amount: a, date: dt, purpose: String(r[3]).trim(), mode: String(r[4]).trim()});
  });
  return out;
}
const equbBal_ = () => r2_(readEqub_().reduce((s, x) => s + x.amount, 0) - readEqubOut_().reduce((s, x) => s + x.amount, 0));

// ስክሪንሹት ወደ Drive ("Amana Cafe Receipts" ፎልደር) አስቀምጦ ሊንኩን ይመልሳል
function saveReceipt_(rc, prefix) {
  if (!rc || !rc.data) return "";
  const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)$/.exec(String(rc.data));
  if (!m || m[2].length > 4000000) throw "BAD_RECEIPT";
  const file = DriveApp.getFileById(curSS_().getId()), it = file.getParents();
  const parent = it.hasNext() ? it.next() : DriveApp.getRootFolder();
  const f = parent.getFoldersByName(RECEIPT_FOLDER), folder = f.hasNext() ? f.next() : parent.createFolder(RECEIPT_FOLDER);
  const nm = prefix + "_" + Utilities.formatDate(new Date(), TZ, "yyyyMMdd_HHmmss") + "." + m[1].split("/")[1];
  return folder.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], nm)).getUrl();
}
function equbAdd_(d, user) {
  const kind = EQUB_KINDS[d.kind] || str_(d.kind, 40), a = num_(d.amount), by = str_(d.by, 100), dt = dateIn_(d.date);
  if (!kind || !by) return err_("BAD_NAME");
  if (!(a > 0)) return err_("BAD_AMOUNT");
  if (!dt) return err_("BAD_DATE");
  return withLock_(() => {
    const url = saveReceipt_(d.receipt, "equb");
    const sh = sheet_(EQUB_SHEET, EQUB_HEAD); ensureHead_(sh, 10, EQUB_HEAD[9]);
    const dn = num_(d.dur), dur = dn > 0 ? dn + " " + (d.unit === "week" ? "ሳምንት" : "ወር") : "";
    appendRows_(sh, [[stamp_(), safe_(kind), a, safe_(str_(d.no, 20)), dt.text, safe_(by), url, safe_(str_(d.note, 300)), who_(user), dur]]);
    return ok_({});
  });
}
function equbOut_(d, user) {
  const dt = dateIn_(d.date), purpose = str_(d.purpose, 200), all = d.mode === "all";
  if (!dt) return err_("BAD_DATE");
  if (!purpose) return err_("BAD_NAME");
  return withLock_(() => {
    const bal = equbBal_(), a = all ? bal : num_(d.amount);
    if (!(a > 0)) return err_(all ? "EQUB_EMPTY" : "BAD_AMOUNT");
    if (a > bal + 1e-9) return err_("EQUB_LOW");
    appendRows_(sheet_(EQUB_OUT_SHEET, EQUB_OUT_HEAD), [[stamp_(), r2_(a), dt.text, safe_(purpose), all ? "ሁሉም" : "ከፊል", who_(user)]]);
    return ok_({bal: r2_(bal - a)});
  });
}
function repEqub_(d) {
  const y = +d.y;
  if (!(y > 1900)) return err_("BAD_DATE");
  const m = +d.m || 0, inM = x => !m || x.date.m === m;
  const ins = readEqub_().filter(inM), outs = readEqubOut_().filter(inM), mi = new Array(13).fill(0), mo = new Array(13).fill(0);
  const fmtD = o => o.d + " " + E_MONTHS[o.m - 1] + " " + o.y;
  ins.forEach(x => { if (x.date.y === y && x.date.m >= 1 && x.date.m <= 13) mi[x.date.m - 1] += x.amount; });
  outs.forEach(x => { if (x.date.y === y && x.date.m >= 1 && x.date.m <= 13) mo[x.date.m - 1] += x.amount; });
  const rows = ins.filter(x => x.date.y === y).sort((a, b) => a.date.jdn - b.date.jdn)
    .map(x => ({kind: x.kind, amount: x.amount, no: x.no, by: x.by, dur: x.dur, receipt: x.receipt, note: x.note, date: fmtD(x.date)}));
  const orows = outs.filter(x => x.date.y === y).sort((a, b) => a.date.jdn - b.date.jdn)
    .map(x => ({amount: x.amount, purpose: x.purpose, mode: x.mode, date: fmtD(x.date)}));
  const sum = a => r2_(a.reduce((s, x) => s + x, 0));
  return ok_({report: {year: y, rows: rows, orows: orows, monthIn: mi.map(r2_), monthOut: mo.map(r2_), totalIn: sum(mi), totalOut: sum(mo), balance: equbBal_(), generated: genStamp_()}});
}

function extAdd_(d, user) {
  const reason = str_(d.reason, 150), by = str_(d.by, 100), a = num_(d.amount), dt = dateIn_(d.date);
  if (!reason || !by) return err_("BAD_NAME");
  if (!(a >= 0)) return err_("BAD_AMOUNT");
  if (!dt) return err_("BAD_DATE");
  return withLock_(() => {
    const url = saveReceipt_(d.file, "bbg");
    const head = ["ሰዓት", "ዝርዝር መግለጫ", "ወጪ ያደረገው አካል", "ብር", "ቀን", "መዝጋቢ", "ተጨማሪ ማስታወሻ", "ደረሰኝ", "የወጣበት ምክንያት", "ደረሰኝ ፋይል"];
    const sh = sheet_(EXT_SHEET, head);
    ensureHead_(sh, 10, head[9]); sh.getRange(1, 3).setValue(head[2]);
    appendRows_(sh, [[stamp_(), safe_(reason), safe_(by), a, dt.text, who_(user), safe_(str_(d.note, 300)), safe_(str_(d.receipt, 100)), safe_(str_(d.cause, 150)), url]]);
    return ok_({});
  });
}

/* ----- ውጫዊ ወጪ (ከሌላ ሪፖርት ጋር አይደመርም) ----- */
function repExt_(d) {
  if (d.mode === "month") return repOpexMonth_(d, EXT_SHEET);
  if (d.mode === "year") return repOpex_(d, EXT_SHEET);
  if (d.mode === "daily") {
    const dt = dateIn_(d.date);
    if (!dt) return err_("BAD_DATE");
    const rows = readOpex_(EXT_SHEET).filter(r => r.date.jdn === dt.jdn).sort((a, b) => a.row - b.row)
      .map(r => ({payer: r.payer, file: r.file, type: r.type, cause: r.cause, reason: r.reason, amount: r.amount, receipt: r.receipt, note: r.note, d: r.date.d}));
    let fixed = 0, temp = 0;
    rows.forEach(r => { if (r.type === "fixed") fixed += r.amount; else temp += r.amount; });
    return ok_({report: {y: dt.y, m: dt.m, rows: rows, fixed: r2_(fixed), temp: r2_(temp), total: r2_(fixed + temp), generated: genStamp_()}});
  }
  return err_("UNKNOWN");
}

/* ----- የወር ሪፖርት (ማጠቃለያ) ----- */
function sumByMonth_(rows, y) {
  const a = new Array(13).fill(0);
  rows.forEach(r => { if (r.date && r.date.y === y && r.date.m >= 1 && r.date.m <= 13) a[r.date.m - 1] += r.amount != null ? r.amount : r.total; });
  return a.map(r2_);
}
// አሁን በስቶር ያለው እቃ ከየትኛው ወር ግዥ እንደመጣ (የቅርብ ግዥ በስቶር እንደቀረ ይቆጠራል — FIFO)፤ በዚያ ግዥ ዋጋ ይሰላል
function stockLeftByMonth_(y) {
  const items = {};
  const get = k => items[k] || (items[k] = {lots: [], out: 0});
  readStock_().forEach(r => {
    const o = get(r.key);
    if (r.type === "in") o.lots.push({jdn: r.date ? r.date.jdn : -1, y: r.date ? r.date.y : 0, m: r.date ? r.date.m : 0, q: r.qty, amount: r.amount});
    else o.out += r.qty;
  });
  readWaste_().forEach(r => { get(r.key).out += r.qty; });
  const a = new Array(13).fill(0);
  Object.keys(items).forEach(k => {
    const o = items[k];
    let left = o.lots.reduce((s, l) => s + l.q, 0) - o.out;
    if (!(left > 1e-9)) return;
    o.lots.sort((p, q) => q.jdn - p.jdn);   // አዲሱ መጀመሪያ
    for (const l of o.lots) {
      if (left <= 1e-9) break;
      const take = Math.min(left, l.q);
      left -= take;
      if (l.y === y && l.m >= 1 && l.m <= 13) a[l.m - 1] += take * (l.q > 0 ? l.amount / l.q : 0);
    }
  });
  return a.map(r2_);
}
function repSummary1_(d) {
  const y = +d.y;
  if (!(y > 1900)) return err_("BAD_DATE");
  const sales = sumByMonth_(readSales_(priceMap_(safeMenu_())), y);
  const purchase = sumByMonth_(readStock_().filter(r => r.type === "in"), y);
  const stock = stockLeftByMonth_(y);
  const waste = sumByMonth_(readWaste_(), y);
  const used = purchase.map((p, i) => r2_(p - stock[i] - waste[i]));   // ጥቅም ላይ የዋለ = ግዥ − በስቶር ያለ − ብክነት
  const payroll = sumByMonth_(readPay_(), y);
  const opex = sumByMonth_(readOpex_(), y);
  const diff = sales.map((s, i) => r2_(s - (used[i] + payroll[i] + opex[i])));
  // ዕቁብ: የወሩ የተመዘገበ ዕቁብ − በዚያ ወር ወጪ የተደረገ ዕቁብ፤ ከኔት ፕሮፊት (ልዩነት) ጋር ይደመራል
  const eIn = sumByMonth_(readEqub_(), y), eOut = sumByMonth_(readEqubOut_(), y);
  const equb = eIn.map((v, i) => r2_(v - eOut[i]));
  const diff2 = diff.map((v, i) => r2_(v + equb[i]));
  const tot = a => r2_(a.reduce((s, x) => s + x, 0));
  return ok_({report: {year: y, sales: sales, purchase: purchase, stock: stock, waste: waste, used: used, payroll: payroll, opex: opex, diff: diff, equb: equb, diff2: diff2,
    totals: {sales: tot(sales), purchase: tot(purchase), stock: tot(stock), waste: tot(waste), used: tot(used), payroll: tot(payroll), opex: tot(opex), diff: tot(diff), equb: tot(equb), diff2: tot(diff2)}, generated: genStamp_()}});
}

// ቅርንጫፍ በቅርንጫፍ ተሰልቶ ይደመራል (የእያንዳንዱ ቅርንጫፍ ስቶክ የራሱ ስለሆነ)
function sumDeep_(a, b) {
  if (typeof a === "number" && typeof b === "number") return r2_(a + b);
  if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => sumDeep_(x, b[i]));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const o = {}; Object.keys(a).forEach(k => { o[k] = k in b ? sumDeep_(a[k], b[k]) : a[k]; }); return o;
  }
  return a;
}
function repSummary_(d) {
  if (!CUR_ALL_) return repSummary1_(d);
  const y = +d.y;
  if (!(y > 1900)) return err_("BAD_DATE");
  const sv = brCtx_(), parts = [];
  let sum = null;
  try {
    CUR_ALL_ = false;
    ALLOWED_.forEach(id => {
      CUR_BR_ = id;
      const r = repSummary1_(d);
      if (!r.ok) throw r.error;
      const rep = Object.assign({}, r.report); delete rep.year; delete rep.generated;
      parts.push({id: id, name: brName_(id), totals: rep.totals});
      sum = sum ? sumDeep_(sum, rep) : rep;
    });
  } finally { brRestore_(sv); }
  if (!sum) return err_("BRANCH_DENIED");
  sum.year = y; sum.generated = genStamp_(); sum.parts = parts;
  return ok_({report: sum});
}

/* ================== Dashboard + የዕለት ምዝገባ ማስታወሻ ==================
   * rep_dash: ዋና ቁጥሮች (ሽያጭ፣ ግዥ፣ ወጪ፣ ልዩነት)፣ የሽያጭ አዝማሚያ፣ ከፍተኛ እቃዎች፣ የወጪ ክፍፍል፣ ስቶክ፣ እና ማሳሰቢያዎች።
     ካርዶች የሚታዩት ተጠቃሚው ባለው የ View ፈቃድ መሰረት ነው። ሁሉም ቅርንጫፍ ሲመረጥ ተደምሮ + የቅርንጫፍ ንጽጽር ይመጣል።
   * ማሳሰቢያ: የዛሬ ሽያጭ ወይም ወጪ የተደረጉ እቃዎች (Items Issued) ካልተመዘገቡ
       - ሽያጭ → ለማናጀሩ እና ለካሸሩ፣  ወጪ የተደረጉ እቃዎች → ለማናጀሩ
     በቀን 2 ጊዜ (REMIND_HOURS) በኢሜይል ይላካል፤ በመተግበሪያውም ውስጥ ይታያል። setupReminders() ን አንድ ጊዜ Run ያድርጉ። */
let REMIND_HOURS = [15, 20];   // በኢትዮጵያ (አዲስ አበባ) ሰዓት፣ 24 ሰዓት አቆጣጠር: 15 = 9:00 ከሰዓት፣ 20 = 2:00 ከሰዓት
const APP_URL = "";            // (አማራጭ) ሲስተሙ የሚከፈትበት ድረ-ገጽ አድራሻ — በኢሜይሉ ውስጥ ሊንክ ሆኖ ይገባል
const nowHour_ = () => Number(Utilities.formatDate(new Date(), TZ, "H"));
function roleKind_(role) {
  if (isSuper_(role)) return "super";
  const s = normTxt_(role);
  if (/manager|ማናጀር|አስኪያጅ/.test(s)) return "manager";
  if (/cash|ካሸር|ካሺር|ካሽር|ካሼር/.test(s)) return "cashier";
  return "other";
}
function branchPeople_(id) {
  const out = {managers: [], cashiers: []};
  usersAll_().forEach(u => {
    if (allowedBr_(u).indexOf(id) < 0) return;
    const k = roleKind_(u.role);
    if (k === "manager") out.managers.push(u); else if (k === "cashier") out.cashiers.push(u);
  });
  return out;
}
// አሁን ባለው ቅርንጫፍ (CUR_BR_) ዛሬ ያልተመዘገበውን ይመልሳል
function dashAlerts_(ignoreHour, salesRows, stockRows) {
  if (!ignoreHour && nowHour_() < REMIND_HOURS[0]) return [];
  const today = todayJdn_(), br = CUR_BR_, out = [];
  const sr = salesRows || readSales_(priceMap_(safeMenu_())), st = stockRows || readStock_();
  const base = {branch: br, branchName: brName_(br), manager: branchPeople_(br).managers.map(u => u.name).join("፣ ")};
  if (!sr.some(r => r.date && r.date.jdn === today)) out.push(Object.assign({kind: "sales"}, base));
  if (!st.some(r => r.type === "out" && r.date && r.date.jdn === today)) out.push(Object.assign({kind: "issue"}, base));
  return out;
}
// ማናጀር: ሁለቱንም፣ ካሸር: ሽያጭን ብቻ፣ Super Admin: ሁለቱንም (ለተፈቀደለት ቅርንጫፍ)
function alertsFor_(user) {
  const kind = roleKind_(user.role), out = [], sv = brCtx_();
  if (kind === "other") return ok_({alerts: []});
  try {
    CUR_ALL_ = false;
    allowedBr_(user).forEach(id => {
      CUR_BR_ = id;
      dashAlerts_(false).forEach(a => { if (kind !== "cashier" || a.kind === "sales") out.push(a); });
    });
  } finally { brRestore_(sv); }
  return ok_({alerts: out});
}

function dashCan_(user) {
  return {
    sales: canAny_(user, [["sales.weekly", "v"], ["sales.monthly", "v"]]),   // የወር/ዓመት ድምር፣ አዝማሚያ እና ከፍተኛ እቃዎች (ዕለታዊ ብቻ የሚያይ የዛሬ ሽያጭ ብቻ ያያል)
    today: canAny_(user, [["sales.rec", "a"], ["sales.daily", "v"], ["sales.weekly", "v"], ["sales.monthly", "v"]]),
    purch: canAny_(user, [["stock.total", "v"], ["stock.monthly", "v"], ["stock.cur", "v"]]),
    stock: canAny_(user, [["stock.cur", "v"], ["stock.total", "v"]]),
    fin: can_(user, "summary", "v")
  };
}
// አንድ ቅርንጫፍ (CUR_BR_) ዳሽቦርድ ዳታ
function dashOne_(period, can) {
  const todayJ = todayJdn_(), td = jdnToEth_(todayJ), y = td.y, m = td.m;
  const salesRows = readSales_(priceMap_(safeMenu_())), stockRows = readStock_();
  const inP = r => r.date && r.date.y === y && (period === "year" || r.date.m === m);
  const core = {}, res = {top: [], alerts: dashAlerts_(false, salesRows, stockRows), trendKind: "", cur: 0};
  if (can.today) core.today = {sales: r2_(salesRows.filter(r => r.date && r.date.jdn === todayJ).reduce((x, r) => x + r.amount, 0))};
  let sum = null;
  if (can.sales || can.purch || can.fin) sum = repSummary1_({y: y}).report;
  if (sum) {
    const pick = a => period === "year" ? r2_(a.reduce((x, v) => x + v, 0)) : a[m - 1];
    const prv = a => a[m - 2];
    const exp = sum.used.map((u, i) => r2_(u + sum.payroll[i] + sum.opex[i]));   // ወጪ = ጥቅም ላይ የዋለ + ደመወዝ + የአገልግሎት ወጪ
    const kpi = {}, prev = {}, hasPrev = period === "month" && m > 1;
    if (can.sales) { kpi.sales = pick(sum.sales); if (hasPrev) prev.sales = prv(sum.sales); }
    if (can.purch) { kpi.purchase = pick(sum.purchase); if (hasPrev) prev.purchase = prv(sum.purchase); }
    if (can.fin) {
      kpi.expense = pick(exp); kpi.diff = pick(sum.diff);
      if (hasPrev) { prev.expense = prv(exp); prev.diff = prv(sum.diff); }
      core.split = {used: pick(sum.used), payroll: pick(sum.payroll), opex: pick(sum.opex)};
    }
    core.kpi = kpi; core.prev = hasPrev ? prev : null;
    if (can.sales) {
      if (period === "year") { core.trend = sum.sales.slice(); res.trendKind = "month"; res.cur = m - 1; }
      else {
        const a = new Array(daysIn_(m, y)).fill(0);
        salesRows.forEach(r => { if (r.date && r.date.y === y && r.date.m === m && r.date.d >= 1 && r.date.d <= a.length) a[r.date.d - 1] += r.amount; });
        core.trend = a.map(r2_); res.trendKind = "day"; res.cur = td.d - 1;
      }
      const tm = {};
      salesRows.filter(inP).forEach(r => { const o = tm[r.item] || (tm[r.item] = {name: r.item, qty: 0, amount: 0}); o.qty += r.qty; o.amount += r.amount; });
      res.top = Object.keys(tm).map(k => tm[k]).sort((a, b) => b.amount - a.amount).slice(0, 20);
    }
  }
  if (can.stock) {
    const cur = stockCur_();
    let value = 0, items = 0;
    Object.keys(cur).forEach(k => { if (cur[k].qty > 0) { value += cur[k].qty * cur[k].avg; items++; } });
    const waste = readWaste_().filter(inP).reduce((x, r) => x + (r.amount != null ? r.amount : r.total), 0);
    core.stock = {value: r2_(value), waste: r2_(waste), items: items};
  }
  res.core = core;
  return res;
}
function repDash_(d, user) {
  const period = d.period === "year" ? "year" : "month", can = dashCan_(user), td = jdnToEth_(todayJdn_());
  let core = null, top = {}, alerts = [], tk = "", cur = 0, branches = null;
  if (!CUR_ALL_) {
    const r = dashOne_(period, can);
    core = r.core; r.top.forEach(t => { top[t.name] = t; }); alerts = r.alerts; tk = r.trendKind; cur = r.cur;
  } else {
    const sv = brCtx_(), parts = [];
    try {
      CUR_ALL_ = false;
      ALLOWED_.forEach(id => {
        CUR_BR_ = id;
        const r = dashOne_(period, can), k = r.core.kpi || {};
        parts.push({id: id, name: brName_(id), sales: k.sales, expense: k.expense, diff: k.diff});
        core = core ? sumDeep_(core, r.core) : r.core;
        r.top.forEach(t => { const o = top[t.name] || (top[t.name] = {name: t.name, qty: 0, amount: 0}); o.qty += t.qty; o.amount += t.amount; });
        alerts = alerts.concat(r.alerts); tk = r.trendKind; cur = r.cur;
      });
    } finally { brRestore_(sv); }
    if (parts.length > 1 && (can.sales || can.fin)) branches = parts;   // የቅርንጫፍ ንጽጽር: ከአንድ በላይ ቅርንጫፍ ሲኖር ብቻ
  }
  if (roleKind_(user.role) === "cashier") alerts = alerts.filter(a => a.kind === "sales");   // ካሸር የሽያጭ ማሳሰቢያ ብቻ
  const topList = Object.keys(top).map(k => top[k]).sort((a, b) => b.amount - a.amount).slice(0, 5).map(t => ({name: t.name, qty: r2_(t.qty), amount: r2_(t.amount)}));
  const rep = Object.assign({}, core || {}, {period: period, date: {y: td.y, m: td.m, d: td.d}, can: can, trendKind: tk, cur: cur,
    top: topList, alerts: alerts, generated: genStamp_()});
  if (branches) rep.branches = branches;
  return ok_({report: rep});
}

/* ----- ማስታወሻ በኢሜይል ----- */
function setupReminders() {   // አንድ ጊዜ Run ያድርጉ: በየሰዓቱ ይነሳል፤ REMIND_HOURS ሰዓት ሲሆን ብቻ ይልካል
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === "remindTick") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("remindTick").timeBased().everyHours(1).create();
}
function remindTick() {
  const hr = nowHour_();
  if (REMIND_HOURS.indexOf(hr) < 0) return;
  const key = Utilities.formatDate(new Date(), TZ, "yyyyMMdd") + "_" + hr, props = PropertiesService.getScriptProperties();
  if (props.getProperty("RM_DONE") === key) return;   // በዚህ ሰዓት ቀድሞ ተልኳል
  props.setProperty("RM_DONE", key);
  remindRun_();
}
function remindNow() { Logger.log("sent: " + remindRun_()); }   // ለሙከራ: ሰዓት ሳይጠብቅ አሁኑኑ ይልካል (ያልተመዘገበ ካለ)
function remindMail_(u, lines) {
  const byBr = {};
  lines.forEach(l => { (byBr[l.branch] = byBr[l.branch] || {mg: l.mg, kinds: []}).kinds.push(l.kind); });
  const hello = roleKind_(u.role) === "manager" ? "ውድ ማናጀር " + u.name : "ሰላም " + u.name;
  let am = hello + "፣\n\n", en = "Hello " + u.name + ",\n\n";
  Object.keys(byBr).forEach(b => {
    const o = byBr[b], mg = o.mg || "—";
    am += "ቅርንጫፍ: " + b + "   (ማናጀር: " + mg + ")\n";
    en += "Branch: " + b + "   (Manager: " + mg + ")\n";
    if (o.kinds.indexOf("sales") >= 0) { am += "  • የዛሬ ሽያጭ እስካሁን አልተመዘገበም።\n"; en += "  • Today's sales have not been recorded yet.\n"; }
    if (o.kinds.indexOf("issue") >= 0) { am += "  • ዛሬ ወጪ የተደረጉ እቃዎች (Items Issued) አልተመዘገቡም።\n"; en += "  • Today's issued items have not been recorded.\n"; }
    am += "\n"; en += "\n";
  });
  const link = APP_URL ? "\n" + APP_URL + "\n" : "";
  return {subject: "አማና ካፌ — የዛሬ ምዝገባ ይጎድላል / Reminder: today's records are missing",
    body: am + "እባክዎ ሲስተሙ ውስጥ ይመዝግቡ። ምዝገባው ሲጠናቀቅ ማስታወሻው ይቆማል።\n" + link + "\n— — —\n" + en + "Please record them in the system; reminders stop once they are entered.\n" + link};
}
// ያልተመዘገበ ያለበትን ቅርንጫፍ ሁሉ ፈልጎ ለሚመለከታቸው ሰዎች (ኢሜይል ካላቸው) ይልካል
function remindRun_() {
  const per = {}, sv = brCtx_();
  try {
    CUR_ALL_ = false;
    activeBranches_().forEach(b => {
      CUR_BR_ = b.id; SS_MEM_ = {};
      let al; try { al = dashAlerts_(true); } catch (e) { console.error(e); return; }
      if (!al.length) return;
      const ppl = branchPeople_(b.id), mg = ppl.managers.map(u => u.name).join("፣ ");
      al.forEach(a => {
        (a.kind === "sales" ? ppl.managers.concat(ppl.cashiers) : ppl.managers).forEach(u => {
          (per[u.code] = per[u.code] || {u: u, lines: []}).lines.push({kind: a.kind, branch: b.name, mg: mg});
        });
      });
    });
  } finally { brRestore_(sv); }
  let sent = 0;
  Object.keys(per).forEach(code => {
    const p = per[code];
    if (!p.u.email) return;
    try { const m = remindMail_(p.u, p.lines); MailApp.sendEmail(p.u.email, m.subject, m.body); sent++; } catch (e) { console.error(e); }
  });
  return sent;
}

/* ================== የወር መጨረሻ ማስተላለፍ (Month-end Carry-over) ==================
   በወሩ የመጨረሻ ቀን የቀረውን ስቶክ በ "Items Issued" (ወጪ) መዝግቦ በቀጣዩ ወር 1ኛ ቀን በ "Purchased Items" (ግዥ) ይመዘግባል።
   ጠቅላላ ስቶክ አይቀየርም፤ ዋጋው የአማካይ ግዥ ዋጋ ነው። በመዝገቡ "መዝጋቢ" ላይ CARRY_TAG ይገባል (ድርብ ማስተላለፍን ለመከላከል)። */
const CARRY_TAG = "↪ ማስተላለፍ";
function stockAsOf_(jdn) {
  const m = {}, at = r => !r.date || r.date.jdn <= jdn;
  const get = r => m[r.key] || (m[r.key] = {name: r.name, qty: 0, inQ: 0, inM: 0});
  readStock_().forEach(r => {
    if (!at(r)) return;
    const o = get(r);
    if (r.type === "in") { o.qty += r.qty; o.inQ += r.qty; o.inM += r.amount; } else o.qty -= r.qty;
  });
  readWaste_().forEach(r => { if (at(r)) get(r).qty -= r.qty; });
  Object.keys(m).forEach(k => { m[k].qty = r2_(m[k].qty); m[k].avg = m[k].inQ > 0 ? m[k].inM / m[k].inQ : 0; });
  return m;
}
function carryDates_(d) {
  const y = +d.y, m = +d.m;
  if (!(y > 1900 && y < 2200 && m >= 1 && m <= 13)) return null;
  return {close: dateIn_({y: y, m: m, d: daysIn_(m, y)}), open: dateIn_(m === 13 ? {y: y + 1, m: 1, d: 1} : {y: y, m: m + 1, d: 1})};
}
function carryDone_(closeText) {
  return readRows_(ISSUE_SHEET, 9).some(o => String(o.v[7]).indexOf(CARRY_TAG) === 0 && String(o.v[6]).trim() === closeText);
}
function carryMaps_() {
  const dm = {}, cm = {};
  invRead_().forEach(c => c.items.forEach(i => { dm[lc_(i.name)] = i.daily; cm[lc_(i.name)] = c.category; }));
  return {dm: dm, cm: cm};
}
function carryList_(d) {
  const dt = carryDates_(d);
  if (!dt) return err_("BAD_DATE");
  const cur = stockAsOf_(dt.close.jdn), mp = carryMaps_();
  const items = Object.keys(cur).filter(k => cur[k].qty > 1e-9).map(k => ({
    name: cur[k].name, category: mp.cm[k] || "", daily: !!mp.dm[k], qty: cur[k].qty, avg: r2_(cur[k].avg), value: r2_(cur[k].qty * cur[k].avg)
  })).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  return ok_({items: items, close: dt.close.text, open: dt.open.text, done: carryDone_(dt.close.text)});
}
function carrySubmit_(d, user) {
  const dt = carryDates_(d);
  if (!dt) return err_("BAD_DATE");
  if (!Array.isArray(d.names) || !d.names.length || d.names.length > 500) return err_("NO_ITEMS");
  return withLock_(() => {
    if (carryDone_(dt.close.text)) return err_("ALREADY_CARRIED");
    const cur = stockAsOf_(dt.close.jdn), mp = carryMaps_(), want = {}, outR = [], inR = [], ts = stamp_(), w = safe_(CARRY_TAG + " · " + who_(user));
    d.names.forEach(n => { want[lc_(str_(n, 100))] = 1; });
    Object.keys(want).forEach(k => {
      const s = cur[k];
      if (!s || !(s.qty > 1e-9)) return;
      const price = r2_(s.avg), tot = r2_(s.qty * price), cat = safe_(mp.cm[k] || ""), fl = mp.dm[k] ? "Y" : "N";
      outR.push([ts, safe_(s.name), cat, s.qty, price, tot, dt.close.text, w, fl]);
      inR.push([ts, safe_(s.name), cat, s.qty, price, tot, dt.open.text, w, fl]);
    });
    if (!inR.length) return err_("NO_ITEMS");
    appendRows_(sheet_(ISSUE_SHEET, ISSUE_HEAD), outR);
    appendRows_(sheet_(STOCK_SHEET, PURCH_HEAD), inR);
    return ok_({count: inR.length});
  });
}

/* ================== ምናሌ ማስተካከያ ================== */
function menuFull_() {
  const L = menuLayout_();
  return ok_({menu: L.cats.map(c => ({category: c.category, row: c.row, items: c.items.map(i => ({name: i.name, price: i.price, row: i.row}))}))});
}
function findItem_(L, row, oldName) {
  for (let i = 0; i < L.cats.length; i++) {
    const c = L.cats[i];
    for (let j = 0; j < c.items.length; j++) {
      if (c.items[j].row === row && c.items[j].name === String(oldName || "").trim()) return {cat: c, item: c.items[j]};
    }
  }
  return null;
}
function menuAdd_(d) {
  const name = str_(d.name, 100), price = num_(d.price), catRow = Math.floor(Number(d.catRow));
  if (!name) return err_("BAD_NAME");
  if (!(price >= 0)) return err_("BAD_AMOUNT");
  return withLock_(() => {
    const L = menuLayout_();
    const c = L.cats.filter(x => x.row === catRow && x.category === str_(d.category, 100))[0];
    if (!c) return err_("STALE");
    if (c.items.some(i => i.name.toLowerCase() === name.toLowerCase())) return err_("ITEM_EXISTS");
    const sh = L.sh, lastItem = c.items.length ? c.items[c.items.length - 1] : null;
    const after = lastItem ? lastItem.row : c.row;
    sh.insertRowAfter(after);
    const nr = after + 1, rng = sh.getRange(nr, 1, 1, L.lastCol);
    rng.breakApart();
    let src = lastItem ? lastItem.row : null;
    if (!src) { L.cats.forEach(x => { if (!src && x.items.length) src = x.items[0].row; }); }
    if (src) {
      if (src > after) src += 1;
      sh.getRange(src, 1, 1, L.lastCol).copyTo(rng, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    }
    sh.getRange(nr, MENU_COL).setValue(safe_(name));
    sh.getRange(nr, PRICE_COL).setValue(price);
    return ok_({});
  });
}
function menuUpdate_(d) {
  const name = str_(d.name, 100), price = num_(d.price), row = Math.floor(Number(d.row));
  if (!name) return err_("BAD_NAME");
  if (!(price >= 0)) return err_("BAD_AMOUNT");
  return withLock_(() => {
    const L = menuLayout_();
    const f = findItem_(L, row, d.oldName);
    if (!f) return err_("STALE");
    if (f.cat.items.some(i => i.row !== row && i.name.toLowerCase() === name.toLowerCase())) return err_("ITEM_EXISTS");
    L.sh.getRange(row, MENU_COL).setValue(safe_(name));
    L.sh.getRange(row, PRICE_COL).setValue(price);
    return ok_({});
  });
}
function menuDelete_(d) {
  const row = Math.floor(Number(d.row));
  return withLock_(() => {
    const L = menuLayout_();
    if (!findItem_(L, row, d.oldName)) return err_("STALE");
    L.sh.deleteRow(row);
    return ok_({});
  });
}
function menuCatRename_(d) {
  const name = str_(d.name, 100), row = Math.floor(Number(d.row));
  if (!name) return err_("BAD_NAME");
  return withLock_(() => {
    const L = menuLayout_();
    const c = L.cats.filter(x => x.row === row && x.category === str_(d.oldName, 100))[0];
    if (!c) return err_("STALE");
    if (L.cats.some(x => x.row !== row && x.category.toLowerCase() === name.toLowerCase())) return err_("CAT_EXISTS");
    L.sh.getRange(c.row, c.col).setValue(safe_(name));
    return ok_({});
  });
}
function menuCatAdd_(d) {
  const name = str_(d.name, 100);
  if (!name) return err_("BAD_NAME");
  return withLock_(() => {
    const L = menuLayout_();
    if (L.cats.some(x => x.category.toLowerCase() === name.toLowerCase())) return err_("CAT_EXISTS");
    const sh = L.sh;
    let lastRow = 0;
    L.cats.forEach(c => { lastRow = Math.max(lastRow, c.row); c.items.forEach(i => { lastRow = Math.max(lastRow, i.row); }); });
    if (!lastRow) lastRow = sh.getLastRow();
    sh.insertRowAfter(Math.max(lastRow, 1));
    const nr = Math.max(lastRow, 1) + 1, rng = sh.getRange(nr, 1, 1, L.lastCol);
    rng.breakApart();
    const lastCat = L.cats.length ? L.cats[L.cats.length - 1] : null;
    if (lastCat) sh.getRange(lastCat.row, 1, 1, L.lastCol).copyTo(rng, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    rng.clearContent();
    if (L.hasMerge) {
      const c1 = lastCat ? lastCat.col : MENU_COL, c2 = lastCat ? lastCat.col2 : PRICE_COL;
      if (c2 > c1) sh.getRange(nr, c1, 1, c2 - c1 + 1).merge();
      sh.getRange(nr, c1).setValue(safe_(name));
    } else {
      sh.getRange(nr, MENU_COL).setValue(safe_(name));
    }
    return ok_({});
  });
}

/* ================== ማስተካከል / መሰረዝ ================== */
const DS = {
  sales: {name: () => SALES_SHEET,   n: 11},
  stock: {name: () => STOCK_SHEET,   n: 9},
  issue: {name: () => ISSUE_SHEET,   n: 9},
  waste: {name: () => WASTE_SHEET,   n: 9},
  emp:   {name: () => PAYROLL_SHEET, n: EMP_COLS},
  pay:   {name: () => PAY_SHEET,     n: 8},
  opex:  {name: () => OPEX_SHEET,    n: 9},
  equb:    {name: () => EQUB_SHEET,     n: 10},
  equbout: {name: () => EQUB_OUT_SHEET, n: 6},
  ext:     {name: () => EXT_SHEET,      n: 10}
};
const sig_ = v => v.join("¦");

// የመዝገቡ ዕድሜ በሰዓት (ሰዓት ዓምድ A: "dd/MM/yyyy HH:mm:ss"፤ አዲስ አበባ = UTC+3)
function recAgeHours_(v) {
  let ms = null;
  if (v instanceof Date) ms = v.getTime();
  else {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(v).trim());
    if (m) ms = Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4] - 3, +m[5], +(m[6] || 0));
  }
  return ms === null ? null : (Date.now() - ms) / 3600000;
}

/* ===== የማስተካከያ ጊዜ ገደብ (Settings ላይ በ Super Admin የሚቀየር) =====
   ሰዓቱ የሚቆጠረው ከተመዘገበበት ጊዜ ("ሰዓት" ዓምድ A) ነው — ከተሸጠበት/ከተገዛበት ቀን አይደለም።
   ደንቡ በ (የመዝገብ አይነት + የተመዘገበበት ቀን) ይቀመጣል፤ ካልተቀመጠ ነባሪው EDIT_WINDOW_HOURS (24) ነው።
   0 = ያለ ገደብ (Free)። ደንቦቹ "Edit Windows" ሺት ላይ ይቀመጣሉ (በራሱ ይፈጠራል)። */
const EW_SHEET = "Edit Windows";
const EW_HEAD  = ["Dataset", "የተመዘገበበት ቀን (dd/MM/yyyy)", "ሰዓት (0 = ያለ ገደብ)"];
let EW_MEM_ = null;

// የመዝገቡ "ሰዓት" ዓምድ -> "dd/MM/yyyy"
function regDay_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, "dd/MM/yyyy");
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v).trim());
  return m ? ("0" + m[1]).slice(-2) + "/" + ("0" + m[2]).slice(-2) + "/" + m[3] : "";
}
function ewRules_() {
  if (EW_MEM_) return EW_MEM_;
  const c = CacheService.getScriptCache(), h = c.get("ew_v1");
  if (h) { try { EW_MEM_ = JSON.parse(h); return EW_MEM_; } catch (e) {} }
  const m = {};
  readRows_(EW_SHEET, 3).forEach(o => {
    const ds = String(o.v[0]).trim(), day = regDay_(o.v[1]), hrs = Number(o.v[2]);
    if (DS[ds] && day && isFinite(hrs) && hrs >= 0) m[ds + "|" + day] = hrs;
  });
  try { c.put("ew_v1", JSON.stringify(m), 600); } catch (e) {}
  EW_MEM_ = m;
  return m;
}
function ewHours_(ds, day) {
  const v = ewRules_()[ds + "|" + day];
  return v === undefined ? EDIT_WINDOW_HOURS : v;   // ነባሪ 24
}
function recLocked_(user, ts, ds) {
  if (isSuper_(user.role)) return false;
  const h = recAgeHours_(ts);
  if (h === null) return false;
  const lim = ewHours_(ds, regDay_(ts));
  if (lim === 0) return false;                      // 0 = ያለ ገደብ (Free)
  return h > lim;
}
function ewGet_(d) {
  const c = DS[d.ds];
  if (!c) return err_("BAD_DS");
  const sh = curSS_().getSheetByName(c.name());
  const cnt = {};
  if (sh && sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(r => { const k = regDay_(r[0]); if (k) cnt[k] = (cnt[k] || 0) + 1; });
  }
  const rules = ewRules_();
  const days = Object.keys(cnt).map(k => { const p = k.split("/").map(Number); return {k: k, p: p, key: p[2] * 10000 + p[1] * 100 + p[0]}; })
    .sort((a, b) => b.key - a.key).slice(0, 120)
    .map(x => {
      const r = rules[d.ds + "|" + x.k];
      return {d: x.k, eth: fmtEth_(gregToEth_(x.p[2], x.p[1], x.p[0])), n: cnt[x.k], hours: r === undefined ? null : r};
    });
  return ok_({def: EDIT_WINDOW_HOURS, days: days});
}
function ewSet_(d) {
  const c = DS[d.ds];
  if (!c) return err_("BAD_DS");
  const days = (Array.isArray(d.days) ? d.days : []).map(regDay_).filter(Boolean).slice(0, 400);
  if (!days.length) return err_("NO_ITEMS");
  const hv = d.hours === "default" ? null : Number(d.hours);
  if (hv !== null && [0, 24, 48].indexOf(hv) < 0) return err_("BAD_AMOUNT");
  return withLock_(() => {
    CacheService.getScriptCache().remove("ew_v1"); EW_MEM_ = null;
    const m = Object.assign({}, ewRules_());
    days.forEach(k => { if (hv === null) delete m[d.ds + "|" + k]; else m[d.ds + "|" + k] = hv; });
    const sh = sheet_(EW_SHEET, EW_HEAD);
    const rows = Object.keys(m).sort().map(k => { const i = k.indexOf("|"); return [k.slice(0, i), k.slice(i + 1), m[k]]; });
    const last = sh.getLastRow();
    if (last >= 2) sh.getRange(2, 1, last - 1, 3).clearContent();
    if (rows.length) {
      const rg = sh.getRange(2, 1, rows.length, 3);
      rg.setNumberFormat("@"); rg.setValues(rows);
    }
    CacheService.getScriptCache().remove("ew_v1"); EW_MEM_ = null;
    return ok_({count: days.length});
  });
}

function editNote_(existing, oldT, newT, who) {
  const one = x => String(x).replace(/\s*\n\s*/g, " ");
  const lines = (existing && existing.indexOf(EDIT_NOTE) === 0) ? existing.split("\n") : [EDIT_NOTE + one(oldT)];
  lines.push(stamp_() + " · " + who + ": " + one(oldT) + " → " + one(newT));
  if (lines.length > 21) lines.splice(1, lines.length - 21);
  return lines.join("\n");
}

const REC_LIMIT = 1000;   // በማስተካከያ ገጽ የሚታዩ የመጨረሻ መዝገቦች ብዛት
function recList_(d, user) {
  const c = DS[d.ds];
  if (!c) return err_("BAD_DS");
  const sh = curSS_().getSheetByName(c.name());
  if (!sh || sh.getLastRow() < 2) return ok_({rows: []});
  if (sh.getMaxColumns() < c.n) sh.insertColumnsAfter(sh.getMaxColumns(), c.n - sh.getMaxColumns());
  const last = sh.getLastRow(), first = Math.max(2, last - (REC_LIMIT - 1)), cnt = last - first + 1;
  const rng = sh.getRange(first, 1, cnt, c.n);
  const vals = rng.getDisplayValues(), notes = rng.getNotes(), ts = sh.getRange(first, 1, cnt, 1).getValues();
  return ok_({rows: vals.map((v, i) => {
    const ed = {};
    notes[i].forEach((n, j) => { if (n && n.indexOf(EDIT_NOTE) === 0) ed[j] = n; });   // የተስተካከሉ ሴሎች + የለውጥ ታሪክ
    return {row: first + i, sig: sig_(v), v: v, ed: ed, locked: recLocked_(user, ts[i][0], d.ds)};
  }).reverse()});
}

function applyEdit_(ds, r, e) {
  const out = r.slice();
  const dt = () => { const x = dateIn_(e.date); if (!x) throw "BAD_DATE"; return x.text; };
  const pos = v => { const n = num_(v); if (!(n > 0)) throw "BAD_QTY"; return n; };
  const nn  = v => { const n = num_(v); if (!(n >= 0)) throw "BAD_AMOUNT"; return n; };
  const nm  = v => { const s = str_(v, 150); if (!s) throw "BAD_NAME"; return safe_(s); };
  if (ds === "sales") {
    const q = Math.floor(pos(e.qty)), p = nn(e.price);
    out[2] = safe_(str_(e.waiter, 100) || "ያልተለየ"); out[3] = nm(e.category); out[4] = nm(e.item); out[5] = q; out[6] = dt();
    out[7] = safe_(str_(e.note, 500)); out[8] = p; out[9] = r2_(p * q);
    out[10] = payText_(e.pay === "account" ? "account" : "cash");
  } else if (ds === "stock" || ds === "issue") {
    const q = pos(e.qty), p = nn(e.price);
    out[1] = nm(e.name); out[2] = safe_(str_(e.category, 100)); out[3] = q; out[4] = p; out[5] = r2_(q * p); out[6] = dt();
    out[8] = e.daily === "Y" ? "Y" : "N";
  } else if (ds === "waste") {
    const q = pos(e.qty), p = nn(e.price);
    out[1] = nm(e.name); out[2] = safe_(str_(e.category, 100)); out[3] = q; out[4] = p; out[5] = r2_(q * p); out[6] = dt();
    const why = str_(e.reason, 300); if (!why) throw "BAD_REASON";
    out[8] = safe_(why);
  } else if (ds === "emp") {
    out[1] = nm(e.name); out[2] = safe_(str_(e.position, 100)); out[3] = nn(e.salary);
    const gk = genderKey_(e.gender);
    out[4] = gk === "u" ? "" : genderText_(gk);
    if (!isWaiter_(out[2])) out[5] = "";
  } else if (ds === "pay") {
    const s = nn(e.salary), b = nn(e.bonus || 0);
    out[1] = nm(e.employee); out[2] = s; out[3] = dt(); out[4] = b; out[5] = safe_(str_(e.bonusNote, 300)); out[6] = r2_(s + b);
  } else if (ds === "equb") {
    out[1] = nm(e.kind); out[2] = nn(e.amount); out[3] = safe_(str_(e.no, 20)); out[4] = dt(); out[5] = nm(e.by); out[7] = safe_(str_(e.note, 300));
  } else if (ds === "equbout") {
    out[1] = pos(e.amount); out[2] = dt(); out[3] = nm(e.purpose);
  } else if (ds === "opex" || ds === "ext") {
    out[1] = nm(e.reason); out[2] = ds === "ext" ? nm(e.by) : opexTypeText_(e.type); out[3] = nn(e.amount); out[4] = dt();
    out[6] = safe_(str_(e.note, 300)); out[7] = safe_(str_(e.receipt, 100)); out[8] = safe_(str_(e.cause, 150));
  }
  return out;
}

function recUpdate_(d, user) {
  const c = DS[d.ds];
  if (!c) return err_("BAD_DS");
  const row = Math.floor(Number(d.row));
  return withLock_(() => {
    const sh = curSS_().getSheetByName(c.name());
    if (!sh || row < 2 || row > sh.getLastRow()) return err_("STALE");
    const rng = sh.getRange(row, 1, 1, c.n);
    if (sig_(rng.getDisplayValues()[0]) !== d.sig) return err_("STALE");
    if (recLocked_(user, rng.getValues()[0][0], d.ds)) return err_("EDIT_EXPIRED");
    const oldD = rng.getDisplayValues()[0];
    rng.setValues([applyEdit_(d.ds, rng.getValues()[0], d.edits || {})]);
    const newD = rng.getDisplayValues()[0], who = who_(user);
    for (let i = 1; i < c.n; i++) {   // ለተቀየረ ሴል ሁሉ የቀድሞውን ዋጋ በማስታወሻ (note) ማስቀመጥ
      if (oldD[i] === newD[i]) continue;
      const cell = sh.getRange(row, i + 1);
      cell.setNote(editNote_(cell.getNote(), oldD[i], newD[i], who));
    }
    if (d.ds === "emp") assignWaiterCodes_(sh);
    return ok_({});
  });
}
function recDelete_(d, user) {
  const c = DS[d.ds];
  if (!c) return err_("BAD_DS");
  const row = Math.floor(Number(d.row));
  return withLock_(() => {
    const sh = curSS_().getSheetByName(c.name());
    if (!sh || row < 2 || row > sh.getLastRow()) return err_("STALE");
    if (sig_(sh.getRange(row, 1, 1, c.n).getDisplayValues()[0]) !== d.sig) return err_("STALE");
    if (recLocked_(user, sh.getRange(row, 1).getValue(), d.ds)) return err_("EDIT_EXPIRED");
    sh.deleteRow(row);
    return ok_({});
  });
}

/* ================== ሪፖርቶችን ወደ ሺት መጻፍ (ሽያጭ) — በእጅ ወይም በ Trigger ====== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu("ሪፖርት").addItem("ሪፖርቶችን አድስ", "updateReports").addToUi();
}
function getOrCreate_(name) {
  const ss = curSS_();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}
function writeRanked_(name, rep) {
  const sh = getOrCreate_(name);
  sh.clear();
  sh.getRange(1, 1).setValue(rep.title).setFontWeight("bold").setFontSize(14);
  sh.getRange(2, 1, 1, 6).setValues([["ጠቅላላ ብዛት", rep.total, "ጠቅላላ ገንዘብ (ብር)", rep.totalMoney, "በካሽ / በአካውንት", rep.totalCash + " / " + rep.totalAccount]])
    .setFontWeight("bold").setBackground("#e8f3ee");
  sh.getRange(4, 1, 1, 7).setValues([["ደረጃ", "የምግቡ መደብ", "የምግብ አይነት", "የተሸጠ ብዛት", "በካሽ (ብር)", "በአካውንት (ብር)", "ድምር (ብር)"]])
    .setFontWeight("bold").setBackground("#1f5c4a").setFontColor("#ffffff");
  if (!rep.rows.length) {
    sh.getRange(5, 1).setValue("በዚህ ጊዜ የተመዘገበ ሽያጭ የለም");
  } else {
    const data = rep.rows.map((x, i) => [i + 1, x.category, x.item, x.qty, x.cash, x.account, x.amount]);
    sh.getRange(5, 1, data.length, 7).setValues(data);
    sh.getRange(5 + data.length, 1, 1, 7).setValues([["", "", "ድምር", rep.total, rep.totalCash, rep.totalAccount, rep.totalMoney]])
      .setFontWeight("bold").setBackground("#e8f3ee");
  }
  sh.setFrozenRows(4);
  sh.autoResizeColumns(1, 7);
}
function writeMonthly_(rep) {
  const sh = getOrCreate_(MONTHLY_SHEET);
  sh.clear();
  sh.getRange(1, 1).setValue(rep.title).setFontWeight("bold").setFontSize(14);
  sh.getRange(2, 1, 1, 6).setValues([["ጠቅላላ ገንዘብ (ብር)", rep.totalMoney, "በካሽ", rep.totalCash, "በአካውንት", rep.totalAccount]]).setFontWeight("bold").setBackground("#e8f3ee");
  const head = ["ቀን"].concat(rep.months, ["ጠቅላላ"]);
  sh.getRange(4, 1, 1, head.length).setValues([head]).setFontWeight("bold").setBackground("#1f5c4a").setFontColor("#ffffff");
  const data = rep.grid.map((line, i) => [i + 1].concat(line.map(v => v === null ? "" : v), [rep.rowTotals[i]]));
  data.push(["ድምር"].concat(rep.monthTotals, [rep.totalMoney]));
  sh.getRange(5, 1, data.length, head.length).setValues(data);
  sh.getRange(4 + data.length, 1, 1, head.length).setFontWeight("bold").setBackground("#e8f3ee");
  sh.getRange(5, 15, data.length, 1).setFontWeight("bold");
  sh.getRange(5, 2, data.length, 14).setNumberFormat("#,##0.##");
  sh.setFrozenRows(4);
  sh.setFrozenColumns(1);
  sh.setColumnWidth(1, 60);
  sh.setColumnWidths(2, 14, 80);
}
function updateReports() {   // ለእያንዳንዱ ንቁ ቅርንጫፍ በራሱ ፋይል ውስጥ ይጽፋል
  activeBranches_().forEach(b => { CUR_BR_ = b.id; CUR_ALL_ = false; SS_MEM_ = {}; updateReports1_(); });
  CUR_BR_ = "";
}
function updateReports1_() {
  const rows = readSales_(priceMap_(safeMenu_()));
  const tj = todayJdn_(), t = jdnToEth_(tj), w = Math.ceil(t.d / 7), wr = weekRange_(t.y, t.m, w);
  writeRanked_(DAILY_SHEET, rankedReport_("የዕለቱ ሽያጭ — " + ethText_(tj), rows.filter(r => r.date.jdn === tj)));
  writeRanked_(WEEKLY_SHEET, rankedReport_("የሳምንቱ ሽያጭ (ሳምንት " + w + ") — " + ethText_(wr.from) + " እስከ " + ethText_(wr.to), byRange_(rows, wr.from, wr.to)));
  writeMonthly_(monthlyReport_(rows, t.y));
}


/* ================== ራስ-ሰር ባክአፕ (ሳምንታዊ + ወርሃዊ) ==================
   ፋይሉ ካለበት ፎልደር ውስጥ "Amana Cafe Backups" ፎልደር ይፈጠራል፤ በውስጡ ሁለት ንዑስ ፎልደሮች አሉ፦
   Weekly  = በየእሁዱ ኮፒ፤ የመጨረሻዎቹ 26 (~6 ወር) ይቆያሉ፣ የቆዩት ወደ Trash ይሄዳሉ
   Monthly = በየኢትዮጵያ ወር 1ኛ ቀን አንድ ኮፒ፤ ለዘለዓለም ይቆያል (አይሰረዝም)
   መጀመሪያ አንድ ጊዜ setupBackups() ን ከ Apps Script editor ላይ Run ያድርጉ (የ Drive ፈቃድ ይጠይቃል)። */
const BACKUP_ROOT = "Amana Cafe Backups", BACKUP_KEEP_WEEKS = 26;

function backupFolder_(file, sub) {
  const it = file.getParents(), parent = it.hasNext() ? it.next() : DriveApp.getRootFolder();
  const get = (p, n) => { const f = p.getFoldersByName(n); return f.hasNext() ? f.next() : p.createFolder(n); };
  return get(get(parent, BACKUP_ROOT), sub);
}
function backupFail_(e) {
  console.error(e);
  try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "Amana Cafe: ባክአፕ አልተሳካም / Backup failed", String(e)); } catch (e2) {}
}
// ግሪጎሪያን ቀን -> ኢትዮጵያ ቀን
function gregToEth_(y, m, d) {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  const jdn = d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  const r = (jdn - 1723856) % 1461, n = (r % 365) + 365 * Math.floor(r / 1460);
  return {y: 4 * Math.floor((jdn - 1723856) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460), m: Math.floor(n / 30) + 1, d: (n % 30) + 1};
}

// ማስተሩ + እያንዳንዱ የቅርንጫፍ ፋይል ይቀዳሉ
function backupTargets_() {
  const out = [masterSS_()];
  branchesAll_().forEach(b => { if (b.ssid) { try { out.push(SpreadsheetApp.openById(b.ssid)); } catch (e) { backupFail_(e); } } });
  return out;
}
// ሳምንታዊ: በየእሁዱ ~2:00
function weeklyBackup() {
  try {
    backupTargets_().forEach(ss => {
      const file = DriveApp.getFileById(ss.getId()), folder = backupFolder_(file, "Weekly");
      const prefix = "Weekly_" + ss.getName() + "_";
      file.makeCopy(prefix + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd_HHmm"), folder);
      const all = [], it = folder.getFiles();
      while (it.hasNext()) { const x = it.next(); if (x.getName().indexOf(prefix) === 0) all.push(x); }
      all.sort((a, b) => b.getDateCreated() - a.getDateCreated());
      all.slice(BACKUP_KEEP_WEEKS).forEach(x => x.setTrashed(true));
    });
  } catch (e) { backupFail_(e); throw e; }
}
// ወርሃዊ: በየቀኑ ~3:00 ይነሳል፤ የኢትዮጵያ ወር 1ኛ ቀን ሲሆን ብቻ ኮፒ ያደርጋል (አይሰረዝም)
function monthlyBackup() {
  try {
    const p = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-M-d").split("-").map(Number), e = gregToEth_(p[0], p[1], p[2]);
    if (e.d !== 1) return;
    backupTargets_().forEach(ss => {
      const file = DriveApp.getFileById(ss.getId()), folder = backupFolder_(file, "Monthly");
      const name = "Monthly_" + ss.getName() + "_" + e.y + "-" + ("0" + e.m).slice(-2) + " (" + fmtEth_(e) + ")";
      if (folder.getFilesByName(name).hasNext()) return;   // በዚያ ወር ቀድሞ ተወስዷል
      file.makeCopy(name, folder);
    });
  } catch (e2) { backupFail_(e2); throw e2; }
}
// አንድ ጊዜ Run ያድርጉ: ሁለቱንም trigger ይመዘግባል (የድሮዎቹን ያጠፋል) እና አሁኑኑ የመጀመሪያውን ሳምንታዊ ባክአፕ ይወስዳል
function setupBackups() {
  ScriptApp.getProjectTriggers().forEach(t => { if (["weeklyBackup", "monthlyBackup"].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("weeklyBackup").timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(2).create();
  ScriptApp.newTrigger("monthlyBackup").timeBased().everyDays(1).atHour(3).create();
  weeklyBackup();
}
function setupWeeklyBackup() { setupBackups(); }   // የድሮው ስም ቢጠራም ይሰራል
