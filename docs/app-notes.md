# BodyHack App: Notes from Planning (13 Dec 2026)

Points from the planning conversation that should shape the React app. Use this as the starting brief for the app's requirements. It's meant to change as development goes on.

Related docs in this folder:
- `intake.md`: who the user is, starting stats, injuries, constraints
- `training-plan.md`: the 6-day PPL plan (exercise data source)
- `diet-plan.md`: calorie/macro targets, meals, rotation, rules (diet data source)

## 1. Purpose

- A personal app for one user (Mrinmoy) to reach ~10% body fat from ~21–22%
- It should keep him motivated and track daily progress
- Must be intuitive, built around his own plan, and visually attractive
- He'll build it in React and host it himself
- Main use: on his phone, at the gym (evenings after 7 pm) and around meals. Design mobile-first; a PWA (installable, works offline at the gym) is a good fit.

## 2. Why this app matters (motivation context)

- History: 107 kg (Sep 2024) → 82 kg (Jul 2025) → regained to 88.2 kg (Dec 2026)
- He has shown he can stay consistent; the regain came from drifting (training 3 days/week, skipping exercises, large rice portions)
- The shoulder injury has been mentally frustrating; the app should make rehab and safe swaps easy so training doesn't stall
- So the app should make drift visible early: streaks, missed sessions, trend of weight, adherence

## 3. Core features (from the plans)

### Daily check-in
- Morning weight (fasted); app computes the 7-day rolling average
- Steps (target ramps from 3k to 8–10k over 2–3 weeks)
- Sleep hours (target 7–8)
- Water (target 3–4 L)
- Creatine taken (yes/no)
- Desk breaks done (optional)
- Alcohol: yes/no + drinks count (counts toward calories)

### Workout logger
- Shows today's session from the 6-day split (Mon Push A … Sat Legs B, Sun rest)
- Each exercise: target sets × rep range @ RPE, rest time, form cues, prep block
- Log weight × reps per set, plus RPE
- Shows last session's numbers for that exercise
- Rest timer per exercise (rest times are in the plan)
- Pain rating (0–10) for shoulder-sensitive exercises; if >3, suggest the swap from the plan
- Ramp-up awareness: week 1 = 2 sets, max RPE 7; week 2 = full sets, max RPE 8; week 3+ = full plan
- Session parts: warm-up/prep → lifting → cardio (incline walk, minutes logged)

### Progression engine (double progression)
- If all sets hit the top of the rep range at the listed RPE → suggest adding weight next session
  - Upper body machines/cables: +2.5 kg
  - Leg machines: +5–10 kg
  - Barbell: +2.5 kg
- Flag 2 sessions in a row of falling strength → suggest a deload
- Deload: every 6–8 weeks; half sets, max RPE 6
- Hard limits from the injury rules: RDL never above 80 kg; no overhead pressing exercises in the library for now

### Diet tracker
- Daily targets: 1,800 kcal (floor 1,700), ~142 g protein, ~58 g fat, ~180 g carbs
- Three fixed meal slots: meal 1 at ~1 pm, meal 2 at ~6:15 pm (pre-workout), meal 3 at ~9 pm
- Meal templates from diet-plan.md so a normal day is a few taps
- Weekly rotation for meal 3 (chicken, fish Friday, pork thali Saturday, egg curry Sunday)
- Food items entered by weight (food scale): meat raw, rice cooked, oats/soya dry
- Pork thali day and alcohol nights handled as planned exceptions, not failures
- Rest day variant (less rice, curd snack instead of pre-workout meal)
- Weekly shopping list generated from the plan; budget matters, so cheap protein (eggs, soya) is the default

### Weekly check-in (Sunday)
- 7-day average weight vs last week
- Waist at the navel (main body-fat proxy alongside weight)
- Progress photos every 2 weeks (front, side, back)
- Training adherence (sessions done / 6) and diet adherence
- Adjustment rules (from diet-plan.md):
  - Loss <0.5 kg/week for 2 weeks → cut 100–150 kcal (rice first) or add 2k steps
  - Loss >1.1 kg/week, or strength dropping fast → add 100–150 kcal
