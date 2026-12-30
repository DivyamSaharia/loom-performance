// W2 Looms · app/glossary.js — Guide term links (N chain round N2, Divyam 5 Dec 2026): a term that is not obvious is a blue
// dotted word in the Guide; a click (a tap on a phone) opens a small card with its meaning and, where the Guide explains it
// further, "More in the Guide ›". Round N2b (Divyam 6 Dec 2026): the same links in each Working sheet's prose (glLinkSheet).
// One of the classic scripts index.html loads in order; they share one scope.
// GLOSS: t the term as written · also other spellings and plurals · d the meaning (plain words, 280 characters or fewer with
// the limits filled in; {L:key} = LIM(key), {eff} = the efficiency line; never a rupee figure) · dp the plant view's wording
// where d names money or a costing basis, read by every role but the owner (without it such a term is linked for the owner
// only: money stays the owner's) · own: only the owner ·
// wk: found in the Working sheets, not in the Guide (N2b) ·
// to [Guide section id, entry title] for "More in the Guide ›" · src where the meaning comes from: 'conventions' (the
// settled definitions), 'working' (the Working's In words), 'guide' (the Guide's own entry) or 'guess' (from how the Guide
// uses it; listed for Divyam in the N chain plan, section 9) · cs: match the case as written · x: phrases where the word
// is plain English and is not linked.
'use strict';
const GLOSS = [
  // the floor, the looms and their measures
  {t: 'loom-day', also: ['loom-days'], src: 'guess', d: 'One loom on one day: its minutes run, stopped and powered down, its picks, air and pressure. Most figures add loom-days up; a loom that ran two qualities that day has a loom-day on each.'},
  {t: 'plant figure', also: ['plant figures'], src: 'guide', to: ['g-loomq', 'Plant figure (25 Dec 2026)'], d: 'A loom\'s metres and picks taken from the costing file\'s READING sheet (every loom\'s quality, shift by shift), as its own reading is missing from the Toyota file. In totals only, never in efficiency, RPM, CFM, breaks, grades or benchmarks.'},
  {t: 'head group', also: ['head groups', 'head-group'], src: 'guide', to: ['g-links'], d: 'A quality: every loom style name grouped under one name in the Config Sheet\'s Style map, benchmarked and targeted per loom width. A head group linked to a fabric is called by that fabric\'s name.'},
  {t: 'machine pick', also: ['machine picks'], src: 'working', d: 'One pick as the loom counts it: one weft thread laid across the warp. On a 280 cm loom weaving double panna one machine pick makes two fabric picks. Break rates and RPM are on machine picks; "picks" alone is always the output.'},
  {t: 'fabric picks', also: ['fabric pick'], src: 'working', to: ['g-panna'], d: 'Machine picks × panels (2 on a 280 cm loom weaving double panna). Picks on screen = fabric picks ÷ 39.37, shown in lakh, as the costing sheet counts them.'},
  {t: 'panna', also: ['double panna', 'single panna'], src: 'guide', to: ['g-panna'], d: 'The cloth woven across the loom. Double panna: a 280 cm loom weaving two panels side by side, so each machine pick makes two fabric picks. Single panna: one panel.'},
  {t: 'picks per inch', also: ['PPI'], src: 'working', d: 'Weft threads in one inch of a fabric, fixed for each quality. Picks as the app counts them (fabric picks ÷ 39.37) = metres × picks per inch.'},
  {t: 'picks per metre', src: 'guide', d: 'How many picks, as the app counts them, make one metre of a quality, from the day\'s costing file. Extra picks ÷ picks per metre = extra metres.'},
  {t: 'production picks', src: 'working', d: 'The costing file\'s picks for the day: its metres produced × each quality\'s picks per inch. The loom readings count the same picks (fabric picks ÷ 39.37), so the two differ only a little.'},
  {t: 'lakh', src: 'guess', d: 'One lakh = 1,00,000 (a hundred thousand). Picks are shown in lakh.'},
  {t: 'paise', src: 'guess', d: 'Hundredths of a rupee. Costs per pick are in paise because one pick costs well under a rupee.'},
  {t: 'RPM', cs: true, src: 'working', d: 'Speed while running: machine picks ÷ minutes run. For a head group or the floor the picks and minutes are added up first, never an average of the looms\' own RPM.'},
  {t: 'efficiency', src: 'working', d: 'Minutes run ÷ (minutes run + minutes stopped) × 100: the share of its powered-on time a loom was weaving. For a head group or the floor the minutes are added up first.'},
  {t: 'efficiency line', src: 'guide', to: ['g-marks'], d: 'The efficiency below which a loom-day counts as bad on any quality: {eff}%, a row in the Config Sheet\'s Settings tab. Efficiency charts draw it as a line.'},
  {t: 'effective RPM', also: ['effective RPMs', 'Eff. RPM'], src: 'working', to: ['g-erpm'], d: 'The picks a loom really makes per minute it is on: machine picks ÷ (minutes run + minutes stopped), the same as RPM × efficiency ÷ 100. Speed and stoppages in one figure.'},
  {t: 'CFM', cs: true, src: 'working', to: ['g-cfm'], d: 'Cubic feet per minute: the rate a loom draws compressed air. A loom\'s CFM = its air in the day (ft³) ÷ the minutes it ran.'},
  {t: 'benchmark CFM', src: 'guide', to: ['g-cfm'], d: 'The head group\'s benchmark air per 1,000 picks at the RPM the loom actually ran, so a loom is not rewarded for running slow.'},
  {t: 'Floor CFM', also: ['Total CFM', 'Total CFM consumption'], src: 'working', to: ['g-cfm', 'CFM view'], d: 'The floor\'s air for the day ÷ 1,440 minutes: the 24-hour average draw of every loom together, both widths.'},
  {t: 'air per 1,000 picks', src: 'guide', to: ['g-cfm', 'Air per 1,000 picks view'], d: 'Air used ÷ fabric picks × 1,000, in ft³: how much air a loom spends to weave, so fast and slow looms compare fairly. Lower is better.'},
  {t: 'Running only', cs: true, src: 'conventions', to: ['g-quality'], d: 'A quality judged on the hours it really ran: the shifts it changed in, the minutes stood for a beam and shifts the plant was shut are taken out. As run, the other choice, counts every shift; tiles, picks and plant totals are always As run.'},
  // references and how they are drawn
  {t: 'benchmark', also: ['benchmarks', 'bm'], src: 'guide', to: ['g-bench'], d: 'What a head group normally achieves on a width, on Running only, over the days the app holds: the 90th percentile of its loom-days for RPM and effective RPM, the 10th for air per 1,000 picks and main pressure (lower is better).'},
  {t: 'best', src: 'guide', to: ['g-bench'], x: ['best five', 'is best', 'best one', '(best)'], d: 'The single best loom-day on record for a head group and width: the fastest RPM, the lowest air, the lowest pressure.'},
  {t: 'tgt', src: 'guide', to: ['g-targets'], d: 'Target: the figure the Admin sets for a head group and width. The effective RPM target is {L:erpm_target_pct}% of the target RPM.'},
  {t: 'provisional', src: 'guide', to: ['g-bench'], d: 'A benchmark that rests on fewer than 15 loom-days on 5 dates from 2 looms, shown in yellow. Read its gaps as indicative until it has that much behind it.'},
  {t: 'percentile', also: ['90th percentile', '10th percentile'], src: 'guide', to: ['g-bench'], d: 'The 90th percentile of a set of loom-days is the figure only 1 day in 10 beats; the 10th, the figure only 1 day in 10 is below. One odd day cannot set it.'},
  {t: 'reference', also: ['references'], src: 'working', to: ['g-bench'], d: 'What a loom\'s or head group\'s figure is compared with: its benchmark, best or target, whichever the card\'s switch picks. Where it has none, the figure stays as it ran and is named.'},
  {t: 'median', src: 'working', to: ['g-warp'], d: 'The middle value: half the loom-days are above it and half below. The beam line and the flag line are worked from the median rate of warp breaks.'},
  {t: 'range bar', also: ['range bars'], src: 'guide', to: ['g-bench'], d: 'A small bar on one scale: lime for now, a tick for the benchmark, a green dot for the best and a hollow diamond for the target. A missing mark means that reference is not set.'},
  {t: 'bridge', src: 'guide', d: 'A chart that walks from one figure to another in steps that add up exactly to the change, each step a bar of its own.'},
  {t: 'Shortfall', also: ['Excess'], src: 'guide', d: 'How far a figure is on the wrong side of its reference (benchmark, best or target). Shortfall where less is worse, such as effective RPM or realisation: the reference − now. Excess where more is worse, such as air or pressure: now − the reference.',
    dp: 'How far a figure is on the wrong side of its reference (benchmark, best or target). Shortfall where less is worse, such as effective RPM: the reference − now. Excess where more is worse, such as air or pressure: now − the reference.'},
  {t: 'picks short', also: ['lost picks', 'lost pick'], src: 'guide', d: 'The picks a loom did not make in the day because it ran below its reference: below the efficiency line, or its RPM under its reference.'},
  // run, stopped, powered down, warp and beam
  {t: 'powered down', src: 'working', to: ['g-utilisation'], d: 'Switched off: the minutes of the day a loom was neither running nor stopped, 1,440 − run − stopped. A loom missing from a shift file counts as off for that shift.'},
  {t: 'warp', src: 'guess', d: 'The lengthwise threads of the cloth, wound on the beam. Warp stops are the minutes a loom stood on broken warp threads.'},
  {t: 'weft', src: 'guess', d: 'The crosswise thread: each pick lays one weft thread across the warp. Weft stops are the minutes a loom stood on weft faults.'},
  {t: 'weft benchmark', also: ['warp benchmark'], src: 'guide', to: ['g-utilisation', 'Weft benchmark'], d: 'The lowest 14-day average of weft breaks per 100k machine picks any one loom of the quality reached in the last 60 days, worked again every day; for warp, the level of its best quarter of looms. Shown as breaks a loom a day on the picks woven. Under 3 looms it is estimated.'},
  {t: 'warp breaks', also: ['warp break', 'break rate'], src: 'working', to: ['g-warp'], d: 'Stops because a warp thread broke. Told a loom a day: breaks ÷ the days it ran and stood. The rate, breaks ÷ machine picks × 1,00,000, stands small beside it: benchmarks and flags use it, so a fast loom is judged fairly.'},
  {t: 'flag line', also: ['beam line'], src: 'working', to: ['g-warp'], d: 'The breaks past which a loom or beam is flagged, judged per machine pick: a multiple of its head group\'s median rate, never under a floor rate; both are in the settings.'},
  {t: 'beam', also: ['beams'], src: 'guess', d: 'The large roll the warp threads are wound on, at the back of the loom. A beam change (B on a chart\'s date axis) can change breaks and efficiency.'},
  // B chain WT (21 Dec 2026): the warp types and the warp yarn (conventions "Warp type and warp yarn")
  {t: 'warp yarn', also: ['warp yarns'], src: 'conventions', to: ['g-warptype'], d: 'The yarn a quality\'s warp is made of, as the fabric masters list it for the fabric its looms are valued on. A warp of two yarns is one combined entry, the yarn with more ends first.'},
  {t: 'Sized beam', also: ['Sized beams'], cs: true, src: 'conventions', to: ['g-warptype'], d: 'A warp type: a beam of sized yarn, read from the warp yarn\'s name holding "size", "sized" or "sizing". The first test of the four.'},
  {t: 'Sectional TPM', also: ['Sectional non-TPM'], cs: true, src: 'conventions', to: ['g-warptype'], d: 'Warp types made on sectional warping: Sectional TPM from a TPM (twisted) warp yarn; Sectional non-TPM from any other yarn that is neither sized nor mono.'},
  {t: 'Mono', cs: true, src: 'conventions', to: ['g-warptype'], d: 'A warp type: a single-filament warp yarn (one filament, "mono" in its name, or a count written like 20/1), when it is not sized.'},
  {t: 'changeover', also: ['changed over'], src: 'guess', d: 'A loom moving to another quality (head group). Figures before the change belong to the old quality, so a chart draws them but does not judge them. A beam changeover is a new beam going on the loom, on the same quality or another.'},
  // pressure, compressor and energy
  {t: 'main pressure', src: 'guide', to: ['g-pressure'], d: 'The air pressure at a loom\'s main supply, in kgf/cm², from its report. A reading of 0 is no reading, not a pressure. Lower is better.'},
  {t: 'floor pressure', src: 'working', to: ['g-pressure'], d: 'The highest main pressure any loom ran at that day, both widths: one compressor serves the whole floor, so it must supply at least that.'},
  {t: 'line pressure', src: 'guide', to: ['g-pressure', 'Line pressure seen by the looms'], d: 'The pressure the compressor\'s line gives, as the looms see it: the highest main pressure of a shift when 3 looms or more sit near it for 3 shifts, else at least that. What the compressor is set at is not recorded, so it is not used.'},
  {t: 'floor ladder', src: 'working', to: ['g-pressure', 'Floor ladder'], d: 'The order to bring pressure down: bring the loom setting the floor pressure to its reference, the floor drops to the next-highest loom, and so on for five steps.'},
  {t: 'kgf/cm²', src: 'guess', d: 'Kilogram-force per square centimetre, the unit of air pressure on the looms (1 kgf/cm² is about 0.98 bar).'},
  {t: 'ft³', src: 'guess', d: 'Cubic feet, the unit of air volume. CFM is ft³ per minute.'},
  {t: 'kWh', cs: true, src: 'guess', d: 'Kilowatt-hour, the unit of electric energy (one unit on the power bill). The compressor\'s kWh a day come from the costing sheet\'s Power (Compressor) line.'},
  {t: 'energy rate', src: 'working', to: ['g-cfm', 'Energy rate'], d: 'The kWh that cutting 1,000 ft³ of air takes off the compressor: the slope of its kWh a day against the floor\'s air. The base load is left out of it.'},
  {t: 'base load', src: 'guide', to: ['g-cfm', 'Compressor power view'], d: 'The kWh a day the compressor uses whatever air the looms draw: leaks, the dryer, a compressor running unloaded.'},
  {t: 'R²', cs: true, src: 'guide', to: ['g-cfm', 'Energy rate'], d: 'How well a straight line explains the days, from 0 (not at all) to 1 (exactly). The compressor\'s line is called good at {L:er_r2_min} or more.'},
  {t: 'outlier', also: ['outliers'], src: 'guide', to: ['g-cfm', 'Compressor power view'], d: 'A day whose compressor kWh is far from expected: more than {L:er_outlier_sd} robust standard deviations away. It counts for less in the line; check that day\'s reading in the power register.'},
  // where the data comes from
  {t: 'IST', cs: true, src: 'guess', d: 'Indian Standard Time, the plant\'s clock (UTC + 5:30). Every time in the app is IST.'},
  {t: 'daily run', also: ['daily runs'], src: 'guide', to: ['g-data', 'Reload data'], d: 'The hourly job, 10:40 to 16:40 IST, that reads the plant\'s new files, works out every figure and loads it into the app. Reload data starts one at once.'},
  {t: 'Toyota report', also: ['Toyota reports', 'Toyota shift reports', 'shift file', 'shift files', 'loom file'], src: 'guess', d: 'The shift report each loom\'s controller gives (the looms are Toyota air-jets): minutes run and stopped, warp and weft stops, picks, RPM, air and main pressure for each loom.'},
  {t: 'Config Sheet', src: 'guide', to: ['g-data', 'Settings in use'], d: 'The Google Sheet that holds the app\'s setup: the Style map (style names to head groups), the Settings tab\'s limits and the day rules.'},
  {t: 'Style map', also: ['Style-map'], src: 'guide', d: 'The Config Sheet tab that puts every loom style name under its head group. A head group\'s Style-map name stays the same when the app shows it under its fabric\'s name.'},
  {t: 'Settings tab', src: 'conventions', to: ['g-data', 'Settings in use'], d: 'The Config Sheet tab with one row per limit the app works with (key in column A, value in column B). A missing row falls back to the built-in value, and the app says so.'},
  {t: 'loom quality override', also: ['loom quality overrides'], src: 'guide', to: ['g-data', 'Loom quality overrides'], d: 'A row saying a loom is booked under another quality than its panel style says, from a day until its panel style changes. Rows are never changed or deleted.'},
  {t: 'month to date', also: ['MTD', 'month-to-date'], src: 'conventions', d: 'From the 1st of the month up to the day shown. On costing, a daily average month to date is over the costing days only (a day left out of costing is not one).'},
  {t: 'costing day', also: ['costing days'], src: 'conventions', d: 'A day with the plant\'s costing file uploaded and read. A day left out of costing, or with no costing file, is not one; a month-to-date average a day divides by the costing days.'},
  // costing
  {t: 'cost per pick made', src: 'working', to: ['g-costing', 'Cost per pick made'], d: 'The day\'s total cost (total expenses + cut piece loss) ÷ the picks made that day, in paise; picks = fabric picks ÷ 39.37, as the costing sheet counts them. The same cost over the picks that come out of folding is the folded cost per pick.'},
  {t: 'folded cost per pick', src: 'guide', to: ['g-costing', 'Folded cost per pick'], d: 'The day\'s OPEX, net B grade and cut piece loss ÷ the picks made that day after the normal folding shortage (over 30 costing days, to the last one caught up or nearest to normal), so late or early folding does not move it. A quality\'s own figure uses its own folding %.'},
  {t: 'A-grade folded pick', also: ['A-grade folded picks', 'folded pick', 'folded picks'], src: 'conventions', d: 'Picks that come out as A grade cloth: picks × (1 − the quality\'s folding %) − B grade picks − cut piece picks. Folded figures per pick divide by these.'},
  {t: 'folded metres', also: ['folded metre'], src: 'working', d: 'Woven metres × (1 − the quality\'s own folding %): the cloth that comes out of folding, A grade, B grade and cut pieces together. Sale value and realisation are worked on folded metres.',
    dp: 'Woven metres × (1 − the quality\'s own folding %): the cloth that comes out of folding, A grade, B grade and cut pieces together.'},
  {t: 'folding shortage', also: ['folding %'], src: 'conventions', to: ['g-actions', 'Folding shortage by day'], d: 'The share of the picks woven that do not come out as folded A grade, B grade or cut pieces. Measured: this month to date. Normal: over 30 costing days. Each quality has its own, over more days. Other figures use these up to the last day folding was caught up or nearest to normal.'},
  {t: 'B grade', also: ['B-grade'], src: 'conventions', d: 'Second-quality cloth found at folding, booked in the plant\'s B grade register by metres. In the money figures it is valued in sale value below A grade, not added as a cost.',
    dp: 'Second-quality cloth found at folding, booked in the plant\'s B grade register by metres. The costing\'s B grade loss line is what it gives up against A grade.'},
  {t: 'cut piece', also: ['cut pieces', 'cut-piece'], src: 'guide', d: 'Short lengths cut off that cannot go out as a full piece. The costing adds their loss, at a fixed rate a metre, to the day\'s cost.'},
  {t: 'OPEX', cs: true, also: ['operating expenses'], src: 'working', d: 'Operating expenses: the day\'s running costs in the costing sheet (its OPEX row), before the cut piece loss.'},
  {t: 'POWER', cs: true, src: 'guide', d: 'The costing sheet\'s electricity line for the plant. Its Power (Compressor) part is the compressor\'s share, used for every air and pressure saving.'},
  {t: 'fixed per day', src: 'guide', to: ['g-costing', 'Fixed against variable'], d: 'Cost lines that run the same whether the looms weave or not. Spread over fewer picks on a slow day they raise the cost per pick made: that is volume, not spending.'},
  {t: 'lumpy', src: 'guide', to: ['g-costing', 'Fixed against variable'], d: 'Cost lines billed on some days and nothing on others. Read a jump in them as timing, not a trend.'},
  {t: 'progressive', src: 'guess', d: 'The plant file\'s running total of a cost line for the month: yesterday\'s progressive plus today\'s amount.'},
  {t: 'double-pay days', also: ['double pay'], src: 'guide', to: ['g-costing', 'Day rules'], d: 'Days whose pay the plant\'s file carries twice; the app costs them at single cost. They are set in the Config Sheet\'s Settings tab.'},
  {t: 'stock days', src: 'guide', to: ['g-costing', 'Stock and dispatch'], d: 'Closing stock ÷ metres produced a day: how many days of production are lying in stock.'},
  {t: 'taka', src: 'guess', d: 'A roll of cloth as it is folded and checked. A B grade entry is booked to the quality its loom wove, even when its taka was folded on a later day.'},
  // fabrics
  {t: 'reed space', src: 'guess', d: 'The width the warp is spread to in the reed, in inches. It is part of a fabric\'s name in the fabric app, so two records of the same fabric can differ by it.'},
  {t: 'greige', src: 'guess', d: 'Grey cloth: straight off the loom, not processed. A head group can be linked to a greige record and an RFD record in the fabric app.'},
  {t: 'VATAV', cs: true, own: true, wk: true, src: 'working', d: 'The trade\'s discount taken off the sale price, as a %. Greige is valued net of VATAV; RFD net of VATAV, brokering, processing and transport.'},
  {t: 'denier', own: true, wk: true, src: 'working', d: 'A yarn\'s thickness by weight: the grams that 9,000 metres of it weigh. The standard yarn cost uses it: grams per metre = the number of threads × denier ÷ 9,000.'},
  {t: 'RFD', cs: true, src: 'guess', d: 'Ready for dyeing: the cloth after its first processing, with a record of its own in the fabric app beside the greige one.'},
  {t: 'Fabric Database', also: ['fabric app', 'fabric database app'], src: 'guide', to: ['g-fabric'], d: 'Hanuman\'s own app of fabrics, where the fabrics, yarns and rates are kept. This app reads it view-only and never changes it.'},
  // money: the owner only
  {t: 'Plant file', own: true, src: 'conventions', d: 'The costing as the plant entered it in its costing file. With Plant file picked, every figure built from the costing uses it as entered.'},
  {t: 'Actual', cs: true, own: true, src: 'conventions', d: 'The costing with the POWER correction taken off the POWER line (its rate and dates in the Settings tab). The app opens on Actual.'},
  {t: 'costing basis', own: true, src: 'conventions', d: 'Plant file or Actual: which version of the costing every cost, loom cost, profit and break-even figure uses. Set with the two buttons beside the date chip; kept for your email.'},
  {t: 'POWER correction', cs: true, own: true, src: 'conventions', d: 'The owner\'s fix to the plant\'s POWER line over set dates, its rate and dates in the Settings tab. Actual takes it off; Plant file keeps the line as entered.'},
  {t: 'realisation', also: ['realisations'], own: true, src: 'conventions', to: ['g-realisation'], d: 'Sale value at the prevailing rate less the standard yarn cost, on folded metres (woven metres × (1 − the quality\'s folding %)): what the looms\' cloth earns before loom costs.'},
  {t: 'realisation per woven pick', own: true, src: 'guide', to: ['g-realisation', 'Folded basis'], d: 'Realisation ÷ every pick woven, after the quality\'s folding %. Used to value lost or extra picks: Work on these first, the beams, Effective RPM.'},
  {t: 'sale value', own: true, src: 'working', to: ['g-realisation', 'Sale value at prevailing rate'], d: 'Folded metres × the sale rate in force on the production date, less the discount taken off the price: what the cloth sells for.'},
  {t: 'As sold', own: true, src: 'conventions', to: ['g-realisation', 'Basis'], d: 'Each head group valued on its default record: greige where a greige record is linked, else RFD, or the record you set with one tap on Head-group links.'},
  {t: 'priced', also: ['not priced'], own: true, src: 'guide', to: ['g-realisation', 'Coverage'], d: 'A loom-day is priced when its head group is linked to a fabric with approved rates, so it has a realisation. Not priced (no link, no rate or no fabric record) is a gap, never zero.'},
  {t: 'coverage', own: true, src: 'working', to: ['g-realisation', 'Coverage'], d: 'Priced picks ÷ all picks: the share of the day\'s picks that have a realisation. Below 90% priced the headline figures are dimmed.'},
  {t: 'loom cost', also: ['loom cost basis'], own: true, src: 'conventions', to: ['g-realisation', 'Profit (loom cost basis)'], d: 'Each loom\'s share of the day\'s cost: the compressor by its air, the rest of POWER and the cut piece loss by picks, every other head ÷ the looms that ran.'},
  {t: 'loom cost not recovered', own: true, src: 'guide', to: ['g-realisation', 'Loom cost not recovered'], d: 'The loom cost of looms that ran but are not priced, or wove no picks: still a cost, taken off the floor\'s and each width\'s profit.'},
  {t: 'profit', own: true, src: 'conventions', to: ['g-realisation', 'Profit (loom cost basis)'], d: 'Realisation less each loom\'s loom cost: the one profit in the app, per A-grade folded pick, a loom a day or in rupees. B grade is not a cost; it is valued in sale value.'},
  {t: 'break-even', also: ['break-even realisation', 'over break-even'], own: true, src: 'working', to: ['g-realisation', 'Break-even realisation'], d: 'What each running loom has to realise in the day to cover its cost: (operating expenses + cut piece loss) ÷ the looms running, in ₹ a loom a day. Over break-even is realisation less that: Profit (loom cost) ÷ every loom that ran (one with no CFM reading is left out).'},
  {t: 'target folded cost', own: true, src: 'guide', to: ['g-actions', 'Target folded cost'], d: 'A quality\'s folded cost per pick if its looms hit their targets (CFM, best main pressures, target effective RPM), with no B grade or cut pieces: the hollow diamond.'},
  {t: 'data doubt', own: true, src: 'guide', to: ['g-brief', 'data doubt'], d: 'A tag on a Daily Brief finding with the name of a data check: without the entries that check questions, a figure in it could turn, or move by a tenth or more. Next: tap the link beside the doubt: Data issues, or the card that settles it.'},
];

