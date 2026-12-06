/* Maullidos de Michi al cambiar de pestaña o de página.
   - Al pulsar una pestaña dentro de la página (por ejemplo en Gestión) suena un maullido.
   - Al pulsar un enlace a otra página del sitio (Ayuda, Blog, Veterinarias, etc.) suena un
     maullido al cargar esa página.
   - Al volver a la pestaña del navegador también suena uno (si ya se activó el sonido).
   - Los navegadores bloquean el audio hasta que la persona toca la página; por eso aparece
     el botón "Activar maullidos" hasta el primer toque. No suena mientras se reproduce el video de bienvenida.
   - El botón #toggle-sonido (sección Bienvenida) apaga o enciende los maullidos,
     y la preferencia se guarda en el navegador de cada persona. */
"use strict";

(() => {
  const CLAVE = "michi_sonidos";
  const CLAVE_LLEGADA = "michi_maullido_llegada";
  const VIGENCIA_LLEGADA_MS = 5000; // marca válida solo para la carga que sigue al clic
  const ESPERA_MS = 1500; // evita dobles disparos al hacer clic
  const ARCHIVOS = ["audio/maullido-1.mp3", "audio/maullido-2.mp3"];

  let activo = true;
  try {
    activo = localStorage.getItem(CLAVE) !== "off";
  } catch (error) {
    activo = true;
  }

  const audios = ARCHIVOS.map((src) => {
    const a = new Audio(src);
    a.preload = "auto";
    return a;
  });
  let desbloqueado = false;
  let pendienteAlTocar = false;
  let ultimo = 0;

  // ---------- Botón de activación (solo mientras no esté desbloqueado) ----------
  let botonActivar = null;
  function mostrarActivar() {
    if (desbloqueado || botonActivar) return;
    botonActivar = document.createElement("button");
    botonActivar.type = "button";
    botonActivar.id = "activar-maullidos";
    botonActivar.className = "btn btn-lila aviso-flotante-michi";
    botonActivar.textContent = "🔊 Activar maullidos";
    botonActivar.addEventListener("click", () => desbloquear(true));
    document.body.append(botonActivar);
  }
  function ocultarActivar() {
    if (botonActivar) botonActivar.remove();
    botonActivar = null;
  }

  // Reproducir y pausar dentro de un gesto del usuario "desbloquea" los audios para después.
  function desbloquear(reproducirUno) {
    if (!desbloqueado) {
      desbloqueado = true;
      audios.forEach((a) => {
        const p = a.play();
        if (p && p.then) p.then(() => { a.pause(); a.currentTime = 0; }).catch(() => {});
      });
    }
    ocultarActivar();
    if (reproducirUno) maullar(true);
  }

  // ---------- Reproducir un maullido ----------
  function elegirAudio() {
    return audios[Math.floor(Math.random() * audios.length)];
  }

  function maullar(forzar = false) {
    if (!activo || !audios.length) return;
    if (!forzar && !desbloqueado) return;
    const ahora = Date.now();
    if (!forzar && ahora - ultimo < ESPERA_MS) return;
    const video = document.querySelector("#bienvenida video");
    if (!forzar && video && !video.paused) return;
    ultimo = ahora;
    const audio = elegirAudio();
    audio.currentTime = 0;
    const p = audio.play();
    if (p && p.catch) p.catch(() => {});
  }

  // ---------- Cambio de página ----------
  // Al hacer clic en un enlace a otra página del sitio se deja una marca; la página
  // siguiente la lee al cargar y suena un maullido.
  function esEnlaceInterno(enlace) {
    try {
      const destino = new URL(enlace.href, location.href);
      if (destino.origin !== location.origin) return false;
      if (enlace.target && enlace.target !== "_self") return false;
      if (enlace.hasAttribute("download")) return false;
      if (destino.pathname === location.pathname && destino.hash) return false; // ancla en la misma página
      return destino.href !== location.href;
    } catch (error) {
      return false;
    }
  }

  function guardarLlegada() {
    try {
      sessionStorage.setItem(CLAVE_LLEGADA, String(Date.now()));
    } catch (error) {
      // Sin sessionStorage no se puede sonar al llegar a otra página.
    }
  }

  function leerLlegada() {
    try {
      const marca = Number(sessionStorage.getItem(CLAVE_LLEGADA) || 0);
      sessionStorage.removeItem(CLAVE_LLEGADA);
      return marca > 0 && Date.now() - marca < VIGENCIA_LLEGADA_MS;
    } catch (error) {
      return false;
    }
  }

  // Al llegar a la página: intenta sonar sin esperar un toque. Si el navegador lo bloquea,
  // queda el botón y el maullido suena en el primer toque.
  function maullarAlLlegar() {
    const audio = elegirAudio();
    audio.currentTime = 0;
    const p = audio.play();
    if (p && p.then) {
      p.then(() => {
        desbloqueado = true;
        ocultarActivar();
      }).catch(() => {
        pendienteAlTocar = true;
        mostrarActivar();
      });
    }
  }

  // Primer toque en cualquier parte de la página: desbloquea el sonido.
  const alTocar = (e) => {
    if (e.target.closest && e.target.closest("#activar-maullidos")) return; // lo maneja el botón
    desbloquear(false);
    if (pendienteAlTocar) {
      pendienteAlTocar = false;
      maullar(true);
    }
  };
  ["pointerdown", "keydown", "touchstart"].forEach((evento) =>
    document.addEventListener(evento, alTocar, { passive: true }),
  );

  // Al volver a la pestaña del navegador.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") maullar();
  });

  // Clic en pestañas del sitio, en enlaces a otras páginas y en el botón de sonido.
  document.addEventListener("click", (e) => {
    const pestana = e.target.closest('[role="tab"], [data-tab]');
    if (pestana) {
      maullar();
      return;
    }
    const enlace = e.target.closest && e.target.closest("a[href]");
    if (enlace && activo && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && esEnlaceInterno(enlace)) {
      guardarLlegada();
      return;
    }
    if (!e.target.closest("#toggle-sonido")) return;
    activo = !activo;
    try {
      localStorage.setItem(CLAVE, activo ? "on" : "off");
    } catch (error) {
      // Sin almacenamiento, la preferencia dura solo mientras la página esté abierta.
    }
    pintarBoton();
  });

  function pintarBoton() {
    const b = document.getElementById("toggle-sonido");
    if (!b) return;
    b.textContent = activo ? "🔊 Maullidos: activados" : "🔇 Maullidos: apagados";
    b.setAttribute("aria-pressed", String(activo));
  }

  pintarBoton();
  if (activo && leerLlegada()) {
    maullarAlLlegar();
  } else {
    mostrarActivar();
  }
})();
