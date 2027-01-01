// Keep schema positions tied to the displayed links. The layout localizes URLs for /en/.
export function editorialIndex(ctx, name, links) {
  return {
    pageType: 'CollectionPage',
    ld: [{
      '@type': 'ItemList', name, numberOfItems: links.length,
      itemListElement: links.map(([href, title], index) => ({
        '@type': 'ListItem', position: index + 1, name: title, url: `${ctx.site}${href}`,
      })),
    }],
  };
}
