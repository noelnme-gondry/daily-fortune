export function mountShelf(shelf) {
  if (!shelf) return;
  const buttons = [...shelf.querySelectorAll('[data-pick-edition]')];
  const guides = [...shelf.querySelectorAll('[data-commerce-item]')];
  for (const button of buttons)
    button.addEventListener('click', () => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(button === b));
      for (const guide of guides) guide.hidden = guide.dataset.commerceItem !== button.dataset.pickEdition;
    });
}
