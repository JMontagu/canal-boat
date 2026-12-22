<!-- canal-boat-qa -->
## QA report: seed 7 playthrough

**checks failed** · commit `3974e43` against base `a2a24a6` · 18 steps · 29/33 checks passed · 0 console errors

### Failed checks

- Step 12 (Last stretch to the dock): phase is surveying (idle)
- Step 13 (Survey snapped to the dock): connected to the dock (false)
- Step 17 (Boat past the first bridge): action completed (page.waitForFunction: Timeout 120000ms exceeded.)
- Step 17 (Boat past the first bridge): boat docked (false)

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
| 12 | Last stretch to the dock | Pan to the dock, click the canal end and aim the survey line at the compass rose. | ❌ phase is surveying (idle) |  |
| 13 | Survey snapped to the dock | Click to approve the line into the dock, and wait for the crew to finish. | ❌ connected to the dock (false) |  |
| 14 | Canal joined to the dock | Pan to the middle of the longest stretch of village path a re-route left behind, beside the path’s new line. | ✅ |  |
| 15 | Old path scar beside the bridge | Pan to the lock and click it to open the weir. | ✅ |  |
| 16 | Water filling | Pan to the first village path bridge and watch the boat follow the water under its arch. | ✅ |  |
| 17 | Boat past the first bridge | Wait for the water to fill the canal and the boat to reach the dock, then pan to the dock. | ❌ action completed (page.waitForFunction: Timeout 120000ms exceeded.); boat docked (false) |  |
| 18 | Boat at the dock | Watch for eight seconds of play as the boat carries on along the outflow canal. | - |  |

</details>

<sub>AI review not run. It is optional: `npm run qa:judge` (API) or `npm run qa:judge:claude-code` (your Claude plan) adds one. [Full report with screenshots](https://github.com/JMontagu/canal-boat/actions/runs/51172843510/artifacts/17595868428) (download, then open report.html).</sub>