// Every role but the owner reads no money and no costing basis word (the Working's plant wording test and the search's
// NAV_MONEY): the plant view, and view and edit targets, who see no realisation either.
const GL_PLANT_BAD = [/realis|profit|sale value|plant file|correct|basis/i, /\bActual\b/];
const glTxt = (s) => String(s || '').replace(/\{eff\}/g, () => f0(EFF_BAD())).replace(/\{L:\w+\}/g, (m) => typeof wkLimTxt === 'function' ? wkLimTxt(m) : m);
const glPlantOk = (g) => !g.own && (g.dp != null || !GL_PLANT_BAD.some((r) => r.test(g.d)));
const glMeaning = (g, owner) => glTxt(!owner && g.dp ? g.dp : g.d);
const glNorm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').replace(/[\s:]+$/, '').trim();
let GL_RX = null, GL_FORM = null, GL_SECS = new Set(), GL_OPEN = null;
function glIndex() {
  if (GL_RX) return;
  GL_FORM = new Map();
  GLOSS.forEach((g, i) => [g.t, ...(g.also || [])].forEach((f) => GL_FORM.set(f.toLowerCase(), {i, form: f})));
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  GL_RX = new RegExp('(?<![A-Za-z0-9-])(?:' + [...GL_FORM.keys()].sort((a, b) => b.length - a.length).map(esc).join('|') + ')(?![A-Za-z0-9-])', 'gi');
}
// The entry a term is not linked in: the one whose title is that term (the title starts with it).
const glIsTitle = (g, title) => !!title && [g.t, ...(g.also || [])].some((f) => { f = f.toLowerCase(); return title === f || title.startsWith(f + ' ') || title.startsWith(f + ','); });
const glPlain = (g, s, at, len) => (g.x || []).some((p) => { const lo = s.toLowerCase(), q = p.toLowerCase(); for (let k = lo.indexOf(q); k >= 0; k = lo.indexOf(q, k + 1)) if (k <= at && at + len <= k + q.length) return true; return false; });

