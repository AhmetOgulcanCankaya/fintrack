import { useTranslation } from 'react-i18next'

const REPO = 'https://github.com/AhmetOgulcanCankaya/fintrack'

/** Her ekranın altındaki footer: verin nerede, veri biçimi, proje (sürüm ve hata bildirimi), notlar. */
export function Footer() {
  const { t, i18n } = useTranslation()
  // Statik sayfalar iki dilli; İngilizce bölüm #en'de.
  const en = i18n.resolvedLanguage === 'en' ? '#en' : ''
  return (
    <footer className="site-foot">
      <div>
        <h2>{t('footer.data')}</h2>
        <ul>
          <li><a href={en ? './gizlilik.html#en-data' : './gizlilik.html#veri'}>{t('footer.where')}</a></li>
          <li><a href={`./gizlilik.html${en}`}>{t('footer.privacy')}</a></li>
          <li><a href={`./gizlilik.html${en ? '#en-verify' : '#dogrula'}`}>{t('footer.verify')}</a></li>
        </ul>
      </div>
      <div>
        <h2>{t('footer.format')}</h2>
        <ul>
          <li><a href={`./veri-bicimi.html${en}`}>{t('footer.formatPage')}</a></li>
          <li><a href="./fintrack-sablon.json" download>{t('footer.template')}</a></li>
        </ul>
      </div>
      <div>
        <h2>{t('footer.project')}</h2>
        <ul>
          <li><a href={REPO}>{t('footer.source')}</a></li>
          <li><a href={`${REPO}/releases/tag/v${__APP_VERSION__}`}>{t('footer.version', { v: __APP_VERSION__ })}</a></li>
          <li><a href={`${REPO}/issues`}>{t('footer.issues')}</a></li>
          <li><a href={`${REPO}/blob/main/LICENSE`}>{t('footer.license')}</a></li>
        </ul>
      </div>
      <div>
        <h2>{t('footer.note')}</h2>
        <ul>
          <li>{t('footer.noAdvice')}</li>
          <li><a href="https://frankfurter.dev/">{t('footer.rates')}</a></li>
          <li><a href="https://www.gold-api.com/">{t('footer.metals')}</a></li>
        </ul>
      </div>
    </footer>
  )
}
