import { bundleYear } from '../domain/book-edition.js';
import { fortuneProduct } from '../domain/fortune-products.js';

export function bookPromotion(today) {
  const year = bundleYear(today);
  const newYear = year === 2027;
  const menu = (newYear ? '신년운세' : '평생운세') + ' & ' + fortuneProduct('bundle').name;
  return {
    year, menu,
    title: newYear ? year + ' ' + menu : menu,
    description: newYear ? '내 사주로 풀어보는 2027년 신년운세<br>평생 사주부터 토정비결까지 PDF 한 권에' : '평생 사주·' + year + '년 운세·토정비결을 PDF 한 권에',
  };
}
