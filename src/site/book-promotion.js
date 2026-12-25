import { bundleYear } from '../domain/book-edition.js';
import { fortuneProduct } from '../domain/fortune-products.js';

export function bookPromotion(today) {
  const year = bundleYear(today);
  const newYear = year === 2027 && (today.y < year || today.m <= 2);
  const reading = year + '년 ' + (newYear ? '신년운세' : '운세');
  const menu = (newYear ? '신년운세' : reading) + ' & ' + fortuneProduct('bundle').name;
  return {
    year, menu, newYear,
    title: newYear ? year + ' ' + menu : menu,
    description: '내 사주로 풀어보는 ' + reading + '<br>평생 사주부터 토정비결까지 PDF 한 권에',
  };
}
