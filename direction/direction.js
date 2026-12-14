// Evydent Direction — site séparé /direction : contrôle des plans de traitement et de la facturation des dentistes.
// Même look, mêmes comptes et même base (Supabase) qu'Evydent, mais AUCUN lien avec le code ou les tables du stock :
// tout le module tient dans le dossier direction/ et dans les tables direction_* (migration 038).
// Pour en faire un outil à part (nouveau dépôt + nouveau site Netlify) : voir direction/LISEZMOI.md.
// Le fichier a trois parties :
//  1. SOCLE : copies exactes des outils d'Evydent (js/app.js), comme dans compta/compta.js.
//  2. MODULE « Direction » (préfixe dr : S.dr, vDr…(), drAction(d), data-dr…, classes .dr-…).
//  3. DÉMARRAGE du site séparé (connexion, menu, rendu, clics).
(function () {
  'use strict';
  var C = window.CONFIG, sb = window.supabase.createClient(C.url, C.key);
  var DR_VERSION = '1.2.0';
  var S = { session: null, me: null, tab: 'drsaisie', dr: null, lid: null, err: '', lbusy: false };

  // =====================================================================
  // 1. SOCLE — copies de js/app.js (même code, mêmes noms)
  // =====================================================================
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nb(x) { return Math.round((+x || 0) * 100) / 100; }
  function fr(x) { var v = nb(x); return String(v).replace('.', ','); }
  function eur(x) { return (+x || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }); }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  var tt;
  function toast(m) { var t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('on'); }, 3200); }
  // Fenêtres de l'appli (remplacent confirm / prompt du navigateur). texte : \n = retour à la ligne, « • » = puce.
  function fenetre(o) {
    return new Promise(function (res) {
      var prec = document.activeElement, bg = document.createElement('div'), S2 = o.saisie;
      var corps = String(o.texte || '').split(/\n\n+/).filter(Boolean).map(function (b) {
        var l = b.split('\n'), h = '', ul = [];
        var vide = function () { if (ul.length) { h += '<ul>' + ul.join('') + '</ul>'; ul = []; } };
        l.forEach(function (x) { if (/^[•…]/.test(x)) ul.push('<li>' + esc(x.replace(/^•\s*/, '')) + '</li>'); else { vide(); h += '<p>' + esc(x) + '</p>'; } });
        vide(); return h;
      }).join('');
      bg.className = 'dlg-bg';
      bg.innerHTML = '<div class="dlg' + (o.danger ? ' danger' : '') + (o.large ? ' large' : '') + '" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t"><h2 id="dlg-t">' + esc(o.titre) + '</h2>' + corps
        + (o.choix ? '<div class="dlg-ch' + (o.grille ? ' gr' : '') + '" role="radiogroup">' + o.choix.map(function (c, i) { return '<label class="dlg-c' + (c.off ? ' off' : '') + (c.coul ? ' coul' : '') + '"' + (c.coul ? ' style="--c:' + c.coul + '"' : '') + '>' + (c.coul ? '<i class="dlg-pas" aria-hidden="true"></i>' : '') + '<input type="radio" name="dlgch" value="' + i + '"' + (c.on && !c.off ? ' checked' : '') + (c.off ? ' disabled' : '') + '><span><b>' + esc(c.t) + '</b><small>' + esc(c.s || '') + '</small>' + (c.date ? '<input type="date" class="dlg-d" data-dlgd="' + i + '" min="' + (c.min || '') + '" value="' + esc(c.date === true ? '' : c.date) + '" aria-label="' + esc(c.t) + '">' : '') + '</span></label>'; }).join('') + '</div>' : '')
        + (o.html || '')
        + (S2 ? '<label class="dlg-l">' + esc(S2.label || '') + '<input id="dlg-in"' + (S2.type === 'nombre' ? ' inputmode="decimal"' : '') + ' autocomplete="off" value="' + esc(S2.valeur || '') + '"' + (S2.attendu ? ' placeholder="' + esc(S2.attendu) + '"' : '') + '></label>' : '')
        + (o.boutons ? '<div class="dlg-b dlg-bs">' + o.boutons.map(function (b, i) { return '<button type="button" class="btn ' + (b.cls || 'l') + '" data-dlgb="' + i + '">' + esc(b.t) + '</button>'; }).join('') + '</div>' : '')
        + (o.boutons && o.sansOk ? '' : '<div class="dlg-b">' + (o.seul ? '' : '<button type="button" class="btn l" data-dlg="0">' + esc(o.non || 'Annuler') + '</button>') + '<button type="button" class="btn' + (o.danger ? ' ko' : '') + '" data-dlg="1">' + esc(o.ok || 'Confirmer') + '</button></div>') + '</div>';
      document.body.appendChild(bg);
      var inp = bg.querySelector('#dlg-in'), bok = bg.querySelector('[data-dlg="1"]') || bg.querySelector('[data-dlgb]');
      var verif = function () { if (S2 && S2.attendu) bok.disabled = norm(inp.value.trim()) !== norm(String(S2.attendu).trim()); };
      var fin = function (v) { document.removeEventListener('keydown', cle, true); bg.remove(); if (prec && prec.focus) try { prec.focus(); } catch (e) {} res(v); };
      var oui = function () {
        if (bok.disabled) return;
        if (o.lire) { var ex = o.lire(bg); if (ex === false) return; }
        if (o.choix) { var rr = bg.querySelector('input[name="dlgch"]:checked'); if (!rr) return; var ci = +rr.value, cc = o.choix[ci]; if (cc.date) { var dv = bg.querySelector('[data-dlgd="' + ci + '"]').value; if (!dv) { bg.querySelector('[data-dlgd="' + ci + '"]').focus(); return; } fin({ i: ci, v: cc.v, date: dv, texte: inp ? inp.value : null, extra: ex }); } else fin({ i: ci, v: cc.v, texte: inp ? inp.value : null, extra: ex }); return; }
        fin(S2 ? inp.value : true);
      };
      var non = function () { fin(S2 || o.choix ? null : false); };
      bg.addEventListener('focusin', function (e) { var dd = e.target.closest && e.target.closest('[data-dlgd]'); if (dd) { var rr = bg.querySelector('input[name="dlgch"][value="' + dd.dataset.dlgd + '"]'); if (rr) rr.checked = true; } });
      var cle = function (e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); non(); }
        else if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); e.stopPropagation(); oui(); }
        else if (e.key === 'Tab') { var f = [].slice.call(bg.querySelectorAll('input,button:not([disabled])')), i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
      };
      document.addEventListener('keydown', cle, true);
      bg.addEventListener('click', function (e) {
        e.stopPropagation();
        var bb = e.target.closest('[data-dlgb]'); if (bb) { fin({ bouton: o.boutons[+bb.dataset.dlgb].v }); return; }
        var b = e.target.closest('[data-dlg]'); if (b) { if (b.dataset.dlg === '1') oui(); else non(); return; }
        if (e.target === bg && !o.danger) non();
      });
      if (o.choix && o.onChoix) bg.addEventListener('change', function (e) { if (e.target.name === 'dlgch') o.onChoix(o.choix[+e.target.value], bg); });
      if (inp && !o.choix) { inp.addEventListener('input', verif); verif(); inp.focus(); if (!S2.attendu) inp.select(); } else if (o.choix && bg.querySelector('input[name="dlgch"]:checked')) bg.querySelector('input[name="dlgch"]:checked').focus(); else (o.danger ? bg.querySelector('[data-dlg="0"]') || bok : bok).focus();
    });
  }
  function demander(titre, texte, ok, danger) { return fenetre({ titre: titre, texte: texte, ok: ok, danger: danger }); }
  function saisir(titre, texte, o) { return fenetre(Object.assign({ titre: titre, texte: texte, saisie: o }, { ok: o.ok, danger: o.danger })); }
  function msgErr(e) {
    var m = (e && (e.message || e.error_description)) || String(e);
    if (/Invalid login credentials/i.test(m)) return 'Identifiant ou mot de passe incorrect.';
    if (/banned/i.test(m)) return 'Ce compte est désactivé. Voyez la référente ou la responsable.';
    if (/row-level security|permission denied/i.test(m)) return 'Action non autorisée pour votre compte.';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Pas de connexion internet. Réessayez.';
    return m;
  }
  function emailDe(id) { id = String(id || '').trim(); return id.indexOf('@') >= 0 ? id.toLowerCase() : norm(id).replace(/\s+/g, '') + '@' + C.domaine; }
  var SVGI = {
    calendrier: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M7.5 14h.01M12 14h.01M16.5 14h.01M7.5 17.5h.01M12 17.5h.01" stroke-width="2.6"/>',
    grille: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
    carte: '<path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM10.5 10.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM5 16c.6-1.6 2-2.4 3.5-2.4s2.9.8 3.5 2.4M14.5 9.5h4.5M14.5 13h3"/>',
    cle: '<path d="M12 11a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0zM12 11h9M18 11v3M21 11v2.5"/>',
    couches: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>',
    wifi: '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M12 19h.01"/>',
    cloche: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
    quipointe: '<path d="M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM3 20c0-3.5 3-6 8-6 1.2 0 2.3.1 3.2.4M15.5 18l2 2 4-4.5"/>',
    fiole: '<path d="M9 3h6M10 3v6l-5.5 9.5A1.6 1.6 0 0 0 5.9 21h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3M7.5 15h9"/>',
    sauve: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4 19h16"/>',
    transfert: '<path d="M4 8h13M13.5 4.5L17 8l-3.5 3.5M20 16H7M10.5 12.5L7 16l3.5 3.5"/>',
    diplome: '<path d="M2 9.5L12 5l10 4.5-10 4.5z"/><path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5"/><path d="M22 9.5V15"/>',
    trombone: '<path d="M21 12.5l-8.5 8.5a5 5 0 01-7-7L14 5.5a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3L15 8"/>',
    etoile: '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8zM18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
    app: '<path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2"/>',
    scan: '<path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M7 8v8M10 8v8M13 8v8M16.5 8v8"/>',
    lampe: '<path d="M8 2h8l-1 6H9zM9 8v12a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1V8M12 12v3"/>',
    panne: '<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    valise: '<rect x="5" y="7" width="14" height="12" rx="2"/><path d="M9.5 7V4.5h5V7M9.5 10.5v5M14.5 10.5v5M8 19v1.5M16 19v1.5"/>',
    rotatif: '<rect x="2.5" y="5.5" width="5" height="5" rx="1.6"/><path d="M5 10.5V15M7.5 7.2L19.8 6a1.7 1.7 0 0 1 1.7 1.7v3.6a1.7 1.7 0 0 1-1.7 1.7L7.5 9.3M14 7.2v4.6"/>',
    camion: '<path d="M3 7h12v9H3zM15 10h4l2 3v3h-6z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"/><path d="M14 14h2v2h-2zM18 14h2M14 18v2h2M18 18h2v2"/>',
    fauteuil: '<path d="M2.49 5.22L4.89 11.8A1.5 1.5 0 0 0 7.71 10.78L5.31 4.2A1.5 1.5 0 0 0 2.49 5.22zM8.5 14.5L14.5 14.5A1.5 1.5 0 0 0 14.5 11.5L8.5 11.5A1.5 1.5 0 0 0 8.5 14.5zM15.2 16.18L17.56 18.03A1.5 1.5 0 0 0 19.41 15.67L17.04 13.82A1.5 1.5 0 0 0 15.2 16.18zM11.5 14.5v4.5M8 20.5h7"/>',
    bas: '<path d="M6 9l6 6 6-6"/>',
    haut: '<path d="M6 15l6-6 6 6"/>',
    graph: '<path d="M4 20h16"/><path d="M7 16v-5M12 16V6M17 16v-8"/>',
    crayon: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    poubelle: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    sortie: '<path d="M3 13h5l1 3h6l1-3h5v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M12 3v9M8 7l4-4 4 4"/>',
    inventaire: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12l2 2 4-4M9 17h6"/>',
    retour: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    maison: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    histo: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    aide: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17.5v.01"/>',
    moi: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    refaire: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
    imprimer: '<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z"/>',
    plein: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    telecharger: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    code: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    tel: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
    changer: '<path d="M16 3l4 4-4 4M20 7H9M8 21l-4-4 4-4M4 17h11"/>',
    suiv: '<path d="M9 6l6 6-6 6"/>', prec: '<path d="M15 6l-6 6 6 6"/>',
    ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    cabinet: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/>',
    boite: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    attente: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 1.5"/>',
    loupe: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    croix: '<path d="M6 6l12 12M18 6L6 18"/>',
    cadenas: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
    reglage: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68 1.65 1.65 0 0 0 10 3.17V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    agenda: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7 14h3M14 14h3M7 17.5h3"/>',
    equipe: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2.2.6 3.5 2.4 3.5 5.2"/>',
    dent: '<path d="M7.5 3.5c-2.5 0-4 2-4 4.5 0 3 1.2 4.5 1.8 7.5.5 2.5 1 5 2.4 5 1.6 0 1.6-4.5 4.3-4.5s2.7 4.5 4.3 4.5c1.4 0 1.9-2.5 2.4-5 .6-3 1.8-4.5 1.8-7.5 0-2.5-1.5-4.5-4-4.5-1.8 0-2.8 1-4.5 1s-2.7-1-4.5-1z"/>',
    fleche: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    invok: '<rect x="6" y="4" width="12" height="16" rx="2"/><path d="M9 12l2 2 4-4"/>',
    panier: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11L21 7H6.2"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    etiquette: '<path d="M20 12l-8 8-9-9V3h8z"/><path d="M7.5 7.5h.01"/>',
    camion: '<path d="M1 6h13v10H1zM14 10h4l3 3v3h-7"/><circle cx="5.5" cy="17.5" r="1.5"/><circle cx="17.5" cy="17.5" r="1.5"/>'
  };
  function ico(n, sz, ep) { return '<svg class="ic" width="' + (sz || 24) + '" height="' + (sz || 24) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (ep || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SVGI[n] + '</svg>'; }
  function hdA(o) {
    return '<header class="a-hd' + (o.fixe ? ' fixe' : '') + (o.cls ? ' ' + o.cls : '') + '">'
      + (o.t ? '<div class="a-hd-row">' + (o.back ? '<button class="a-back" ' + o.back[0] + '>' + ico('prec', 22, 2.4) + o.back[1] + '</button>' : '<span></span>') + '<h1>' + o.t + '</h1>' + (o.cab || '<span></span>') + '</div>' : '')
      + (o.extra || '') + '</header>';
  }
  function pl(n, mot) { return mot + (Math.abs(n) > 1 ? 's' : ''); }
  // o = { at: 'data-tab="x"', ic, te (eq pl pt cg st ap mo oc warn ok ko), lettre, t, s, sw (warn ok ko), droite, ton, gros, chev }
  function tlL(o) {
    var g = o.lettre ? '<span class="tl-av" aria-hidden="true">' + esc(o.lettre) + '</span>' : o.ic ? '<span class="tl-i te-' + (o.te || 'eq') + '">' + ico(o.ic, 22, 2) + '</span>' : '';
    var tag = o.at ? 'button' : 'div';
    return '<' + tag + ' class="tl-l' + (o.cls ? ' ' + o.cls : '') + '"' + (o.at ? ' ' + o.at : '') + '>' + g + '<span class="tl-n"><b>' + o.t + '</b>' + (o.s ? '<span' + (o.sw ? ' class="' + o.sw + '"' : '') + '>' + o.s + '</span>' : '') + '</span>'
      + (o.droite != null && o.droite !== '' ? '<span class="tl-d' + (o.gros ? ' gros' : '') + (o.ton ? ' ' + o.ton : '') + '">' + o.droite + '</span>' : '')
      + (o.at && o.chev !== false ? '<span class="tl-ch">' + ico('suiv', 16, 2.6) + '</span>' : '') + '</' + tag + '>';
  }
  function tlListe(l) { l = l.filter(Boolean); return l.length ? '<div class="tl-liste">' + l.map(function (o) { return typeof o === 'string' ? o : tlL(o); }).join('') + '</div>' : ''; }
  function tlSec(t) { return '<h2 class="tl-sec">' + t + '</h2>'; }
  function tlAl(at, ic, ton, t, s) { return '<button class="tl-al ' + (ton || 'warn') + '" ' + at + '>' + ico(ic, 20, 2) + '<span><b>' + t + '</b>' + (s ? '<span>' + s + '</span>' : '') + '</span>' + ico('suiv', 16, 2.6) + '</button>'; }
  function tlStat(items) { return '<div class="tl-stat" style="grid-template-columns:repeat(' + items.length + ',minmax(0,1fr))">' + items.map(function (i) { return '<div><b' + (i.ton ? ' class="' + i.ton + '"' : '') + '>' + i.v + '</b><span>' + i.t + '</span></div>'; }).join('') + '</div>'; }
  // Téléphone : le plus petit côté de l'écran fait moins de 600 px (quelle que soit l'orientation)
  function telephone() { try { return Math.min(screen.width, screen.height) < 600; } catch (e) { return false; } }
  // Tablette : écran tactile qui n'est pas un téléphone (iPad, tablette Android) : mêmes pages que l'ordinateur, en-têtes plus compacts
  function tablette() { try { return !telephone() && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches; } catch (e) { return false; } }
  // Bandeau de date commun à toutes les pages : flèches et calendrier à gauche, choix de l'affichage à droite, précision en dessous
  function bandeDate(nav, droite, sous) { return '<div class="nd-bande">' + nav + '<span class="grow"></span>' + (droite ? '<span class="nd-dr">' + droite + '</span>' : '') + '</div>' + (sous != null && !(sous === '' && tablette()) ? '<p class="nd-sous">' + (sous || '&nbsp;') + '</p>' : ''); }

  // =====================================================================
  // 2. MODULE « Evydent Direction » (mise à jour 038 de la base) — préfixe dr
  //    Contrôle des plans de traitement et de la facturation des dentistes : saisie dossier par dossier
  //    (commentaire obligatoire qui s'ouvre sous certaines cases), compte rendu par praticien et par date
  //    de contrôle (mail prêt à copier), suivi de la progression, réglages (praticiens, signature, accès).
  //    Patients : 3 premières lettres du nom et du prénom + date de naissance, jamais le nom complet.
  //    Données : tables direction_* seulement (aucun lien avec le stock) ; accès : direction_acces.
  // =====================================================================
  var DR_GROUPES = [['radio', 'Radiographies'], ['docs', 'Documents'], ['soins', 'Plan de traitement et soins'], ['fact', 'Facturation'], ['autre', 'Autre']];
  // c : code enregistré dans la base (ne jamais le changer) · t : libellé · g : groupe · com : commentaire obligatoire
  var DR_POINTS = [
    { c: 'pre', t: 'Radio pré-op manquante', g: 'radio' },
    { c: 'per', t: 'Radio per-op manquante', g: 'radio' },
    { c: 'post', t: 'Radio post-op manquante', g: 'radio' },
    { c: 'devis', t: 'Devis signé absent', g: 'docs' },
    { c: 'consent', t: 'Consentement absent', g: 'docs' },
    { c: 'plan', t: 'Plan de traitement incorrect', g: 'soins', com: true },
    { c: 'obs', t: 'Observations non remplies', g: 'soins' },
    { c: 'bilan', t: 'Consultation sans bilan clinique commenté', g: 'soins' },
    { c: 'surf', t: 'Surfaçages facturés trop régulièrement', g: 'soins' },
    { c: 'adr', t: 'Adressé en externe (traitable en interne)', g: 'soins' },
    { c: 'prov', t: 'Provisoire facturée avant la définitive', g: 'fact' },
    { c: 'fact', t: 'Mauvaise facturation (consultation à tort, acte inclus dans l’acte global)', court: 'Mauvaise facturation', g: 'fact', com: true },
    { c: 'dep', t: 'Dépassement inapproprié', g: 'fact' },
    { c: 'bu', t: 'Build-up facturé en dépassement', g: 'fact' },
    { c: 'fnr', t: 'Acte facturé non réalisé', g: 'fact', com: true },
    { c: 'rnf', t: 'Acte réalisé non facturé', g: 'fact', com: true },
    { c: 'autre', t: 'Autre problème', g: 'autre', com: true }
  ];
  var DR_TABS = ['drsaisie', 'drhist', 'drcr', 'drsuivi', 'drreg'];
  SVGI.drcontrole = '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12l2 2 4-4M9 17h6"/>';
  SVGI.drcr = '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>';
  SVGI.drmail = '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>';
  SVGI.drcopie = '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>';
  SVGI.drcoller = '<path d="M9 4h6v3H9z"/><path d="M15 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2M9 12h6M9 16h4"/>';

  function drPt(c) { return DR_POINTS.filter(function (p) { return p.c === c; })[0] || { c: c, t: c, g: 'autre' }; }
  function drCourt(p) { return p.court || p.t; }
  function drIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function drAuj() { return drIso(new Date()); }
  function drD(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''; }
  function drDL(iso) { if (!iso) return ''; var t = new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return t; }
  function drPct(x) { return x == null ? '—' : Math.round(x * 100) + ' %'; }
  function drPts(x) { if (x == null) return '—'; var v = Math.round(x * 100); return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' pt' + (Math.abs(v) > 1 ? 's' : ''); }
  // Trois lettres en capitales, sans accent ni espace (MARIE JEANNE → MAR)
  function dr3(s) { return norm(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3); }

  // ---------- État ----------
  function drEt() {
    if (!S.dr) S.dr = { etat: null, pret: false, charge: false, err: '', busy: false,
      prat: [], dos: [], crs: [], par: {}, comptes: null,
      sPrat: null, sJour: drAuj(), sel: null, f: null,
      cPrat: null, cDate: null, per: 'annee' };
    return S.dr;
  }
  function drDirige() { var D = drEt(); return !!(D.etat && D.etat.role === 'direction'); }
  function drPrats(tous) { return drEt().prat.filter(function (p) { return tous || p.actif; }).sort(function (a, b) { return (a.ordre - b.ordre) || a.nom.localeCompare(b.nom); }); }
  function drPrat(id) { return drEt().prat.filter(function (p) { return p.id === +id; })[0] || null; }
  function drNomPrat(id) { var p = drPrat(id); return p ? p.nom : '?'; }
  function drSignature() { var v = drEt().par.signature; return typeof v === 'string' && v.trim() ? v : ''; }

  function drDemarrer() {
    var D = drEt();
    return sb.rpc('direction_etat').then(function (r) {
      if (r.error) { D.etat = { acces: false, manque: /direction_etat|function/i.test(r.error.message || '') }; render(); return; }
      D.etat = r.data || { acces: false };
      if (D.etat.acces) drCharger(); else render();
    });
  }
  function drCharger() {
    var D = drEt(); D.charge = true; render();
    return Promise.all([
      sb.from('direction_praticiens').select('*').order('ordre'),
      sb.from('direction_dossiers').select('*').order('date_visite', { ascending: false }).order('id'),
      sb.from('direction_comptes_rendus').select('*'),
      sb.from('direction_parametres').select('*')
    ]).then(function (rs) {
      var e = rs.filter(function (r) { return r.error; })[0];
      if (e) { D.err = msgErr(e.error); D.charge = false; render(); return; }
      D.prat = rs[0].data || []; D.dos = rs[1].data || []; D.crs = rs[2].data || [];
      D.par = {}; (rs[3].data || []).forEach(function (x) { D.par[x.cle] = x.valeur; });
      if (D.sPrat == null) { var a = drPrats()[0]; D.sPrat = a ? a.id : null; var dj = D.dos.filter(function (x) { return x.praticien_id === D.sPrat; })[0]; if (dj) D.sJour = dj.date_visite; }
      D.pret = true; D.charge = false; render();
    });
  }
  function drRecharger() {
    var D = drEt();
    return sb.from('direction_dossiers').select('*').order('date_visite', { ascending: false }).order('id').then(function (r) {
      if (r.error) { toast(msgErr(r.error)); return; }
      D.dos = r.data || []; render();
    });
  }

  // ---------- Calculs ----------
  function drListe(prat, jour) { return drEt().dos.filter(function (x) { return x.praticien_id === +prat && x.date_visite === jour; }).sort(function (a, b) { return a.id - b.id; }); }
  function drStatut(x) { if (x.absent) return 'absent'; return x.date_controle ? ((x.anomalies || []).length ? 'corr' : 'ras') : 'afaire'; }
  function drManque(x) { return DR_POINTS.filter(function (p) { return p.com && (x.anomalies || []).indexOf(p.c) >= 0 && !String((x.commentaires || {})[p.c] || '').trim(); }); }
  // Contrôles d'un praticien : dates de contrôle distinctes, la plus récente d'abord
  function drDates(prat, du, au) {
    var m = {};
    drEt().dos.forEach(function (x) { if (x.praticien_id === +prat && x.date_controle && !x.absent && (!du || x.date_controle >= du) && (!au || x.date_controle <= au)) m[x.date_controle] = 1; });
    return Object.keys(m).sort().reverse();
  }
  function drBilan(prat, date) {
    var T = drEt().dos.filter(function (x) { return x.praticien_id === +prat && x.date_controle === date; });
    var L = T.filter(function (x) { return !x.absent; }), nAbs = T.length - L.length;
    var n = L.length, ras = L.filter(function (x) { return !(x.anomalies || []).length; }).length, cpt = {};
    L.forEach(function (x) { (x.anomalies || []).forEach(function (c) { cpt[c] = (cpt[c] || 0) + 1; }); });
    var nbA = Object.keys(cpt).reduce(function (s, c) { return s + cpt[c]; }, 0);
    return { L: L, n: n, ras: ras, taux: n ? ras / n : null, cpt: cpt, nbA: nbA, nAbs: nAbs };
  }
  function drPeriode(per) {
    var d = new Date(), a = drAuj();
    if (per === '3m') { d.setMonth(d.getMonth() - 3); return [drIso(d), a]; }
    if (per === '12m') { d.setFullYear(d.getFullYear() - 1); return [drIso(d), a]; }
    if (per === 'annee') return [d.getFullYear() + '-01-01', d.getFullYear() + '-12-31'];
    return [null, null];
  }

  // ---------- Petits éléments ----------
  function drChip(st, n) {
    if (st === 'absent') return '<span class="dr-chip abs">Non venu</span>';
    if (st === 'ras') return '<span class="dr-chip ok">RAS</span>';
    if (st === 'corr') return '<span class="dr-chip warn">À corriger' + (n ? ' · ' + n : '') + '</span>';
    return '<span class="dr-chip">À contrôler</span>';
  }
  function drEntete(sur, titre, sous, droite) {
    return '<header class="dr-hd"><div class="dr-hd-in"><div class="grow"><div class="dr-sur">' + sur + '</div><h1>' + titre + '</h1>' + (sous ? '<p>' + sous + '</p>' : '') + '</div>' + (droite || '') + '</div></header>';
  }
  function drSelPrat(attr, val, vide) {
    return '<select ' + attr + '>' + (vide ? '<option value="">' + vide + '</option>' : '') + drPrats().map(function (p) { return '<option value="' + p.id + '"' + (+val === p.id ? ' selected' : '') + '>' + esc(p.nom) + '</option>'; }).join('') + '</select>';
  }

  // ---------- Écran : accès ----------
  function vDrAcces() {
    var D = drEt();
    var t = D.etat && D.etat.manque ? 'La mise à jour 038 de la base n’a pas encore été faite.' : 'Votre compte n’a pas accès à Evydent Direction.';
    return '<div class="lg"><div class="lg-top"></div><div class="lg-in"><div class="lg-hd"><img class="lg-logo" src="../assets/logo-evydent.jpg" alt="Logo Evydent Val d’Yerres"><div class="lg-name">Evydent Direction</div></div>'
      + '<div class="lg-card"><h1>Accès réservé</h1><p class="mu" style="margin:0;text-align:center">' + esc(t) + '<br>Demandez l’accès à la direction.</p><button class="btn l" data-act="drsortir">Se déconnecter</button></div></div></div>';
  }

  // ---------- Écran : saisie d'un contrôle ----------
  function drOuvrir(x) {
    var D = drEt(); D.sel = x ? x.id : null;
    if (!x) { D.f = null; return; }
    var an = {}; (x.anomalies || []).forEach(function (c) { an[c] = true; });
    D.f = { id: x.id, absent: !!x.absent, arrivee: x.arrivee || '', source: x.source || '', nom3: x.nom3 || '', prenom3: x.prenom3 || '', naissance: x.naissance || '', date_actes: x.date_actes || x.date_visite || '', motif: x.motif || '',
      date_controle: x.date_controle || drAuj(), an: an, com: Object.assign({}, x.commentaires || {}), commentaire: x.commentaire || '', modif: false, essai: false };
  }
  function vDrSaisie() {
    var D = drEt(), L = drListe(D.sPrat, D.sJour);
    if (D.sel && !L.some(function (x) { return x.id === D.sel; })) drOuvrir(null);
    if (!D.sel && L.length) drOuvrir(L.filter(function (x) { return !x.date_controle; })[0] || L[0]);
    var fait = L.filter(function (x) { return x.date_controle; }).length;
    var h = drEntete('Evydent Direction · Contrôle', D.sPrat ? 'Contrôle — ' + esc(drNomPrat(D.sPrat)) : 'Contrôle', 'Visites du ' + esc(drDL(D.sJour)));
    h += '<div class="dr-corps"><div class="dr-barre">'
      + '<label class="dr-ch">Praticien' + drSelPrat('data-drs="prat"', D.sPrat) + '</label>'
      + '<label class="dr-ch">Jour des visites<input type="date" data-drs="jour" value="' + esc(D.sJour) + '"></label>'
      + '<button class="btn sm" data-act="drcoller">' + ico('drcoller', 18, 2.2) + ' Coller la liste Doctolib</button>'
      + '<button class="btn l sm" data-act="drajout">' + ico('plus', 18, 2.4) + ' Ajouter un dossier</button>'
      + '<span class="grow"></span>'
      + (drDates(D.sPrat).length ? '<button class="btn gold sm" data-act="drvoircr">Voir le compte rendu ' + ico('suiv', 16, 2.6) + '</button>' : '')
      + '</div>';
    if (!D.sPrat) return h + '<div class="card">Ajoutez d’abord les praticiens dans Réglages.</div></div>';
    h += '<div class="dr-2col"><section class="dr-liste" aria-label="Dossiers du jour"><div class="dr-liste-hd"><h2>Dossiers du jour</h2><span>' + fait + ' / ' + L.length + ' ' + pl(fait, 'traité') + '</span></div>';
    if (!L.length) h += '<p class="mu dr-vide">Aucun dossier pour ce jour.<br>Collez la liste des rendez-vous copiée dans Doctolib, ou ajoutez les dossiers un par un.</p>';
    L.forEach(function (x) {
      var st = drStatut(x), m = drManque(x).length;
      h += '<button class="dr-dos' + (D.sel === x.id ? ' on' : '') + '" data-drdos="' + x.id + '"><span class="grow"><b>' + esc(x.nom3 + ' ' + (x.prenom3 || '')) + '</b><small>' + (x.naissance ? 'né(e) le ' + drD(x.naissance) : '<em>naissance à compléter</em>') + (x.motif ? ' · ' + esc(x.motif) : '') + '</small>' + drArrivee(x) + '</span>'
        + (m ? '<span class="dr-chip ko" title="Commentaire obligatoire manquant">!</span>' : '') + drChip(st, (x.anomalies || []).length) + '</button>';
    });
    h += '</section>' + vDrForm() + '</div></div>';
    return h;
  }
  // Heure d'arrivée relevée dans Doctolib (colonne « Arrivé à ») : sans heure, le patient n'est peut-être pas venu
  function drArrivee(x) {
    if (x.absent || x.source !== 'doctolib') return '';
    if (x.arrivee) return '<small class="dr-arr">arrivé(e) à ' + esc(x.arrivee) + '</small>';
    return x.date_controle ? '' : '<small class="dr-arr q" title="Doctolib n’indique pas d’heure d’arrivée">arrivée non notée (Doctolib)</small>';
  }
  function vDrForm() {
    var D = drEt(), f = D.f;
    if (!f) return '<section class="dr-form card"><p class="mu">Choisissez un dossier dans la liste.</p></section>';
    var L = drListe(D.sPrat, D.sJour), i = L.map(function (x) { return x.id; }).indexOf(f.id), n = Object.keys(f.an).filter(function (c) { return f.an[c]; }).length;
    var h = '<section class="dr-form card" aria-label="Dossier en cours"><div class="dr-form-hd"><div class="grow"><div class="dr-sur noir">Dossier ' + (i + 1) + ' / ' + L.length + '</div><h2>' + esc((f.nom3 || '???') + ' ' + (f.prenom3 || '')) + '</h2></div>'
      + (n ? '<span class="dr-chip warn gros">' + n + ' ' + pl(n, 'anomalie') + ' · à corriger</span>' : '<span class="dr-chip ok gros">Rien à signaler</span>') + '</div>'
      + '<div class="dr-champs">'
      + '<label class="dr-ch">Nom (3 lettres)<input data-drf="nom3" maxlength="3" value="' + esc(f.nom3) + '" autocomplete="off"></label>'
      + '<label class="dr-ch">Prénom (3 lettres)<input data-drf="prenom3" maxlength="3" value="' + esc(f.prenom3) + '" autocomplete="off"></label>'
      + '<label class="dr-ch">Date de naissance<input type="date" data-drf="naissance" value="' + esc(f.naissance) + '"></label>'
      + '<label class="dr-ch">Date des actes<input type="date" data-drf="date_actes" value="' + esc(f.date_actes) + '"></label>'
      + '<label class="dr-ch large">Motif<input data-drf="motif" maxlength="120" value="' + esc(f.motif) + '"></label>'
      + '<label class="dr-ch">Date du contrôle<input type="date" data-drf="date_controle" value="' + esc(f.date_controle) + '"></label>'
      + '</div>';
    if (f.absent) {
      return h + '<div class="dr-abs"><b>Patient non venu</b><p>Ce dossier n’est pas compté dans le contrôle (ni dans les taux, ni dans le compte rendu).</p><button class="btn l sm" data-act="drvenu"' + (D.busy ? ' disabled' : '') + '>Le patient est venu : le contrôler</button></div>'
        + '<div class="dr-actions"><button class="btn l sm ko-t" data-act="drsuppr">' + ico('poubelle', 18, 2.2) + ' Supprimer</button><span class="grow"></span><button class="btn" data-act="drsuiv">Dossier suivant ' + ico('suiv', 18, 2.6) + '</button></div></section>';
    }
    if (f.source === 'doctolib' && !f.arrivee) h += '<div class="dr-abs q"><b>Doctolib n’indique pas d’heure d’arrivée pour ce patient.</b> S’il ne s’est pas présenté, cliquez sur « Patient non venu ».</div>';
    else if (f.arrivee) h += '<p class="mu" style="margin:0">Arrivé(e) à ' + esc(f.arrivee) + ' (Doctolib)</p>';
    h += '<div class="dr-groupes">';
    DR_GROUPES.forEach(function (g) {
      h += '<fieldset class="dr-gr"><legend>' + esc(g[1]) + '</legend>';
      DR_POINTS.filter(function (p) { return p.g === g[0]; }).forEach(function (p) {
        var on = !!f.an[p.c], txt = f.com[p.c] || '', manque = on && p.com && !String(txt).trim();
        h += '<div class="dr-pt' + (on ? ' on' : '') + '"><label><input type="checkbox" data-drpt="' + p.c + '"' + (on ? ' checked' : '') + '><span>' + esc(p.t) + '</span>' + (p.com && !on ? '<small>commentaire si coché</small>' : '') + '</label>';
        if (on && p.com) h += '<div class="dr-com"><textarea rows="2" data-drcom="' + p.c + '" aria-label="Précisez : ' + esc(p.t) + '" placeholder="Précisez (obligatoire)…" class="' + (manque ? 'manque' : '') + '">' + esc(txt) + '</textarea>' + (manque ? '<span class="dr-err">Commentaire obligatoire</span>' : '') + '</div>';
        h += '</div>';
      });
      h += '</fieldset>';
    });
    h += '</div><label class="dr-ch">Commentaires généraux (facultatif)<textarea rows="2" data-drf="commentaire" maxlength="2000">' + esc(f.commentaire) + '</textarea></label>'
      + '<div class="dr-actions"><button class="btn l sm ko-t" data-act="drsuppr">' + ico('poubelle', 18, 2.2) + ' Supprimer</button><span class="grow"></span>'
      + '<button class="btn l" data-act="drabsent"' + (D.busy ? ' disabled' : '') + '>Patient non venu</button>'
      + '<button class="btn l" data-act="drras"' + (D.busy ? ' disabled' : '') + '>Rien à signaler</button>'
      + '<button class="btn" data-act="drenreg"' + (D.busy ? ' disabled' : '') + '>Enregistrer · dossier suivant ' + ico('suiv', 18, 2.6) + '</button></div></section>';
    return h;
  }
  function drEnregistrer(ras) {
    var D = drEt(), f = D.f; if (!f || D.busy) return;
    if (ras) { f.an = {}; f.com = {}; }
    var nom3 = dr3(f.nom3), pre3 = dr3(f.prenom3);
    if (!nom3) { toast('Tapez au moins une lettre du nom.'); return; }
    if (!f.date_controle) { toast('Indiquez la date du contrôle.'); return; }
    var codes = DR_POINTS.filter(function (p) { return f.an[p.c]; }).map(function (p) { return p.c; });
    var manque = DR_POINTS.filter(function (p) { return p.com && f.an[p.c] && !String(f.com[p.c] || '').trim(); });
    if (manque.length) { f.essai = true; render(); toast('Commentaire obligatoire : ' + manque.map(drCourt).join(', ')); var t = document.querySelector('textarea.manque'); if (t) t.focus(); return; }
    var com = {}; codes.forEach(function (c) { if (drPt(c).com && String(f.com[c] || '').trim()) com[c] = String(f.com[c]).trim(); });
    var row = { absent: false, nom3: nom3, prenom3: pre3 || null, naissance: f.naissance || null, date_actes: f.date_actes || null, motif: String(f.motif || '').trim() || null,
      date_controle: f.date_controle, anomalies: codes, commentaires: com, commentaire: String(f.commentaire || '').trim() || null };
    D.busy = true; render();
    sb.from('direction_dossiers').update(row).eq('id', f.id).select().single().then(function (r) {
      D.busy = false;
      if (r.error) { toast(msgErr(r.error)); render(); return; }
      D.dos = D.dos.map(function (x) { return x.id === f.id ? r.data : x; });
      toast(codes.length ? '✔ Enregistré : ' + codes.length + ' ' + pl(codes.length, 'anomalie') : '✔ Enregistré : rien à signaler');
      var L = drListe(D.sPrat, D.sJour), i = L.map(function (x) { return x.id; }).indexOf(f.id);
      var suiv = L.slice(i + 1).filter(function (x) { return !x.date_controle; })[0] || L.filter(function (x) { return !x.date_controle; })[0] || L[i + 1] || null;
      drOuvrir(suiv || r.data); render();
      var fo = document.querySelector('.dr-form'); if (fo && fo.scrollIntoView && suiv) fo.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }
  function drSuivant(id) {
    var D = drEt(), L = drListe(D.sPrat, D.sJour), i = L.map(function (x) { return x.id; }).indexOf(id);
    return L.slice(i + 1).filter(function (x) { return !x.date_controle; })[0] || L.filter(function (x) { return !x.date_controle; })[0] || L[i + 1] || null;
  }
  function drMajDossier(id, row, msg, suivre) {
    var D = drEt(); D.busy = true; render();
    return sb.from('direction_dossiers').update(row).eq('id', id).select().single().then(function (r) {
      D.busy = false;
      if (r.error) { toast(msgErr(r.error)); render(); return; }
      D.dos = D.dos.map(function (x) { return x.id === id ? r.data : x; });
      toast(msg); drOuvrir(suivre ? (drSuivant(id) || r.data) : r.data); render();
    });
  }
  function drAbsent() {
    var D = drEt(), f = D.f; if (!f || D.busy) return;
    drMajDossier(f.id, { absent: true, date_controle: f.date_controle || drAuj(), anomalies: [], commentaires: {} }, '✔ ' + (f.nom3 || '') + ' ' + (f.prenom3 || '') + ' : patient non venu (non compté)', true);
  }
  function drVenu() {
    var D = drEt(), f = D.f; if (!f || D.busy) return;
    drMajDossier(f.id, { absent: false, date_controle: null }, 'Dossier remis « à contrôler »', false);
  }
  async function drQuitterForm() {
    var D = drEt(); if (!D.f || !D.f.modif) return true;
    return demander('Quitter ce dossier sans enregistrer ?', 'Les cases cochées et les commentaires de ' + (D.f.nom3 || 'ce dossier') + ' depuis le dernier enregistrement seront perdus.', 'Quitter sans enregistrer', true);
  }
  function drChampsPatient(v) {
    v = v || {};
    return '<div class="dr-dlg-ch"><label class="dlg-l">Nom (3 premières lettres)<input id="drn3" maxlength="3" autocomplete="off" value="' + esc(v.nom3 || '') + '"></label>'
      + '<label class="dlg-l">Prénom (3 premières lettres)<input id="drp3" maxlength="3" autocomplete="off" value="' + esc(v.prenom3 || '') + '"></label>'
      + '<label class="dlg-l">Date de naissance<input id="drnai" type="date" value="' + esc(v.naissance || '') + '"></label>'
      + '<label class="dlg-l">Motif<input id="drmot" maxlength="120" value="' + esc(v.motif || '') + '"></label></div>';
  }
  async function drAjouter() {
    var D = drEt(); if (!(await drQuitterForm())) return;
    var v = null;
    var pr = fenetre({ titre: 'Ajouter un dossier', texte: drNomPrat(D.sPrat) + ' · visite du ' + drD(D.sJour) + '\n\nSeules les 3 premières lettres du nom et du prénom sont gardées.', html: drChampsPatient(), ok: 'Ajouter',
      lire: function (bg) { var n = dr3(bg.querySelector('#drn3').value); if (!n) { bg.querySelector('#drn3').focus(); return false; } v = { nom3: n, prenom3: dr3(bg.querySelector('#drp3').value) || null, naissance: bg.querySelector('#drnai').value || null, motif: bg.querySelector('#drmot').value.trim() || null }; return v; } });
    var i1 = $('drn3'); if (i1) i1.focus();
    var r = await pr;
    if (!r || !v) return;
    drInserer([Object.assign({ praticien_id: D.sPrat, date_visite: D.sJour, date_actes: D.sJour, source: 'manuel' }, v)]);
  }
  function drInserer(rows) {
    var D = drEt(); D.busy = true; render();
    return sb.from('direction_dossiers').insert(rows).select().then(function (r) {
      D.busy = false;
      if (r.error) { toast(msgErr(r.error)); render(); return; }
      D.dos = D.dos.concat(r.data || []);
      toast('✔ ' + rows.length + ' ' + pl(rows.length, 'dossier') + ' ' + pl(rows.length, 'ajouté'));
      drOuvrir((r.data || [])[0] || null); render();
    });
  }
  // Liste Doctolib (vue « Liste » de l'agenda, tout sélectionner, copier) : on ne garde que 3 lettres du nom et du prénom
  function drLireDoctolib(txt) {
    var lignes = String(txt || '').split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    var ign = /^(À venir|A venir|Vu|Absent( non)? excusé|En attente|En consultation|Fiche patient|À déplacer|Nombre de |Agenda|Horaire|Statut|Arrivé à|Patient|Action|Motif de consultation|Type d.assurance|Identifiant externe|Durée|Symptômes)/i;
    var res = [];
    for (var i = 0; i < lignes.length; i++) {
      var l = lignes[i]; if (/[()]/.test(l) || /^Absence\b/i.test(l)) continue;
      var m = l.match(/^(?:(\d{1,2})[:h](\d{2})\s+)?(?:(?:M\.|Mme|Mlle|Mr\.?|Monsieur|Madame)\s+)?((?:[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ'’\-]+\s+)+)([A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]+(?:[-'’ ]+[A-ZÀ-ÖØ-Þa-zà-öø-ÿ][a-zà-öø-ÿ]*)*)\s*@?$/);
      if (!m) continue;
      var arr = m[1] ? String(+m[1]).padStart(2, '0') + ':' + m[2] : null, nom = m[3].trim(), pre = m[4].trim(); if (dr3(nom).length < 2) continue;
      var motif = null;
      for (var j = i + 1; j < Math.min(lignes.length, i + 5); j++) {
        var l2 = lignes[j]; if (ign.test(l2) || /^\d+\s*min$/.test(l2) || /^\d+$/.test(l2)) continue;
        if (/[()]/.test(l2) || /^(?:\d{1,2}[:h]\d{2}\s+)/.test(l2)) break;
        motif = l2.slice(0, 120); break;
      }
      res.push({ nom3: dr3(nom), prenom3: dr3(pre) || null, motif: motif, arrivee: arr });
    }
    return res;
  }
  async function drColler() {
    var D = drEt(); if (!(await drQuitterForm())) return;
    var lu = null;
    var pr = fenetre({ titre: 'Coller la liste Doctolib', large: true,
      texte: 'Dans Doctolib :\n• ouvrez l’agenda de ' + drNomPrat(D.sPrat) + ' au ' + drD(D.sJour) + ', en vue « Liste » (bouton en haut à droite) ;\n• cliquez dans un espace vide de la liste (surtout pas dans la case « Rechercher ») ;\n• Ctrl + A (tout sélectionner), puis Ctrl + C (copier) ;\n• revenez ici : cliquez dans le cadre puis Ctrl + V, ou bouton « Coller ».\n\nSeules les 3 premières lettres du nom et du prénom et le motif sont gardés ; le reste n’est pas enregistré.',
      html: '<textarea id="drdoc" class="dr-coll" rows="8" aria-label="Liste copiée dans Doctolib" placeholder="Cliquez ici puis Ctrl + V…"></textarea><div class="row" style="margin-top:8px"><p id="drdocn" class="mu grow" style="margin:0">Aucun patient reconnu pour l’instant.</p><button type="button" class="btn l sm" id="drpp" style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap">' + ico('drcoller', 18, 2.2) + ' Coller</button></div>',
      ok: 'Ajouter les dossiers', lire: function (bg) { lu = drLireDoctolib(bg.querySelector('#drdoc').value); if (!lu.length) { bg.querySelector('#drdoc').focus(); return false; } return lu; } });
    var ta = $('drdoc'), bp = $('drpp');
    var compter = function () { var n = drLireDoctolib(ta.value), o = $('drdocn'); if (o) o.textContent = n.length ? n.length + ' ' + pl(n.length, 'patient') + ' ' + pl(n.length, 'reconnu') + ' : ' + n.map(function (x) { return x.nom3 + ' ' + (x.prenom3 || ''); }).join(', ') : ta.value.trim() ? 'Aucun patient reconnu : vérifiez que l’agenda est en vue « Liste » et que tout a été copié.' : 'Aucun patient reconnu pour l’instant.'; };
    if (ta) { ta.focus(); ta.addEventListener('input', compter); }
    if (bp) bp.addEventListener('click', function (e) {
      e.stopPropagation();
      if (!navigator.clipboard || !navigator.clipboard.readText) { toast('Cliquez dans le cadre puis Ctrl + V.'); ta.focus(); return; }
      navigator.clipboard.readText().then(function (t) { if (!t.trim()) { toast('Le presse-papiers est vide : copiez d’abord la liste dans Doctolib (Ctrl + A puis Ctrl + C).'); return; } ta.value = t; compter(); }, function () { toast('Autorisez le collage, ou cliquez dans le cadre puis Ctrl + V.'); ta.focus(); });
    });
    var r = await pr;
    if (!r || !lu || !lu.length) return;
    var deja = drListe(D.sPrat, D.sJour).map(function (x) { return x.nom3 + '|' + (x.prenom3 || ''); });
    var neufs = lu.filter(function (x) { return deja.indexOf(x.nom3 + '|' + (x.prenom3 || '')) < 0; });
    if (!neufs.length) { toast('Ces patients sont déjà dans la liste du jour.'); return; }
    drInserer(neufs.map(function (x) { return Object.assign({ praticien_id: D.sPrat, date_visite: D.sJour, date_actes: D.sJour, source: 'doctolib' }, x); }));
  }
  async function drSupprimer() {
    var D = drEt(), f = D.f; if (!f) return;
    if (!(await demander('Supprimer le dossier ' + f.nom3 + ' ' + (f.prenom3 || '') + ' ?', 'Le dossier et ses anomalies seront effacés. Cette action est définitive.', 'Supprimer', true))) return;
    sb.from('direction_dossiers').delete().eq('id', f.id).then(function (r) {
      if (r.error) { toast(msgErr(r.error)); return; }
      D.dos = D.dos.filter(function (x) { return x.id !== f.id; }); drOuvrir(null); toast('Dossier supprimé'); render();
    });
  }

  // ---------- Écran : compte rendu ----------
  function drMail(prat, date) {
    var B = drBilan(prat, date), prev = drDates(prat).filter(function (d) { return d < date; })[0], Bp = prev ? drBilan(prat, prev) : null;
    var t = 'Objet : Compte rendu du contrôle du ' + drD(date) + '\n\nBonjour ' + drNomPrat(prat) + ',\n\nSuite à notre échange, voici la synthèse du contrôle de vos plans de traitement et de votre facturation :\n'
      + '• Dossiers contrôlés : ' + B.n + '\n• Dossiers sans anomalie : ' + B.ras + ' (' + drPct(B.taux) + ')\n• Anomalies relevées : ' + B.nbA
      + (Bp ? '\n• Contrôle précédent du ' + drD(prev) + ' : ' + drPct(Bp.taux) + ' de dossiers conformes' : '') + '\n\n';
    if (!B.nbA) t += 'Aucune anomalie relevée : merci pour la bonne tenue de vos dossiers.';
    else {
      t += 'Points à corriger :\n' + DR_POINTS.filter(function (p) { return B.cpt[p.c]; }).map(function (p) { return '• ' + drCourt(p) + ' : ' + B.cpt[p.c] + ' ' + pl(B.cpt[p.c], 'dossier'); }).join('\n');
      t += '\n\nDossiers concernés :\n' + B.L.filter(function (x) { return (x.anomalies || []).length; }).map(function (x) { return '• ' + drLigneDos(x); }).join('\n');
    }
    var sig = drSignature();
    return t + '\n\nJe reste à votre disposition pour en reparler.\n\nBien cordialement,' + (sig ? '\n' + sig : '');
  }
  function drAnoTexte(x) {
    return (x.anomalies || []).map(function (c) { var p = drPt(c), k = (x.commentaires || {})[c]; return drCourt(p) + (k ? ' : ' + k : ''); }).join(' ; ');
  }
  function drLigneDos(x) {
    return x.nom3 + (x.prenom3 ? ' ' + x.prenom3 : '') + (x.naissance ? ' (né(e) le ' + drD(x.naissance) + ')' : '') + ', visite du ' + drD(x.date_visite) + ' : ' + drAnoTexte(x) + (x.commentaire ? ' — ' + x.commentaire : '');
  }
  function drCR(prat, date) { return drEt().crs.filter(function (c) { return c.praticien_id === +prat && c.date_controle === date; })[0] || null; }
  function vDrCR() {
    var D = drEt();
    if (!D.cPrat) D.cPrat = D.sPrat || (drPrats()[0] || {}).id;
    var dates = drDates(D.cPrat);
    if (!D.cDate || dates.indexOf(D.cDate) < 0) D.cDate = dates[0] || null;
    var dr = D.cDate ? drCR(D.cPrat, D.cDate) : null;
    var h = drEntete('Evydent Direction · Compte rendu', esc(drNomPrat(D.cPrat)), D.cDate ? 'Contrôle du ' + esc(drDL(D.cDate)) + (dr && dr.presente_le ? ' · présenté le ' + new Date(dr.presente_le).toLocaleDateString('fr-FR') : '') : 'Aucun contrôle enregistré');
    h += '<div class="dr-corps"><div class="dr-barre"><label class="dr-ch">Praticien' + drSelPrat('data-drs="cprat"', D.cPrat) + '</label>'
      + '<label class="dr-ch">Date du contrôle<select data-drs="cdate">' + (dates.length ? dates.map(function (d) { return '<option value="' + d + '"' + (d === D.cDate ? ' selected' : '') + '>' + drD(d) + '</option>'; }).join('') : '<option value="">—</option>') + '</select></label>'
      + '<span class="grow"></span>'
      + (D.cDate ? '<button class="btn l sm" data-act="drimprimer">' + ico('imprimer', 18, 2.2) + ' Imprimer / PDF</button><button class="btn sm' + (dr && dr.presente_le ? ' l' : '') + '" data-act="drpresente">' + (dr && dr.presente_le ? ico('ok', 18, 2.6) + ' Présenté' : 'Marquer comme présenté') + '</button>' : '') + '</div>';
    if (!D.cDate) return h + '<div class="card mu">Aucun dossier contrôlé pour ce praticien. Les contrôles apparaissent ici dès qu’un dossier est enregistré dans l’écran Contrôle.</div></div>';
    var B = drBilan(D.cPrat, D.cDate), prev = dates.filter(function (d) { return d < D.cDate; })[0], Bp = prev ? drBilan(D.cPrat, prev) : null;
    var ev = Bp && B.taux != null && Bp.taux != null ? B.taux - Bp.taux : null;
    h += '<div class="dr-kpis"><div class="dr-kpi"><span>Dossiers contrôlés</span><b>' + B.n + '</b>' + (B.nAbs ? '<small>+ ' + B.nAbs + ' ' + pl(B.nAbs, 'patient') + ' non ' + pl(B.nAbs, 'venu') + ', non ' + pl(B.nAbs, 'compté') + '</small>' : '') + '</div><div class="dr-kpi"><span>Sans anomalie</span><b class="ok">' + B.ras + '</b></div>'
      + '<div class="dr-kpi"><span>Taux de conformité</span><b>' + drPct(B.taux) + '</b></div>'
      + '<div class="dr-kpi"><span>Évolution</span>' + (Bp ? '<b class="' + (ev > 0 ? 'ok' : ev < 0 ? 'ko' : '') + '">' + drPts(ev) + '</b><small>vs ' + drD(prev) + ' (' + drPct(Bp.taux) + ')</small>' : '<small class="dr-kpi-t">Premier contrôle — comparaison au prochain</small>') + '</div></div>';
    var pts = DR_POINTS.filter(function (p) { return B.cpt[p.c] || (Bp && Bp.cpt[p.c]); });
    h += '<div class="dr-2col eq"><section class="card dr-sec"><h2>Points relevés</h2>';
    if (!pts.length) h += '<p class="mu">Aucune anomalie sur ce contrôle.</p>';
    pts.forEach(function (p) {
      var c = B.cpt[p.c] || 0, r = B.n ? c / B.n : 0, rp = Bp && Bp.n ? (Bp.cpt[p.c] || 0) / Bp.n : null;
      var tend = rp == null ? '' : r < rp ? '<span class="dr-chip ok">En baisse</span>' : r > rp ? '<span class="dr-chip ko">En hausse</span>' : '<span class="dr-chip">Stable</span>';
      h += '<div class="dr-bar"><div class="row"><b class="grow">' + esc(drCourt(p)) + '</b><span class="mu">' + c + ' ' + pl(c, 'dossier') + ' · ' + drPct(r) + '</span>' + tend + '</div><div class="dr-bar-f"><i style="width:' + Math.round(r * 100) + '%"></i></div></div>';
    });
    h += '<p class="mu dr-pied">' + (DR_POINTS.length - Object.keys(B.cpt).length) + ' points de contrôle sur ' + DR_POINTS.length + ' sont conformes sur ce contrôle.</p></section>';
    var aC = B.L.filter(function (x) { return (x.anomalies || []).length; });
    h += '<section class="card dr-sec"><h2>Dossiers à corriger</h2>' + (aC.length ? '' : '<p class="mu">Aucun.</p>') + aC.map(function (x) {
      return '<div class="dr-dc"><div class="row"><b class="grow">' + esc(x.nom3 + ' ' + (x.prenom3 || '')) + '</b><small class="mu">' + (x.naissance ? 'né(e) le ' + drD(x.naissance) + ' · ' : '') + 'visite du ' + drD(x.date_visite) + '</small></div><p>' + esc(drAnoTexte(x)) + '</p>' + (x.commentaire ? '<p class="mu">' + esc(x.commentaire) + '</p>' : '') + '</div>';
    }).join('') + '</section></div>';
    h += '<section class="card dr-sec dr-mail"><div class="row wrap"><h2 class="grow">Mail au praticien</h2><span class="dr-chip">À envoyer après la présentation orale</span>'
      + '<button class="btn l sm" data-act="drmailto">' + ico('drmail', 18, 2.2) + ' Ouvrir dans la messagerie</button><button class="btn gold sm" data-act="drcopier">' + ico('drcopie', 18, 2.2) + ' Copier le mail</button></div>'
      + '<pre class="dr-mail-t" id="drmailt">' + esc(drMail(D.cPrat, D.cDate)) + '</pre></section></div>';
    return h;
  }
  function drCopier() {
    var D = drEt(), t = drMail(D.cPrat, D.cDate);
    var ok = function () { toast('✔ Mail copié : collez-le dans votre messagerie'); drNoterCR({ mail_le: new Date().toISOString() }); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { drCopierSecours(t) ? ok() : toast('Copie impossible : sélectionnez le texte du mail.'); });
    else if (drCopierSecours(t)) ok();
  }
  function drCopierSecours(t) { var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} a.remove(); return ok; }
  function drMailto() {
    var D = drEt(), t = drMail(D.cPrat, D.cDate), l = t.split('\n'), sujet = l[0].replace(/^Objet : /, ''), corps = l.slice(2).join('\n');
    location.href = 'mailto:?subject=' + encodeURIComponent(sujet) + '&body=' + encodeURIComponent(corps);
    drNoterCR({ mail_le: new Date().toISOString() });
  }
  function drNoterCR(val) {
    var D = drEt(), row = Object.assign({ praticien_id: D.cPrat, date_controle: D.cDate }, val);
    sb.from('direction_comptes_rendus').upsert(row, { onConflict: 'praticien_id,date_controle' }).select().single().then(function (r) {
      if (r.error) { toast(msgErr(r.error)); return; }
      D.crs = D.crs.filter(function (c) { return !(c.praticien_id === r.data.praticien_id && c.date_controle === r.data.date_controle); }).concat([r.data]); render();
    });
  }
  function drPresente() { var D = drEt(), c = drCR(D.cPrat, D.cDate); drNoterCR({ presente_le: c && c.presente_le ? null : new Date().toISOString() }); }

  // ---------- Écran : contrôles réalisés (quand, quels dentistes) ----------
  // Un contrôle = un praticien + une date de contrôle (les patients non venus sont mis à part)
  function drSeances(prat, du, au) {
    var m = {};
    drEt().dos.forEach(function (x) {
      if (!x.date_controle || x.absent || (prat && x.praticien_id !== +prat) || (du && x.date_controle < du) || (au && x.date_controle > au)) return;
      var k = x.praticien_id + '|' + x.date_controle;
      (m[k] = m[k] || { prat: x.praticien_id, date: x.date_controle, jours: {} }).jours[x.date_visite] = 1;
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : drNomPrat(a.prat).localeCompare(drNomPrat(b.prat)); });
  }
  function drJours(iso) { return Math.round((new Date(drAuj() + 'T12:00:00') - new Date(iso + 'T12:00:00')) / 864e5); }
  function drIlYa(iso) { var n = drJours(iso); return n <= 0 ? 'aujourd’hui' : n === 1 ? 'hier' : n < 31 ? 'il y a ' + n + ' jours' : n < 365 ? 'il y a ' + Math.round(n / 30.4) + ' mois' : 'il y a plus d’un an'; }
  function drMois(iso) { var t = new Date(iso.slice(0, 7) + '-15T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); }
  function drJM(ts) { return new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
  function vDrHist() {
    var D = drEt(), P = drPeriode(D.hper || 'tout'), du = P[0], au = P[1], prats = drPrats();
    var tout = drSeances(null), L = drSeances(D.hPrat, du, au), att = {};
    D.dos.forEach(function (x) { if (x.date_controle || x.absent) return; var k = x.praticien_id + '|' + x.date_visite; att[k] = (att[k] || 0) + 1; });
    var h = drEntete('Evydent Direction · Contrôles réalisés', 'Contrôles réalisés', tout.length ? tout.length + ' ' + pl(tout.length, 'contrôle') + ' ' + pl(tout.length, 'enregistré') + ' · dernier le ' + drD(tout[0].date) : 'Aucun contrôle enregistré pour l’instant');
    h += '<div class="dr-corps"><section class="card dr-sec"><div class="row wrap"><h2 class="grow">Dernier contrôle de chaque dentiste</h2><small class="mu">Cliquez sur un dentiste pour ne voir que ses contrôles</small></div><div class="dr-qui">' + prats.map(function (p) {
      var s = tout.filter(function (x) { return x.prat === p.id; }), der = s[0], on = +D.hPrat === p.id;
      var nAtt = Object.keys(att).filter(function (k) { return +k.split('|')[0] === p.id; }).reduce(function (t, k) { return t + att[k]; }, 0);
      return '<button class="dr-qui-c' + (on ? ' on' : '') + '" data-drhp="' + p.id + '" aria-pressed="' + on + '"><b>' + esc(p.nom) + '</b>'
        + (der ? '<span class="dr-qui-d">' + drD(der.date) + '</span><small>' + drIlYa(der.date) + ' · ' + s.length + ' ' + pl(s.length, 'contrôle') + ' au total</small>' : '<span class="dr-chip ko">Jamais contrôlé</span>')
        + (der && drJours(der.date) > 60 ? '<span class="dr-chip warn">Plus de 2 mois</span>' : '')
        + (nAtt ? '<span class="dr-chip">' + nAtt + ' ' + pl(nAtt, 'dossier') + ' en attente</span>' : '') + '</button>';
    }).join('') + '</div></section>';
    var per = [['3m', '3 derniers mois'], ['12m', '12 derniers mois'], ['annee', 'Année ' + new Date().getFullYear()], ['tout', 'Tout']], hp = D.hper || 'tout';
    h += '<div class="dr-barre"><div class="dr-pills" role="group" aria-label="Période">' + per.map(function (p) { return '<button class="dr-pill' + (hp === p[0] ? ' on' : '') + '" data-drhper="' + p[0] + '" aria-pressed="' + (hp === p[0]) + '">' + p[1] + '</button>'; }).join('') + '</div><span class="grow"></span>'
      + '<label class="dr-ch">Dentiste' + drSelPrat('data-drs="hprat"', D.hPrat, 'Tous les dentistes') + '</label></div>';
    h += '<section class="card dr-sec dr-tab-w"><h2>' + (D.hPrat ? 'Contrôles de ' + esc(drNomPrat(D.hPrat)) : 'Tous les contrôles') + ' <small class="mu">· ' + L.length + '</small></h2>';
    if (!L.length) h += '<p class="mu">Aucun contrôle sur cette période.</p>';
    else {
      h += '<table class="dr-tab dr-hist"><thead><tr><th scope="col">Date du contrôle</th><th scope="col">Dentiste</th><th scope="col">Consultations du</th><th scope="col">Dossiers</th><th scope="col">Conformité</th><th scope="col">Présenté</th><th scope="col">Mail préparé</th><th scope="col"><span class="dr-sr">Ouvrir</span></th></tr></thead><tbody>';
      var mois = '';
      L.forEach(function (s) {
        if (s.date.slice(0, 7) !== mois) { mois = s.date.slice(0, 7); h += '<tr class="dr-mois"><th colspan="8" scope="colgroup">' + drMois(s.date) + '</th></tr>'; }
        var B = drBilan(s.prat, s.date), c = drCR(s.prat, s.date), ac = B.n - B.ras;
        h += '<tr data-drcrx="' + s.prat + '|' + s.date + '" tabindex="0" title="Ouvrir le compte rendu"><td><b>' + drD(s.date) + '</b></td><th scope="row">' + esc(drNomPrat(s.prat)) + '</th><td>' + Object.keys(s.jours).sort().map(drD).join(', ') + '</td>'
          + '<td>' + B.n + (B.nAbs ? ' <small class="mu">+ ' + B.nAbs + ' non ' + pl(B.nAbs, 'venu') + '</small>' : '') + '</td>'
          + '<td><span class="dr-chip ' + (B.taux >= .9 ? 'ok' : B.taux >= .7 ? 'warn' : 'ko') + '">' + drPct(B.taux) + '</span>' + (ac ? ' <small class="mu">' + ac + ' à corriger</small>' : '') + '</td>'
          + '<td>' + (c && c.presente_le ? '<span class="dr-chip ok">' + drJM(c.presente_le) + '</span>' : '<span class="dr-chip">Pas encore</span>') + '</td>'
          + '<td>' + (c && c.mail_le ? '<span class="dr-chip ok">' + drJM(c.mail_le) + '</span>' : '<span class="dr-chip">Pas encore</span>') + '</td>'
          + '<td class="dr-go">Compte rendu ' + ico('suiv', 16, 2.6) + '</td></tr>';
      });
      h += '</tbody></table>';
    }
    h += '</section>';
    var ka = Object.keys(att).filter(function (k) { return !D.hPrat || +k.split('|')[0] === +D.hPrat; }).sort(function (a, b) { var x = a.split('|')[1], y = b.split('|')[1]; return x < y ? 1 : x > y ? -1 : 0; });
    if (ka.length) h += '<section class="card dr-sec"><h2>Pas encore contrôlés</h2><p class="mu dr-pied">Jours de consultation déjà importés dont des dossiers restent à contrôler.</p><div class="dr-att">' + ka.map(function (k) {
      var p = k.split('|');
      return '<button class="dr-att-l" data-drjr="' + k + '"><b>' + esc(drNomPrat(p[0])) + '</b><span class="grow">consultations du ' + drD(p[1]) + '</span><span class="dr-chip warn">' + att[k] + ' à contrôler</span>' + ico('suiv', 16, 2.6) + '</button>';
    }).join('') + '</div></section>';
    return h + '</div>';
  }
  function drVoirSeance(k) { var D = drEt(), p = k.split('|'); D.cPrat = +p[0]; D.cDate = p[1]; S.tab = 'drcr'; render(); window.scrollTo(0, 0); }

  // ---------- Écran : suivi des praticiens ----------
  function drSpark(vals) {
    if (vals.length < 2) return '<span class="mu">—</span>';
    var w = 110, hh = 30, n = vals.length, pts = vals.map(function (v, i) { return [Math.round(4 + i * (w - 8) / (n - 1)), Math.round(hh - 4 - v * (hh - 8))]; });
    return '<svg class="dr-spark" width="' + w + '" height="' + hh + '" viewBox="0 0 ' + w + ' ' + hh + '" role="img" aria-label="Conformité : ' + vals.map(function (v) { return Math.round(v * 100) + ' %'; }).join(', ') + '"><polyline fill="none" stroke="#2b3e4c" stroke-width="2" points="' + pts.map(function (p) { return p.join(','); }).join(' ') + '"/>'
      + pts.map(function (p, i) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i === n - 1 ? 3.5 : 2.5) + '" fill="' + (i === n - 1 ? '#c9b97a' : '#2b3e4c') + '"/>'; }).join('') + '</svg>';
  }
  function vDrSuivi() {
    var D = drEt(), P = drPeriode(D.per), du = P[0], au = P[1];
    var per = [['3m', '3 derniers mois'], ['12m', '12 derniers mois'], ['annee', 'Année ' + new Date().getFullYear()], ['tout', 'Tout']];
    var h = drEntete('Evydent Direction · Suivi', 'Suivi des praticiens', 'Progression et erreurs récurrentes');
    h += '<div class="dr-corps"><div class="dr-pills" role="group" aria-label="Période">' + per.map(function (p) { return '<button class="dr-pill' + (D.per === p[0] ? ' on' : '') + '" data-drper="' + p[0] + '"' + (D.per === p[0] ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' + p[1] + '</button>'; }).join('') + '</div>';
    var tot = {}, mat = {}, prats = drPrats();
    h += '<section class="card dr-sec dr-tab-w"><table class="dr-tab"><thead><tr><th scope="col">Praticien</th><th scope="col">Contrôles</th><th scope="col">Dossiers</th><th scope="col">Conformité</th><th scope="col">Évolution</th><th scope="col">Courbe</th><th scope="col">Dernier contrôle</th><th scope="col">Erreur la plus fréquente</th></tr></thead><tbody>';
    prats.forEach(function (p) {
      var ds = drDates(p.id, du, au).slice().reverse(), L = D.dos.filter(function (x) { return x.praticien_id === p.id && x.date_controle && !x.absent && (!du || x.date_controle >= du) && (!au || x.date_controle <= au); });
      var cpt = {}; L.forEach(function (x) { (x.anomalies || []).forEach(function (c) { cpt[c] = (cpt[c] || 0) + 1; tot[c] = (tot[c] || 0) + 1; }); });
      mat[p.id] = cpt;
      if (!L.length) { h += '<tr class="vide"><th scope="row">' + esc(p.nom) + '</th><td>0</td><td>—</td><td><span class="dr-chip">Pas encore contrôlé</span></td><td>—</td><td></td><td>—</td><td>—</td></tr>'; return; }
      var ras = L.filter(function (x) { return !(x.anomalies || []).length; }).length, taux = ras / L.length;
      var tx = ds.map(function (d) { return drBilan(p.id, d).taux; }), ev = tx.length >= 2 ? tx[tx.length - 1] - tx[tx.length - 2] : null;
      var top = Object.keys(cpt).sort(function (a, b) { return cpt[b] - cpt[a]; })[0];
      h += '<tr data-drlig="' + p.id + '" tabindex="0"><th scope="row">' + esc(p.nom) + '</th><td>' + ds.length + '</td><td>' + L.length + '</td><td><span class="dr-chip ' + (taux >= .9 ? 'ok' : taux >= .7 ? 'warn' : 'ko') + '">' + drPct(taux) + '</span></td>'
        + '<td class="' + (ev > 0 ? 'ok' : ev < 0 ? 'ko' : '') + '">' + (ev == null ? '1er contrôle' : drPts(ev)) + '</td><td>' + drSpark(tx) + '</td><td>' + drD(ds[ds.length - 1]) + '</td><td>' + (top ? esc(drCourt(drPt(top))) + ' (' + cpt[top] + ')' : '—') + '</td></tr>';
    });
    h += '</tbody></table></section>';
    var tops = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; }), mx = 0;
    prats.forEach(function (p) { Object.keys(mat[p.id]).forEach(function (c) { mx = Math.max(mx, mat[p.id][c]); }); });
    h += '<div class="dr-2col"><section class="card dr-sec dr-sec-top"><h2>Erreurs les plus fréquentes (tout le centre)</h2>' + (tops.length ? tops.slice(0, 8).map(function (c, i) { return '<div class="dr-top"><span class="dr-rang">' + (i + 1) + '</span><span class="grow">' + esc(drCourt(drPt(c))) + '</span><b>' + tot[c] + '</b></div>'; }).join('') : '<p class="mu">Aucune anomalie sur la période.</p>') + '</section>'
      + '<section class="card dr-sec dr-tab-w dr-sec-mat"><h2>Erreurs par praticien (nombre de dossiers)</h2><table class="dr-tab dr-mat"><thead><tr><th scope="col">Point de contrôle</th>' + prats.map(function (p) { return '<th scope="col" title="' + esc(p.nom) + '">' + esc(p.nom.replace(/^Dr\s+/i, '').split(' ')[0]) + '</th>'; }).join('') + '</tr></thead><tbody>'
      + DR_POINTS.map(function (pt) { return '<tr><th scope="row">' + esc(drCourt(pt)) + '</th>' + prats.map(function (p) { var v = mat[p.id][pt.c] || 0, a = mx ? v / mx : 0; return '<td' + (v ? ' style="background:rgba(160,29,20,' + (0.1 + a * 0.45).toFixed(2) + ')"' : '') + '>' + (v || '') + '</td>'; }).join('') + '</tr>'; }).join('')
      + '</tbody></table></section></div></div>';
    return h;
  }

  // ---------- Écran : réglages (direction) ----------
  function vDrReg() {
    var D = drEt();
    if (!drDirige()) return drEntete('Evydent Direction · Réglages', 'Réglages', '') + '<div class="dr-corps"><div class="card mu">Réservé à la direction.</div></div>';
    if (D.comptes == null) { D.comptes = []; sb.rpc('direction_comptes').then(function (r) { D.comptes = r.error ? [] : r.data || []; if (r.error) toast(msgErr(r.error)); render(); }); }
    var h = drEntete('Evydent Direction · Réglages', 'Réglages', 'Praticiens, signature du mail, accès');
    h += '<div class="dr-corps dr-reg"><section class="card dr-sec"><div class="row"><h2 class="grow">Praticiens contrôlés</h2><button class="btn l sm" data-act="drpajout">' + ico('plus', 18, 2.4) + ' Ajouter</button></div>'
      + drPrats(true).map(function (p) { return '<div class="dr-rl' + (p.actif ? '' : ' off') + '"><span class="grow">' + esc(p.nom) + (p.actif ? '' : ' <small class="mu">(masqué)</small>') + '</span><button class="btn l sm" data-drpren="' + p.id + '">Renommer</button><button class="btn l sm" data-drpact="' + p.id + '">' + (p.actif ? 'Masquer' : 'Réafficher') + '</button></div>'; }).join('') + '</section>';
    h += '<section class="card dr-sec"><div class="row"><h2 class="grow">Signature du mail</h2><button class="btn l sm" data-act="drsig">Modifier</button></div><p>' + (drSignature() ? esc(drSignature()) : '<span class="mu">Aucune</span>') + '</p></section>';
    h += '<section class="card dr-sec"><h2>Accès à Evydent Direction</h2><p class="mu">Seuls les comptes cochés ouvrent l’outil. « Direction » gère aussi les réglages et les accès. Le compte d’une personne se crée d’abord dans Evydent (Réglages › Équipe), avec son identifiant et son code.</p>'
      + (D.comptes || []).map(function (c) {
        var moi = S.session && c.id === S.session.user.id;
        return '<div class="dr-rl"><span class="grow"><b>' + esc(c.nom) + '</b> <small class="mu">' + esc(c.identifiant || '') + '</small></span><select data-dracc="' + c.id + '"' + (moi ? ' disabled title="Votre propre accès"' : '') + ' aria-label="Accès de ' + esc(c.nom) + '"><option value=""' + (!c.acces ? ' selected' : '') + '>Pas d’accès</option><option value="praticien"' + (c.acces === 'praticien' ? ' selected' : '') + '>Praticien</option><option value="direction"' + (c.acces === 'direction' ? ' selected' : '') + '>Direction</option></select></div>';
      }).join('') + '</section></div>';
    return h;
  }
  async function drPratAjout() {
    var n = await saisir('Ajouter un praticien', 'Nom tel qu’il apparaîtra dans le compte rendu et le mail (ex. « Dr Prénom Nom »).', { label: 'Nom', valeur: 'Dr ', ok: 'Ajouter' });
    if (!n || !n.trim() || n.trim() === 'Dr') return;
    var mx = drEt().prat.reduce(function (m, p) { return Math.max(m, p.ordre || 0); }, 0);
    sb.from('direction_praticiens').insert({ nom: n.trim(), ordre: mx + 1 }).select().single().then(function (r) { if (r.error) { toast(msgErr(r.error)); return; } drEt().prat.push(r.data); render(); });
  }
  async function drPratRen(id) {
    var p = drPrat(id); if (!p) return;
    var n = await saisir('Renommer ' + p.nom, 'Le nouveau nom s’affiche partout, y compris dans les anciens comptes rendus.', { label: 'Nom', valeur: p.nom, ok: 'Renommer' });
    if (!n || !n.trim() || n.trim() === p.nom) return;
    sb.from('direction_praticiens').update({ nom: n.trim() }).eq('id', p.id).then(function (r) { if (r.error) { toast(msgErr(r.error)); return; } p.nom = n.trim(); render(); });
  }
  function drPratAct(id) {
    var p = drPrat(id); if (!p) return;
    sb.from('direction_praticiens').update({ actif: !p.actif }).eq('id', p.id).then(function (r) { if (r.error) { toast(msgErr(r.error)); return; } p.actif = !p.actif; render(); });
  }
  async function drSig() {
    var n = await saisir('Signature du mail', 'Ligne ajoutée après « Bien cordialement, ».', { label: 'Signature', valeur: drSignature(), ok: 'Enregistrer' });
    if (n == null) return;
    sb.from('direction_parametres').upsert({ cle: 'signature', valeur: n.trim() }).then(function (r) { if (r.error) { toast(msgErr(r.error)); return; } drEt().par.signature = n.trim(); render(); });
  }
  function drAcces(id, role) {
    var D = drEt(), p = role ? sb.rpc('direction_donner_acces', { p_user: id, p_role: role }) : sb.rpc('direction_retirer_acces', { p_user: id });
    p.then(function (r) { if (r.error) toast(msgErr(r.error)); else toast('✔ Accès mis à jour'); D.comptes = null; render(); });
  }

  // ---------- Écran principal du module ----------
  function vDr() {
    var D = drEt();
    if (!D.etat) return '<p class="chargement">Chargement…</p>';
    if (!D.etat.acces) return vDrAcces();
    if (!D.pret) return D.err ? '<div class="dr-corps"><div class="card ban ko">' + esc(D.err) + '</div><button class="btn" data-act="drrecharge">Réessayer</button></div>' : '<p class="chargement">Chargement…</p>';
    if (S.tab === 'drhist') return vDrHist();
    if (S.tab === 'drcr') return vDrCR();
    if (S.tab === 'drsuivi') return vDrSuivi();
    if (S.tab === 'drreg') return vDrReg();
    return vDrSaisie();
  }

  // ---------- Événements du module ----------
  async function drAction(d, t) {
    var D = drEt();
    if (d.tab && DR_TABS.indexOf(d.tab) >= 0) { if (S.tab === 'drsaisie' && d.tab !== 'drsaisie' && !(await drQuitterForm())) return; if (S.tab === 'drsaisie' && D.f) D.f.modif = false; S.tab = d.tab; if (d.tab === 'drreg') D.comptes = null; render(); window.scrollTo(0, 0); return; }
    if (d.drdos) { if (+d.drdos === D.sel) return; if (!(await drQuitterForm())) return; drOuvrir(D.dos.filter(function (x) { return x.id === +d.drdos; })[0]); render(); return; }
    if (d.drper) { D.per = d.drper; render(); return; }
    if (d.drhper) { D.hper = d.drhper; render(); return; }
    if (d.drhp) { D.hPrat = +D.hPrat === +d.drhp ? null : +d.drhp; render(); return; }
    if (d.drjr) { var jr = d.drjr.split('|'); D.sPrat = +jr[0]; D.sJour = jr[1]; drOuvrir(null); S.tab = 'drsaisie'; render(); window.scrollTo(0, 0); return; }
    if (d.drpren) { drPratRen(+d.drpren); return; }
    if (d.drpact) { drPratAct(+d.drpact); return; }
    switch (d.act) {
      case 'drenreg': drEnregistrer(false); return;
      case 'drras': drEnregistrer(true); return;
      case 'drabsent': if (D.f && D.f.modif && !(await drQuitterForm())) return; drAbsent(); return;
      case 'drvenu': drVenu(); return;
      case 'drsuiv': if (D.f) { drOuvrir(drSuivant(D.f.id) || null); render(); } return;
      case 'drajout': drAjouter(); return;
      case 'drcoller': drColler(); return;
      case 'drsuppr': drSupprimer(); return;
      case 'drvoircr': if (!(await drQuitterForm())) return; if (D.f) D.f.modif = false; D.cPrat = D.sPrat; D.cDate = (D.f && D.f.date_controle && drDates(D.sPrat).indexOf(D.f.date_controle) >= 0) ? D.f.date_controle : null; S.tab = 'drcr'; render(); window.scrollTo(0, 0); return;
      case 'drcopier': drCopier(); return;
      case 'drmailto': drMailto(); return;
      case 'drpresente': drPresente(); return;
      case 'drimprimer': window.print(); return;
      case 'drpajout': drPratAjout(); return;
      case 'drsig': drSig(); return;
      case 'drrecharge': D.err = ''; drCharger(); return;
    }
  }
  async function drChange(e) {
    var t = e.target, d = t.dataset || {}, D = drEt(); if (!S.dr) return;
    if (d.drs === 'prat' || d.drs === 'jour') {
      if (!(await drQuitterForm())) { render(); return; }
      if (d.drs === 'prat') D.sPrat = +t.value || null; else if (t.value) D.sJour = t.value;
      drOuvrir(null); render(); return;
    }
    if (d.drs === 'cprat') { D.cPrat = +t.value || null; D.cDate = null; render(); return; }
    if (d.drs === 'cdate') { D.cDate = t.value || null; render(); return; }
    if (d.drs === 'hprat') { D.hPrat = +t.value || null; render(); return; }
    if (d.drpt && D.f) { D.f.an[d.drpt] = t.checked; D.f.modif = true; render(); if (t.checked && drPt(d.drpt).com) { var ta = document.querySelector('[data-drcom="' + d.drpt + '"]'); if (ta) ta.focus(); } return; }
    if (d.drf && D.f) { D.f[d.drf] = t.value; D.f.modif = true; if (d.drf === 'nom3' || d.drf === 'prenom3') render(); return; }
    if (d.dracc) { drAcces(d.dracc, t.value || null); return; }
  }
  function drSaisie(e) {
    var t = e.target, d = t.dataset || {}, D = drEt(); if (!S.dr || !D.f) return;
    if (d.drcom) { D.f.com[d.drcom] = t.value; D.f.modif = true; var vide = !t.value.trim(); if (vide !== t.classList.contains('manque')) render(); return; }
    if (d.drf) { if (d.drf === 'nom3' || d.drf === 'prenom3') { var v = t.value.toUpperCase(); if (v !== t.value) t.value = v; } D.f[d.drf] = t.value; D.f.modif = true; }
  }
  function drClavier(e) {
    var t = e.target;
    if (e.key === 'Enter' && t.tagName === 'TR' && t.dataset.drlig) { drVoirLigne(+t.dataset.drlig); return true; }
    if (e.key === 'Enter' && t.tagName === 'TR' && t.dataset.drcrx) { drVoirSeance(t.dataset.drcrx); return true; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && S.tab === 'drsaisie' && drEt().f) { drEnregistrer(false); return true; }
    return false;
  }
  function drVoirLigne(id) { var D = drEt(); D.cPrat = id; D.cDate = null; S.tab = 'drcr'; render(); window.scrollTo(0, 0); }

  // =====================================================================
  // 3. DÉMARRAGE du site séparé — connexion (mêmes comptes qu'Evydent), menu, rendu, clics.
  //    Pour un outil à part : garder tel quel. Pour l'intégrer à Evydent : à supprimer
  //    (drAction / drChange / drSaisie / drClavier à brancher dans les gestionnaires d'Evydent, drDemarrer() à la 1re ouverture).
  // =====================================================================
  function dernierId() { try { return localStorage.getItem('evy-dernier-id') || ''; } catch (e) { return ''; } }
  function vDrLogin() {
    var id = S.lid != null ? S.lid : dernierId();
    return '<div class="lg"><div class="lg-top"></div><div class="lg-in"><div class="lg-hd"><img class="lg-logo" src="../assets/logo-evydent.jpg" alt="Logo Evydent Val d’Yerres"><div class="lg-name">Evydent Direction</div><div class="lg-sub">Espace dentaire Val d’Yerres' + (C.env === 'dev' ? ' · site de test' : '') + '</div></div>'
      + '<form class="lg-card" id="lform" autocomplete="on"><h1>Bonjour</h1>'
      + '<label>Identifiant<input id="lid" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Votre identifiant Evydent" value="' + esc(id) + '"></label>'
      + '<label>Mot de passe<span class="lg-pw"><input id="lpw" name="password" type="password" autocomplete="current-password" placeholder="Votre mot de passe ou code"></span></label>'
      + (S.err ? '<p class="lg-err" role="alert">' + esc(S.err) + '</p>' : '')
      + '<button class="btn gold" id="lbtn" type="submit"' + (S.lbusy ? ' disabled' : '') + '>Se connecter</button>'
      + '<p class="lg-help">La même connexion qu’Evydent.</p></form>'
      + '<div class="lg-foot">Accès réservé à la direction et au dentiste référent<br><small>Version ' + esc(DR_VERSION) + '</small></div></div></div>';
  }
  function connexion(ev) {
    if (ev) ev.preventDefault();
    var id = ($('lid').value || '').trim(), pw = $('lpw').value;
    if (!id || !pw) { S.err = !id ? 'Tapez d’abord votre identifiant.' : 'Tapez votre mot de passe.'; S.lid = id; render(); return; }
    S.lbusy = true; S.lid = id; render();
    sb.auth.signInWithPassword({ email: emailDe(id), password: pw }).then(function (r) {
      S.lbusy = false;
      if (r.error) { S.err = msgErr(r.error); render(); var p = $('lpw'); if (p) p.focus(); return; }
      try { localStorage.setItem('evy-dernier-id', id); } catch (e) {}
      S.err = ''; S.lid = null; demarrer(r.data.session);
    });
  }
  function demarrer(session) {
    S.session = session; S.me = null; S.dr = null; render();
    sb.from('profils').select('*').eq('id', session.user.id).maybeSingle().then(function (r) {
      S.me = r.data || { nom: '?', actif: false };
      if (!S.me.actif) { drEt().etat = { acces: false }; render(); return; }
      drDemarrer();
    });
  }
  async function sortir() {
    if (S.tab === 'drsaisie' && !(await drQuitterForm())) return;
    sb.auth.signOut().then(function () { S.session = null; S.me = null; S.dr = null; S.tab = 'drsaisie'; render(); });
  }
  function railOn() { return !telephone() && window.innerWidth >= 900; }
  function railMini() { var v = null; try { v = localStorage.getItem('evy-rail'); } catch (e) {} return v ? v === 'mini' : tablette() || window.innerWidth < 1200; }
  function vDrRail() {
    var cur = S.tab, mini = railMini(), D = drEt();
    var aF = D.dos.filter(function (x) { return !x.date_controle; }).length;
    var it = function (tab, n, ic, b, at) { return '<button class="rail-l' + (cur === tab ? ' on' : '') + '" ' + (at || 'data-tab="' + tab + '"') + (cur === tab ? ' aria-current="page"' : '') + ' title="' + esc(n) + '"><span class="rail-i">' + ico(ic, 21, 2.1) + (b && mini ? '<em class="rail-p">' + b + '</em>' : '') + '</span><span class="rail-t">' + n + '</span>' + (b && !mini ? '<em class="rail-b">' + b + '</em>' : '') + '</button>'; };
    return '<nav class="rail" aria-label="Pages d’Evydent Direction"><div class="rail-hd"><img class="rail-lo" src="../assets/icone-192.png" alt="" aria-hidden="true"><b class="rail-t">Direction</b></div>'
      + it('drsaisie', 'Contrôle', 'drcontrole', aF) + it('drhist', 'Contrôles réalisés', 'calendrier') + it('drcr', 'Compte rendu', 'drcr') + it('drsuivi', 'Suivi des praticiens', 'graph')
      + (drDirige() ? it('drreg', 'Réglages', 'reglage') : '')
      + '<span class="rail-sp"></span>'
      + '<a class="rail-l" href="../" title="Retour à Evydent"><span class="rail-i">' + ico('maison', 21, 2.1) + '</span><span class="rail-t">Retour à Evydent</span></a>'
      + it('', 'Se déconnecter (' + esc((S.me && S.me.nom) || '') + ')', 'changer', null, 'data-act="drsortir"')
      + '<button class="rail-l rail-r" data-act="railmini" aria-label="' + (mini ? 'Afficher les noms des pages' : 'Réduire en icônes') + '" title="' + (mini ? 'Afficher les noms' : 'Réduire en icônes') + '"><span class="rail-i">' + ico(mini ? 'suiv' : 'prec', 20, 2.4) + '</span><span class="rail-t">' + (mini ? 'Afficher les noms' : 'Réduire en icônes') + '</span></button></nav>';
  }
  function vDrBarTel() {
    var t = S.tab;
    var it = function (tab, n, ic) { return '<button data-tab="' + tab + '" class="' + (t === tab ? 'on' : '') + '"' + (t === tab ? ' aria-current="page"' : '') + '><span class="bi">' + ico(ic, 24) + '</span><span>' + n + '</span></button>'; };
    return '<nav class="bnav tg dr-bnav" aria-label="Pages">' + it('drsaisie', 'Contrôle', 'drcontrole') + it('drhist', 'Réalisés', 'calendrier') + it('drcr', 'Compte rendu', 'drcr') + it('drsuivi', 'Suivi', 'graph') + (drDirige() ? it('drreg', 'Réglages', 'reglage') : '') + '<button data-act="drsortir"><span class="bi">' + ico('changer', 24) + '</span><span>Sortir</span></button></nav>';
  }
  // Rendu : le champ en cours garde le curseur (repéré par son id ou ses attributs data-)
  function poser(app, h) {
    var a = document.activeElement, sel = null, pos = null;
    if (a && a !== document.body && app.contains(a)) {
      if (a.id) sel = '#' + a.id;
      else { var at = [].filter.call(a.attributes, function (x) { return /^data-/.test(x.name); }).map(function (x) { return '[' + x.name + '="' + String(x.value).replace(/"/g, '\\"') + '"]'; }).join(''); sel = at || null; }
      try { pos = a.selectionStart; } catch (e) {}
    }
    app.innerHTML = h;
    if (sel) { var b = app.querySelector(sel); if (b && b.tagName !== 'SELECT') { b.focus({ preventScroll: true }); try { if (pos != null) b.setSelectionRange(pos, pos); } catch (e) {} } }
  }
  function render() {
    var app = $('app'), tel = telephone();
    document.body.classList.toggle('tablette', tablette());
    document.body.classList.toggle('ecran-lg', !S.session);
    if (!S.session) { document.body.classList.remove('rail-on', 'rail-mini', 'dr-on'); app.innerHTML = vDrLogin(); $('lform').addEventListener('submit', connexion); var i = $('lid').value ? $('lpw') : $('lid'); if (i && !tel) i.focus(); return; }
    var D = S.dr, dedans = !!(D && D.etat && D.etat.acces && D.pret && S.me);
    var on = dedans && railOn();
    document.body.classList.toggle('rail-on', on);
    document.body.classList.toggle('rail-mini', on && railMini());
    document.body.classList.toggle('dr-on', dedans);
    document.body.classList.toggle('dr-tel-on', dedans && !on);
    var h = S.me ? vDr() : '<p class="chargement">Chargement…</p>';
    poser(app, (on ? vDrRail() : '') + h + (dedans && !on ? vDrBarTel() : ''));
  }
  document.addEventListener('click', function (e) {
    if (!S.session || e.target.closest('.dlg-bg') || e.target.closest('#lform')) return;
    var lig = e.target.closest('tr[data-drlig]'); if (lig) { drVoirLigne(+lig.dataset.drlig); return; }
    var se = e.target.closest('tr[data-drcrx]'); if (se) { drVoirSeance(se.dataset.drcrx); return; }
    var t = e.target.closest('button'); if (!t) return;
    var d = t.dataset;
    if (d.act === 'railmini') { try { localStorage.setItem('evy-rail', railMini() ? 'large' : 'mini'); } catch (er) {} render(); return; }
    if (d.act === 'drsortir') { sortir(); return; }
    drAction(d, t);
  });
  document.addEventListener('change', function (e) { if (S.session && !e.target.closest('.dlg-bg')) drChange(e); });
  document.addEventListener('input', function (e) { if (S.session && !e.target.closest('.dlg-bg')) drSaisie(e); });
  document.addEventListener('keydown', function (e) { if (S.session && !e.target.closest('.dlg-bg') && drClavier(e)) e.preventDefault(); });
  window.addEventListener('beforeunload', function (e) { if (S.dr && S.dr.f && S.dr.f.modif) { e.preventDefault(); e.returnValue = ''; } });
  var largeur = window.innerWidth;
  window.addEventListener('resize', function () { var w = window.innerWidth; if ((w >= 900) !== (largeur >= 900) || (w >= 1200) !== (largeur >= 1200)) { largeur = w; render(); } });
  sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT' && S.session) { S.session = null; S.me = null; S.dr = null; render(); } });
  sb.auth.getSession().then(function (r) { var s = r.data && r.data.session; if (s) demarrer(s); else render(); });
})();
