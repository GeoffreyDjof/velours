'use strict';

function moonPanel(moments, again = false) {
  const { cats } = game.state;
  const frames = moments.map(({ id, skin, duo }) => {
    const name = cats.find((c) => c.skin === skin).name;
    const title = () => memoryTitle(id) ?? t(wishes[id]);
    const label = id === 'sleep' ? tHtml('moon.sleep', { name }) : duo ?
      tHtml('moon.pair', { first: cats[0].name, second: cats[1].name, moment: title() }) :
      tHtml('moon.moment', { name, moment: title() });
    return '<div><canvas width="240" height="180" role="img" aria-label="' + label + '"></canvas></div>';
  });
  return '<div class="crescent">' + icon('moon') + '</div>' +
    '<div class="moments">' + frames.join('') + '</div>' +
    '<div class="moon-actions"><button data-act="dream" aria-label="' +
    t(again ? 'wild.again' : 'wild.tonight') + '">' + icon('cloud') + '</button>' +
    '<button autofocus data-act="sun" aria-label="' + t('moon.sun') + '">' + icon('sun') + '</button>' +
    '<button class="paper" data-act="journal" aria-label="' + t('journal') + '">' + icon('book') + '</button></div>';
}

function showMoon(moments) {
  $('#toast').hidden = true;
  $('.moments').querySelectorAll('canvas').forEach((el, i) => paintMoment(el, moments[i]));
}

function momentBackdrop(g, room) {
  const [sky, floor, trim] = {
    salon: ['#ffda99', '#ed9374', '#ba5d4c'],
    box: ['#86c7c5', '#71a696', '#437f81'],
    terrasse: ['#97dce6', '#84c8a9', '#458687'],
    cour: ['#b2d8af', '#edc292', '#bd795c'],
  }[room];
  const fade = g.createLinearGradient(0, 0, 0, 140);
  fade.addColorStop(0, sky);
  fade.addColorStop(1, '#fff3cb');
  g.fillStyle = fade;
  g.fillRect(0, 0, 240, 180);
  g.fillStyle = room === 'salon' ? '#fff7cf55' : trim + '77';
  for (let x = 0; x < 240; x += 24) {
    if (room === 'cour') g.fillRect(x, 99 - x % 48 / 2, 20, 50);
    else if (room === 'terrasse') g.fillRect(x, 97, 5, 50);
    else g.fillRect(x, 0, 10, 140);
  }
  g.fillRect(0, room === 'terrasse' ? 92 : 113, 240, 8);
  g.fillStyle = floor;
  g.fillRect(0, 139, 240, 41);
  g.fillStyle = trim;
  g.fillRect(0, 133, 240, 6);
  g.fillStyle = '#fff6db';
  const star = new Path2D('M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10');
  for (const [x, y] of [[22, 38], [104, 22], [210, 132], [132, 93]]) {
    g.save();
    g.translate(x, y);
    g.fill(star);
    g.restore();
  }
}

function sleepingCat(g, skin, bed) {
  const box = bed === 'box';
  function cushion(x, y, w, h, color) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, 22);
    g.fill();
  }
  if (box) {
    g.fillStyle = '#915339';
    g.fill(new Path2D('M31 121L45 81H195L209 121Z'));
  } else {
    cushion(20, 52, 200, 104, '#bf5960');
    cushion(25, 58, 190, 90, '#e98271');
    cushion(4, 99, 232, 65, '#b34551');
    cushion(10, 106, 220, 48, '#ffa18a');
  }
  g.save();
  g.translate(120, 136);
  g.scale(1.4, 1.4);
  drawCat(g, { skin, pose: 'sleep', dir: box ? -1 : 1, t: 1.3 });
  g.restore();
  if (box) {
    g.fillStyle = '#ca8047';
    g.fill(new Path2D('M30 126H210L201 168H39Z'));
    g.fillStyle = '#f6bc75';
    g.fill(new Path2D('M30 126H210L226 148H14Z'));
    g.fillStyle = '#ffdc9c';
    g.fillRect(107, 126, 26, 22);
  }
}

function momentPair(g, skin, id, witness) {
  const miso = skin === 'miso';
  const other = miso ? 'plume' : 'miso';
  const pose = ['politesse', 'cuddle'].includes(id) ? 'sleep' : id === 'race' ? 'sprint' : 'watch';
  const scale = pose === 'sprint' ? 0.84 : 0.94;
  g.fillStyle = miso ? '#c56862' : '#438c86';
  g.beginPath();
  g.ellipse(120, 146, 111, 24, 0, 0, tau);
  g.fill();
  function draw(skin, x, y, dir, pose, scale, opacity = 1) {
    g.save();
    g.globalAlpha *= opacity;
    g.translate(x, y);
    g.scale(scale, scale);
    drawCat(g, { skin, pose, dir, t: 1.3 });
    g.restore();
  }
  if (witness) draw(other, 181, 137, -1, 'watch', 0.5, 0.8);
  else draw(other, 164, 143, pose === 'sprint' ? 1 : -1, pose, scale);
  draw(skin, witness ? 85 : 76, 156, 1, pose, scale);
}

function paintMoment(canvas, { room, id, skin, icon: glyph, bed, duo, witness }) {
  const g = canvas.getContext('2d');
  momentBackdrop(g, bed === 'box' ? 'box' : room);
  if (bed) sleepingCat(g, skin, bed);
  else if (duo || witness) momentPair(g, skin, id, witness);
  else {
    const face = document.createElement('canvas');
    face.width = face.height = 144;
    portrait(face, skin);
    g.drawImage(face, 2, 27);
  }
  // Rasteriser le même pictogramme vectoriel que sur la scène, sans ressource externe.
  const scene = bed || duo || witness;
  const size = scene ? 48 : 75;
  const x = scene ? 120 : 182;
  const y = scene ? 35 : 65;
  g.fillStyle = '#fff9e6';
  g.beginPath();
  g.arc(x, y, size * 0.64, 0, tau);
  g.fill();
  const image = new Image();
  image.onload = () => g.drawImage(image, x - size / 2, y - size / 2, size, size);
  const holder = document.createElement('span');
  holder.innerHTML = icon(glyph);
  const svg = holder.firstElementChild;
  svg.setAttribute('color', '#693d2d');
  svg.setAttribute('width', '96');
  svg.setAttribute('height', '96');
  image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
}
