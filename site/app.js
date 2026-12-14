(function () {
  'use strict';

  var doc = document;
  var dialog = doc.getElementById('work-dialog');
  var video = doc.getElementById('dlg-video');
  var dlgTitle = doc.getElementById('dlg-title');
  var dlgMeta = doc.getElementById('dlg-meta');
  var dlgTags = doc.getElementById('dlg-tags');

  /* Pixel font only when the file actually loads; otherwise keep system sizes. */
  if ('FontFace' in window) {
    var face = new FontFace('Ark Pixel 12', 'url(assets/ark-pixel-12.woff2)');
    face
      .load()
      .then(function (loaded) {
        doc.fonts.add(loaded);
        doc.documentElement.classList.add('pixel-type');
      })
      .catch(function () {
        /* fallback stack stays in place */
      });
  }

  /* Nav border after scroll */
  var nav = doc.getElementById('nav');
  function onScroll() {
    nav.classList.toggle('scrolled', window.scrollY > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* Reveal on view */
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    doc.querySelectorAll('.reveal').forEach(function (el) {
      io.observe(el);
    });
  } else {
    doc.querySelectorAll('.reveal').forEach(function (el) {
      el.classList.add('in');
    });
  }

  /* Works */
  function tagsFrom(value) {
    return String(value || '')
      .split(',')
      .map(function (s) {
        return s.trim();
      })
      .filter(Boolean);
  }

  function bindWork(card) {
    var poster = card.querySelector('.work-poster');
    if (!poster) return;
    poster.addEventListener('click', function () {
      openWork({
        title: card.dataset.title || '作品',
        meta: card.dataset.meta || '',
        tags: tagsFrom(card.dataset.tags),
        video: card.dataset.video || '',
        poster: card.dataset.poster || ''
      });
    });
  }

  function openWork(work) {
    if (!dialog || !video) {
      if (work.video) window.open(work.video, '_blank', 'noopener');
      return;
    }
    dlgTitle.textContent = work.title;
    dlgMeta.textContent = work.meta;
    dlgTags.textContent = work.tags.join(' · ');
    video.poster = work.poster;
    video.src = work.video;
    dialog.showModal();
    var playback = video.play();
    if (playback && playback.catch) playback.catch(function () {});
  }

  function closeWork() {
    if (!dialog.open) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
    dialog.close();
  }

  if (dialog) {
    dialog.querySelector('.dlg-close').addEventListener('click', closeWork);
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeWork();
    });
    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeWork();
    });
  }

  doc.querySelectorAll('[data-work]').forEach(bindWork);

  function makeCard(work) {
    var article = doc.createElement('article');
    article.className = 'work-card';
    article.dataset.work = '';
    article.dataset.id = work.id || '';
    article.dataset.title = work.title || '';
    article.dataset.meta = work.meta || '';
    article.dataset.video = work.video || '';
    article.dataset.poster = work.poster || '';
    article.dataset.tags = (work.tags || []).join(',');

    var button = doc.createElement('button');
    button.type = 'button';
    button.className = 'work-poster';
    button.setAttribute('aria-label', '播放 ' + (work.title || '作品'));

    var img = doc.createElement('img');
    img.src = work.poster || '';
    img.alt = work.title || '';
    img.loading = 'lazy';
    button.appendChild(img);

    if (work.duration) {
      var badge = doc.createElement('span');
      badge.className = 'work-badge';
      badge.textContent = work.duration;
      button.appendChild(badge);
    }
    article.appendChild(button);

    var info = doc.createElement('div');
    info.className = 'work-info';
    var h3 = doc.createElement('h3');
    h3.textContent = work.title || '';
    info.appendChild(h3);
    if (work.blurb) {
      var p = doc.createElement('p');
      p.textContent = work.blurb;
      info.appendChild(p);
    }
    if (work.tags && work.tags.length) {
      var ul = doc.createElement('ul');
      ul.className = 'tags';
      work.tags.forEach(function (tag) {
        var li = doc.createElement('li');
        li.textContent = tag;
        ul.appendChild(li);
      });
      info.appendChild(ul);
    }
    article.appendChild(info);
    article.classList.add('reveal', 'in');
    bindWork(article);
    return article;
  }

  fetch('data/works.json', { cache: 'no-cache' })
    .then(function (res) {
      return res.ok ? res.json() : null;
    })
    .then(function (data) {
      if (!data || !Array.isArray(data.works)) return;
      var grid = doc.getElementById('work-grid');
      var empty = grid.querySelector('.work-empty');
      var known = {};
      grid.querySelectorAll('[data-work]').forEach(function (el) {
        if (el.dataset.id) known[el.dataset.id] = true;
      });
      data.works.forEach(function (work) {
        if (known[work.id]) return;
        grid.insertBefore(makeCard(work), empty);
      });
    })
    .catch(function () {
      /* static demo card still works without the JSON */
    });

  var year = doc.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
