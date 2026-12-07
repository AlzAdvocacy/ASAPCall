# ASAP Act Call Tool

A one-page call tool for the ASAP Act year-end push. An advocate enters a ZIP
code. If they live in a state represented by one of the 11 leaders below, they
get that leader's Washington, D.C. office number, a tap-to-call button, a short
script and steps for making the call. After the call they tap **Report My Call**.
Every report goes into a running tally that staff can see on a hidden
scoreboard: tap the AIM logo at the top of the page 4 times.

The ask in every script: include the ASAP Act in the year-end package.

## The 11 Leaders

| Leader | Role | State | D.C. office phone |
| --- | --- | --- | --- |
| Brett Guthrie | Chair, House Energy and Commerce | KY (2nd District) | (202) 225-3501 |
| Frank Pallone Jr. | Ranking Member, House Energy and Commerce | NJ (6th District) | (202) 225-4671 |
| Jason Smith | Chair, House Ways and Means | MO (8th District) | (202) 225-4404 |
| Richard Neal | Ranking Member, House Ways and Means | MA (1st District) | (202) 225-5601 |
| Mike Crapo | Chair, Senate Finance | ID | (202) 224-6142 |
| Ron Wyden | Ranking Member, Senate Finance | OR | (202) 224-5244 |
| Mike Johnson | Speaker of the House | LA (4th District) | (202) 225-2777 |
| Hakeem Jeffries | House Democratic Leader | NY (8th District) | (202) 225-5936 |
| Chuck Schumer | Senate Democratic Leader | NY | (202) 224-6542 |
| John Thune | Senate Majority Leader | SD | (202) 224-2321 |
| Katherine Clark | House Democratic Whip | MA (5th District) | (202) 225-2836 |

That covers 9 states. New York advocates get 2 calls (Jeffries and Schumer), and
so do Massachusetts advocates (Neal and Clark).

