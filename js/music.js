/* ===== बैकग्राउंड संगीत + बिना रुके पेज बदलना =====
 1) संगीत : audio/karpur_gauram.mp3 तब चलता है जब मुख्य पृष्ठ का इंट्रो वीडियो स्क्रीन पर नहीं होता
    (वीडियो स्क्रीन से बाहर जाते ही शुरू, वीडियो वापस दिखते ही धीरे से बंद)। दूसरे पेजों पर लगातार चलता है।
 2) पेज बदलते समय पूरा पेज दोबारा लोड नहीं होता, सिर्फ़ अंदर का हिस्सा बदलता है, इसलिए संगीत बीच में नहीं रुकता।
    (अगर साइट सीधे फ़ाइल की तरह खोली गई हो, तो पुराने ढंग से पेज खुलता है और संगीत वहीं से आगे बढ़ता है।)
 गाने जोड़ने / हटाने / उनकी आवाज़ बदलने के लिए नीचे TRACKS सूची बदलिए। */
(function () {
  "use strict";
  /* ============ यहाँ बदलें ============
     हर गाने की आवाज़ vol में लिखिए : 0 = बिल्कुल शांत, 0.1 = बहुत धीमी, 0.5 = आधी, 1 = पूरी।
     गाने ऊपर से नीचे क्रम में चलते हैं, आख़िरी के बाद फिर पहला। */
  var TRACKS = [
    { src: "audio/karpur_gauram.mp3", vol: 0.2 }   /* कर्पूरगौरं करुणावतारं · धीमी आवाज़ */
  ];
  var FADE = 700; /* आवाज़ धीरे-धीरे बढ़ने/घटने का समय (मिलीसेकंड) */
  /* ==================================== */

  function get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }

  var a = new Audio();
  var idx = 0;
  function cur() { return TRACKS[idx]; }
  a.loop = TRACKS.length === 1; a.preload = "auto"; a.volume = 0;

  var userOff = get("bgm.off") === "1";
  var videoOn = !!document.getElementById("hv");
  var unlocked = false, blocked = false, tapUnlocked = false, vio = null, fadeT = 0;

  /* ---- पूरा पेज दोबारा खुलने पर संगीत वहीं से आगे ---- */
  var st = null;
  try { st = JSON.parse(get("bgm.pos") || "null"); } catch (e) {}
  if (st && typeof st.i === "number" && TRACKS[st.i]) idx = st.i;
  a.src = cur().src;
  a.addEventListener("loadedmetadata", function () {
    if (st && isFinite(a.duration) && a.duration > 0) {
      var t = st.t + (st.p ? (Date.now() - st.at) / 1000 : 0);
      try { a.currentTime = t % a.duration; } catch (e) {}
      st = null;
    }
  });
  function save() {
    if (a.currentTime > 0) set("bgm.pos", JSON.stringify({ i: idx, t: a.currentTime, at: Date.now(), p: a.paused ? 0 : 1 }));
  }
  setInterval(save, 500);
  addEventListener("pagehide", save);

  /* ---- आवाज़ धीरे-धीरे बढ़ाना / घटाना ---- */
  function fadeTo(v, done) {
    clearInterval(fadeT);
    var from = a.volume, t0 = Date.now();
    fadeT = setInterval(function () {
      var k = Math.min(1, (Date.now() - t0) / FADE);
      a.volume = Math.max(0, Math.min(1, from + (v - from) * k));
      if (k >= 1) { clearInterval(fadeT); if (done) done(); }
    }, 40);
  }

  function want() { return !userOff && !videoOn; }

  function start() {
    if (!a.paused) { fadeTo(cur().vol); return; }
    if (blocked) return; /* ब्राउज़र ने रोका है, पहली टच/क्लिक पर unlock() शुरू करेगा */
    a.muted = false;
    var p = a.play();
    if (p && p.then) {
      p.then(function () { unlocked = true; blocked = false; disarm(); fadeTo(cur().vol); ui(); },
             function () { blocked = true; ui(); });
    } else { unlocked = true; fadeTo(cur().vol); }
  }
  function stop() {
    fadeTo(0, function () { if (!want()) a.pause(); ui(); });
  }
  function sync() { if (want()) start(); else stop(); ui(); }

  /* ---- ब्राउज़र की "पहले टच/क्लिक" वाली रोक हटाना ---- */
  var evs = ["pointerup", "touchend", "keydown", "click"];
  function arm() { evs.forEach(function (e) { document.addEventListener(e, unlock, true); }); }
  function disarm() { evs.forEach(function (e) { document.removeEventListener(e, unlock, true); }); }
  function unlock(ev) {
    if (unlocked) return;
    if (ev && ev.target && ev.target.closest && ev.target.closest("#bgm") && blocked && want()) {
      tapUnlocked = true; setTimeout(function () { tapUnlocked = false; }, 800);
    }
    a.muted = false; a.volume = 0;
    var p = a.play();
    function ok() {
      unlocked = true; blocked = false; disarm();
      if (want()) fadeTo(cur().vol); else a.pause();
      ui();
    }
    if (p && p.then) p.then(ok, function () {}); else ok();
  }
  arm();

  /* ---- एक गाना ख़त्म होने पर अगला ---- */
  a.addEventListener("ended", function () {
    idx = (idx + 1) % TRACKS.length; st = null;
    a.src = cur().src; a.volume = 0;
    var p = a.play();
    if (p && p.catch) p.catch(function () {});
    fadeTo(cur().vol);
  });

  /* ---- संगीत बटन ---- */
  var btn = document.createElement("button");
  btn.id = "bgm"; btn.type = "button"; btn.className = "bgm";
  btn.innerHTML = '<span class="i">🎵</span><span class="l">संगीत चालू करें</span>';
  document.body.appendChild(btn);
  btn.addEventListener("click", function () {
    if (tapUnlocked) { tapUnlocked = false; return; } /* यही टच संगीत को अनलॉक कर चुका है */
    userOff = !userOff; set("bgm.off", userOff ? "1" : "0"); sync();
  });
  function ui() {
    var wait = blocked && want(), ic = btn.firstChild;
    btn.className = "bgm" + (wait ? " wait" : "") + (userOff ? " off" : "") + (!userOff && videoOn ? " idle" : "");
    ic.textContent = userOff || wait ? "🔇" : (a.paused || a.volume === 0 && videoOn ? "🎵" : "🔊");
    var t = userOff ? "संगीत चालू करें" : "संगीत बंद करें";
    btn.setAttribute("aria-label", t); btn.title = t;
  }
  a.addEventListener("play", ui); a.addEventListener("pause", ui);
  a.addEventListener("error", function () { btn.hidden = true; });

  /* ---- इंट्रो वीडियो स्क्रीन पर है या नहीं ---- */
  function bindVideo() {
    var v = document.getElementById("hv");
    if (vio) { vio.disconnect(); vio = null; }
    if (!v) { videoOn = false; sync(); return; }
    videoOn = true; /* जब तक दिखने की जाँच न हो, वीडियो को स्क्रीन पर मानो */
    if (!window.IntersectionObserver) { sync(); return; }
    vio = new IntersectionObserver(function (es) {
      var on = es[es.length - 1].isIntersecting;
      if (on !== videoOn) { videoOn = on; sync(); }
    }, { threshold: 0.25 });
    vio.observe(v); sync();
  }

  /* ---- बिना रीलोड पेज बदलना ---- */
  var busy = false;
  function loadScripts(doc) {
    var p = Promise.resolve();
    [].slice.call(doc.querySelectorAll("script[src]")).forEach(function (s) {
      var src = s.getAttribute("src");
      if (document.querySelector('script[src="' + src + '"]')) return;
      p = p.then(function () {
        return new Promise(function (res, rej) {
          var n = document.createElement("script");
          n.src = src; n.onload = res; n.onerror = rej; document.body.appendChild(n);
        });
      });
    });
    return p;
  }
  function go(url, push) {
    busy = true;
    document.body.classList.add("out");
    var wait = new Promise(function (r) { setTimeout(r, 280); });
    fetch(url, { credentials: "same-origin" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, "text/html");
        if (!doc.querySelector("main") || !doc.querySelector("footer")) throw new Error("shape");
        return Promise.all([wait, loadScripts(doc)]).then(function () { return doc; });
      })
      .then(function (doc) {
        document.title = doc.title;
        var nd = doc.querySelector("meta[name=description]"), od = document.querySelector("meta[name=description]");
        if (nd && od) od.setAttribute("content", nd.getAttribute("content"));
        document.body.dataset.p = doc.body.dataset.p;
        document.querySelector("main").innerHTML = doc.querySelector("main").innerHTML;
        document.querySelector("footer").innerHTML = doc.querySelector("footer").innerHTML;
        if (push) history.pushState({}, "", url);
        window.scrollTo(0, 0);
        initPage(); bindVideo();
        requestAnimationFrame(function () { document.body.classList.remove("out"); });
        busy = false;
      })
      .catch(function () { location.href = url; });
  }
  document.addEventListener("click", function (e) {
    var a2 = e.target.closest && e.target.closest("a[href$='.html']");
    if (!a2 || a2.target || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var u; try { u = new URL(a2.href, location.href); } catch (x) { return; }
    if (location.protocol === "file:" || u.origin !== location.origin) return; /* पुराना तरीका main.js संभालेगा */
    e.preventDefault(); e.stopPropagation();
    if (busy) return;
    if (u.pathname === location.pathname) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    go(u.href, true);
  }, true);
  addEventListener("popstate", function () { if (location.protocol !== "file:") go(location.href, false); });

  bindVideo();
})();