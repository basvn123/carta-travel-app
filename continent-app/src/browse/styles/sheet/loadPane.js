/* The style sheet's code is loaded when the row is on screen or a door is
   touched, so Explore's first load does not carry it (K1, final round). */
let p = null;
export const loadPane = () => { p = p || import('./StylePane.jsx'); return p; };
