import { defineGuide } from './guide-catalog.js';

export const ZODIAC_BIRTH_GUIDE_DATE = '2026-12-13';

function zodiacBirthGuide(sign, year, source, ko, en) {
  return {
    ...defineGuide(`${sign}-zodiac`, 'input', ['ipchun-boundary', 'zodiac-samjae', 'heavenly-stems-branches'], ['/manseryeok/', '/tti/compatibility/'], null, ko, en),
    published: ZODIAC_BIRTH_GUIDE_DATE,
    zodiacBirth: { sign, year, source },
  };
}

export const ZODIAC_BIRTH_GUIDES = {
  horse: zodiacBirthGuide('horse', 2002, 'https://encykorea.aks.ac.kr/Article/E0017812', {
    shortTitle: '말띠 사주와 출생 연도',
    title: '말띠 사주 · 출생 연도, 입춘과 오화(午火)의 뜻',
    description: '1990·2002·2014·2026년 말띠의 간지를 비교하고, 2002년 입춘 전후 실제 원국으로 뱀띠와 말띠가 나뉘는 기준을 확인합니다.',
    lead: '2002년생이면 무조건 말띠일까요? 포춘은 입춘을 기준으로 띠를 계산하기 때문에 2월 초 생일이라면 태어난 시각에 따라 뱀띠일 수 있습니다.',
    topics: ['말띠 출생 연도', '2002년생 띠', '오화와 사주'],
    sections: [
      { title: '경오·임오·갑오·병오에는 같은 오(午)가 들어갑니다', paragraphs: ['십이지의 오(午)는 말에 대응하고 전통 오행 분류에서는 화(火)에 속합니다. 1990년 경오와 2002년 임오는 지지가 오로 같지만, 천간은 각각 경금과 임수입니다. 2014년 갑오와 2026년 병오도 이처럼 천간을 따로 읽습니다.', '말띠라는 말은 태어난 해의 지지를 가리킵니다. 만세력에서 년주 아래에 오가 있으면 말띠로 계산한 것입니다. 일주에 오가 있는 경우에는 태어난 날의 지지를 가리킵니다.'] },
      { title: '말띠 궁합을 볼 때 무엇을 비교하나요?', paragraphs: ['띠 궁합표에서 말띠와 양띠를 비교하면 오(午)와 미(未)의 관계를 읽게 됩니다. 같은 말띠라면 이 표의 관계는 같고, 두 사람의 일주와 나머지 원국을 넣는 개인 궁합에서는 비교하는 글자가 더 많아집니다.'] },
    ],
    checklist: ['음력 생일이라면 양력으로 직접 바꾸거나 음력으로 입력하는 방법 중 하나를 골랐나요?', '1월이나 2월 초 출생이라면 입춘 시각을 대조했나요?', '만세력에서 태어난 날의 일지와 태어난 해의 년지를 각각 확인했나요?'],
  }, {
    shortTitle: 'Horse birth years and saju',
    title: 'Horse zodiac in Korean saju · Birth years, Ipchun and Wu Fire',
    description: 'Compare Horse birth-year pillars for 1990, 2002, 2014 and 2026, and see worked charts on both sides of Ipchun in 2002.',
    lead: 'Were all people born in 2002 born in the Year of the Horse? For an early-February birth, this calculator can return Snake or Horse depending on the birth time.',
    topics: ['Horse birth years', 'Zodiac sign for 2002', 'The Wu branch in saju'],
    sections: [
      { title: 'Horse years share the Wu (午) branch', paragraphs: ['The Horse corresponds to Wu (午), a Fire branch in the traditional system. The 1990 and 2002 pillars share Wu, while their stems are Gyeong Metal and Im Water. The 2014 and 2026 pillars also have their own stems.', 'The birth animal labels the branch in the year pillar. Wu in the day pillar refers to the birth day. Read the pillar label before interpreting the same character.'] },
      { title: 'What does a Horse compatibility table compare?', paragraphs: ['A Horse and Goat table entry compares the branches Wu (午) and Wei (未). The entry is the same for people born in different Horse years. A comparison of two full birth charts also uses the day pillars and other recorded birth information.'] },
    ],
    checklist: ['For a lunar birthday, choose either lunar entry or convert once and enter the solar result.', 'Check the Ipchun clock time for a January or early February birth.', 'Find the year branch and day branch separately in the chart.'],
  }),
  dragon: zodiacBirthGuide('dragon', 2000, 'https://encykorea.aks.ac.kr/Article/E0039453', {
    shortTitle: '용띠 사주와 출생 연도',
    title: '용띠 사주 · 출생 연도, 입춘과 갑진년의 뜻',
    description: '1988·2000·2012·2024년 용띠의 간지를 비교합니다. 2000년 입춘 경계와 2024년 갑진년·갑진일주의 차이도 확인하세요.',
    lead: '2024년은 갑진년이고 2000년은 경진년입니다. 둘 다 용띠 해인 이유는 진(辰)이 같기 때문입니다. 2000년 2월 초 출생이라면 입춘 전후에 따라 토끼띠로 계산될 수 있습니다.',
    topics: ['용띠 출생 연도', '2000년생 띠', '갑진년과 갑진일주'],
    sections: [
      { title: '무진·경진·임진·갑진의 진(辰)이 용띠를 뜻합니다', paragraphs: ['십이지의 진(辰)은 용에 대응하고 전통 오행 분류에서는 토(土)에 속합니다. 1988년 무진과 2024년 갑진은 지지가 같고 천간은 무토와 갑목으로 다릅니다. 2000년 경진과 2012년 임진도 년주 두 글자를 함께 읽으면 구분됩니다.'] },
      { title: '갑진년 출생과 갑진일주는 어디에서 구분하나요?', paragraphs: ['갑진년은 태어난 해의 간지가 갑진이라는 뜻입니다. 갑진일주는 태어난 날의 간지가 갑진이라는 뜻입니다. 2024년 입춘 이후에 태어나면 포춘의 년주에는 갑진이 표시되지만, 일주는 출생 날짜와 포춘의 하루 경계에 따라 따로 계산됩니다.', '용띠 안내를 읽고 내 일주도 궁금하다면 만세력의 년주와 일주를 따로 적어 보세요. 용띠의 진(辰) 한 글자만으로 일간이나 전체 원국의 오행 분포를 알 수는 없습니다.'] },
    ],
    checklist: ['2000년 2월 초 생일이라면 날짜와 한국 출생 당시의 시각을 확인했나요?', '2024년 갑진년과 자신의 일주를 각각 확인했나요?', '띠의 오행과 전체 사주의 오행 분포를 따로 읽었나요?'],
  }, {
    shortTitle: 'Dragon birth years and saju',
    title: 'Dragon zodiac in Korean saju · Birth years, Ipchun and Gap-Jin',
    description: 'Compare the Dragon year pillars for 1988, 2000, 2012 and 2024, see the 2000 Ipchun boundary, and distinguish a Gap-Jin year from a Gap-Jin day.',
    lead: '2024 is a Gap-Jin year and 2000 is a Gyeong-Jin year. Both share the Dragon branch Jin (辰). For an early-February birthday in 2000, Ipchun can change the calculation from Rabbit to Dragon.',
    topics: ['Dragon birth years', 'Zodiac sign for 2000', 'Gap-Jin year versus day'],
    sections: [
      { title: 'Mu-Jin, Gyeong-Jin, Im-Jin and Gap-Jin share Jin (辰)', paragraphs: ['The Dragon corresponds to Jin (辰), an Earth branch in the traditional system. 1988 and 2024 share that branch, with Mu Earth and Gap Wood as their respective stems. The 2000 and 2012 year pillars can also be distinguished by their stems.'] },
      { title: 'Where do a Gap-Jin year and a Gap-Jin day appear?', paragraphs: ['A Gap-Jin year describes the birth-year pair. A Gap-Jin day pillar describes the birth-day pair. Births after Ipchun in 2024 show Gap-Jin in the year column. The calculator works out the day pillar separately using the birth date and its day boundary.', 'Record the year and day pillars separately if you want to look up your day pillar. The Dragon branch alone does not identify the Day Master or the distribution of elements in the full chart.'] },
    ],
    checklist: ['For an early-February 2000 birth, check the original Korean date and clock time.', 'Find the 2024 Gap-Jin year and your own day pillar separately.', 'Read the sign’s element separately from the full chart’s element distribution.'],
  }),
};
