<!-- canal-boat-qa -->
## QA report: seed 7 playthrough

**checks passed** · commit `638ff77` against base `a2a24a6` · 15 steps · 26/26 checks passed · 0 console errors

> ⚠️ 3 steps skipped, so not checked: 12 aim-dock (known bug since the painted look (PR #64): the click on the canal end starts no survey; see TODO in AGENTS.md), 13 approve-dock (known bug since the painted look (PR #64): the click on the canal end starts no survey; see TODO in AGENTS.md), 17 wait-dock (known bug since the painted look (PR #64): the click on the canal end starts no survey; see TODO in AGENTS.md)

<details><summary>Step by step</summary>

| # | Step | Action | Checks | Reviewer |
|---|---|---|---|---|
| 1 | Fresh map | Move the mouse onto the ringed canal end. | ✅ |  |
| 2 | Hovering the canal end | Click the canal end to start a survey line. | ✅ |  |
| 3 | Survey started | Move the mouse out along the route to aim the survey line. | ✅ |  |
| 4 | Survey line aimed | Click again to approve the survey line. | ✅ |  |
| 5 | Crew at work | Wait for the crew (and masons, if needed) to finish this line. | ✅ |  |
| 6 | First line dug | Click the parchment undo button in the bottom-left corner to undo the whole line. | ✅ |  |
| 7 | After undo | Zoom out with the mouse wheel until the village is in view, click the canal end and aim the survey line into the village. | ✅ |  |
| 8 | Survey aimed into the village | Right-click to cancel the survey. | ✅ |  |
| 9 | Survey cancelled | Zoom back in on the canal end, click it and aim the survey line across the village path. | ✅ |  |
| 10 | Survey aimed across the village path | Right-click to cancel the survey. | ✅ |  |
| 11 | Survey across the path cancelled | Fast-forward: survey and dig most of the guaranteed route through the test hook, leaving the last stretch to the dock. | ✅ |  |
| 14 | Canal joined to the dock | Pan to the middle of the longest stretch of village path a re-route left behind, beside the path’s new line. | ✅ |  |
| 15 | Old path scar beside the bridge | Pan to the lock and click it to open the weir. | ✅ |  |
| 16 | Water filling | Pan to the first village path bridge and watch the boat follow the water under its arch. | ✅ |  |
| 18 | Boat at the dock | Watch for eight seconds of play as the boat carries on along the outflow canal. | - |  |

</details>

<sub>AI review not run. It is optional: `npm run qa:judge` (API) or `npm run qa:judge:claude-code` (your Claude plan) adds one. [Full report with screenshots](https://github.com/JMontagu/canal-boat/actions/runs/51439059824/artifacts/17708269846) (download, then open report.html).</sub>