Where the numbers come from: the public
[unitedstates/congress-legislators](https://github.com/unitedstates/congress-legislators)
file, read December 7, 2026. Each number and office room was checked the same day
against the office's own listing on house.gov or senate.gov and the House Clerk's
member pages, as returned by web search. Those sites could not be opened directly
from where this was built, so one test call to each office before launch is still
worth doing.

Each number is the leader's own member office. The Speaker, the two floor leaders
and the Whip also run separate leadership offices with their own lines. The tool
uses the member office for all 11.

All of this lives in `data/targets.json`. Change a number or a role there and the
page follows.

## What an Advocate Sees

1. **A ZIP code in one of the 9 states** shows a card for each leader from that
   state: name, role, a large tap-to-call number, the D.C. office address, a
   script, a **Copy Script** button and **Report My Call**.
2. **Who counts as their own member.** A senator is every state resident's
   member. A House leader is the advocate's member only when the whole ZIP code
   sits inside that leader's district. Those cards say "Your Member of Congress"
   and the script opens "I'm a constituent from [town], [state]." Every other
   card says "Leader from your state" (or "Your ZIP code is partly in this
   district" for a split ZIP code) and the script opens "I live in [town],
   [state]." The advocate's own member is listed first, except in New York,
   where Jeffries is always listed above Schumer (`listFirst` in
   `data/targets.json`).
3. **The script has highlighted brackets** for the advocate's name, their town
   and an optional sentence about why it matters, which they say in their own
   words. The leader's title and the bill number are already filled in.
4. **A ZIP code outside the 9 states** gets a short note and a button to the
   regular CallASAP page in Quorum, so they can call their own members.
5. **A ZIP code that is not on file** (some PO box ZIP codes) offers a state
   list instead.

Links that fill in the ZIP code: `https://your-site/?zip=40202`. The last ZIP
code entered is also remembered in that browser.

## The Urgent Look

The page is styled as an action alert. A gold bar stays pinned to the top of the
screen with a **Call Now** button that jumps to the ZIP code box, or to the
advocate's call cards once they have looked up their ZIP code. Each call card
carries an "Urgent: call today" flag and a pulsing gold phone button. Once a call
is reported, that card turns teal and stops pulsing. Visitors whose device asks
for reduced motion see no pulsing at all.

The bar and the hero show a clock that counts down to the end of December 11,
midnight Eastern time, in days, hours, minutes and seconds: "4d 07h 12m 30s left
before the December 11 funding deadline." December 11 is the date by which
Congress must pass a funding bill (staff direction, December 7, 2026). It is the
same date the social tools' posts point to, with a December calendar that has
the 11th circled. The clock runs on the visitor's device clock. Screen readers
hear the time left to the minute rather than every second.

The date is `countdownTo` in `js/config.js` and the wording is `countdownName`.
If Congress moves the deadline, for example with a short-term extension, change
the date and the page follows. Set `countdownTo` to `''` to hide the countdown.
It hides itself once the day has ended.

## The Script

The words live in `js/config.js` under `script`. The current version:

> Hi, my name is [Your name], and I'm a constituent from [Your town], [State].
> *(or "and I live in [Your town], [State]." for a House leader who is not theirs)*
>
> I'm calling to ask [Chair Guthrie] to include the bipartisan Alzheimer's
> Screening and Prevention Act, the ASAP Act, [H.R. 6130 or S. 3267], in the
> year-end package.
>
> Simple blood tests can now detect Alzheimer's before symptoms appear, but under
> current law Medicare cannot cover any screening test for diseases that cause
> dementia. The ASAP Act would give Medicare the authority to cover FDA-approved
> Alzheimer's screening, just as it does for cancer.
>
> [Optional: share in 1 sentence why this matters to you.]
>
> Congress is deciding what goes into the year-end package now. Please include
> the ASAP Act. Thank you.

**This is not the CallASAP script.** The Quorum page at
alz-action.quorum.us/CallASAP could not be opened from where this was built. The
sentences above come from the approved ASAP Year-End Call Sprint partner email
(November 2026), reshaped for these leaders, who are asked directly rather than
asked to urge leadership. Paste the approved Quorum wording into `js/config.js`
before launch if it should match word for word.

The House leaders' scripts name H.R. 6130 and the senators' name S. 3267.

## The Hidden Scoreboard

Tap the AIM logo at the top of the page 4 times in a row, with no more than
about a second between taps. A panel opens with:

- **Calls reported**, all time
- **Today**, since midnight Eastern time
- **Each office's count**, highest first, with a bar for each
- Whether the numbers are **live from the shared counter** or **from this
  browser only** (when no shared counter is connected)

It refreshes every 15 seconds while open and has a **Refresh Now** button.
Escape, the X, or a click outside closes it. The tap count, gap and refresh
time are set in `js/config.js`.

**Hidden is not private.** Anyone who taps the logo 4 times, reads the page
code, or opens the counter address sees the same numbers. They hold no personal
information, only a count per office. If the tally should be staff-only, it
needs a login, which this version does not have.

## How Calls Are Counted

- **A call is counted when someone taps Report My Call.** The tool cannot see
  whether a call was made. Some folks will call and not report, so real calls
  can be higher than the count, and someone determined could inflate it.
- **One report per office per browser per day.** After reporting, the button
  becomes "Your call to Chair Guthrie is counted for today." The same person can
  report again the next day. Change `reportLimit` in `js/config.js` to `'once'`
  (one report per office, ever) or `'none'` (every tap counts).
- **The Node server limits each address to 20 reports in 10 minutes.**
- **The counter receives only the office's ID.** No ZIP code, name or town.

Read the tally as an engagement signal, not an audited figure. Quorum's own
CallASAP campaign counts are a separate system and will not match.

## Where the Tally Lives

The page is plain HTML, CSS and JavaScript with no build step. The tally needs
somewhere to live, set by `counterUrl` in `js/config.js`:

| Option | Use when | Status |
| --- | --- | --- |
| `server/server.js` (default, `counterUrl: 'api/calls'`) | The tool is hosted somewhere that can run Node | Tested |
| Google Sheet via Apps Script (`backend/google-apps-script/`) | The tool is on a static host such as GitHub Pages | Written, not yet run against a live Sheet |

**On GitHub Pages with the default setting, there is no shared tally.** Reports
are kept in each visitor's own browser, and the scoreboard says so. Set up the
Google Sheet (steps in `backend/google-apps-script/README.md`) and paste its
address into `counterUrl` for a shared count. The Sheet option keeps one row per
reported call, which also gives staff a by-day and by-office record.

## Run It

You need [Node.js](https://nodejs.org) 20 or newer. Nothing to install.

```bash
npm start
```

Then open http://localhost:8080. This serves the tool and the shared tally
together. The tally is saved in `server/data/calls.json`, which is kept out of
the repository.

## ZIP Code Data

`data/zips/0.json` to `9.json` are copied from the ASAPsocials repository. They
map each ZIP code to its congressional districts, built from
[us-zipcodes-congress](https://github.com/OpenSourceActivismTech/us-zipcodes-congress)
(U.S. Census files for the 119th Congress). Limits:

- **About 1 in 5 ZIP codes cover more than one district.** In those, a House
  leader is never called the advocate's own member, so the script opens with "I
  live in" rather than "I'm a constituent."
- **109 ZIP codes cross a state line.** Those advocates see the leaders for
  whichever target state is in their ZIP code, with a note to call the leaders
  from the state they live in.
- **A new Congress starts January 3, 2027**, and several states have new
  district lines. Update the ZIP code files and `data/targets.json` before
  using this tool past then.

## Branding

- Colors, type, buttons and cards come from the AIM design system.
  `css/aim-tokens.css` and `css/aim-components.css` are copied from it and
  should not be edited by hand.
- The AIM logos and purple pattern come from the design system's assets.
- **The brand typeface is not in this repository.** Houschka Alt Pro is a
  commercial font and this repository is public, so the page uses Arial, the
  brand's approved digital fallback. See `assets/fonts/README.md`.

## Tests

```bash
npm test
```

Checks the lookup rules for every kind of ZIP code, the script wording, the
countdown, the data files, the tally server, and that the page has no "Rep." or
em dashes.

```bash
npm run test:e2e
```

Walks through the tool in a real browser on a computer and a phone: lookup,
script, copy, report, the 4-tap scoreboard, the out-of-state page and the
no-counter fallback. Needs [Playwright](https://playwright.dev), which this
project does not install. Set `SHOTS=folder` to save screenshots.

## Where Things Are

```
index.html                      the page
css/app.css                     layout and tool styles
css/aim-*.css                   AIM design system (copied in)
js/config.js                    settings and the script wording
js/app.js                       page behavior, including the scoreboard
js/counter.js                   talks to the tally
js/lib/lookup.js                ZIP code to leaders
js/lib/script.js                builds the script
js/lib/urgency.js               the countdown to the funding deadline
data/targets.json               the 11 leaders, their roles and phone numbers
data/zips/                      ZIP code to district
assets/                         logos, pattern, favicon
server/server.js                serves the tool and the tally
backend/google-apps-script/     tally in a Google Sheet (alternative)
tests/                          automated checks
```
