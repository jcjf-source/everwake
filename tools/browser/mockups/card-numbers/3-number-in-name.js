for (const card of document.querySelectorAll('#battle-hand .battle-card')) {
  const name = card.querySelector('.battle-card__name');
  const nums = card.querySelector('.battle-card__numbers');
  const title = document.createElement('span'); title.className = 'mock-title'; title.textContent = name.textContent;
  name.textContent = '';
  if (nums) name.append(nums);
  name.append(title);
}
