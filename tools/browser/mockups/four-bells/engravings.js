// Small cuts centred at the origin. Marks, lightning, spray and the
// passing ship are layered around them in the illustrations.
const iron='#191527',ivory='#ffefcc',gold='#e9964f',copper='#713428';
const shapes={
  anchor:[
    'M-5-18V17Q-20 16-25 5L-17 6-30-13-37 8-30 5Q-26 25 0 33Q26 25 30 5L37 8 30-13 17 6 25 5Q20 16 5 17V-18ZM-19-15H19V-9H-19Z',
    'M0-19V26Q-19 24-27 9M5 24Q23 18 27 9M-17-13H17',
    '<circle cy="-24" r="8" fill="#1c1523" stroke="#ffc779" stroke-width="4"/>'],
  rose:[
    'M0-42 8-10 24-24 13-6 39 0 12 7 24 25 8 13 0 41-8 11-25 25-13 6-41 0-11-8-26-26-7-12Z',
    'M0-34V34M-34 0H34M-6-6L6 6M-6 6L6-6',
    '<circle r="7" fill="#592335" stroke="#ffc377" stroke-width="2"/>'],
  bell:[
    'M-30 20-24 13Q-19 9-19-6Q-20-25-5-25L-4-32H5L7-25Q20-20 19-6Q19 12 29 19L27 24H-30Z',
    'M-17 11H17M-25 19H26M-4-22Q-13-13-10 5M-6 29Q0 36 6 29',
    '<path d="M3-20l8 8 1 20H4Z" fill="#8e3d33"/>'],
  lantern:[
    'M0-36-26-16-22-11-16 23-22 28H22L16 23 22-11 26-16Z',
    'M-15 21H15L20-12H-20ZM-6 22-10-13M6 22 10-13M-18-18H17',
    '<path d="M-18-10H18L13 18H-13Z" fill="#feb15c"/><path d="M-4 12L-7 4-4 0 0-8 6 5 4 12Z" fill="#ffffcb"/>'],
  eye:[
    'M-40 0Q-5-39 37-5L44-9 40 0Q1 40-40 0Z',
    'M-32-16Q-3-35 26-20M-21 21Q3 33 29 16M0-33V-40M-25-28L-30-34M22-27L26-35',
    '<circle r="17" fill="#192433"/><circle r="12" fill="#ffad62"/><path d="M0-12Q13 3 0 12Q-11 3 0-12" fill="#220e19"/><circle cx="-5" cy="-5" r="3.6" fill="white"/>'],
  mask:[
    'M-29-17-20-25 0-31 20-25 29-17 24 9 14 10 12 29H-12L-14 10-24 9Z',
    'M-8 28V17M0 28V16M8 28V17M-26-12L-17-20-2-24',
    '<path d="M-21-9L-5-4-10 4-18 2ZM21-9L5-4 10 4 18 2ZM0 2L5 11H-5Z" fill="#2b1829"/>'],
  crown:[
    'M-35-19-20-9-10-31 0-11 14-31 21-9 35-19 26 23-24 23Z',
    'M-24 8H24M-22 17H22M-11-19V3M13-19V3',
    '<path d="M0-9 6 0 0 9-6 0Z" fill="#912644" stroke="#fff7ac" stroke-width="2"/>'],
  pillar:[
    'M-48 27-40-22-27-24-19 31ZM-15 29-11-39 5-43 14 30ZM21 26 23-26 38-24 48 32Z',
    'M-37-19L-39 22M-8 22-4-34M30-22L33 28M-37-4Q-25 13-5-21Q7 8 31-7',
    '<path d="M-5-34 1-35 8 24H0ZM-31 22-32-21-26 23ZM35-20L41 23H34" fill="#471f2d"/>'],
  whale:[
    'M-58-25Q-18-29 0-10Q28-37 58-25Q42-4 32-3Q4-1 19 35H-16Q-10 2-31-2Q-43-3-58-25Z',
    'M-50-22Q-11-18 1-3Q19-22 46-23M-8 32V13M-4 13L2 32',
    '<path d="M2-5 32-19 16-7 6 2 13 30H2Z" fill="#283958"/>'],
  sprout:[
    'M-2 30Q-16 9-36 12Q-22 0-5 9L-9-5Q-39-5-35-30Q-12-32-4-11L3-28 13-38Q20-23 7-12L5 2Q22-24 38-17Q39 1 6 9L5 28Z',
    'M-26-21L-4-7 2 23M6 5L28-12M-19 8L-1 19',
    '<path d="M-14 22H13L19 34H-20Z" fill="#854136" stroke="#f1a668" stroke-width="3"/>'],
  lunette:[
    'M-22-17Q-22-30 0-32Q22-30 22-17L10-1Q29 22 21 29H-21Q-27 22-10-1Z',
    'M-27-29H27M-27 27H27M-24 32V-31M25 30V-31M0-7V18',
    '<path d="M-17-17L0-1 17-17ZM-17 22L0 9 17 22Z" fill="#c96146"/>'],
  coil:[
    'M-18 32Q-33 32-32 12V-12Q-30-33 0-33Q30-31 33-5Q35 24 10 25H-8V-14H11V6H0V-5H-8V13H11Q25 7 22-8Q18-22-3-22Q-22-22-22-1L-20 18Q-12 28 26 26L31 36Z',
    'M-23-18L-16-13M-2-31L-5-23M19-23L14-16M25-6L31-9M20 14L25 16M-29 12L-19 11M-12 27L-9 35'],
  bolt:['M11-40-29 3-5-2-16 40 33-12 8-8 23-36Z','M10-29L-17-3 2-6-10 22'],
  trident:['M0-45 10-23 4-27 5 0Q21-2 22-18L13-15 29-39 36-11 28-20Q27 6 4 11V42H-4V11Q-29 4-28-20L-36-11-29-39-13-15-22-18Q-18-2-4 0V-26L-10-23Z','M0-34V39M-7 15H7M-7 21H7'],
  spanner:['M-1 40-9 32-7-5Q-26-16-12-37L-9-21 4-19 9-36Q28-15 7-1L10 31Z','M1-2V20M-4-13L8-12','<circle cy="29" r="4" fill="#422432"/>'],
  wall:['M-40-21H-22V-10H-8V-21H9V-10H24V-21H40L32 27H-32Z','M-34-4H34M-34 10H34M-18-4V11M0-4V11M19-4V11M-26 11V25M-9 11V25M10 11V25M25 11V25','<path d="M-9 26V13Q0 1 9 13V26" fill="#311b2d"/>'],
};

export function engraving(type,tone) {
  const [shape,marks,detail='']=shapes[type];
  return `<path d="${shape}" fill="${copper}" stroke="${iron}" stroke-width="7" transform="translate(1 4)"/>
  <path d="${shape}" fill="${tone}" stroke="${iron}" stroke-linejoin="round" stroke-width="3"/>
  <path d="${marks}" fill="none" stroke="${gold}" stroke-linecap="round" stroke-width="4"/>
  ${detail}<path d="${marks}" fill="none" stroke="${ivory}" stroke-width="1.7" stroke-linecap="round"/>`;
}
