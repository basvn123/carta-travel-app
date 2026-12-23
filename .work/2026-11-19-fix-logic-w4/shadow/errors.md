# Errors (G4): way-there golden cases that fail

Old path: every failure is a target case, the gap E4 closes. New path: nothing fails.

## Flags off (old): 19 of 28 cases fail

- way/E4-reach-york-from-london (target): got {"explore":true,"place":true,"places":false,"planner":false}, want {"explore":true,"place":true,"places":true,"planner":true}. B-2 probe P10: York is a drive from London on every screen; road_connected=false read as an island cut off Places and the planner
- way/E4-reach-york-from-brussels (target): got {"explore":true,"place":true,"places":false,"planner":false}, want {"explore":true,"place":true,"places":true,"planner":true}. B-2: the Channel is crossed by car (LeShuttle or ferry, priced by the leg engine); every screen prices York from Brussels by car
- way/E4-reach-galway-airport (target): got {"flies":null}, want {"flies":"SNN"}. B-2 probe P5: Galway reaches Shannon (64 km), Knock or Dublin by plane; the plane-reach index skipped every Irish town as an island
- way/E4-reach-bath-airport (target): got {"flies":null}, want {"flies":"LHR"}. B-2 probe P5: Bath reaches London Heathrow by plane
- way/E4-cap-lisbon-car (target): got {"explore":false,"place":false,"places":true,"planner":true}, want {"explore":false,"place":false,"places":false,"planner":false}. B-11 probe P6: Brussels to Lisbon is 24.7 hours at the wheel; Explore drops a ground way over 20 hours, Places and the planner priced it; one cap (way.choice max_ground_hours)
- way/E4-car-annecy-4 (target): got {"screens":4,"sameMode":true,"withinEur1":false,"mode":"car"}, want {"screens":4,"sameMode":true,"withinEur1":true,"mode":"car"}. B-1 probe P2: Brussels to Annecy by car was 205 euro on Explore and the place page, 311 in Places and the planner (the Brussels corridor tolls); one carTrip, all four within 1 euro
- way/E4-car-york-london (target): got {"screens":2,"sameMode":true,"withinEur1":true,"mode":"car"}, want {"screens":4,"sameMode":true,"withinEur1":true,"mode":"car"}. B-1 and B-2: London to York by car priced the same on all four screens
- way/E4-car-bruges (target): got {"screens":4,"sameMode":true,"withinEur1":false,"mode":"car"}, want {"screens":4,"sameMode":true,"withinEur1":true,"mode":"car"}. B-1: a short drive: Explore used a flat 1.81 euro a litre, Places the destination country's fuel; one price
- way/E4-car-any-annecy (target): got {"screens":3,"sameMode":false,"withinEur1":false}, want {"screens":3,"sameMode":true,"withinEur1":true}. B-1: the way weighed under any way is the same mode and price on Explore, the place page and Places (they picked a car and a train)
- way/E4-plane-annecy (target): got {"screens":2,"withinEur1":false,"lapFeeOnEveryScreen":true}, want {"screens":3,"withinEur1":true,"lapFeeOnEveryScreen":true}. B-3 and B-14: Annecy has no anchor airport; Places flies it via Geneva with the transfer and Explore and the place page showed no plane row; one planeWay, door to door (owner default 6)
- way/E4-plane-annecy-baby (target): got {"screens":2,"withinEur1":false,"lapFeeOnEveryScreen":false}, want {"screens":3,"withinEur1":true,"lapFeeOnEveryScreen":true}. A-16: a baby's lap fee is in the plane way on every screen, the place card's flight quote left it out
- way/E4-plane-soller (target): got {"screens":2,"withinEur1":true,"lapFeeOnEveryScreen":true}, want {"screens":3,"withinEur1":true,"lapFeeOnEveryScreen":true}. B-3: Soller on Mallorca has no stored transfer; the plane way is the fare to Palma plus the last leg, the same on every screen
- way/E4-plane-palma (target): got {"screens":3,"sameMode":true,"withinEur1":false,"mode":"plane"}, want {"screens":3,"sameMode":true,"withinEur1":true,"mode":"plane"}. B-4 and B-3: Brussels to Palma is a plane on every screen, 388 euro on Explore and the place page against 490 in Places (the hire counted there only)
- way/E4-named-plane-annecy (target): got {"explore":"car","place":null,"places":"plane"}, want {"explore":"plane","place":"plane","places":"plane"}. K-2: the plane is the chosen way; Explore priced the car silently and the place page had no plane row; the chosen way is the way priced
- way/E4-named-car-york (target): got {"explore":"car","place":"car","places":null}, want {"explore":"car","place":"car","places":"car"}. B-2 and K-2: the car is the chosen way to York from London and is priced on every screen
- way/E4-pick-near-day (target): got {"price":"unknown","date":null}, want {"price":80,"date":"2027-02-12"}. B-7: no swept flight for the exact day (the near tier checks every fourth day); the planner took the nearest day within 4 days and keeps that day's date; it said no flight
- way/E4-pick-back-after (target): got {"price":"unknown","date":null}, want {"price":90,"date":"2027-02-15"}. B-7 and T1019: the way home is picked after the way out; the near day before it does not count
- way/E4-pick-null-aged-v2 (target): got {"price":"none","date":null}, want {"price":"unknown","date":null}. B-13: a no-flight day checked 40 days ago is unknown again, never a no-flight day for ever; a v2 file does not exist before E4d, the old reader treats its no-flight day as a v1 one that never ages
- way/E4-pick-late-tier (target): got {"price":"unknown","date":null}, want {"price":110,"date":"2027-07-04"}. B-12: a fare the box's late tier checked 20 days ago, for a day 175 days ahead, is fresh (the late tier's limit is 32 days); the days-ahead rule called it stale under the far tier's 16

## Flags on (new): 0 of 28 cases fail


