// Settings for the call tool. Edit these values; no other code needs to change.
// The leaders, their phone numbers and their titles live in data/targets.json.

export const CONFIG = {
  // ---------------------------------------------------------- the counter
  // Where the shared call tally lives.
  //   'api/calls'    the small server in /server (npm start) or any host that runs it
  //   a full address a Google Apps Script web app address (see /backend/google-apps-script)
  // If this address cannot be reached, the tool still works, but calls are then
  // counted in each visitor's own browser only and the scoreboard says so.
  counterUrl: 'api/calls',

  // How long to wait for the counter before carrying on without it (milliseconds).
  counterTimeout: 6000,

  // How often one browser may report a call to the same office.
  //   'day'   once per office per day (Eastern time)
  //   'once'  once per office, ever
  //   'none'  every press counts
  reportLimit: 'day',

  // -------------------------------------------------------- the scoreboard
  // Tap the AIM logo at the top of the page this many times to open it.
  scoreboardTaps: 4,
  // The most time allowed between one tap and the next (milliseconds).
  scoreboardTapGap: 1200,
  // How often the open scoreboard fetches fresh numbers (milliseconds).
  scoreboardRefresh: 15000,

  // ---------------------------------------------------------- the countdown
  // The page counts down to the end of this day (midnight Eastern time), in the
  // alert bar at the top and in the hero: "4d 07h 12m 30s left before the
  // December 11 funding deadline." December 11 is the date by which Congress must
  // pass a funding bill. If Congress moves the deadline, change the date here.
  // Set to '' to hide the countdown. It hides itself once the day has ended.
  countdownTo: '2026-12-11',
  // What the date is. {date} is filled in from countdownTo, as "December 11".
  countdownName: 'the {date} funding deadline',

  // ------------------------------------------------------------- links
  // Where advocates outside the target states are sent to call their own members.
  callAsapUrl: 'https://alz-action.quorum.us/CallASAP/',
  // The Capitol Switchboard, offered when an office line is busy.
  switchboard: '202-224-3121',

  // -------------------------------------------------------------- the script
  // {callName} and {bill} are filled in on the page. {name}, {place} and {story}
  // show as highlighted brackets for the caller to say in their own words.
  // {bill} is the House or Senate bill number, depending on the office.
  bills: { house: 'H.R. 6130', senate: 'S. 3267' },
  script: {
    // The first line. "constituent" is used for a senator from the caller's
    // state, and for a House member whose district holds the caller's whole
    // ZIP code. "resident" is used for every other House member in the state.
    opening: {
      constituent: "Hi, my name is {name}, and I'm a constituent from {place}.",
      resident: 'Hi, my name is {name}, and I live in {place}.',
    },
    body: [
      "I'm calling to ask {callName} to include the bipartisan Alzheimer's Screening and Prevention Act, the ASAP Act, {bill}, in the year-end package.",
      "Simple blood tests can now detect Alzheimer's before symptoms appear, but under current law Medicare cannot cover any screening test for diseases that cause dementia. The ASAP Act would give Medicare the authority to cover FDA-approved Alzheimer's screening, just as it does for cancer.",
      '{story}',
      'Congress is deciding what goes into the year-end package now. Please include the ASAP Act. Thank you.',
    ],
    // Shown in place of {name}, {place} and {story}.
    blanks: {
      name: '[Your name]',
      place: '[Your town], {state}',
      story: '[Optional: share in 1 sentence why this matters to you.]',
    },
  },
};
