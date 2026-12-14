// M.Y.O.D 탭 아이콘. 16px에는 첫 글자와 마침표만 남긴다.
// 재생성: node scripts/gen-favicon.mjs (gen-brand.mjs도 함께 실행한다)
import fs from 'node:fs/promises';
import sharp from 'sharp';

const publicDir = new URL('../public/', import.meta.url);
const background = '<rect width="96" height="96" rx="21" fill="#d5ff48"/>';
// Draw the slanted lettering as paths so a favicon never needs the page font.
const letterM = '<path d="M0 0H11L17 17L23 0H34V32H25V15L19 30H15L9 15V32H0Z"/>';
const wordmark = `<g transform="translate(8 0) skewX(-10)">
    <g transform="translate(8 13)">${letterM}</g>
    <circle cx="48" cy="41" r="4.5"/>
    <path d="M44 13H55L61 25 67 13H78L66 34V45H56V34Z"/>
    <circle cx="77" cy="41" r="4.5"/>
    <path fill-rule="evenodd" d="M32 50a16.5 16.5 0 1 0 0 33 16.5 16.5 0 1 0 0-33M32 58a6.5 8.5 0 1 0 0 17 6.5 8.5 0 1 0 0-17"/>
    <circle cx="54" cy="78.5" r="4.5"/>
    <path fill-rule="evenodd" d="M61 51H74C96 51 96 83 74 83H61ZM71 59V75H73C83 75 83 59 73 59Z"/>
  </g>`;
const monogram = `<g transform="translate(19 21) skewX(-11) scale(1.64 1.69)">${letterM}</g>
  <circle cx="78" cy="67" r="8"/>`;
const svg = content => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="#15151e">
  <title>M.Y.O.D</title>
  ${background}
  ${content}
</svg>\n`;
const responsive = svg(`<style>.small{display:none}@media(max-width:23px){.small{display:inline}.full{display:none}}</style>
  <g class="full">${wordmark}</g>
  <g class="small">${monogram}</g>`);
const png = size => sharp(Buffer.from(svg(size === 16 ? monogram : wordmark)), { density: 288 })
  .resize(size, size).png().toBuffer();

await fs.writeFile(new URL('favicon-32.png', publicDir), await png(32));
await fs.writeFile(new URL('favicon-48.png', publicDir), await png(48));
await fs.writeFile(new URL('favicon.svg', publicDir), responsive);

// favicon.ico: PNG 이미지를 그대로 담은 ICO(16·32·48px)
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(png));
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, n) => {
  const e = 6 + n * 16;
  header.writeUInt8(size, e);
  header.writeUInt8(size, e + 1);
  header.writeUInt16LE(1, e + 4);
  header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(images[n].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += images[n].length;
});
await fs.writeFile(new URL('favicon.ico', publicDir), Buffer.concat([header, ...images]));
console.log('파비콘 생성 완료 (favicon.svg·favicon.ico·favicon-32.png·favicon-48.png)');