// Called once where guideSections() returns its bodies: the first mention of each term in each entry (a list item, or a
// section's own paragraphs together) becomes a button; titles (b), buttons, the example marks and charts are left alone,
// and the text reads the same (the Guide's search and the question search read textContent).
function glLink(secs) {
  glIndex();
  GL_SECS = new Set(secs.map((x) => x.id));
  const owner = typeof fxIsOwner === 'function' && fxIsOwner();
  const may = (g) => owner || glPlantOk(g);
  for (const x of secs) {
    const loose = new Set(), stitle = glNorm(x.title);
    for (const b of x.body || []) {
      if (!b || b.nodeType !== 1) continue;
      if (b.matches('ul.gl')) for (const li of b.children) { const t = li.querySelector('b'); glWalk(li, t ? glNorm(t.textContent) : stitle, new Set(), may); }
      else if (b.matches('p:not(.wkgl)')) glWalk(b, stitle, loose, may);
    }
  }
  return secs;
}
function glWalk(root, title, seen, may) {
  if (typeof npNameIn === 'function' && NP_MENU) npNameIn(root);   // MB13B: the old tabs' names said as the places they are now, before a word in one becomes a button
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: (n) => n.parentElement.closest('b,button,a,svg,.pill,.delta,.bmb,.gex,.gmarks') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
  const nodes = [];
  while (tw.nextNode()) nodes.push(tw.currentNode);
  for (const n of nodes) {
    const s = n.nodeValue, out = [];
    let last = 0;
    for (const h of glPick(s, title, seen, may)) {
      out.push(s.slice(last, h.at), el('button', {type: 'button', class: 'gterm', 'aria-expanded': 'false', 'aria-haspopup': 'dialog', 'data-g': h.i, text: h.text, onclick: (e) => glToggle(e.currentTarget)}));
      last = h.at + h.text.length;
    }
    if (out.length) { out.push(s.slice(last)); n.replaceWith(...out.filter((o) => o !== '')); }
  }
}
// The terms one text links, in order: {at, text, i (GLOSS index)}; seen carries the entry's (or the sheet's) first mentions.
function glPick(s, title, seen, may) {
  glIndex();
  const out = [];
  let m;
  GL_RX.lastIndex = 0;
  while ((m = GL_RX.exec(s))) {
    const f = GL_FORM.get(m[0].toLowerCase()), g = f && GLOSS[f.i];
    if (!g || (g.cs && m[0] !== f.form) || seen.has(f.i) || !may(g) || glIsTitle(g, title) || glPlain(g, s, m.index, m[0].length)) continue;
    seen.add(f.i);
    out.push({at: m.index, text: m[0], i: f.i});
  }
  return out;
}

