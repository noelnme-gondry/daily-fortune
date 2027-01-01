import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { editionIds } from '../src/content/editions.js';
import { fortuneProduct } from '../src/domain/fortune-products.js';
import { januarySite } from './helpers/january.js';

function read(app, path) {
  const html = app.render(path);
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
  const canonical = html.match(/rel="canonical" href="([^"]+)"/)[1];
  const page = graph.find(node => node['@id'] === canonical + '#webpage');
  const products = graph.filter(node => node['@type'] === 'Product');
  return { html, graph, canonical, page, products };
}

for (const mode of [{ paid: true, questions: true }, { paid: true, questions: false }, { paid: false, questions: true }]) {
  const topics = mode.paid && mode.questions;
  const match = mode.paid ? '/compatibility/' : '/shop/compatibility/';
  const app = januarySite(mode);
  const site = app.ctx.site;
  for (const prefix of ['', '/en']) {
    test(`${prefix}/shop/ · 판매 ${mode.paid}, 강화판 ${mode.questions} · 목록과 상세, 가격, 구매 경로가 일치한다`, () => {
      const ids = !topics ? ['bundle', 'compatibility'] : prefix
        ? [...editionIds, 'compatibility', 'bundle'] : ['bundle', ...editionIds, 'compatibility'];
      const catalog = read(app, prefix + '/shop/');
      const links = catalog.html.match(/<main\b[^>]*>([\s\S]+?)<\/main>/)[1];
      const list = catalog.graph.find(node => node['@type'] === 'ItemList');
      assert.equal(catalog.page['@type'], 'CollectionPage');
      assert.equal(catalog.page.mainEntity['@id'], list['@id']);
      assert.equal(catalog.products.length, 0);
      assert.equal(list.numberOfItems, ids.length);
      assert.equal(list.itemListElement.length, ids.length);
      assert.equal(app.has(prefix + '/shop/career/'), topics);

      for (const [index, id] of ids.entries()) {
        const item = list.itemListElement[index];
        const purchasePath = id === 'compatibility' ? match : `/shop/${id}/`;
        const path = prefix + purchasePath;
        assert.equal(item.position, index + 1);
        assert.equal(item.url, site + path);
        assert.ok(links.includes(`href="${path}"`), path);
        const { page, products, canonical } = read(app, path);
        const report = fortuneProduct(id);
        const body = app.page(path).body;
        assert.equal(canonical, item.url);
        assert.equal(products.length, 1);
        const [product] = products;
        assert.equal(product.sku, id);
        assert.equal(product.url, canonical);
        assert.equal(product.name, item.name);
        assert.equal(product.description, page.description);
        assert.equal(product.mainEntityOfPage['@id'], page['@id']);
        assert.equal(page.mainEntity['@id'], product['@id']);
        assert.equal(page.isAccessibleForFree, false);
        assert.ok(existsSync(new URL('../public' + new URL(product.image).pathname, import.meta.url)), product.image);
        assert.equal(product.offers.priceCurrency, report.currency);
        assert.equal(product.offers.price, report.price);
        assert.equal(product.offers.url, site + purchasePath);
        assert.equal(product.offers.seller['@id'], site + '/#org');
        if (prefix) assert.ok(body.includes(`data-set-language="ko" href="${purchasePath}"`), path);
        for (const content of [body, product.description]) {
          assert.ok(content.includes(prefix ? `KRW ${report.price}` : `${report.price}원`), path);
          assert.match(content, prefix ? /Korean.*PDF|PDF.*Korean/s : /PDF/);
          if (editionIds.includes(id)) assert.match(content, prefix ? /24-month/ : /24개월/);
          if (id === 'compatibility') assert.match(content, prefix ? /both people/ : /두 사람/);
        }
      }
    });
  }
}

test('구판 주소도 현재 판매하는 운세책 한 권을 가리키고 7월에 판이 바뀐다', () => {
  const app = januarySite({ at: '2027-07-01T00:00:00+09:00' });
  for (const prefix of ['', '/en']) {
    assert.deepEqual(read(app, prefix + '/shop/compatibility/').products, read(app, prefix + '/compatibility/').products);
    const bundle = read(app, prefix + '/shop/bundle/').products[0];
    assert.match(bundle.name, /2028/);
    assert.match(bundle.description, /2028/);
    for (const path of ['/shop/lifetime/', '/shop/tojeong/', '/year/2028/premium/']) {
      assert.deepEqual(read(app, prefix + path).products, [bundle]);
    }
  }
});

test('무료 궁합과 개인 주문 화면은 판매 상품으로 표시하지 않는다', () => {
  const app = januarySite({ paid: false });
  for (const prefix of ['', '/en']) for (const path of ['/compatibility/', '/shop/orders/', '/shop/result/']) {
    const { html, graph, products } = read(app, prefix + path);
    assert.equal(products.length, 0);
    if (path.startsWith('/shop/')) {
      assert.doesNotMatch(JSON.stringify(graph), /"@type":"Offer"/);
      assert.match(html, /name="robots" content="noindex/);
    } else {
      const calculator = graph.find(node => node['@type'] === 'WebApplication');
      assert.equal(calculator.isAccessibleForFree, true);
      assert.equal(Number(calculator.offers.price), 0);
    }
  }
});
