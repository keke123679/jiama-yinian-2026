// 甲马印谱：进入主流程后的传统 / 当代甲马小谱
(function () {
  'use strict';

  var dialog = document.getElementById('archive-dialog');
  var openBtn = document.getElementById('archive-btn');
  var closeBtn = document.getElementById('archive-close');
  var grid = document.getElementById('archive-grid');

  if (!dialog || !openBtn || !grid) return;

  var items = [
    {
      name: '甲马神将',
      tag: '传统 · 送愿',
      image: './微信图片_20261114152929_1470_2.jpg',
      note:
        '甲马又称纸马。旧时乡人把神像与坐骑刻在木版上，印成纸马焚化，请神即刻启程。骑马的神将，驮的就是人的愿。',
    },
    {
      name: '好人相逢',
      tag: '传统 · 人缘',
      image: './jiama-cutout.png',
      note:
        '愿出门遇好人，往来皆善缘。旧时人家把它贴在门边，或随纸马焚化，祈人缘、姻缘与贵人相助。',
    },
    {
      name: '摸鱼之神',
      tag: '当代 · 闲愿',
      image: './微信图片_20261102231008_1412_2.jpg',
      note:
        '忙里偷闲，劳逸有度。今天的甲马不只祈神，也替普通人的小愿望刻一版——上班摸鱼，也算一种民生。',
    },
  ];

  function buildCards() {
    grid.innerHTML = '';

    items.forEach(function (item) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'archive-card';

      var figure = document.createElement('span');
      figure.className = 'archive-card-figure';

      var img = document.createElement('img');
      img.src = item.image;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      figure.appendChild(img);

      var head = document.createElement('span');
      head.className = 'archive-card-head';

      var name = document.createElement('span');
      name.className = 'archive-card-name';
      name.textContent = item.name;

      var tag = document.createElement('span');
      tag.className = 'archive-card-tag';
      tag.textContent = item.tag;

      head.appendChild(name);
      head.appendChild(tag);

      var note = document.createElement('span');
      note.className = 'archive-note';
      note.textContent = item.note;

      card.appendChild(figure);
      card.appendChild(head);
      card.appendChild(note);

      card.addEventListener('click', function () {
        card.classList.toggle('is-open');
      });

      grid.appendChild(card);
    });
  }

  function openArchive() {
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function closeArchive() {
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  }

  buildCards();

  openBtn.addEventListener('click', openArchive);

  if (closeBtn) {
    closeBtn.addEventListener('click', closeArchive);
  }

  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) closeArchive();
  });
})();
