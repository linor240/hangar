// Démo intégrée au site : #view=clips ouvre directement un onglet, #noboot saute l'ouverture animée.
(() => {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.has('noboot')) {
    const boot = Intro.boot.bind(Intro);
    Intro.boot = (ready) => ready.then(() => { const b = $('#boot'); if (b) b.innerHTML = ''; Intro.reveal(b); });
    document.documentElement.classList.add('embed');
  }
})();
// Le site suit l'onglet ouvert dans la démo (pour garder ses boutons à jour)
addEventListener('DOMContentLoaded', () => {
  const go = App.go.bind(App);
  App.go = (view, ...rest) => { if (parent !== window) parent.postMessage({ type: 'ludyssey-view', view }, '*'); return go(view, ...rest); };
});
