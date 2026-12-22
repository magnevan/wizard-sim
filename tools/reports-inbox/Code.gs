/**
 * The reports inbox: a Google Apps Script web app that takes a report from the game (F9) and puts it in the folder
 * "Wizard Sim reports" in its owner's Drive, as three files named by the report's id: the words (.txt), the match log
 * (.json.gz, for game/scripts/read-report.mjs) and the picture (.jpg).
 *
 * Its address is public (it is in the game's code), so anyone can post to it. It only takes in: nothing here reads a
 * report back out. Its one permission, drive.file (appsscript.json), reaches only files this script made. What it
 * takes is checked, and limited in size and in number a day.
 *
 * How to put it up, and how to change it: README.md beside this file.
 */
var FOLDER = 'Wizard Sim reports';
var MAX_BODY = 8 * 1024 * 1024;
var MAX_TEXT = 512 * 1024;
var MAX_A_DAY = 200;

function doPost(e) {
  try { return say(take(e && e.postData && e.postData.contents)); }
  catch (err) { console.error(err); return say({ ok: false, error: 'the inbox had a problem' }); }
}

/** Opening the address in a browser: says it is up. */
function doGet() { return say({ ok: true, is: 'the Wizard Sim reports inbox' }); }

/** Run once in the editor: asks for the permission and makes the folder. */
function setup() { console.log('Reports go to https://drive.google.com/drive/folders/' + folder()); }

function take(body) {
  if (!body || body.length > MAX_BODY) return { ok: false, error: body ? 'it is too big' : 'it is empty' };
  var r;
  try { r = JSON.parse(body); } catch (err) { return { ok: false, error: 'it is not a report' }; }
  var base64 = /^[A-Za-z0-9+\/]*={0,2}$/;
  if (!r || r.v !== 1 || !/^R-[a-z0-9]{4,10}-[a-z0-9]{4}$/.test(r.id) || typeof r.text !== 'string' || r.text.length > MAX_TEXT
    || typeof r.log !== 'string' || !base64.test(r.log) || typeof r.picture !== 'string' || !base64.test(r.picture)) return { ok: false, error: 'it is not a report' };
  var parent;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'the inbox is busy' };
  try {
    if (!countToday()) return { ok: false, error: 'the inbox is full for today' };
    parent = folder();
  } finally { lock.releaseLock(); }
  if (r.log) put(parent, r.id + '.json.gz', Utilities.newBlob(Utilities.base64Decode(r.log), 'application/gzip'));
  if (r.picture) put(parent, r.id + '.jpg', Utilities.newBlob(Utilities.base64Decode(r.picture), 'image/jpeg'));
  put(parent, r.id + '.txt', Utilities.newBlob(r.text, 'text/plain')); // last: where the words are, the rest is
  return { ok: true };
}

function put(parent, name, blob) { Drive.Files.create({ name: name, parents: [parent] }, blob); }

/** Counts a report in; false once today has had its share. */
function countToday() {
  var props = PropertiesService.getScriptProperties(), day = new Date().toISOString().slice(0, 10);
  var had = JSON.parse(props.getProperty('count') || '{}'), n = had.day === day ? had.n : 0;
  if (n >= MAX_A_DAY) return false;
  props.setProperty('count', JSON.stringify({ day: day, n: n + 1 }));
  return true;
}

/** The folder's id, made the first time (and again if it was deleted). */
function folder() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('folder');
  if (id) {
    try { if (!Drive.Files.get(id, { fields: 'trashed' }).trashed) return id; } catch (err) { /* gone: make another */ }
  }
  id = Drive.Files.create({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }).id;
  props.setProperty('folder', id);
  return id;
}

function say(answer) { return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON); }
