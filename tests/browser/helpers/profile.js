// 모바일 홈은 이름·저장 칸을 접어 두므로 쓰기 전에 펼친다.
export async function openFormMore(page) {
  const toggle = page.locator('#tool-form .form-more-toggle');
  if (await toggle.count() && await toggle.isVisible() && await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
}

export async function editProfile(page) {
  const form = page.locator('#tool-form');
  if (await form.count() && !await form.isVisible()) await page.locator('[data-edit-profile]:visible').first().click();
}

// 기존 계산 시나리오도 브라우저 기본값에 기대지 않고 입력값을 명시한다.
export async function completeProfile(page) {
  await editProfile(page);
  for (const who of ['a', 'b', 'tj']) {
    const year = page.locator(`#${who}-y`);
    if (!await year.count()) continue;
    const gender = page.locator(`[name="${who}-gender"]`);
    if (await gender.count() && !await page.locator(`[name="${who}-gender"]:checked`).count()) await page.locator(`[name="${who}-gender"][value="M"]`).check();
    for (const [field, value] of [['y', '1990'], ['m', '1'], ['d', '1']]) {
      const input = page.locator(`#${who}-${field}`);
      if (await input.inputValue()) continue;
      if (field === 'y' && who !== 'tj') await input.fill(value);
      else await input.selectOption(value);
    }
    const time = page.locator(`#${who}-time`);
    if (await time.count() && await time.isVisible() && await time.isEnabled() && !await time.inputValue()) await time.fill('12:00');
  }
}
