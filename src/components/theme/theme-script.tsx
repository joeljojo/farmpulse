// Sets data-theme on <html> before first paint so there is no flash of the wrong theme.
// Uses the visitor's saved choice (localStorage), otherwise the system preference.
export const THEME_STORAGE_KEY = "fp-theme";

const script = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="light"}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
