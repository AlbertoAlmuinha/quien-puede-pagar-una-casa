// hogares nuevos vs viviendas terminadas
/* global d3 */
import { COLOR, fmt, lienzo, mostrarTip, ocultarTip, filaTip, anotar, duracion } from './utils.js';

export function crearBrecha(nodo, filas) {
  function dibujar(animar) {
    const estrecho = nodo.clientWidth < 560;
    const margen = { top: 24, right: estrecho ? 70 : 170, bottom: 34, left: 56 };
    const { svg, g, w, h } = lienzo(nodo, margen);
    const x = d3.scalePoint().domain(filas.map(d => d.anio)).range([0, w]);
    const y = d3.scaleLinear().domain([0, 340000]).range([h, 0]);

    g.append('g').attr('class', 'eje').call(d3.axisLeft(y).tickValues([0, 100000, 200000]).tickSize(-w).tickFormat(d => (d ? `${d / 1000} mil` : '0')));
    g.append('g').attr('class', 'eje').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).tickSize(0).tickPadding(10));

    const area = d3.area().x(d => x(d.anio)).y0(d => y(d.terminadas)).y1(d => y(d.nuevos_hogares)).curve(d3.curveMonotoneX);
    g.append('path').datum(filas).attr('d', area).attr('fill', COLOR.viv3).attr('fill-opacity', animar ? 0 : 0.85)
      .transition().delay(duracion(animar ? 700 : 0)).duration(duracion(600)).attr('fill-opacity', 0.85);

    const series = [
      { campo: 'nuevos_hogares', nombre: 'Hogares nuevos', color: COLOR.renta },
      { campo: 'terminadas', nombre: 'Viviendas terminadas', color: COLOR.viv }
    ];
    series.forEach(s => {
      const linea = d3.line().x(d => x(d.anio)).y(d => y(d[s.campo])).curve(d3.curveMonotoneX);
      const p = g.append('path').datum(filas).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 3).attr('d', linea);
      if (animar && duracion(1) > 0) {
        const L = p.node().getTotalLength();
        p.attr('stroke-dasharray', `${L} ${L}`).attr('stroke-dashoffset', L).transition().duration(900).attr('stroke-dashoffset', 0);
      }
      g.selectAll(null).data(filas).join('circle').attr('cx', d => x(d.anio)).attr('cy', d => y(d[s.campo]))
        .attr('r', 4).attr('fill', '#fff').attr('stroke', s.color).attr('stroke-width', 2);
      g.selectAll(null).data(filas).join('text').attr('class', 'etq-valor').attr('fill', s.color)
        .attr('x', d => x(d.anio)).attr('y', d => y(d[s.campo]) + (s.campo === 'terminadas' ? 20 : -12)).attr('text-anchor', 'middle')
        .text(d => `${fmt.num(Math.round(d[s.campo] / 1000))} mil`);
      const u = filas.at(-1);
      const t = g.append('text').attr('x', w + 12).attr('y', y(u[s.campo])).attr('dy', '0.35em');
      t.append('tspan').attr('class', 'etq').attr('fill', s.color).text(estrecho ? '' : s.nombre);
    });

    if (!estrecho) {
      const hueco = d3.sum(filas, d => d.nuevos_hogares - d.terminadas);
      const medio = filas[2];
      anotar(g, {
        texto: `${fmt.num(Math.round(hueco / 1000) * 1000)} hogares más que viviendas nuevas en cinco años`,
        x: w + 12, y: y(170000), ancho: 160,
        desde: [w + 8, y(165000)], hasta: [x(medio.anio) + 30, y((medio.nuevos_hogares + medio.terminadas) / 2)], curva: 0.2
      });
    }

    g.append('g').selectAll('rect').data(filas).join('rect')
      .attr('x', d => x(d.anio) - w / filas.length / 2).attr('width', w / filas.length).attr('y', 0).attr('height', h)
      .attr('fill', 'transparent')
      .on('pointermove', (e, d) => mostrarTip(`<div class="titulo">${d.anio}</div>` +
        filaTip('Hogares nuevos', fmt.num(d.nuevos_hogares), COLOR.renta) +
        filaTip('Viviendas terminadas', fmt.num(d.terminadas), COLOR.viv) +
        filaTip('Hogares por vivienda nueva', d3.format('.1f')(d.nuevos_hogares / d.terminadas)), e))
      .on('pointerleave', ocultarTip);

    svg.attr('aria-label', `Líneas ${filas[0].anio}–${filas.at(-1).anio}: ` + filas.map(d =>
      `${d.anio}, ${fmt.num(d.nuevos_hogares)} hogares nuevos y ${fmt.num(d.terminadas)} viviendas terminadas`).join('; '));
  }
  dibujar(true);
  return { redibujar: () => dibujar(false) };
}
