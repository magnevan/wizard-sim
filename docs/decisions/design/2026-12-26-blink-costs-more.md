---
status: accepted
date: 2026-12-26
topic: Balance and tuning
---
# Blink costs 40 Concentration

**Decision.** Blink spends 40 Concentration instead of 25 (`CASTING.blinkCost`). Its reach, its instant start and the spell it can leave behind are unchanged.

**Why.** The user: "I have said that I liked blink being a bit OP, but it might be a bit too much right now. Maybe we can increase concentration cost?" At 25 a full pool gave four blinks within a second and then one every 2.5 s. At 40 it gives two, a third about two seconds in, then one every 4 s, and each takes more from the wards and walls you hold.

**Claude's pick of 40.** Two in a row keeps blinking in and back out, or getting away from a mistake, which is what makes it strong. At 35 three still go off within a second. At 50 the pool is empty after two and the next takes five seconds. In Survive, which starts at 50 Concentration, 40 gives one blink and the next after 3 s, where 25 gave two at once.

**To try others.** The Tune panel (F2), `blinkCost`; `concRegen` beside it sets how fast the next one comes, but wards and walls live on it too.
