# Balance

How Spezieria's rules play, measured by the simulator (`node tools/simulate.mjs`): bots keep the
shop for whole games, with the same view and commands as a player (`js/bot.js`). The numbers below
are means over the games (seeds `sim-0`, `sim-1`, …), from the run of 4 December 2026.

The bots:

- **esperto** reads every complaint (the engine's own efficacy, worked out from what the page shows:
  qualities, virtues, potency), prepares the recipes the season calls for, buys from honest
  merchants, gathers wild simples (an apprentice goes when there is one), assays what comes from
  Venice, locks its poisons, builds and hires as money allows, goes up the Apennine for gentian and
  makes theriac in public once its reputation reaches 35. It never gives a dose a child or an old
  man could not bear, and sends a customer to a physician rather than give something that will not
  help (efficacy under 0.45).
- **avaro** buys cheap at the charlatan's, never assays nor locks anything, and gives whatever is
  nearest, preferring dear remedies.
- **semplici** never prepares: it gathers and buys simples and gives them as they are.
- **caso** gives a random lot to whoever comes.

Columns: the final score and its rank (by the score a year: under 0 in disgrace, 0 a beginner, 40
honest, 90 respected, 160 renowned, 270 famous throughout Bologna); money and reputation at the end;
customers arrived, doses dispensed, cured (efficacy at least 0.6), harmed, dead, gone away
(tired of waiting or sent to a physician); fines; clean inspections; preparations (all of them
recipes for the bots); public preparations.

## A career (five years, 1570–1574), 8 games a bot

```
bot          score    moneyreputatio  arriveddispensed    cured   harmed     died     away    fines    clean preparedby_the_boceremonie  ranks
esperto       1300     3899    378.9    893.6    708.6    571.9      0.0      0.0    147.6    231.6      1.8     51.8     51.8      4.5  celebre 2, rinomato 6
avaro         -170    -1372   -116.6    431.8     76.0     20.0      2.6      0.4    338.0   1726.8      0.6      3.8      3.8      0.0  disgrazia 8
semplici       206      690     46.3    527.9    230.9    117.9      0.0      0.0    276.0    136.3      1.8      0.0      0.0      0.0  onesto 4, principiante 4
caso          -276      882   -230.5    432.4    387.3     11.9     39.8      0.0     26.9    143.0     38.4      0.0      0.0      0.0  disgrazia 8

cure rate (cured / dispensed): esperto 81%, avaro 26%, semplici 51%, caso 3%
```

## A year in the shop (1570), 12 games a bot

```
bot          score    moneyreputatio  arriveddispensed    cured   harmed     died     away    fines    clean preparedby_the_boceremonie  ranks
esperto        165      135     34.8     86.2     68.9     56.3      0.0      0.0     14.1     23.3      0.5     11.8     11.8      0.1  rinomato 9, stimato 3
avaro           10     -399    -24.8     86.0     56.3     17.3      0.4      0.0     26.8    550.0      0.0      4.1      4.1      0.0  disgrazia 8, principiante 1, stimato 3
semplici        57      347     12.9     91.1     43.6     23.8      0.0      0.0     44.6     28.3      0.1      0.0      0.0      0.0  onesto 12
caso           -22      394    -35.4     84.8     72.3      2.6      5.3      0.0      9.3     18.7      5.6      0.0      0.0      0.0  disgrazia 11, principiante 1

cure rate (cured / dispensed): esperto 82%, avaro 31%, semplici 55%, caso 4%
```

## The year of the theriac (1574–1575, a shop already going), 8 games a bot

```
bot          score    moneyreputatio  arriveddispensed    cured   harmed     died     away    fines    clean preparedby_the_boceremonie  ranks
esperto        454     1265    122.0    229.9    174.6    135.4      0.0      0.0     45.1    141.6      0.6     15.5     15.5      2.6  rinomato 7, celebre 1
avaro           -7     -317    -12.3    178.0     36.3      6.5      2.4      0.0    134.5    770.0      2.6      1.0      1.0      0.0  principiante 3, disgrazia 5
semplici       154      783     51.8    243.8    110.8     59.5      0.0      0.0    122.0     42.0      0.4      0.0      0.0      0.0  onesto 8
caso           -49      827    -60.9    182.9    153.0      4.1     15.3      0.0     21.0     45.0     15.4      0.0      0.0      0.0  disgrazia 8

cure rate (cured / dispensed): esperto 77%, avaro 9%, semplici 54%, caso 3%
```

## What the numbers say

- **Reading the complaint is what pays.** The expert cures about four in five of those it treats;
  giving simples as they are cures about half; giving at random almost none, and harms about one
  customer in ten. The ranks follow: the expert ends a career renowned or famous, the simples-only
  shop honest, the others in disgrace.
- **False drugs are a gamble that the College ends.** The greedy shop's charlatan goods cost it
  more in fines than it ever earns (about 1,700 soldi over a career), and its reputation goes below
  zero; in a single year it sometimes escapes the visits (a quarter of its games), which is the
  temptation.
- **Poisons kill when they are given carelessly**: the greedy shop, which gives opium or henbane to
  children and old men, kills now and then (0.4 deaths a career); random giving harms forty
  customers a career but rarely past the lethal dose, because the strong poisons are few and dear.
- **Theriac.** The expert makes it in public two or three times in the theriac scenario and four or
  five times in a career; every ceremony passed, as it assays what goes in.
- **The economy.** A first year costs money: the expert ends 1570 with less than it started
  (furnace, alembic, poison cupboard, apprentice, Venetian spices); from the second year the shop
  pays, and by 1574 it has thousands of soldi. Customers come at about four a day at the start, and
  up to the counter's limit (four waiting at once) as the reputation grows.

Tuning so far (all in the ruleset, `game/`): customers' arrivals `0.04 + 0.0004 × reputation` a
tick; recipe prices at 1.5 × the table in `tools/curate-recipes.py`; simple and unnamed remedies at
3 × their ingredients' cost; the College every 20 days on average, from day 8; the ranks by the
score a year (`js/core.js`).
