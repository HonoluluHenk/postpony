import { expect, type Locator, type Page } from '@playwright/test';

export class StartPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<StartPage> {
    await this.page.goto('/');
    return this;
  }

  get heading(): Locator {
    return this.page.getByRole('heading', { level: 1 });
  }

  get scrapeLink(): Locator {
    return this.page.getByRole('link', { name: 'Find your match (click-tt.ch)' });
  }

  get spinner(): Locator {
    return this.page.locator('#global-spinner');
  }

  get favicon(): Locator {
    return this.page.locator('link[rel="icon"]');
  }

  get logoLink(): Locator {
    return this.page.getByRole('banner').getByRole('link', { name: 'PostPony home' });
  }

  get logoImage(): Locator {
    return this.logoLink.locator('img[src="/assets/logos/wordmark.svg"]');
  }

  get main(): Locator {
    return this.page.getByRole('main');
  }

  get banner(): Locator {
    return this.page.getByRole('banner');
  }

  get contentinfo(): Locator {
    return this.page.getByRole('contentinfo');
  }

  /** The site header's version; header and footer are the same on every page. */
  get headerVersion(): Locator {
    return this.banner.getByText(/^v\d/);
  }

  get footerVersionLink(): Locator {
    return this.contentinfo.getByRole('link', { name: /^v\d/ });
  }

  get languageSelect(): Locator {
    return this.banner.getByRole('combobox', { name: 'Language selection' });
  }

  languageNav(name: string): Locator {
    return this.page.getByRole('navigation', { name });
  }

  async switchLanguage(locale: string): Promise<void> {
    await this.page.locator('#language-select').selectOption(locale);
    // The lang query is stripped by a server redirect, so wait on the settled <html lang>.
    await expect(this.page.locator('html')).toHaveAttribute('lang', locale);
  }
}
