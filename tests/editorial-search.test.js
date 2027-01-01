import assert from 'node:assert/strict';
import test from 'node:test';
import { createSite } from '../src/site/render.js';
import { esc } from '../src/site/util.js';

const origin = 'https://example.org';
const site = createSite({
  site: origin, assets: { js: '/app.js', css: '/style.css' },
  now: Date.parse('2026-12-31T23:59:00+09:00'),
});

function read(path) {
  const html = site.render(path);
  const main = html.split('<main')[1].split('</main>')[0];
  const nodes = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
  return { main, node: type => nodes.find(n => n['@type'] === type) };
}

for (const prefix of ['', '/en']) {
  const lang = prefix ? 'en' : 'ko';
  test(`${lang}: editorial indexes describe the same destinations in the same order as their visible links`, () => {
    for (const path of ['/guides/', '/saju/', '/saju/ilju/', '/saju/ilgan/', '/saju/sipsin/', '/saju/ohaeng/', '/saju/sinsal/', '/tti/', '/tti/today/', '/tti/tomorrow/']) {
      const { main, node } = read(prefix + path);
      const list = node('ItemList');
      assert.equal(list.mainEntityOfPage['@id'], node('CollectionPage')['@id'], path);
      assert.equal(node('CollectionPage').mainEntity['@id'], list['@id'], path);
      const orderClass = path === '/saju/ilju/' ? 'ilju-grid' : path.startsWith('/tti/') && path !== '/tti/' ? 'tti-list' : null;
      const directory = orderClass ? main.split(`class="${orderClass}"`)[1].split('</ol>')[0]
        : path === '/tti/' ? main.split('class="cards"')[1].split('</div>')[0] : main;
      const selector = orderClass ? /<a href="([^"]+)"/g : /<a class="card link-card" href="([^"]+)"/g;
      const links = Array.from(directory.matchAll(selector), m => m[1]);
      assert.ok(links.length, path);
      assert.equal(list.numberOfItems, links.length, path);
      assert.deepEqual(list.itemListElement.map(i => i.url), links.map(href => origin + href), path);
      list.itemListElement.forEach((item, index) => {
        assert.equal(item.position, index + 1);
        assert.ok(site.has(links[index]));
        assert.ok(item.name);
        if (prefix) assert.doesNotMatch(item.name, /[가-힣]/);
      });
    }
  });

  test(`${lang}: guide sections and chart reading steps link to their own language and visible anchors`, () => {
    const hub = read(prefix + '/guides/');
    for (const item of hub.node('ItemList').itemListElement) {
      const { main, node } = read(new URL(item.url).pathname);
      const article = node('Article');
      assert.equal(article.url, item.url);
      const category = main.match(/href="(?:\/en)?\/guides\/#(category-[\w-]+)"/)[1];
      const section = hub.main.split(`id="${category}"`)[1].split('</section>')[0];
      assert.ok(section.includes(esc(article.articleSection)));
      assert.ok(section.includes(`href="${new URL(item.url).pathname}"`));
    }
    const path = prefix + '/saju/guide/';
    const { main, node } = read(path);
    for (const step of node('HowTo').step) {
      assert.equal(step.url, `${origin}${path}#step-${step.position}`);
      assert.ok(main.includes(`id="step-${step.position}"><h2>${esc(step.name)}</h2>`));
    }
  });

  test(`${lang}: zodiac snippets use the visible score and lead sentence across the KST year change`, () => {
    for (const [day, date] of [['today', '2026-12-31'], ['tomorrow', '2027-01-01']]) {
      const path = `${prefix}/tti/${day}/`;
      const list = read(path).node('ItemList');
      assert.equal(list.numberOfItems, 12);
      for (const sign of list.itemListElement) {
        const page = site.page(new URL(sign.url).pathname);
        assert.equal(page.ttiDate, date);
        const story = page.body.match(/class="tti-story">([^<]+)/)[1];
        const score = page.body.match(prefix ? /\b\d+ points/ : /\d+점/)[0];
        assert.ok(page.description.includes(score));
        assert.ok(esc(page.description).endsWith(story.split(/(?<=[.!?])\s+/)[0]), sign.url);
      }
    }
  });
}
