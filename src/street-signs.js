import { signs, crossing } from './crossing.js';

// Reuse the same high-resolution artwork on WebGL signs and the Canvas fallback.
export function signFace(type) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = type === 'warning' ? 748 : type === 'limit' ? 660 : 512;
  const c = canvas.getContext('2d');
  const ink = '#13202b', yellow = '#ffcb10', paper = '#fffef9';
  c.lineCap = 'round';
  c.lineJoin = 'round';
  function path(points, color, weight = 0, closed = false) {
    c.beginPath();
    for (const [i, [x, y]] of points.entries()) {
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    if (closed) c.closePath();
    if (weight) {
      c.strokeStyle = color;
      c.lineWidth = weight;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function disk(x, y, radius, color, weight = 0) {
    c.beginPath();
    c.arc(x, y, radius, 0, 2 * Math.PI);
    if (weight) {
      c.lineWidth = weight;
      c.strokeStyle = color;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function rect(x, y, w, h, r, color) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.fillStyle = color;
    c.fill();
  }
  function label(text, x, y, size, width) {
    c.font = '900 ' + size + 'px Arial, "Microsoft YaHei", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = ink;
    c.fillText(text, x, y, width);
  }
  function board(y, h, text, size, arrow = true) {
    rect(16, y, 480, h, 20, paper);
    rect(21, y + 5, 470, h - 10, 17, ink);
    rect(31, y + 15, 450, h - 30, 10, paper);
    label(text, arrow ? 218 : 256, y + h * 0.54, size, arrow ? 320 : 414);
    if (!arrow) return;
    const cy = y + h / 2;
    path([[400, cy - 10], [428, cy - 40], [456, cy - 10]], ink, 15);
    path([[428, cy - 36], [428, cy + 40]], ink, 16);
  }
  function walker(x, y, scale, background) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    for (let n = -2; n <= 2; n++) {
      const left = 48 * n - 22;
      path([[left, 94], [left + 25, 94], [left + 51, 141], [left + 25, 141]], ink);
    }
    const legs = [[-42, 126], [-35, 92], [0, 55], [12, 94], [39, 128]];
    path(legs, background, 36);
    path(legs, ink, 21);
    path([[-15, 3], [12, 3], [15, 63], [-15, 63]], ink);
    path([[-49, 59], [-27, 40], [-11, 10], [10, 10], [43, 39], [44, 67]], ink, 16);
    disk(0, -25, 20, ink);
    c.restore();
  }
  if (type === 'warning') {
    board(2, 145, (crossing.center - signs[0].s) + ' m', 103);
    const triangle = [[256, 177], [484, 564], [28, 564]];
    path(triangle, yellow, 47, true);
    path(triangle, yellow);
    path(triangle, ink, 29, true);
    walker(256, 356, 1.16, yellow);
    board(590, 156, '注意行人', 97, false);
  } else if (type === 'limit') {
    disk(256, 256, 255, paper);
    disk(256, 256, 222, '#df271e', 56);
    for (const x of [185, 327]) disk(x, 181, 43, ink, 11);
    path([[185, 181], [224, 120], [257, 181], [185, 181]], ink, 10);
    path([[257, 181], [299, 120], [224, 120], [211, 97]], ink, 10);
    path([[194, 97], [232, 97]], ink, 11);
    path([[327, 181], [288, 91], [316, 91]], ink, 10);
    label(String(crossing.limit), 256, 316, 176, 279);
    label('km/h', 256, 411, 56, 194);
    board(517, 141, (crossing.center - signs[1].s) + ' m', 91);
  } else {
    rect(0, 0, 512, 512, 22, paper);
    rect(7, 7, 498, 498, 16, ink);
    rect(17, 17, 478, 478, 12, yellow);
    const triangle = [[256, 52], [469, 442], [43, 442]];
    path(triangle, paper, 11, true);
    path(triangle, paper);
    walker(252, 226, 1.25, paper);
  }
  return canvas;
}
