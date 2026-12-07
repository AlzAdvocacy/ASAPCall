/**
 * Shared call tally for the ASAP Act call tool, kept in a Google Sheet.
 *
 * Use this when the tool is hosted somewhere that cannot run the Node server
 * in /server (for example GitHub Pages). Setup steps are in README.md in this
 * folder.
 *
 * STATUS: written to the same contract as server/server.js, but not yet run
 * against a live Google Sheet. Test it before launch.
 *
 * Every reported call adds one row to the "Calls" tab:
 *   Reported at | Member ID | Office
 * so staff can sort, filter or build a pivot table by day or by office.
 * Edit or delete rows to correct the tally; the page reads the rows as they are.
 */

var SHEET_NAME = 'Calls';
var TIME_ZONE = 'America/New_York';

// The offices the counter accepts, matched to data/targets.json by id.
// Update this list (and deploy a new version) whenever the targets change.
var OFFICES = {
  G000558: 'Chair Guthrie',
  P000034: 'Ranking Member Pallone',
  S001195: 'Chair Smith',
  N000015: 'Ranking Member Neal',
  C000880: 'Chair Crapo',
  W000779: 'Ranking Member Wyden',
  J000299: 'Speaker Johnson',
  J000294: 'Leader Jeffries',
  S000148: 'Leader Schumer',
  T000250: 'Leader Thune',
  C001101: 'Whip Clark'
};

function sheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.appendRow(['Reported at', 'Member ID', 'Office']);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function summary_() {
  var sheet = sheet_();
  var last = sheet.getLastRow();
  var rows = last > 1 ? sheet.getRange(2, 1, last - 1, 2).getValues() : [];
  var today = Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd');
  var counts = {};
  var total = 0;
  var todayTotal = 0;
  var updated = null;
  Object.keys(OFFICES).forEach(function (id) { counts[id] = 0; });
  rows.forEach(function (row) {
    var id = String(row[1]);
    if (!OFFICES.hasOwnProperty(id)) return;
    counts[id] += 1;
    total += 1;
    var when = row[0] instanceof Date ? row[0] : new Date(row[0]);
    if (!isNaN(when.getTime())) {
      if (Utilities.formatDate(when, TIME_ZONE, 'yyyy-MM-dd') === today) todayTotal += 1;
      if (!updated || when > updated) updated = when;
    }
  });
  return {
    counts: counts,
    total: total,
    today: todayTotal,
    updated: (updated || new Date()).toISOString()
  };
}

function reply_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

/** GET: the current tally. */
function doGet() {
  return reply_(summary_());
}

/** POST { "member": "G000558" }: add one call, then return the current tally. */
function doPost(e) {
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply_({ error: 'Send { "member": "..." }.' });
  }
  var member = String((data && data.member) || '');
  if (!OFFICES.hasOwnProperty(member)) {
    return reply_({ error: 'Unknown office.' });
  }

  // One request at a time, so two advocates reporting together are both counted.
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    sheet_().appendRow([new Date(), member, OFFICES[member]]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return reply_(summary_());
}
