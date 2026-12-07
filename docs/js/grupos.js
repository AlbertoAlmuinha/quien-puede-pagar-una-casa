// lollipop de cuatro grupos de municipios, con base en la inflacion
/* global d3 */
import { COLOR, fmt, lienzo, mostrarTip, ocultarTip, filaTip, duracion } from './utils.js';

export function crearGrupos(nodo, grupos, { ipc, prefijo = 'población ', variable = 'Población 2015–2025', criterio = 'grupo de crecimiento de la población' }) {
  const sobre = d => d.mediana - ipc;

  function dibujar(animar) {
    const estrecho = nodo.clientWidth < 560;
    const margen = { top: 40, right: estrecho ? 92 : 190, bottom: 44, left: estrecho ? 96 : 170 };
    const { svg, g, w, h } = lienzo(nodo, margen);
    const x = d3.scaleLinear().domain([0, 30]).range([0, w]);
    const y = d3.scaleBand().domain(grupos.map(d => d.nombre)).range([0, h]).padding(0.5);
    const cy = d => y(d.nombre) + y.bandwidth() / 2;
    const t = d3.transition().duration(duracion(animar ? 800 : 0)).ease(d3.easeCubicOut);

    g.append('g').attr('class', 'eje').attr('transform', `translate(0,${h})`)
      .call(d3.axisBottom(x).tickValues([0, 10, 20, 30]).tickSize(-h).tickPadding(10)
        .tickFormat(d => (d ? `+${d}` : '0')));
    g.append('text').attr('class', 'etq-suave').attr('x', w).attr('y', h + 38).attr('text-anchor', 'end')
      .text('Puntos por encima de la inflación →');

    g.append('line').attr('stroke', COLOR.renta).attr('stroke-width', 2).attr('x1', 0).attr('x2', 0).attr('y1', -10).attr('y2', h);
    g.append('text').attr('class', 'etq').attr('fill', COLOR.renta).attr('x', 0).attr('y', -18)
      .text(`Inflación 2015–2024: +${d3.format('.1f')(ipc)} %`);

    const fila = g.selectAll('.grupo').data(grupos).join('g').attr('class', 'grupo');
    fila.append('line').attr('stroke', COLOR.viv).attr('stroke-width', 2.5).attr('y1', cy).attr('y2', cy)
      .attr('x1', 0).attr('x2', 0).transition(t).attr('x2', d => x(sobre(d)));
    fila.append('circle').attr('cy', cy).attr('cx', 0).attr('r', 9).attr('fill', COLOR.viv)
      .transition(t).attr('cx', d => x(sobre(d)));

    const val = fila.append('text').attr('x', d => x(sobre(d)) + 16).attr('y', cy).attr('dy', '0.35em')
      .style('opacity', animar ? 0 : 1);
    val.append('tspan').attr('class', 'etq-grande').attr('fill', COLOR.viv).style('font-size', '18px')
      .text(d => `${fmt.signo(sobre(d))} puntos`);
    if (!estrecho) val.append('tspan').attr('class', 'etq-suave').attr('dx', 8).text(d => `(subida total: ${fmt.signo(d.mediana)} %)`);
    val.transition().delay(duracion(animar ? 700 : 0)).style('opacity', 1);

    const rot = fila.append('text').attr('x', -14).attr('y', cy).attr('text-anchor', 'end');
    rot.append('tspan').attr('class', 'etq').attr('fill', COLOR.tinta).attr('dy', '-0.2em').text(d => d.nombre);
    rot.append('tspan').attr('class', 'etq-suave').attr('x', -14).attr('dy', '1.3em')
      .text(d => (estrecho ? (prefijo ? d.rango : '') : `${prefijo}${d.rango}`));

    fila.on('pointermove', (e, d) => mostrarTip(`<div class="titulo">${d.nombre}</div>` +
      filaTip('Municipios', fmt.num(d.municipios.length)) +
      filaTip(variable, d.rango) +
      filaTip('Subida típica del alquiler', `${fmt.signo(d.mediana, 1)} %`) +
      filaTip('Por encima de la inflación', `${fmt.signo(sobre(d), 1)} puntos`, COLOR.viv) +
      filaTip('Municipios que superan la inflación', fmt.pct0(d.pctSobre)), e))
      .on('pointerleave', ocultarTip);

    svg.attr('aria-label', `Puntos que la subida típica del alquiler supera a la inflación (${d3.format('.1f')(ipc)} %), por ${criterio}: ` +
      grupos.map(d => `${d.nombre}, ${fmt.signo(sobre(d))} puntos (subida total ${fmt.signo(d.mediana)} %)`).join('; ') + '.');
  }
  dibujar(true);
  return { redibujar: () => dibujar(false) };
}
