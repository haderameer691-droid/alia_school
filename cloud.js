(function () {
  "use strict";

  function hideSplashAndGate() {
    const gate = document.getElementById("gate");
    if (gate) {
      gate.hidden = true;
      gate.innerHTML = "";
      gate.dataset.kind = "";
    }
    document.documentElement.classList.remove("locked");

    const splash = document.getElementById("splash");
    if (splash) {
      splash.classList.add("out");
      setTimeout(() => splash.remove(), 300);
    }
  }

  window.JadwaliCloud = {
    get ready() { return false; },
    get user() { return null; },
    idToken: async () => "",
    appCheckToken: async () => "",
    get isAdmin() { return true; },
    get cfgReady() { return true; },
    get vipOn() { return false; },
    isVip: () => true,
    vipUntil: () => Date.now() + 315360000000,
    locked: () => false,
    freeGens: () => 50,
    freeRegens: () => 50,
    usage: () => ({ gens: 0, regens: 0, schools: [], lastAdd: 0 }),
    noteGen: async () => {},
    noteSchool: async () => {},
    maxSchools: () => 20,
    shiftsLocked: () => false,
    profile: () => null,
    banners: () => [],
    waName: "",
    waIcon: "",
    waLink: () => "#",
    queueSave: () => {},
    flush: async () => {},
    signOut: async () => {},
    reportErrors: async () => {}
  };

  function startLocalApp() {
    if (window.JadwaliApp && typeof window.JadwaliApp.boot === "function") {
      window.JadwaliApp.boot("local", null);
      hideSplashAndGate();
      if (typeof window.JadwaliApp.show === "function") {
        window.JadwaliApp.show();
      }
    } else {
      console.error("JadwaliApp غير متوفر — تأكد من تحميل app.js");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startLocalApp);
  } else {
    startLocalApp();
  }
})();