// N chain N2b (Divyam, 6 Dec 2026): the same links in a Working sheet (app/working.js wkOpen), the sheet counted as one
// entry: the first mention of each term in its prose (In words, When it shows "—" with its Next lines, the rounding note:
// the elements marked .wkpr and .wkrnd), never in the heading, the lines with the day's figures, the result, the example,
// a button or "More in the Guide ›"; not the term the sheet is about (its label, and each entry's own heading). The same
// roles rule as the Guide.
function glLinkSheet(root, titles) {
  if (!root) return;
  glIndex();
  if (!GL_SECS.size && typeof guideSections === 'function') { try { guideSections(); } catch (e) { /* no "More in the Guide ›" then */ } }   // the sections this role's Guide has
  const owner = typeof fxIsOwner === 'function' && fxIsOwner(), T = (titles || []).map(glNorm).filter(Boolean);
  const may = (g) => (owner || glPlantOk(g)) && !T.some((t) => glIsTitle(g, t));
  const seen = new Set();
  for (const p of root.querySelectorAll('.wkpr > :not(.wkk), .wkrnd')) glWalk(p, '', seen, may);
}

// The card: under the word on a laptop, a sheet at the foot of the screen at 560 px or narrower; one open at a time;
// Escape, a tap outside or a second tap closes it and focus goes back to the word.
function glToggle(btn) {
  const same = GL_OPEN && GL_OPEN.btn === btn;
  glClose(same);
  if (!same) glShow(btn);
}
function glShow(btn) {
  const g = GLOSS[+btn.dataset.g];
  if (!g) return;
  const owner = typeof fxIsOwner === 'function' && fxIsOwner(), to = g.to && GL_SECS.has(g.to[0]) ? g.to : null, wks = btn.closest('dialog.wks');
  const card = el('div', {class: 'gcard', id: 'gcard', role: 'dialog', 'aria-label': 'Meaning of ' + g.t, tabindex: '-1'},
    el('div', {class: 'gct'}, el('b', {text: g.t}),
      el('button', {type: 'button', class: 'gcx', 'aria-label': 'Close the meaning', text: '×', onclick: () => glClose(true)})),
    el('p', {text: glMeaning(g, owner)}),
    to ? el('button', {type: 'button', class: 'link gmore', text: 'More in the Guide ›', onclick: () => { if (wks) { glClose(false); wks.close(); } glMore(to); }}) : null);   // N2b: from a Working sheet, as its own link: the sheet closes
  const phone = matchMedia('(max-width: 560px)').matches, host = btn.closest('.gsec') || btn.closest('.guide') || btn.closest('.wke, .wkrnd') || btn.parentElement;
  if (phone) card.classList.add('sheet');
  host.append(card);
  if (!phone) {
    const hr = host.getBoundingClientRect(), br = btn.getBoundingClientRect(), w = card.offsetWidth;
    const room = Math.min(hr.width, window.innerWidth - 8 - hr.left);
    card.style.left = Math.max(Math.max(0, 8 - hr.left), Math.min(br.left - hr.left, room - w)) + 'px';
    card.style.top = (br.bottom - hr.top + 6) + 'px';
  }
  btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-controls', 'gcard');
  const away = (e) => { if (!card.contains(e.target) && e.target !== btn) { if (dlg && e.target === dlg) dlg.glAte = Date.now(); glClose(true); } };   // N2b: a tap on the sheet's backdrop closes the card only (wkSheet reads glAte)
  const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); glClose(true); } };
  const cancel = (e) => { e.preventDefault(); glClose(true); };   // Escape on the open Guide panel closes the card, not the panel
  const dlg = btn.closest('dialog');
  document.addEventListener('pointerdown', away, true); card.addEventListener('keydown', esc); btn.addEventListener('keydown', esc);
  if (dlg) dlg.addEventListener('cancel', cancel);
  GL_OPEN = {btn, card, off: () => { document.removeEventListener('pointerdown', away, true); card.removeEventListener('keydown', esc); btn.removeEventListener('keydown', esc); if (dlg) dlg.removeEventListener('cancel', cancel); }};
  card.focus({preventScroll: true});
  if (!phone) { const r = card.getBoundingClientRect(); if (r.bottom > window.innerHeight) card.scrollIntoView({block: 'nearest'}); }
}
function glClose(focus) {
  if (!GL_OPEN) return;
  const {btn, card, off} = GL_OPEN;
  GL_OPEN = null;
  off(); card.remove();
  btn.setAttribute('aria-expanded', 'false'); btn.removeAttribute('aria-controls');
  if (focus && btn.isConnected) btn.focus({preventScroll: true});
}
// "More in the Guide ›": scroll to the entry (its list item, by its title), or to the section when it has no title.
function glMore(to) {
  glClose(false);
  const find = () => {
    const root = typeof panelEl === 'function' ? panelEl() : document, sec = root.open === false ? null : root.querySelector('#' + to[0]);   // N2b: a closed panel keeps its last Guide: open it afresh
    if (!sec) return false;
    const want = glNorm(to[1]), li = want ? [...sec.querySelectorAll('ul.gl > li')].find((l) => { const b = l.querySelector('b'); return b && glNorm(b.textContent).startsWith(want); }) : null;
    const t = li || sec;
    t.setAttribute('tabindex', '-1'); t.classList.add('gflash'); t.scrollIntoView({block: 'start'}); t.focus({preventScroll: true});
    setTimeout(() => t.classList.remove('gflash'), 1800);
    return true;
  };
  if (!find() && typeof navGuide === 'function') { navGuide(to[0]); requestAnimationFrame(() => requestAnimationFrame(find)); }
}
