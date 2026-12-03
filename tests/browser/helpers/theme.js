// 사이트 화면 밝기는 기기 설정이 아니라 메뉴에서 고른 값(localStorage)을 따른다.
export async function useTheme(page, theme) {
  await page.addInitScript(value => {
    try { if (value === 'dark') localStorage.setItem('ohaeng:theme', 'dark'); else localStorage.removeItem('ohaeng:theme'); } catch { /* ignore */ }
  }, theme);
}
