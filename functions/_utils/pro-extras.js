export const PRO_EXTRA_FILES = [
  '/build/blocks/testimonial-wall-block.json',
  '/build/blocks/youtube-embed-block.json',
  '/build/templates/plumber-website-template.json'
];

export function collectProExtras(packs) {
  const library = { pageTemplates: [], blocks: [] };
  for (const pack of packs) {
    for (const kind of Object.keys(library)) {
      for (const item of pack[kind] || []) {
        if (!item.id || library[kind].some(existing => existing.id === item.id)) {
          throw new Error('Included extras must have unique, stable IDs.');
        }
        library[kind].push({ ...item, priceLabel: 'Included with Pro', source: 'Pro' });
      }
    }
  }
  return library;
}
