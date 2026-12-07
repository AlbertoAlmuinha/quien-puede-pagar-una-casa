// waffle 10x10
/* global d3 */
import { COLOR, lienzo, duracion } from './utils.js';

const tinta = c => (d3.hsl(c).l > 0.7 ? d3.color(c).darker(1.6).formatHex() : c);

export function crearGofre(nodo, grupos, descripcion) {
  // grupos: [{ etiqueta, n, color, destacado }], n suma 100
  const celdas = grupos.flatMap((gr, i) => d3.range(gr.n).map(() => ({ ...gr, grupo: i })));

  function dibujar(animar) {
    const estrecho = nodo.clientWidth < 560;
    const margen = { top: 8, right: 8, bottom: 8, left: 8 };
    const { svg, g, w, h } = lienzo(nodo, margen);
    // en movil, etiquetas debajo
    const lado = estrecho ? Math.min(w, h * 0.55) / 10 : Math.min(w * 0.45, h) / 10;
    const hueco = Math.max(2, lado * 0.12);
    // se rellena por filas
    const pos = i => ({ x: (i % 10) * lado, y: Math.floor(i / 10) * lado });

    g.selectAll('rect.celda').data(celdas).join('rect').attr('class', 'celda')
      .attr('x', (d, i) => pos(i).x).attr('y', (d, i) => pos(i).y)
      .attr('width', lado - hueco).attr('height', lado - hueco).attr('rx', 2)
      .attr('fill', d => d.color).style('opacity', animar ? 0 : 1)
      .transition().delay((d, i) => duracion(animar ? i * 12 : 0)).duration(duracion(200)).style('opacity', 1);

    const rotulo = (gr, x, y) => {
      const r = g.append('g').attr('transform', `translate(${x},${y})`);
      r.append('rect').attr('x', 0).attr('y', -7).attr('width', 14).attr('height', 14).attr('rx', 2).attr('fill', gr.color);
      const t = r.append('text').attr('x', 22).attr('dy', '0.35em');
      t.append('tspan').attr('class', 'etq-grande').style('font-size', gr.destacado ? '22px' : '18px')
        .attr('fill', tinta(gr.color)).text(`${gr.n} `);
      t.append('tspan').attr('class', gr.destacado ? 'etq' : 'etq-valor')
        .attr('fill', gr.destacado ? COLOR.viv : COLOR.tinta).text(gr.etiqueta.toLowerCase());
    };

    if (estrecho) {
      grupos.forEach((gr, i) => rotulo(gr, 0, 10 * lado + 22 + i * 26));
    } else {
      const x0 = 10 * lado + 40;
      let yMin = 0;
      grupos.forEach((gr, i) => {
        const indices = celdas.map((c, k) => (c.grupo === i ? k : -1)).filter(k => k >= 0);
        const yBloque = d3.mean(indices, k => pos(k).y) + (lado - hueco) / 2;
        const yEtq = Math.max(yBloque, yMin);
        yMin = yEtq + 30;
        g.append('path').attr('class', 'flecha').attr('stroke', '#BDBDBD')
          .attr('d', `M${10 * lado + 4},${yBloque} C${x0 - 16},${yBloque} ${x0 - 16},${yEtq} ${x0 - 6},${yEtq}`);
        rotulo(gr, x0, yEtq);
      });
    }
    svg.attr('aria-label', descripcion);
  }
  dibujar(true);
  return { redibujar: () => dibujar(false) };
}
