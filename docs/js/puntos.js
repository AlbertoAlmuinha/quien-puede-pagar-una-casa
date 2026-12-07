// lollipop horizontal o vertical, con linea de referencia opcional
/* global d3 */
import { COLOR, lienzo, mostrarTip, ocultarTip, duracion } from './utils.js';

export function crearPuntos(nodo, opciones) {
  const { filas, formato, color, tip, descripcion, referencia, anotacion, maximo,
          vertical = false, margenIzq = 140 } = opciones;

  function dibujar(animar) {
    const estrecho = nodo.clientWidth < 560;
    const margen = vertical
      ? { top: 36, right: 16, bottom: 46, left: 46 }
      : { top: 10, right: estrecho ? 56 : 210, bottom: 10, left: estrecho ? Math.min(margenIzq, 108) : margenIzq };
    const { svg, g, w, h } = lienzo(nodo, margen);
    const max = maximo ?? d3.max(filas, d => d.valor) * 1.05;
    const banda = d3.scaleBand().domain(filas.map(d => d.etiqueta)).range(vertical ? [0, w] : [0, h]).padding(0.4);
    const val = d3.scaleLinear().domain([0, max]).range(vertical ? [h, 0] : [0, w]);
    const centro = d => banda(d.etiqueta) + banda.bandwidth() / 2;
    const radio = Math.max(4, Math.min(8, banda.bandwidth() / 2.4));
    const t = d3.transition().duration(duracion(animar ? 800 : 0)).ease(d3.easeCubicOut);

    if (vertical) {
      g.append('g').attr('class', 'eje').call(d3.axisLeft(val).ticks(5).tickSize(-w).tickFormat(d => `${d} %`));
      g.append('g').attr('class', 'eje').attr('transform', `translate(0,${h})`).call(d3.axisBottom(banda).tickSize(0).tickPadding(12))
        .selectAll('text').style('fill', COLOR.tinta).style('font-size', '13px')
        .style('font-weight', (e, i) => (filas[i].destacado ? 700 : 400));
    } else {
      g.append('line').attr('class', 'base').attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', h);
    }

    if (referencia) {
      const p = val(referencia.valor);
      const linea = g.append('line').attr('class', 'guia').attr('stroke', referencia.color ?? COLOR.renta);
      if (vertical) linea.attr('x1', 0).attr('x2', w).attr('y1', p).attr('y2', p);
      else linea.attr('x1', p).attr('x2', p).attr('y1', -4).attr('y2', h);
      g.append('text').attr('class', 'etq-suave').attr('fill', referencia.color ?? COLOR.renta)
        .style('fill', referencia.color ?? COLOR.renta).style('font-weight', 600)
        .attr('x', vertical ? w : p + 6).attr('y', vertical ? p - 6 : h - 2)
        .attr('text-anchor', vertical ? 'end' : 'start').text(referencia.etiqueta);
    }

    const fila = g.selectAll('.fila').data(filas).join('g').attr('class', 'fila');
    if (tip) fila.on('pointermove', (e, d) => mostrarTip(tip(d), e)).on('pointerleave', ocultarTip);

    const palo = fila.append('line').attr('stroke', d => color(d)).attr('stroke-width', d => (d.destacado ? 2.5 : 1.5));
    const punto = fila.append('circle').attr('r', d => (d.destacado ? radio + 1.5 : radio)).attr('fill', d => color(d));
    const valor = fila.append('text').attr('class', d => (d.destacado ? 'etq-grande' : 'etq-valor'))
      .attr('fill', d => (d.destacado ? color(d) : COLOR.suave)).text(d => formato(d.valor));

    if (vertical) {
      palo.attr('x1', centro).attr('x2', centro).attr('y1', h).attr('y2', h)
        .transition(t).attr('y2', d => val(d.valor));
      punto.attr('cx', centro).attr('cy', h).transition(t).attr('cy', d => val(d.valor));
      valor.attr('x', centro).attr('text-anchor', 'middle').attr('y', d => val(d.valor) - radio - 8)
        .style('font-size', d => (d.destacado ? '20px' : '15px'));
    } else {
      fila.append('text').attr('class', d => (d.destacado ? 'etq' : 'etq-valor'))
        .attr('x', -10).attr('y', centro).attr('dy', '0.35em').attr('text-anchor', 'end')
        .attr('fill', d => (d.destacado ? color(d) : COLOR.tinta)).text(d => d.etiqueta);
      palo.attr('y1', centro).attr('y2', centro).attr('x1', 0).attr('x2', 0).transition(t).attr('x2', d => val(d.valor));
      punto.attr('cy', centro).attr('cx', 0).transition(t).attr('cx', d => val(d.valor));
      valor.attr('y', centro).attr('dy', '0.35em').attr('x', d => val(d.valor) + radio + 6);
    }
    valor.style('opacity', animar ? 0 : 1).transition().delay(duracion(animar ? 650 : 0)).style('opacity', 1);

    if (anotacion && !estrecho) anotacion({ g, val, banda, centro, w, h, vertical });
    svg.attr('aria-label', descripcion);
  }

  dibujar(true);
  return { redibujar: () => dibujar(false) };
}
