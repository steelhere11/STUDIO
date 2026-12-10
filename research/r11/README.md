# Round 11 research: does consistency pay, and does seeing it help?

The owner (2026-12-10), on «Lo que tu club ya hace, en orden»: the section might work if it were about consistency —
players attend more because the player, the team and the parents can see the attendance %; parents are more involved and
pay because they see what they owe; that turns into better performance and results — «I'm sure there is plenty of data
proving that is true, so we could research to back it up». Three research passes (web, abstracts and full texts where they
opened); figures are quoted from the abstract unless marked full text. What follows is what the page may say and what it
may not.

## 1 · Training attendance and availability → performance and results

Strong for **availability** (fit to train and play) in **elite** sport; thin and old for voluntary attendance in amateur
clubs; nothing on American or flag football.

| source | design | finding (quoted) | caveat |
|---|---|---|---|
| Drew, Raysmith & Charlton 2017, Br J Sports Med 51:1209 — https://pubmed.ncbi.nlm.nih.gov/28446456/ | systematic review, 14 studies (7 low risk of bias) | «strong evidence that (1) increased availability of team members/athletes decreased the risk of failure» | elite; availability = not injured |
| Hägglund et al. 2013, Br J Sports Med 47:738 — https://pubmed.ncbi.nlm.nih.gov/23645832/ | 24 UEFA teams, 155 team-seasons, 11 years | «higher match availability (p<0.001) were associated with increased points per league match»; also final ranking (p=0.031) | p-values only; elite men |
| Raysmith & Drew 2016, J Sci Med Sport 19:778 — https://pubmed.ncbi.nlm.nih.gov/26839047/ | 33 international track and field athletes, 76 athlete-seasons, 5 years | «Likelihood of achieving a performance goal increased by 7-times in those that completed >80% of planned training weeks» | small, individual sport, injury/illness |
| Williams et al. 2016, Br J Sports Med 50:651 — https://pubmed.ncbi.nlm.nih.gov/26552415/ | 1,462 players, 15 English Premiership rugby teams, 7 years | 22% less injury burden ≈ the smallest worthwhile change in league points (3) | elite, injury |
| Ekstrand et al. 1983, Am J Sports Med 11:63 — https://pubmed.ncbi.nlm.nih.gov/6846683/ | 180 players, 12 senior (amateur) teams, one season | «95 practice sessions with 66% attendance… A direct correlation was noted between team success and the amount of training» | 1983, no coefficient in the abstract — the closest to voluntary club attendance |
| Ward, Hodges, Starkes & Williams 2007, High Ability Studies 18:119 | elite vs sub-elite youth soccer, 9–18 | «Weekly and accumulated hours spent in soccer team practice most consistently discriminated between skill levels» | retrospective, cross-sectional |
| Larruskain et al. 2022, Sci Med Footb 6:405 — https://pubmed.ncbi.nlm.nih.gov/36412177/ | Athletic Club academy, 6 seasons | «All players progressing … to the First team had a match availability higher than 84%» | elite academy |
| Steffen et al. 2013, Br J Sports Med 47:794 | 31 youth teams (13–18), FIFA 11+ adherence | high adherers improved balance and had fewer injuries | adherence to a warm-up, not attendance |

Where it weakens: Macnamara et al. 2016 (deliberate practice explains 18 % of the variance in sport performance, 1 % among
elite); Güllich, Macnamara & Hambrick 2022 (more main-sport practice in higher-performing youth, less in adult world-class
athletes); Ford et al. 2009 (pros at 16 had more informal play, not more practice, at 6–12); Abbott et al. 2025 (78 youth
volleyball players: maturation, not training engagement, explained physical gains). **Not supportable:** «attending more
makes a child better», anything about flag football, cause and effect at youth level.

## 2 · Families informed of absences → attendance and involvement

School trials: a modest, real effect; some large trials found almost none; no trial in youth sport.

