// Aplica el tema guardado antes de que el navegador pinte nada, para que no haya destello.
// Es un script externo y síncrono (la CSP no permite scripts en línea). Lee el espejo que la app deja en localStorage:
// 'claro', 'oscuro' o nada (sigue al sistema). Si esto cambia, cambia también src/app/tema.ts.
(function () {
  try {
    var tema = localStorage.getItem('menu-tema');
    if (tema !== 'claro' && tema !== 'oscuro') return;
    document.documentElement.dataset.tema = tema;
    var color = tema === 'oscuro' ? '#1f3038' : '#f7f9fa';
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', color);
  } catch (e) {
    // Sin localStorage (modo privado, bloqueado): se queda el tema del sistema.
  }
})();
