<!-- canal-boat-qa -->
## QA report: seed 7 playthrough

**checks passed** · commit `a2a24a6` against base `9e4a27a` · 19 steps · 20/20 checks passed · 0 console errors

<details><summary>Step by step</summary>

| # | Step | Action | Checks | Reviewer |
|---|---|---|---|---|
| 1 | Fresh map | Press the backtick key to open the tuning panel. | ✅ |  |
| 2 | Tuning panel open | Press the backtick key again to close the tuning panel. | ✅ |  |
| 3 | Map before surveying | Move the mouse onto the ringed canal end. | ✅ |  |
| 4 | Hovering the canal end | Click the canal end to start a survey line. | ✅ |  |
| 5 | Survey started | Move the mouse out along the route to aim the survey line. | ✅ |  |
| 6 | Survey line aimed | Click again to approve the survey line. | ✅ |  |
| 7 | Crew at work | Wait for the crew (and masons, if needed) to finish this line. | ✅ |  |
| 8 | First line dug | Press Z to undo the whole surveyed line. | ✅ |  |
| 9 | After undo | Scroll the mouse wheel to zoom out until the village is in view. | - |  |
| 10 | Zoomed out | Click the canal end and aim the survey line into the village. | ✅ |  |
| 11 | Survey aimed into the village | Right-click to cancel the survey. | ✅ |  |
| 12 | Survey cancelled | Scroll the mouse wheel to zoom back in on the canal end. | - |  |
| 13 | Zoomed back in | Fast-forward: survey and dig most of the guaranteed route through the test hook, leaving the last stretch to the dock. | ✅ |  |
| 14 | Last stretch to the dock | Pan to the dock, click the canal end and aim the survey line at the compass rose. | ✅ |  |
| 15 | Survey snapped to the dock | Click to approve the line into the dock, and wait for the crew to finish. | ✅ |  |
| 16 | Canal joined to the dock | Pan to the lock and click it to open the weir. | ✅ |  |
| 17 | Water filling | Wait for the water to fill the canal and the boat to reach the dock. | ✅ |  |
| 18 | Boat at the dock | Right-drag to orbit the camera around the dock. | - |  |
| 19 | Orbited view | Watch for eight seconds as the boat carries on along the outflow canal. | - |  |

</details>

<sub>AI review not run. It is optional: `npm run qa:judge` (API) or `npm run qa:judge:claude-code` (your Claude plan) adds one. [Full report with screenshots](https://github.com/JMontagu/canal-boat/actions/runs/50672254482/artifacts/17384233997) (download, then open report.html).</sub>
