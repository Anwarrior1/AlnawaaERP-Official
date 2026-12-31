# Phase 2C visual preview

Run `node test/fixtures/dashboard-visual.js 2c` from the repository root and open the printed loopback URL. The server serves an allowlist of preview assets and reused public styles, typography, and localization assets. It has no ERP API routes or database connection. The Phase 2B preview remains the default when no argument is supplied.

`charts.js` consumes the existing [chart model](../../../docs/dashboard-phase2a-chart-contract.md). It takes the model and the options `{label, format, locale, rtl}`. `format` receives the original value string and unit. Plotted coordinates use approximate numbers, and all displayed money uses the existing exact accounting formatter. Monotone cubic segments join real observations and break at missing values. The domain derives from the full input and stays fixed when a legend series is hidden. Grouped bars start at zero and stacks separate positive and negative segments. Segmented radial charts require a complete nonnegative series for a valid denominator.

The fixture reuses the stable widget IDs and illustrative records from the prior preview. Operations and Executive use distinct presentation order and grid areas. KPI cards take the supplied amount and optional observed history. Comparisons show the direction and two source values, while sample period controls slice only eligible chart series. Preview components remain outside `public` and do not register live widgets.

## Phase 2D immersive review

Run `node test/fixtures/dashboard-visual.js 2d`. This opts the local fixture into the spatial styling and interaction module. Phase 2C remains available with `2c`. Both previews read the same sample observations.

In the trend hero, focus the plot and use the arrow keys to inspect exact monthly amounts. Escape dismisses the tooltip. Range selection changes only rangeable series. On Operations, the inventory dial and category rows support touch, pointer and keyboard inspection. On Executive, cash movements share a symmetric zero-centered scale across activities. Aging reuses the fixture’s four named buckets, keeps the original group breakdown, and switches between available portfolios. Bucket sums use integer thousandths. A percentage indicator can have a proportional track; unbounded ratios appear as values without an implied target. Spring tilt runs only for a fine pointer and settles at rest. Reduced motion leaves values and controls immediately accessible.
