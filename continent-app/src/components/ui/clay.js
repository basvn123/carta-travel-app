/*
 * The clay pictures of Explore's final round (assets/clay2, generated
 * objects on a transparent ground; no places, no real people). Named by what
 * they show, so a screen asks for clay('hostel') and never for a file.
 */
const FILES = import.meta.glob('../../assets/clay2/*.webp', { eager: true, import: 'default', query: '?url' });
const URLS = Object.fromEntries(Object.entries(FILES).map(([p, u]) => [p.split('/').pop().replace('.webp', ''), u]));

/** The picture's address, or '' for a name we do not have. */
export const clay = (name) => URLS[name] || '';
