// Açılışta gece modu yanıp sönmesin. Ayrı dosya: CSP satır içi betiğe izin vermiyor.
if (localStorage.getItem('theme') === 'dark') document.documentElement.dataset.theme = 'dark'
