# Ratings pairs: does the place rating keep the order of sourced pairs: failing rows

Surface `ratings`, set version 3, run 2026-12-06. Up to 50 rows the eval got wrong. Read them, then name the category: the most common one is the next thing to fix (error analysis).

| id | split | category | input | expected | got | why |
|---|---|---|---|---|---|---|
| pair-ber-ham | dev | reversed: the loser scores above the winner | {"winner":"BER","loser":"HAM","kind":"same-country","winner_name":"Berlin","loser_name":"H | {"order":"winner>loser"} | {"winner_score":8.2,"loser_score":8.5} | Berlin scores 8.2, Hamburg scores 8.5; the source says the first is the more appealing (no |
| pair-drs-gem-essen | dev | reversed: the loser scores above the winner | {"winner":"DRS","loser":"gem:essen","kind":"same-country","winner_name":"Dresden","loser_n | {"order":"winner>loser"} | {"winner_score":7,"loser_score":7.1} | Dresden scores 7, Essen scores 7.1; the source says the first is the more appealing (low c |
| pair-lis-opo | dev | reversed: the loser scores above the winner | {"winner":"LIS","loser":"OPO","kind":"same-country","winner_name":"Lisbon","loser_name":"P | {"order":"winner>loser"} | {"winner_score":8.7,"loser_score":9.5} | Lisbon scores 8.7, Porto scores 9.5; the source says the first is the more appealing (low  |
| pair-gem-evora-gem-cascais | dev | reversed: the loser scores above the winner | {"winner":"gem:evora","loser":"gem:cascais","kind":"same-country","winner_name":"Evora","l | {"order":"winner>loser"} | {"winner_score":7.1,"loser_score":8.5} | Evora scores 7.1, Cascais scores 8.5; the source says the first is the more appealing (low |
| pair-gem-lucerne-brn | dev | tie: the winner and the loser have the same score | {"winner":"gem:lucerne","loser":"BRN","kind":"same-country","winner_name":"Lucerne","loser | {"order":"winner>loser"} | {"winner_score":9.2,"loser_score":9.2} | Lucerne scores 9.2, Bern scores 9.2; the source says the first is the more appealing (low  |
| pair-tll-rix | dev | reversed: the loser scores above the winner | {"winner":"TLL","loser":"RIX","kind":"cross-country","winner_name":"Tallinn","loser_name": | {"order":"winner>loser"} | {"winner_score":8,"loser_score":8.3} | Tallinn scores 8, Riga scores 8.3; the source says the first is the more appealing (low co |
| pair-vie-szg | heldout | reversed: the loser scores above the winner | {"winner":"VIE","loser":"SZG","kind":"same-country","winner_name":"Vienna","loser_name":"S | {"order":"winner>loser"} | {"winner_score":8.3,"loser_score":9.6} | Vienna scores 8.3, Salzburg scores 9.6; the source says the first is the more appealing (l |
| pair-zrh-gva | heldout | tie: the winner and the loser have the same score | {"winner":"ZRH","loser":"GVA","kind":"same-country","winner_name":"Zurich","loser_name":"G | {"order":"winner>loser"} | {"winner_score":7.5,"loser_score":7.5} | Zurich scores 7.5, Geneva scores 7.5; the source says the first is the more appealing (nor |

Categories: reversed: the loser scores above the winner (6), tie: the winner and the loser have the same score (2).

## Failing pairs, with the scores

| id | split | kind | confidence | winner (source says higher) | loser | outcome | scores | source |
|---|---|---|---|---|---|---|---|---|
| pair-ber-ham | dev | same-country | normal | Berlin | Hamburg | reversed | 8.2 vs 8.5 | https://about.visitberlin.de/en/press/press-releases/annual-review-201 |
| pair-drs-gem-essen | dev | same-country | low | Dresden | Essen | reversed | 7 vs 7.1 | https://whc.unesco.org/en/statesparties/de |
| pair-lis-opo | dev | same-country | low | Lisbon | Porto | reversed | 8.7 vs 9.5 | https://en.wikipedia.org/wiki/List_of_cities_by_international_visitors |
| pair-gem-evora-gem-cascais | dev | same-country | low | Evora | Cascais | reversed | 7.1 vs 8.5 | https://whc.unesco.org/en/statesparties/pt |
| pair-gem-lucerne-brn | dev | same-country | low | Lucerne | Bern | tie | 9.2 vs 9.2 | https://whc.unesco.org/en/statesparties/ch |
| pair-tll-rix | dev | cross-country | low | Tallinn | Riga | reversed | 8 vs 8.3 | https://whc.unesco.org/en/statesparties/ee |
| pair-vie-szg | heldout | same-country | low | Vienna | Salzburg | reversed | 8.3 vs 9.6 | https://whc.unesco.org/en/statesparties/at |
| pair-zrh-gva | heldout | same-country | normal | Zurich | Geneva | tie | 7.5 vs 7.5 | https://en.wikipedia.org/wiki/List_of_cities_by_international_visitors |

## The old unsourced set (not golden rows): 3 failing of 200

| winner | loser | note | outcome | scores |
|---|---|---|---|---|
| gem:heidelberg | gem:sankt-andreasberg | Heidelberg above Sankt Andreasberg | reversed | 8.5 vs 8.7 |
| gem:bamberg | gem:essen | Bamberg above Essen | reversed | 6.7 vs 7.1 |
| PDV | SOF | Plovdiv above Sofia | reversed | 6.7 vs 7.2 |
