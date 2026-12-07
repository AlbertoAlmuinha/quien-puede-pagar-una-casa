// lineas con etiqueta al final
/* global d3 */
import { COLOR, fmt, lienzo, esquivar, mostrarTip, ocultarTip, filaTip, duracion } from './utils.js';

export function crearLineas(nodo, datos, { series, anotacion }) {
  const porSerie = d3.group(datos, d => d.serie);
  const anios = [...new Set(datos.map(d => d.anio))].sort();

  function dibujar(animar) {
    const margen = { top: 20, right: 170, bottom: 34, left: 44 };
    const { svg, g, w, h } = lienzo(nodo, margen);
    const x = d3.scaleLinear().domain(d3.extent(anios)).range([0, w]);
    const y = d3.scaleLinear().domain([90, d3.max(datos, d => d.indice) * 1.04]).range([h, 0]).nice();

    g.append('g').attr('class', 'eje rejilla').call(d3.axisLeft(y).ticks(5).tickSize(-w).tickFormat(d3.format('d')));
    g.append('g').attr('class', 'eje').attr('transform', `translate(0,${h})`)
      .call(d3.axisBottom(x).ticks(Math.min(anios.length, w / 70)).tickFormat(d3.format('d')).tickSize(0).tickPadding(10));
    g.append('line').attr('class', 'base').attr('x1', 0).attr('x2', w).attr('y1', y(100)).attr('y2', y(100));
    g.append('text').attr('class', 'etq-suave').attr('x', 4).attr('y', y(100) + 16).text('2015 = 100');

    const linea = d3.line().x(d => x(d.anio)).y(d => y(d.indice)).curve(d3.curveMonotoneX);
    series.forEach((s, i) => {
      const filas = porSerie.get(s.serie);
      const p = g.append('path').datum(filas).attr('fill', 'none').attr('stroke', s.color)
        .attr('stroke-width', s.grosor ?? 3).attr('stroke-linecap', 'round').attr('d', linea);
      if (animar && duracion(1) > 0) {
        const L = p.node().getTotalLength();
        p.attr('stroke-dasharray', `${L} ${L}`).attr('stroke-dashoffset', L)
          .transition().delay(i * 450).duration(1100).ease(d3.easeCubicOut).attr('stroke-dashoffset', 0);
      }
      const ult = filas.at(-1);
      g.append('circle').attr('cx', x(ult.anio)).attr('cy', y(ult.indice)).attr('r', 4.5).attr('fill', s.color);
    });

    const etiquetas = esquivar(series.map(s => {
      const ult = porSerie.get(s.serie).at(-1);
      return { ...s, ult, y: y(ult.indice) };
    }), 34, h);
    const etq = g.selectAll('.etq-final').data(etiquetas).join('g').attr('class', 'etq-final')
      .attr('transform', d => `translate(${w + 12},${d.y})`);
    etq.append('text').attr('class', 'etq').attr('fill', d => d.color).attr('dy', '-0.1em').text(d => d.serie);
    etq.append('text').attr('class', 'etq-valor').attr('fill', d => d.color).attr('dy', '1.1em')
      .text(d => `${fmt.num(d.ult.indice)}${d.ult.anio < anios.at(-1) ? ` (${d.ult.anio})` : ''}`);

    if (anotacion && w > 400) anotacion({ g, x, y, w, h });

    // raton o flechas
    const regla = g.append('line').attr('class', 'guia').attr('y1', 0).attr('y2', h).style('opacity', 0);
    const marcar = (anio, donde) => {
      regla.attr('x1', x(anio)).attr('x2', x(anio)).style('opacity', 1);
      const filas = series.map(s => ({ s, d: porSerie.get(s.serie).find(r => r.anio === anio) })).filter(r => r.d);
      mostrarTip(`<div class="titulo">${anio}</div>` +
        filas.map(({ s, d }) => filaTip(s.serie, fmt.num(d.indice), s.color)).join(''), donde);
    };
    svg.on('pointermove', e => {
      const [mx] = d3.pointer(e, g.node());
      marcar(Math.round(x.invert(Math.max(0, Math.min(w, mx)))), e);
    }).on('pointerleave', () => { regla.style('opacity', 0); ocultarTip(); });

    let actual = anios.at(-1);
    svg.attr('tabindex', 0)
      .attr('aria-label', `Gráfico de líneas, índice 2015 = 100: ${series.map(s => {
        const u = porSerie.get(s.serie).at(-1); return `${s.serie} ${fmt.num(u.indice)} en ${u.anio}`;
      }).join('; ')}. Usa las flechas para recorrer los años.`)
      .on('keydown', e => {
        if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        actual = Math.max(anios[0], Math.min(anios.at(-1), actual + (e.key === 'ArrowRight' ? 1 : -1)));
        marcar(actual, regla.node());
      })
      .on('blur', () => { regla.style('opacity', 0); ocultarTip(); });
  }

  dibujar(true);
  return { redibujar: () => dibujar(false) };
}