| source | design | finding (quoted) | caveat |
|---|---|---|---|
| Rogers & Feller 2018, Nature Human Behaviour 2:335 — https://doi.org/10.1038/s41562-018-0328-1 | RCT, Philadelphia, 28,080 high-risk K–12 students | «The most effective versions reduced chronic absenteeism by 10% or more» (WWC: chronic absence 32.4 vs 36.0) | school; a reminder alone also helped |
| Robinson, Lee, Dearing & Rogers 2018, AERJ 55:1163 | RCT, 10 California districts, 10,504 K–5 students | «decreased chronic absenteeism by 15%» | WWC: pooled result not significant |
| Berlinski, Busso, Dinkelman & Martínez 2025, J Human Resources 60:1284 — https://jhr.uwpress.org/content/wpjhr/early/2022/12/02/jhr.1121-11992R2.full.pdf | RCT, ~1,000 children, 7 low-income schools, Chile, 18 months (full text) | attendance +1.1 points; «48 percent could not approximate their child's school attendance in the previous two weeks»; students report «their parents were more involved» | small; fades within the week |
| Bergman & Chan 2021, J Human Resources 56:125 | RCT, 22 West Virginia schools | «reduced course failures by 27%, increased class attendance by 12%» | class skipping; middle school n.s. |
| Kraft & Rogers 2015, Econ Educ Rev 47:49 | weekly teacher messages, summer credit recovery | failing to earn credit 15.8 % → 9.3 % (−41 %), mostly fewer dropouts | voluntary programme |

Where it doesn't hold: MDRC 2016 (NYC, 3,957 students, daily absence texts: no significant effect); EEF/YEF «BITUP» 2025
(England, 104,029 pupils: 0.21 fewer days over five terms, inconclusive). Sport: only observational links between parental
support and continued participation (Zhang, Wang & Shao 2022 meta-analysis, SMD 0.37, low strength; Ullrich-French &
Smith 2009). **Not supportable:** «when families see the absences, the absences drop» as a general rule.

## 3 · Families who see what they owe → payment

(see below, pass 3)

Nothing tests what the app does (a balance families open themselves); the evidence is about **reminders before the due
date**, which help a little, not always. Klubu does send one: a family push for each new charge, with «vence {date}»
(apps/web/src/lib/push/family-push-model.ts, kind `charge`).

| source | design | finding (quoted) | caveat |
|---|---|---|---|
| Medina 2021, Review of Financial Studies 34:2580 — https://ideas.repec.org/a/oup/rfinst/v34y2021i5p2580-2607..html | RCT, 26,069 users of a Brazilian money app, push reminders near the card's due date | «reduced credit card late-payment fees by 14%, but increased overdraft fees in checking accounts by 9%» | fees, not the share paying on time |
| Cadena & Schoar 2011, NBER WP 17020 | 1,121 loans, Uganda, SMS 3 days before each due date | «a 7-9% increase in the probability of paying on time and the average days late drop by 2 days a month» | working paper; range pools the arms |
| Haynes et al. 2013, JPAM 32:718 | 5,450 court-fine debtors, UK | share paying: no text 5 %, text 23 %, with the amount 25 %, with the name 33 % | the name helped, the amount barely |
| Barboni, Cárdenas & de Roux 2023, CAGE WP 633 | 7,063 late clients, Colombian bank | lateness −2.3 points (−4 %) | didn't prevent on-time clients from falling behind |
| Karlan et al. 2016, Management Science 62:3393 | 14,167 savers | saved 6 % more (p≈0.07) | saving, not paying |

Where it doesn't hold: Karlan, Morten & Zinman 2015 (Philippine microloans: the average message did nothing); Fuente et al.
2024 (Nairobi water bills: SMS reminders not effective on average); Seira, Elizondo & Laguna-Müggenburg 2017 (Mexico,
167,190 cards: salient disclosures had no effect); Damgaard & Gravert 2018 (reminders also raise unsubscriptions). Club
surveys: nothing credible (a payments company's UK grassroots survey without a sample size). **Not supportable:** «families
pay more because they can see what they owe».

## What the page says (constancia.js), and why each line is allowed

1. «Cada familia ve la asistencia de su hijo.» (family home: the rate) — **10 %** less chronic absenteeism when families
   were told their child's absences (Rogers & Feller 2018).
2. «A cada familia le llega cada cargo, con su fecha.» (the `charge` push) — **14 %** fewer late fees when the app reminded
   before the due date (Medina 2021).
3. «Tú ves a tiempo quién falta más.» (Asistencia, «Menor asistencia») — **7×** the chance of reaching the goal at >80 %
   of planned training (Raysmith & Drew 2016).
4. «Y cada marcador queda en la temporada.» — **14** studies reviewed: more players available, less risk of failing
   (Drew, Raysmith & Charlton 2017).

Under it: «Los datos vienen de escuelas, de cobros y de deporte de alto rendimiento: ninguno es de flag football, y
muestran una relación, no una promesa.» The strongest line the club could own is its own data: attendance against results
across real FlagManager teams (anonymised), which only the owner can allow.
