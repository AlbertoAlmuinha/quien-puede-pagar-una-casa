/* global d3 */

export const COLOR = {
  viv: '#B83A4B', viv2: '#D9838E', viv3: '#F2D0D4', renta: '#23395B', renta2: '#9DB0C8',
  gris: '#9A9A9A', ctx: '#DDDDDD', tinta: '#2B2B2B', suave: '#6B6B6B', fondo: '#FFFFFF'
};

// texto con flecha curva opcional (desde -> hasta)
export function anotar(g, { texto, x, y, desde, hasta, ancla = 'start', curva = 0.3, ancho = 220 }) {
  const t = g.append('text').attr('class', 'nota').attr('x', x).attr('y', y).attr('text-anchor', ancla);
  // partir en lineas
  const palabras = texto.split(' ');
  let linea = [], n = 0;
  let tspan = t.append('tspan').attr('x', x).attr('dy', 0);
  palabras.forEach(p => {
    linea.push(p);
    tspan.text(linea.join(' '));
    if (tspan.node().getComputedTextLength() > ancho && linea.length > 1) {
      linea.pop(); tspan.text(linea.join(' '));
      linea = [p]; n += 1;
      tspan = t.append('tspan').attr('x', x).attr('dy', '1.25em').text(p);
    }
  });
  if (desde && hasta) {
    const [x0, y0] = desde, [x1, y1] = hasta;
    const mx = (x0 + x1) / 2 - curva * (y1 - y0), my = (y0 + y1) / 2 + curva * (x1 - x0);
    g.append('path').attr('class', 'flecha').attr('d', `M${x0},${y0} Q${mx},${my} ${x1},${y1}`);
    const ang = Math.atan2(y1 - my, x1 - mx), L = 7;
    g.append('path').attr('class', 'flecha').attr('d',
      `M${x1 - L * Math.cos(ang - 0.45)},${y1 - L * Math.sin(ang - 0.45)} L${x1},${y1} L${x1 - L * Math.cos(ang + 0.45)},${y1 - L * Math.sin(ang + 0.45)}`);
  }
  return t;
}

export const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const duracion = ms => (reducirMovimiento ? 0 : ms);

d3.formatDefaultLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ' €'] });
export const fmt = {
  pct: d => `${d3.format('.1f')(d)} %`,
  pct0: d => `${d3.format('.0f')(d)} %`,
  num: d => d3.format(',.0f')(d),
  eur: d => `${d3.format(',.0f')(d)} €`,
  eur2: d => `${d3.format(',.2f')(d)} €`,
  // redondear antes para no sacar +0 / -0
  signo: (d, dec = 0) => {
    const r = +d.toFixed(dec);
    return (r > 0 ? '+' : r < 0 ? '−' : '') + d3.format(`,.${dec}f`)(Math.abs(r));
  }
};

// tooltip
const tip = d3.select('body').append('div').attr('class', 'tooltip').attr('aria-hidden', 'true');

function colocar(x, y) {
  const { width, height } = tip.node().getBoundingClientRect();
  const pad = 14;
  let left = x + pad, top = y + pad;
  if (left + width > window.innerWidth - 8) left = x - width - pad;
  if (top + height > window.innerHeight - 8) top = y - height - pad;
  tip.style('left', `${Math.max(8, left)}px`).style('top', `${Math.max(8, top)}px`);
}
// donde: evento del raton o elemento (teclado)
export function mostrarTip(html, donde) {
  tip.html(html).classed('visible', true);
  if (donde instanceof Element) {
    const r = donde.getBoundingClientRect();
    colocar(r.right, r.top);
  } else {
    colocar(donde.clientX, donde.clientY);
  }
}
export function ocultarTip() { tip.classed('visible', false); }
export const filaTip = (etiqueta, valor, color) =>
  `<div class="fila"><span${color ? ` style="color:${color};font-weight:600"` : ''}>${etiqueta}</span><span>${valor}</span></div>`;

export function lienzo(nodo, margen, alto) {
  const ancho = nodo.clientWidth;
  const h = alto ?? Math.max(300, nodo.clientHeight);
  d3.select(nodo).selectAll('svg').remove();
  const svg = d3.select(nodo).append('svg')
    .attr('width', ancho).attr('height', h).attr('viewBox', `0 0 ${ancho} ${h}`)
    .attr('role', 'img');
  const g = svg.append('g').attr('transform', `translate(${margen.left},${margen.top})`);
  return { svg, g, w: ancho - margen.left - margen.right, h: h - margen.top - margen.bottom, ancho, alto: h };
}

// separa etiquetas que se pisan
export function esquivar(items, minimo, limiteInf) {
  const orden = [...items].sort((a, b) => a.y - b.y);
  for (let i = 1; i < orden.length; i++) {
    if (orden[i].y - orden[i - 1].y < minimo) orden[i].y = orden[i - 1].y + minimo;
  }
  const exceso = orden.length ? orden.at(-1).y - limiteInf : 0;
  if (exceso > 0) orden.forEach(d => { d.y -= exceso; });
  return items;
}

export function selector(nodo, opciones, valor, alCambiar, etiqueta) {
  const raiz = d3.select(nodo).html('').attr('role', 'group').attr('aria-label', etiqueta);
  raiz.selectAll('button').data(opciones).join('button')
    .attr('type', 'button').attr('class', 'chip')
    .attr('aria-pressed', d => d.valor === valor)
    .text(d => d.etiqueta)
    .on('click', (e, d) => {
      raiz.selectAll('button').attr('aria-pressed', o => o.valor === d.valor);
      alCambiar(d.valor);
    });
}

// tabla con los datos del grafico (se cierra con Esc)
export function tablaDatos(nodo, filas, columnas) {
  const figura = nodo.closest('figure');
  const idPanel = `${nodo.id}-panel`;
  d3.select(figura).select(`#${idPanel}`).remove();
  const boton = d3.select(nodo).html('').append('button').attr('type', 'button').attr('class', 'btn-tabla')
    .attr('aria-expanded', 'false').attr('aria-controls', idPanel);
  const panel = d3.select(figura).append('div').attr('class', 'tabla-panel').attr('id', idPanel)
    .attr('role', 'region').attr('aria-label', 'Datos del gráfico en tabla').property('hidden', true);
  const cabecera = panel.append('div').attr('class', 'tabla-cabecera');
  cabecera.append('span').text('Datos del gráfico');
  const cerrar = cabecera.append('button').attr('type', 'button').attr('class', 'chip').text('✕ Volver al gráfico');

  const fijar = abierta => {
    panel.property('hidden', !abierta);
    boton.attr('aria-expanded', abierta).text(abierta ? 'Ocultar la tabla' : 'Ver los datos en una tabla');
    if (abierta) cerrar.node().focus();
  };
  fijar(false);
  boton.on('click', () => fijar(panel.property('hidden')));
  cerrar.on('click', () => { fijar(false); boton.node().focus(); });
  panel.on('keydown', e => { if (e.key === 'Escape') { fijar(false); boton.node().focus(); } });

  const t = panel.append('div').attr('class', 'tabla-scroll').append('table');
  t.append('thead').append('tr').selectAll('th').data(columnas).join('th').attr('scope', 'col').text(c => c.titulo);
  t.append('tbody').selectAll('tr').data(filas).join('tr')
    .selectAll('td').data(f => columnas.map(c => (c.formato ? c.formato(f[c.campo]) : f[c.campo])))
    .join('td').text(d => d ?? '—');
}