- Diet break reminder every 8–10 weeks (1 week at ~2,400 kcal), lined up with the deload

### Body-fat estimate
- US Navy formula (male): uses height, waist and neck. Starting values: 179 cm, waist 37 in, neck 16 in → ~21%.
- Show BIA scale readings only as a secondary number; they're unreliable (±3–5%)
- Goal tracking: target weight range 76–78 kg; waist-to-height ratio from 0.52 toward ~0.46 (waist ~32–33 in)

### Progress and motivation
- Dashboard: weight trend (daily + 7-day average), waist trend, projected finish date (estimate ~14–18 weeks from 14 Dec 2026)
- Strength trends per main lift (bench, pendulum, leg press, pull-ups, machine presses)
- Streaks: training, protein target hit, steps target hit
- Milestones: every 2 kg lost, first unassisted 8 pull-ups, waist under 35 in, etc.

## 4. Starting data (seed values)

- Start date: Mon 14 Dec 2026
- Age 29 (30 on 31 Dec), male, 179 cm, 88.2 kg
- Waist 37 in, neck 16 in, chest 42 in, biceps 15 in, thighs 23 in
- Lean mass ~68.8 kg, fat mass ~19.4 kg
- Maintenance estimate ~2,600–2,700 kcal
- Strength: bench 100 × 3, leg press 260 × 7, RDL max 80 kg, pull-ups 6 at bodyweight

## 5. Constraints the app must respect

- Right shoulder (supraspinatus): no overhead pressing, dips, upright rows; pain ≤3/10 rule; rehab sets are mandatory
- Lower back: no barbell back squats or bent-over barbell rows; RDL cap 80 kg
- Asthma: mild, dust-triggered; no app feature needed beyond maybe a note
- Budget: cheap foods first; no whey
- Schedule: works 10–6 (desk job), trains after 7 pm, eats first meal at 1 pm

## 6. Decisions made in planning

- Split: 6-day PPL (A/B). Kept because it trains each muscle 2×/week, keeps pressing to 2 days (shoulder) and heavy leg work to 2 days (back), and is familiar to him.
- Optional change after ~6 weeks: add 2–3 sets of cable fly at the end of Pull B if chest lags
- Calories: 1,800 (he asked for a larger deficit; floor 1,700)
- Protein lowered to ~142 g for budget
- Rice limited to ~200 g cooked/day
- Alcohol: max 1×/week during the cut

## 7. Data model sketch (draft)

- `profile`: height, sex, birthday, start date, goal BF%, target weight range
- `exercise`: id, name, muscle group, equipment, cues, shoulderSensitive, backSensitive, maxLoad (e.g. RDL 80 kg), swapOptions
- `planSession`: day, name (Push A …), prep block, ordered list of { exerciseId, sets, repMin, repMax, rpe, restSec }
- `workoutLog`: date, sessionId, sets [{ exerciseId, setNo, weight, reps, rpe, pain }], cardioMinutes
- `dailyLog`: date, weight, steps, sleepHours, waterL, creatine, alcoholDrinks, notes
- `mealLog`: date, slot (1/2/3), items [{ food, grams, kcal, protein, fat, carbs }]
- `food`: name, per-100 g macros, unit basis (raw/cooked/dry)
- `measurement`: date, waist, neck, chest, biceps, thighs, photoUrls
- `phase`: ramp-up week 1/2, normal, deload, diet break (with dates)

## 8. Open questions for development

- Hosting choice and whether data lives only on the device (local storage / IndexedDB) or in a backend
- Authentication (single user, so possibly simple)
- Step count: manual entry, or sync from a phone health app
- Food database: start small with only the foods in diet-plan.md
- Notifications: desk-break reminders, meal times, weekly check-in
- Whether training-plan.md and diet-plan.md stay the source of truth (parsed or converted to JSON) or the app becomes the source of truth
