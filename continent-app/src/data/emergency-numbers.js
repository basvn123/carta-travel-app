/*
 * The number to call in danger, per country (ROADMAP E7, docs/logic/ask.md
 * ASK-051). Read on 2026-12-25 from official pages; no number was dialled.
 *
 * ONE: 112 reaches police, ambulance and fire.
 *   EU countries: europa.eu/youreurope/citizens/travel/security-and-emergencies/emergency
 *   GB: gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers
 *   IS: 112.is, MD: 112.md, LI: landespolizei.li, FO: visitfaroeislands.com
 *   ME, MK, XK: Transport Community, 112 and eCall roadmap, June 2026
 * TWO: [ambulance, police], where 112 is only one of them, or does not answer everywhere.
 *   The UK government's "getting help" page of each country (gov.uk/foreign-travel-advice);
 *   BA, RS and AL also in the roadmap and the EU's 2026 reports, SM in the Civil Police charter of May 2026.
 * Monaco is in neither: 112 answers there from a mobile only, so the general line stands.
 */
export const ONE_NUMBER = '112';
export const ONE = new Set('AT BE BG CY CZ DK EE ES FI FO FR GB GR HR HU IE IS IT LI LT LU LV MD ME MK MT NL PL PT RO SE SI SK XK'.split(' '));
export const TWO = {
  AD: ['116', '110'], AL: ['127', '129'], BA: ['124', '122'], CH: ['144', '117'], DE: ['112', '110'], NO: ['113', '112'], RS: ['194', '192'], SM: ['118', '112'],
};

/**
 * Countries whose page on findahelpline.com fits any adult (read 2026-12-26).
 * San Marino has none; the lines of the others left out are for some people only.
 */
export const HELP_PAGES = new Set('AD AT BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MD ME MK MT NL NO PL PT RO RS SE SI SK XK'.split(' '));
