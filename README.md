# Bill Splitter

Split shared expenses and settle them with few transfers. No internet or installation: open `index.html`.

## Features
Multiple groups; equal, exact, percentage and shares splits with live preview; balances with per-member drill-down;
settle up with "mark as paid" and undo; history filters; printable summary; CSV export; JSON backup/restore; demo group.

## Rounding rules
- Money is stored as whole paise.
- Equal: leftover paise go one each to the first selected members (₹1,000 / 3 = 333.34, 333.33, 333.33).
- Percentage and shares: any rounding difference goes to the largest share.

## Settlement
The largest debtor repeatedly pays the largest creditor, giving at most n−1 transfers.
This is a greedy heuristic: it is not guaranteed to be the mathematical minimum.

## Notes
- The first member of a group is treated as "you" in the group list.
- Deleting replaces editing for expenses.
- Data from the previous version (key `billSplitter`) is not imported.

## Test
`node test.js`

## Deploy
Drag this folder onto Netlify, or run `vercel` inside it.
