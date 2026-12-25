'use strict';
// Interfejs: HUD (gwiazdki, przyjaciele, serduszka, czas), podpowiedzi, komunikaty, menu, pauza i wyniki.
G.ui = (() => {
  const $ = (id) => document.getElementById(id);
  const HEART = '<path class="h" d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.6 4.5c2.2 0 3.6 1.3 5.4 3.3 1.8-2 3.2-3.3 5.4-3.3 3.6 0 5.7 3.8 4.2 7.2C19.5 16.4 12 21 12 21z"/><path class="shine" d="M6.3 7.3c-1.2.3-1.9 1.4-1.8 2.5.1.6.8.7 1 .1.3-.8.8-1.3 1.4-1.5.6-.2.4-1.2-.6-1.1z"/>';
  let toastTimer = null, lastHint = null, lastTime = -1;

  function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  function show(id, on) { $(id).classList.toggle('hidden', !on); }

  // Dymki z tekstem to zwykłe elementy strony przypięte do postaci, więc napis jest ostry na każdym poziomie grafiki.
  const says = [], sayAt = new THREE.Vector3();
  let sayBox = null;

  return {
    init(handlers) {
      const click = (id, fn) => $(id).addEventListener('click', () => { G.sfx.init(); G.sfx.play('click'); fn(); });
      click('btn-play', handlers.play);
      click('btn-help', () => show('help', true));
      click('btn-help-close', () => show('help', false));
      click('btn-resume', handlers.resume);
      click('btn-pause-help', () => show('help', true));
      click('btn-restart', handlers.restart);
      click('btn-again', handlers.restart);
      const h = $('hearts');
      h.innerHTML = '';
      for (let i = 0; i < 3; i++) {
        const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        s.setAttribute('viewBox', '0 0 24 24');
        s.innerHTML = HEART;
        s.classList.add('full');
        h.appendChild(s);
      }
      sayBox = document.createElement('div');
      sayBox.id = 'says';
      document.body.appendChild(sayBox);
    },
    say(obj, text, life, up) {
      for (const s of says) if (s.obj === obj) s.age = s.life; // nowa kwestia zastępuje poprzednią tej samej postaci
      const el = document.createElement('div'), b = document.createElement('span');
      el.className = 'say'; b.textContent = text; el.appendChild(b); sayBox.appendChild(el);
      says.push({ el, obj, up, life, age: 0, half: b.offsetWidth / 2 + 10 });
    },
    // Wywoływane po narysowaniu klatki, gdy znane jest już położenie kamery.
    updateSay(dt, camera) {
      for (let i = says.length - 1; i >= 0; i--) {
        const s = says[i], W = window.innerWidth, H = window.innerHeight;
        s.age += dt;
        if (s.age >= s.life) { s.el.remove(); says.splice(i, 1); continue; }
        if (s.age > s.life - 0.25) s.el.classList.add('out');
        sayAt.copy(s.obj.position); sayAt.y += s.up; sayAt.project(camera);
        const on = sayAt.z < 1 && Math.abs(sayAt.x) < 1.1 && Math.abs(sayAt.y) < 1.3;
        s.el.style.visibility = on ? 'visible' : 'hidden';
        if (on) s.el.style.transform = `translate(${G.u.clamp((sayAt.x + 1) / 2 * W, s.half, W - s.half).toFixed(1)}px, ${Math.max(118, (1 - sayAt.y) / 2 * H).toFixed(1)}px)`;
      }
    },
    // Koniec ładowania: tło znika, a scena pod matowym szkłem wyostrza się (animacja w CSS: #loading.reveal).
    loaded() {
      const l = $('loading');
      l.classList.add('reveal');
      setTimeout(() => l.classList.add('hidden'), 1700);
    },
    // Utrata karty graficznej: again = drugi raz w ciągu minuty, więc nie wczytujemy gry w kółko sami.
    lost(again) {
      $('lost-text').textContent = again ? 'Karta graficzna znowu się rozłączyła. Spróbuj niższej jakości grafiki albo zamknij inne karty z grami.' : 'Karta graficzna na moment się rozłączyła. Wczytuję grę od nowa.';
      $('btn-lost').classList.toggle('hidden', !again);
      $('btn-lost').onclick = () => location.reload();
      show('lost', true);
    },
    hud(on) { show('hud', on); },
    menu(on) { show('menu', on); },
    help(on) { show('help', on); },
    pause(on) { show('pause', on); if (!on) show('help', false); },
    isHelpOpen() { return !$('help').classList.contains('hidden'); },
    // Licznik: duża liczba zebranych i mniejsze „/razem”.
    setStars(n, total, doBump) {
      $('stars-count').innerHTML = `<b>${n}</b><small>/${total}</small>`;
      if (doBump) bump($('hud-stars'));
    },
    // Panel pory dnia: przełącznik cyklu, kafelki pór i napis „Teraz”.
    dayPanel(on) { show('daypanel', on); if (on) this.syncDay(); },
    isDayOpen() { return !$('daypanel').classList.contains('hidden'); },
    syncDay() {
      const D = G.daytime;
      $('day-cycle').setAttribute('aria-checked', D.cycle ? 'true' : 'false');
      $('day-now').textContent = D.name;
      const active = D.PRESETS.find((p) => p.name === D.name);
      document.querySelectorAll('.day-tile:not(.gfx-tile)').forEach((b) => b.classList.toggle('on', !!active && b.dataset.id === active.id));
    },
    // Panel jakości grafiki: zaznaczony wybrany poziom i plakietka przy poleconym.
    gfxPanel(on) { show('gfxpanel', on); },
    isGfxOpen() { return !$('gfxpanel').classList.contains('hidden'); },
    syncGfx(level, rec, recName) {
      document.querySelectorAll('.gfx-tile').forEach((b) => {
        b.classList.toggle('on', b.dataset.id === level);
        b.classList.toggle('is-rec', b.dataset.id === rec);
      });
      $('gfx-rec').textContent = recName;
    },
    setGolds(n, total, doBump) {
      $('golds-count').innerHTML = `<b>${n}</b><small>/${total}</small>`;
      if (doBump) bump($('hud-golds'));
    },
    intro(on) {
      const el = $('intro');
      if (on) { el.classList.remove('hidden', 'out'); }
      else { el.classList.add('out'); setTimeout(() => el.classList.add('hidden'), 600); }
    },
    // Ikonki przyjaciół w HUD: szare, dopóki ich nie odnajdziesz.
    setupFriends(friends) {
      const box = $('hud-friends');
      box.innerHTML = '';

      friends.forEach((f) => {
        const [fur, ear, inner, mask] = G.COATS[f.look.coat].ui, nose = `#${new THREE.Color(G.COATS[f.look.coat].nose).getHexString()}`;
        const el = document.createElement('div');
        el.className = 'fbunny';
        el.title = f.name;
        el.innerHTML = `<svg viewBox="0 0 24 24"><g transform="rotate(-14 8.6 8)"><ellipse cx="8.3" cy="6.4" rx="2.7" ry="4.7" fill="${ear}"/><ellipse cx="8.5" cy="6.9" rx="1.3" ry="3.3" fill="${inner}"/></g>
          <g transform="rotate(14 15.4 8)"><ellipse cx="15.7" cy="6.4" rx="2.7" ry="4.7" fill="${ear}"/><ellipse cx="15.5" cy="6.9" rx="1.3" ry="3.3" fill="${inner}"/></g>
          <ellipse cx="12" cy="15.2" rx="8" ry="7" fill="${fur}"/><ellipse cx="12" cy="17" rx="3.4" ry="3.7" fill="${mask}" opacity="0.75"/>
          <circle cx="7.7" cy="14.2" r="1.35" fill="#231d26"/><circle cx="16.3" cy="14.2" r="1.35" fill="#231d26"/><circle cx="8.1" cy="13.7" r="0.45" fill="#fff"/><circle cx="16.7" cy="13.7" r="0.45" fill="#fff"/>
          <ellipse cx="12" cy="16.1" rx="1.35" ry="0.85" fill="${nose}"/><path d="M12 16.9v0.9M10.7 18.3q0.7 0.6 1.3-0.4q0.6 1 1.3 0.4" stroke="#231d26" stroke-width="0.6" fill="none" stroke-linecap="round"/></svg>`;
        f.hudEl = el;
        box.appendChild(el);
      });
    },
    friendFound(f) {
      if (!f.hudEl) return;
      f.hudEl.classList.add('found');
      bump($('hud-friends'));
    },
    // Gwiazdka „leci” z miejsca zebrania do licznika w rogu.
    flyStar(x, y, done) {
      const target = $('hud-stars').querySelector('.ico').getBoundingClientRect();
      const el = document.createElement('div');
      el.className = 'fly-star';
      el.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';
      el.style.transform = `translate(${x - 22}px, ${y - 22}px) scale(1.25)`;
      document.body.appendChild(el);
      let finished = false;
      const finish = () => { if (finished) return; finished = true; el.remove(); done(); };
      el.getBoundingClientRect();
      setTimeout(() => {
        el.style.transform = `translate(${target.left + target.width / 2 - 22}px, ${target.top + target.height / 2 - 22}px) scale(0.7) rotate(200deg)`;
      }, 16);
      el.addEventListener('transitionend', finish);
      setTimeout(finish, 800);
    },
    setHearts(n, lost) {
      [...$('hearts').children].forEach((s, i) => {
        s.classList.toggle('full', i < n);
        s.classList.toggle('empty', i >= n);
        if (lost && i === n) { s.classList.remove('lost'); void s.getBoundingClientRect(); s.classList.add('lost'); }
      });
    },
    setTime(sec) {
      const s = Math.floor(sec);
      if (s === lastTime) return;
      lastTime = s;
      $('timer').textContent = G.u.formatTime(s);
    },
    hint(html) {
      if (html === lastHint) return;
      lastHint = html;
      const el = $('hint');
      if (html) { el.innerHTML = html; el.classList.add('show'); } else el.classList.remove('show');
    },
    toast(text, ms = 2400, pink = false) {
      const el = $('toast');
      el.textContent = text;
      el.classList.toggle('pink', pink);
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), ms);
    },
    results(r) {
      this.hint(null);
      $('rv1').textContent = `${r.stars}/${r.starsTotal}`;
      $('rv2').textContent = `${r.friends}/${r.friendsTotal}`;
      $('rtarget').textContent = G.u.formatTime(r.target);
      $('rv3').textContent = G.u.formatTime(r.time);
      const ok = [r.stars >= r.starsTotal, r.friends >= r.friendsTotal, r.time <= r.target];
      ok.forEach((v, i) => $(`rc${i + 1}`).classList.toggle('ok', v));
      $('rv4').textContent = `${r.golds}/${r.goldsTotal}`;
      $('rc4').classList.toggle('ok', r.golds >= r.goldsTotal);
      ['rs1', 'rs2', 'rs3'].forEach((id) => $(id).classList.remove('on'));
      show('results', true);
      let shown = 0;
      ok.forEach((v, i) => {
        if (!v) return;
        const order = shown++;
        setTimeout(() => { $(`rs${order + 1}`).classList.add('on'); G.sfx.play('resultStar', order); }, 500 + order * 450);
      });
    },
  };
})();
