import { fortuneProduct } from '../domain/fortune-products.js';

// Only the sales copy changes. The annual chapter rolls over on January 1 KST.
export function bookPromotion(today) {
  const year = today.y + 1;
  const newYear = year === 2027;
  const menu = (newYear ? '신년운세' : '평생운세') + ' & ' + fortuneProduct('bundle').name;
  return {
    menu,
    title: newYear ? year + ' ' + menu : menu,
    description: newYear ? '신년운세·평생 사주·토정비결을 한 권에' : '평생 사주·' + year + '년 운세·토정비결을 한 권에',
  };
}
