# Call Tally in a Google Sheet

Use this option when the tool is hosted on a static host such as GitHub Pages,
which cannot run the small server in `/server`. Every reported call lands in a
Google Sheet as its own row (time, member ID, office), so staff can watch it
directly and build a pivot table by day or by office.

**Status: not yet run against a live Sheet.** The code follows the same contract
as the tested Node server, but test it end to end before launch.

Check with IT before you publish a web app from an Association Google account.
The web app must accept requests from anyone, because advocates are not signed in.

## Setup

1. Create a new Google Sheet. Name it something like "ASAP Call Tool tally".
2. In the Sheet, open **Extensions > Apps Script**.
3. Delete the sample code, paste in everything from `Code.gs`, and save.
4. Click **Deploy > New deployment**. Choose the type **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Click **Deploy**, approve the permissions, and copy the **Web app URL**
   (it ends in `/exec`).
6. In this repository, open `js/config.js` and paste that address in as
   `counterUrl`.
7. Open the tool, report a test call, and confirm a row appears on the
   **Calls** tab. Tap the AIM logo 4 times and check the scoreboard shows it.
8. Delete the test row before launch.

## Things to Know

- Each request takes a second or two. The tool waits up to 6 seconds, then
  carries on without the shared counter for that visit. The scoreboard says
  when it is showing this browser's numbers only.
- Anyone who finds the address can add calls or read the tally. The script
  only accepts the 11 member IDs listed at the top of `Code.gs`, but it cannot
  limit how often one person submits. Treat the numbers as an engagement
  signal, not an audited total.
- "Today" on the scoreboard is calls reported since midnight Eastern time.
- To correct the tally, edit or delete rows on the **Calls** tab.
- If the leaders change, update `OFFICES` in `Code.gs` to match
  `data/targets.json`.
- After changing `Code.gs`, deploy again with **Deploy > Manage deployments >
  Edit > New version**, or the old code keeps running.
