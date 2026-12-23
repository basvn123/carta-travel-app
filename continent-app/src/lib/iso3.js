/*
 * A country code as ISO 3166-1 alpha-2, from either form (K1, Explore's
 * final round, lane P). The mountain ranges of the region layer carry the
 * GMBA inventory's three-letter codes (CHE, FRA), every other record two
 * (CH, FR). `Intl.DisplayNames.of` throws on a three-letter region code, so
 * all 1,810 range pages crashed on their country line. Codes GMBA uses that
 * ISO does not (XKO for Kosovo, XNC for Northern Cyprus) are here as well.
 */
const ISO3 = {
  ALB: 'AL', AND: 'AD', ARM: 'AM', AUT: 'AT', AZE: 'AZ', BEL: 'BE', BGR: 'BG', BIH: 'BA', BLR: 'BY',
  CHE: 'CH', CYP: 'CY', CZE: 'CZ', DEU: 'DE', DNK: 'DK', DZA: 'DZ', EGY: 'EG', ESP: 'ES', EST: 'EE',
  FIN: 'FI', FRA: 'FR', FRO: 'FO', GBR: 'GB', GEO: 'GE', GIB: 'GI', GRC: 'GR', GRL: 'GL', HRV: 'HR',
  HUN: 'HU', IMN: 'IM', IRL: 'IE', IRN: 'IR', IRQ: 'IQ', ISL: 'IS', ISR: 'IL', ITA: 'IT', JOR: 'JO',
  KAZ: 'KZ', LBN: 'LB', LBY: 'LY', LIE: 'LI', LTU: 'LT', LUX: 'LU', LVA: 'LV', MAR: 'MA', MCO: 'MC',
  MDA: 'MD', MKD: 'MK', MLT: 'MT', MNE: 'ME', NLD: 'NL', NOR: 'NO', POL: 'PL', PRT: 'PT', PSE: 'PS',
  ROU: 'RO', RUS: 'RU', SAU: 'SA', SJM: 'SJ', SMR: 'SM', SRB: 'RS', SVK: 'SK', SVN: 'SI', SWE: 'SE',
  SYR: 'SY', TUN: 'TN', TUR: 'TR', UKR: 'UA', VAT: 'VA', XKO: 'XK', XKX: 'XK', XNC: 'CY',
};

/** 'CHE' or 'che' or 'CH' -> 'CH'; an unknown three-letter code -> null. */
export function toIso2(code) {
  const c = String(code || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(c)) return c;
  return ISO3[c] || null;
}
