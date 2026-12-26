---
status: accepted
date: 2026-12-26
decided-by: Bas, after the pictures of the bed wave
---

# 0021 · An Airbnb price for the towns where we found no bed

## Context
Since 2026-11-03 (T1021) bed prices come from our own scrape of Booking and Hostelworld alone. Its hotel and home lists for some big cities did not prove their place, so London, Paris, Rome, Milan, Venice, Stockholm and Oslo lost those prices in the bed wave of December 2026. The live app still serves an older, measured Airbnb price for them, and for 15 small places the scrape found nothing in. T1021 ruled Airbnb out as a source, so using that price again is the owner's choice.

## Options considered
1. **No price.** Honest, but Paris and Rome without a day price is the largest hole in the app.
2. **Only our own estimate.** It was tested on towns we have a price for, and those are not cities of this size, so its error there is not known.
3. **The Airbnb price we already serve, with its source beside it.** Measured in the town itself, dated 2026-10-21 where the date is known, licensed CC BY 4.0 through Inside Airbnb.

## Decision
**Option 3**, for exactly 22 places (`pipeline/stays/airbnb_homes.json`), and only while our own scrape has neither a home nor a hotel there.
- The opened price names the source: "Price on Airbnb". A card in a list shows the figure alone, as for every estimate.
- Airbnb's price leaves cleaning and service out, so the app adds them as it always did for Airbnb.
- It is no price we found: it counts in no median, usual day, country figure, "costs less nearby" list, Ask comparison or measured share.
- Bas's words on 2026-12-26 were "Ja op alles", to four questions of which the first was "Mogen de bedprijzen live zodra de keuring goed is, met de woning bovenaan en de hotelprijs eronder?" The pictures seen before it showed Stockholm with "prijs op Airbnb" and said that 22 places get it.
- Nothing new is downloaded from Airbnb or Inside Airbnb. T1021 stands for every other place.

## Consequences
- Good: seven big cities and 15 small places keep a day price, and the traveller sees whose it is.
- Bad: two kinds of price side by side. Airbnb's is the middle listing, ours the home at 30% from the cheapest, so a city with this price looks somewhat dearer than its neighbours. That is why nothing compares them.
- The price ages. The first home or hotel our scrape finds in the place replaces it, without anyone doing anything.
- To take it out: empty `SOURCES` of its entry in `pipeline/stays/home_extra.py` and build again, then the 22 places get an estimate or no price yet. A plain `git revert` of its commit conflicts with later work on the same files.

## How we'll know it works
The list of 22 gets shorter with each scrape. A build prints how many it still used (`home_extra`).
