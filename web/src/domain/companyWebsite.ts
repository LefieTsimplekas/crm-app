// A blank field clears the website. Undefined denotes an invalid non-empty value.
export function companyWebsite(value: string | null | undefined): string | null | undefined {
  const text = value?.trim();
  if (!text) return null;
  const hasWebScheme = /^https?:\/\//i.test(text);
  try {
    const url = new URL(hasWebScheme ? text : `https://${text}`);
    if (
      (!hasWebScheme && (/^[a-z][a-z\d+.-]*:\/\//i.test(text) || /^[/\\]/.test(text))) ||
      /[\s\\]/.test(text) ||
      (!url.hostname.includes('.') && !url.hostname.startsWith('[')) ||
      url.username ||
      url.password ||
      url.href.length > 2000
    ) {
      return undefined;
    }
    return url.href;
  } catch {
    return undefined;
  }
}
