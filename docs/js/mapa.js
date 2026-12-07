// mapa de municipios con buscador y zoom
/* global d3 */
import { COLOR, fmt, lienzo, mostrarTip, ocultarTip, filaTip } from './utils.js';

export const IPC = 23.5;   // IPC 2015-2024
const CLASES = [
  { hasta: IPC, color: '#9DB0C8', etiqueta: 'Menos que la inflación' },
  { hasta: 40, color: '#F2D0D4', etiqueta: '+23 % a +40 %' },
  { hasta: 60, color: '#D9838E', etiqueta: '+40 % a +60 %' },
  { hasta: Infinity, color: '#B83A4B', etiqueta: 'Más del +60 %' }
];
const SIN_DATO = '#F3F3F3';
const colorDe = v => (v == null ? SIN_DATO : CLASES.find(c => v < c.hasta).color);

export function crearMapa(nodo, { geo, provincias, municipios, serie, buscador, ficha, lista }) {
  const porCod = new Map(municipios.map(d => [d.cod, d]));
  const seriePorCod = d3.group(serie, d => d.cod);
  let seleccionado = null;
  let zoomActual = d3.zoomIdentity;

  const nombreLargo = d => `${d.nombre} (${d.provincia})`;
  const porNombre = new Map(municipios.map(d => [nombreLargo(d).toLowerCase(), d]));
  d3.select(lista).selectAll('option').data(municipios.filter(d => d.alq_mes != null))
    .join('option').attr('value', nombreLargo);

  function pintarFicha(d) {
    const f = d3.select(ficha).html('');
    if (!d) return;
    f.append('h3').text(d.nombre);
    f.append('p').attr('class', 'pista').text(`${d.provincia} · ${fmt.num(d.poblacion)} habitantes`);
    if (d.sube == null) {
      f.append('p').text(d.alq_mes != null
        ? `Alquiler mediano en 2024: ${fmt.eur(d.alq_mes)} al mes. No hay contratos suficientes en 2015 para comparar.`
        : 'No hay contratos de alquiler declarados suficientes para dar un dato fiable.');
      return;
    }
    f.append('div').attr('class', `dato-grande${d.sube < IPC ? ' bajo' : ''}`).text(`${fmt.signo(d.sube)} %`);
    f.append('p').html(`subida del alquiler por m², de ${fmt.eur2(d.alq_m2_2015)} a ${fmt.eur2(d.alq_m2_2024)}. ` +
      `Inflación: +${d3.format('.1f')(IPC)} %. Un alquiler típico: <b>${fmt.eur(d.alq_mes)}</b> al mes.`);
    // minigrafico
    const s = seriePorCod.get(d.cod) ?? [];
    if (s.length > 2) {
      const W = 240, H = 46;
      const x = d3.scaleLinear().domain([2015, 2024]).range([4, W - 4]);
      const y = d3.scaleLinear().domain(d3.extent(s, r => r.alq_m2)).range([H - 6, 6]);
      const svg = f.append('svg').attr('width', W).attr('height', H).attr('aria-hidden', 'true');
      svg.append('path').datum(s).attr('fill', 'none').attr('stroke', COLOR.viv).attr('stroke-width', 2)
        .attr('d', d3.line().x(r => x(r.anio)).y(r => y(r.alq_m2)));
      svg.append('text').attr('class', 'etq-suave').attr('x', 4).attr('y', H).text('2015');
      svg.append('text').attr('class', 'etq-suave').attr('x', W - 4).attr('y', H).attr('text-anchor', 'end').text('2024');
    }
  }

  let resaltar = () => {};
  function dibujar() {
    const margen = { top: 0, right: 0, bottom: 0, left: 0 };
    const { svg, g, w, h } = lienzo(nodo, margen);
    const proy = d3.geoConicConformalSpain().fitExtent([[10, w < 560 ? 70 : 30], [w - 10, h - 44]], geo);
    const ruta = d3.geoPath(proy);
    const capa = g.append('g');

    capa.append('g').selectAll('path').data(geo.features).join('path')
      .attr('d', ruta).attr('fill', f => colorDe(porCod.get(f.properties.cod)?.sube))
      .attr('stroke', 'none')
      .on('pointermove', (e, f) => {
        const d = porCod.get(f.properties.cod);
        if (!d) return;
        mostrarTip(`<div class="titulo">${d.nombre}</div>` +
          (d.sube == null ? 'Sin datos suficientes'
            : filaTip('Subida 2015–2024', `${fmt.signo(d.sube)} %`, d.sube < IPC ? COLOR.renta : COLOR.viv) +
              filaTip('Alquiler 2024', `${fmt.eur(d.alq_mes)}/mes`)), e);
      })
      .on('pointerleave', ocultarTip)
      .on('click', (e, f) => seleccionar(porCod.get(f.properties.cod)));
    capa.append('path').datum({ type: 'FeatureCollection', features: provincias.features })
      .attr('d', ruta).attr('fill', 'none').attr('stroke', '#fff').attr('stroke-width', 0.8);
    capa.append('path').attr('d', proy.getCompositionBorders()).attr('fill', 'none').attr('stroke', '#BDB8AE');
    const marca = capa.append('path').attr('fill', 'none').attr('stroke', COLOR.tinta).attr('stroke-width', 2)
      .attr('vector-effect', 'non-scaling-stroke');

    // leyenda
    const ley = svg.append('g').attr('transform', 'translate(10,8)');
    const items = [...CLASES, { color: SIN_DATO, etiqueta: 'Sin datos' }];
    let xLey = 0, yLey = 0;
    items.forEach(c => {
      const it = ley.append('g');
      it.append('rect').attr('width', 12).attr('height', 12).attr('rx', 2).attr('fill', c.color);
      const t = it.append('text').attr('class', 'etq-suave').attr('x', 17).attr('y', 10).text(c.etiqueta);
      const ancho = 17 + t.node().getComputedTextLength() + 16;
      if (xLey > 0 && xLey + ancho > w - 20) { xLey = 0; yLey += 18; }
      it.attr('transform', `translate(${xLey},${yLey})`);
      xLey += ancho;
    });

    // sin zoom con la rueda (es para hacer scroll); arrastrar solo si hay zoom
    const zoom = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [w, h]])
      .filter(e => (e.type === 'mousedown' || e.type === 'touchstart') && zoomActual.k > 1 && !e.button)
      .on('zoom', e => {
        zoomActual = e.transform;
        capa.attr('transform', e.transform);
        svg.style('cursor', e.transform.k > 1 ? 'grab' : null);
      });
    svg.call(zoom).call(zoom.transform, zoomActual).on('dblclick.zoom', null);
    const boton = id => d3.select(nodo).select(`#${id}`);
    boton('zoom-mas').on('click', () => svg.transition().duration(400).call(zoom.scaleBy, 1.8));
    boton('zoom-menos').on('click', () => svg.transition().duration(400).call(zoom.scaleBy, 1 / 1.8));
    boton('zoom-reset').on('click', () => svg.transition().duration(500).call(zoom.transform, d3.zoomIdentity));

    resaltar = (d, centrar) => {
      const f = d && geo.features.find(ft => ft.properties.cod === d.cod);
      marca.attr('d', f ? ruta(f) : null);
      if (f && centrar) {
        const [[x0, y0], [x1, y1]] = ruta.bounds(f);
        const k = Math.min(10, 0.25 / Math.max((x1 - x0) / w, (y1 - y0) / h));
        svg.transition().duration(750).call(zoom.transform,
          d3.zoomIdentity.translate(w / 2, h / 2).scale(Math.max(2, k)).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
      }
    };
    resaltar(seleccionado, false);

    const comp = municipios.filter(d => d.sube != null);
    svg.attr('aria-label', `Mapa de ${fmt.num(comp.length)} municipios con datos. En ${fmt.pct0(100 * d3.mean(comp, d => d.sube > IPC))} ` +
      'el alquiler subió más que la inflación entre 2015 y 2024. Usa el buscador para consultar un municipio.');
  }

  function seleccionar(d, centrar = false) {
    seleccionado = d ?? null;
    pintarFicha(seleccionado);
    resaltar(seleccionado, centrar);
  }
  d3.select(buscador).on('change', e => {
    const d = porNombre.get(e.target.value.trim().toLowerCase())
      ?? municipios.find(m => m.nombre.toLowerCase() === e.target.value.trim().toLowerCase());
    if (d) seleccionar(d, true);
  });

  dibujar();
  seleccionar(porCod.get('28079'));
  return { redibujar: dibujar };
}
