/**
 * K1 trip overview 5b (comp v4, section 2): "Add a city" left the route's
 * timeline for the trip's More menu. The menu and the route live in
 * different components, so the menu asks the route by this window event;
 * the route opens its add-a-city block in place, as the old row did.
 */
export const ADD_CITY_EVENT = 'viantra:add-city';

export function askAddCity() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(ADD_CITY_EVENT));
}
