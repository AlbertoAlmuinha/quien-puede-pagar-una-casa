// España frente al resto de la UE
/* global d3 */
import { COLOR, fmt, lienzo, esquivar, mostrarTip, ocultarTip, filaTip } from './utils.js';

export function crearEspagueti(nodo, datos) {
  let sexo = 'T';

  function dibujar() {
    const filas = datos.filter(d => d.sexo === sexo);
    const porPais = d3.group(filas, d => d.geo);
    const margen = { top: 16, right: 110, bottom: 34, left: 44 };
    const { svg, g, w, h } = lienzo(nodo, margen);
    const x = d3.scaleLinear().domain(d3.extent(filas, d => d.anio)).range([0, w]);
    const y = d3.scaleLinear().domain([0, 100]).range([h, 0]);
    g.append('g').attr('class', 'eje rejilla').call(d3.axisLeft(y).ticks(5).tickSize(-w).tickFormat(d => `${d} %`));
    g.append('g').attr('class', 'eje').attr('transform', `translate(0,${h})`)
      .call(d3.axisBottom(x).ticks(8).tickFormat(d3.format('d')).tickSize(0).tickPadding(10));

    const linea = d3.line().defined(d => d.pct != null).x(d => x(d.anio)).y(d => y(d.pct));
    const resto = [...porPais].filter(([geo]) => !['ES', 'EU27_2020'].includes(geo));
    g.append('g').selectAll('path').data(resto).join('path')
      .attr('fill', 'none').attr('stroke', COLOR.ctx).attr('stroke-width', 1.4).attr('d', ([, v]) => linea(v))
      .on('pointermove', function (e, [, v]) {
        d3.select(this).attr('stroke', COLOR.gris).attr('stroke-width', 2.4).raise();
        const u = v.at(-1);
        mostrarTip(`<div class="titulo">${u.pais}</div>` + filaTip(String(u.anio), fmt.pct(u.pct)), e);
      })
      .on('pointerleave', function () { d3.select(this).attr('stroke', COLOR.ctx).attr('stroke-width', 1.4); ocultarTip(); });

    const foco = [{ geo: 'EU27_2020', color: COLOR.renta, nombre: 'UE-27' }, { geo: 'ES', color: COLOR.viv, nombre: 'España' }];
    foco.forEach(f => g.append('path').datum(porPais.get(f.geo)).attr('fill', 'none').attr('stroke', f.color)
      .attr('stroke-width', 3.5).attr('d', linea));
    const etq = esquivar(foco.map(f => {
      const u = porPais.get(f.geo).at(-1); return { ...f, u, y: y(u.pct) };
    }), 34, h);
    etq.forEach(f => {
      g.append('circle').attr('cx', x(f.u.anio)).attr('cy', y(f.u.pct)).attr('r', 5).attr('fill', f.color);
      const t = g.append('g').attr('transform', `translate(${w + 10},${f.y})`);
      t.append('text').attr('class', 'etq').attr('fill', f.color).attr('dy', '-0.1em').text(f.nombre);
      t.append('text').attr('class', 'etq-grande').attr('fill', f.color).attr('dy', '1.1em').text(fmt.pct(f.u.pct));
    });
    const es0 = porPais.get('ES')[0];
    g.append('text').attr('class', 'etq-valor').attr('fill', COLOR.viv).attr('x', x(es0.anio)).attr('y', y(es0.pct) - 10)
      .text(`${fmt.pct(es0.pct)} en ${es0.anio}`);

    const es = porPais.get('ES'), ue = porPais.get('EU27_2020');
    svg.attr('aria-label', `Líneas ${es[0].anio}–${es.at(-1).anio} de jóvenes de 18 a 34 años que viven con sus padres. España pasa de ` +
      `${fmt.pct(es[0].pct)} a ${fmt.pct(es.at(-1).pct)}; la UE-27 termina en ${fmt.pct(ue.at(-1).pct)}.`);
  }

  dibujar();
  return { redibujar: dibujar, cambiarSexo(s) { sexo = s; dibujar(); } };
}
